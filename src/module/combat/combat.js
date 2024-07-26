import * as utilitiesManager from '../utilities.js';
import * as dialogManager from '../dialog.js';
import * as debug from '../debug.js';

export class CombatManager {
    /**
     * system variant 2 uses armor damage system, 1 armor damage per die of damage
     *
     * @param {Object} damage damage class object
     * @returns
     */
    static armorDamage(damage) {
        if (damage.roll.variant != '2' || !game.ars.config.settings.useArmorDamage) {
            return; // Early return for conditions not met
        }

        const armorDamageTotal = damage.isDamage ? damage.roll.dice[0]?.results?.length || 0 : 0;
        if (armorDamageTotal === 0 || !damage.target?.actor?.armors) {
            return; // No damage to process or no armors to apply damage
        }

        // get worn armor and apply damage to each if applicable - damage should only ever be applied to equipped armor
        const armorWorn = damage.target.actor.armors.filter((armor) => {
            return armor.isWornArmor || armor.isWornShield;
        });

        // iterate and apply damage
        armorWorn.forEach((armor) => {
            const currentAP = armor.system.protection.points.value;
            if (currentAP > 0) {
                const newAP = Math.max(0, currentAP - armorDamageTotal);
                armor.update({ 'system.protection.points.value': newAP });
                if (newAP < 1) {
                    dialogManager.showNotification(
                        `Your <b>${armor.name}</b> is no longer functional.`,
                        'OK',
                        'Protection Broken'
                    );
                }
            }
        });
    }

    /**
     * @summary: attacks per round tracker utility
     * @returns various functions which drive the system
     */
    static attacksPerRoundTracker() {

        /**
         * @summary - On rolling initiative with a weapon, this method creates a #attacks tracking object if one does not exist or it updates the properties on an existing one
         * @param {*} initOptions 
         * @param {*} combatant 
         */
        async function init(initOptions, combatant) {                        
            // todo: make sure to scan for Weapon Profs.            
            // todo: I never want ANY of this logic going off when it shouldn't - therefore, does multiple attacks apply only to prof. weapons??? what about a warrior doing unarmed combat?

            // is single class fither
            // is init with weapon
            const usingWeapon = initOptions?.useWeapon;
            if (combatant.actor.isWarrior && usingWeapon) {
                const weaponId = initOptions?.item.id;
                const weaponAttacksPerRounds = initOptions?.item?.system?.attack?.perRound;
                const arAttacksPerRound = _distributeAttacks(weaponAttacksPerRounds);
                let attacksPerRoundTracking = await combatant.actor.getFlag('ars', 'attacksPerRoundTracking');
                let currentCombat = game.combat;
                let currentRound = 1;
                if (currentCombat) currentRound = currentCombat.round || 1;

                // not object OR weaponid is different that whats on object!
                // if weapon is different and object exists, whack remaining attacks
                if (!attacksPerRoundTracking) {
                    attacksPerRoundTracking = {
                        weaponId: weaponId,
                        arAttacksPerRound,
                        currentIndex: 0,
                        remainingAttacks: arAttacksPerRound[0],
                        currentRound,
                    };
                }

                // new round, update properties
                else {
                    const round = attacksPerRoundTracking.currentRound;
                    const update = round < currentRound;
                    if (update) {
                        const fullReset = currentRound - round > 1;
                        const currentIndex = fullReset ? 0 : attacksPerRoundTracking.currentIndex ^ 1;
                        const remainingAttacks = attacksPerRoundTracking.arAttacksPerRound[currentIndex];
                        attacksPerRoundTracking.currentRound = currentRound;
                        attacksPerRoundTracking.currentIndex = currentIndex;
                        attacksPerRoundTracking.remainingAttacks = remainingAttacks;
                    }
                }

                // update flag
                combatant.actor.setFlag('ars', 'attacksPerRoundTracking', attacksPerRoundTracking);
            }
        }

        /**
         * @summary - When making an attack, perform all validation and special logic before comitting the attack, such as checking if they switched targets/weapons, thereby forfeiting their extra attacks
         * @param {*} dice 
         * @returns 
         */
        async function makeAttack(dice) {
            // todo: if weapon is differnt than last attacks - drop all remaining attacks ( 0 ) and notify
            // todo: if target is different, same thing - when they attack and the dialog opens IF TARGET has changed - WARN THEM with NOTICE
            // todo: make sure cancel doesnt update the data with decremented remaining attacks

            // get actor, weapon and tracking object
            const actor = dice.actor;
            const weapon = dice.item;
            const weaponId = weapon.id;
            const attacksPerRoundTracking = await actor.getFlag('ars', 'attacksPerRoundTracking');

            // if tracker doesnt exist, return
            if (!attacksPerRoundTracker) return;

            // get remaining attacks
            const remainingAttacks = attacksPerRoundTracking.remainingAttacks;

            // todo: disable when done
            // some type of notice when they're out of attacks
            if (remainingAttacks < 1) {
                ui.notifications.notify(`DEBUG - YOURE OUT OF ATTACKS !!!`);
            } else {
                ui.notifications.notify(`DEBUG REMAINING ATTACKS: ${attacksPerRoundTracking.remainingAttacks}`);
            }
        }

        /**
         * @summary - After committing an attack, update the flag with the new remaining attacks
         * @param {*} actor 
         * @returns 
         */
        async function updateTracking(actor) {
            // get tracking object if exists and update the remaining attacks
            const attacksPerRoundTracking = await actor.getFlag('ars', 'attacksPerRoundTracking');
            if (!attacksPerRoundTracking) return;

            // update
            attacksPerRoundTracking.remainingAttacks = attacksPerRoundTracking.remainingAttacks - 1;
            actor.setFlag('ars', 'attacksPerRoundTracking', attacksPerRoundTracking);
        }

        /**
         * @summary - Returns display information on remaining attacks, to be consumed by other u.i., such as the modifier dialog
         * @param {*} actor 
         * @returns 
         */
        async function displayRemaining(actor) {
            const attacksPerRoundTracking = await actor.getFlag('ars', 'attacksPerRoundTracking');
            if (!attacksPerRoundTracking) return '';
            const remainingAttacksDisplay = `<div><b> Remaining Attacks: ${attacksPerRoundTracking.remainingAttacks}</b></div>`;
            return remainingAttacksDisplay;
        }

        /**
         * @summary - Cleanup data for actor combatant
         * @param {*} actor 
         */
        async function reset(actor) {
            await actor.unsetFlag('ars', 'attacksPerRoundTracking');
            ui.notifications.info(`${actor.name} stop tracking attacks per round`);
        }

        /**
         * @summary - Cleanup all data for combatants
         * @param {*} combat 
         */
        async function end(combat) {
            // foreach combatant that has the tracking flag, remove the data
            for (let combatant of combat.combatants) {
                // Get the actor associated with the combatant
                let actor = combatant.actor;
                if (actor) {
                    this.reset(actor);
                }
            }
        }

        /**
         * @summary - This helper function attempts to parse out (attacks per round) formulas into game readible arrays. For use in recreating warrior and specialist multi-attack tables
         * @param {*} strAttacksPerRound 
         * @returns 
         */
        const _distributeAttacks = (strAttacksPerRound = '1/1') => {
            const variant = game.ars.config.settings.systemVariant;

            // Split the input string and convert elements to numbers, ensuring valid values
            let [attacks, rounds] = strAttacksPerRound.split('/').map((val) => {
                let num = Number(val);
                return isNaN(num) || num < 1 ? 1 : num;
            });

            // Default rounds to 1 if undefined
            rounds = rounds || 1;

            // Calculate the number of attacks per round
            let attacksInFirstRound = Math.floor(attacks / rounds);
            let attacksInSecondRound = attacks - attacksInFirstRound;

            // If rounds is 1, both values should be the total attacks
            if (rounds === 1) {
                attacksInFirstRound = attacks;
                attacksInSecondRound = attacks;
            }

            // Create the array of attacks per round
            let arAttacksPerRound = [attacksInFirstRound, attacksInSecondRound];

            // Adjust order based on variant
            if (variant !== 2) arAttacksPerRound.reverse();

            // Return the array with the number of attacks in the first and second rounds
            return arAttacksPerRound;
        };
        return {
            init,
            makeAttack,
            updateTracking,
            displayRemaining,
            reset,
            end,
        };
    }
}
