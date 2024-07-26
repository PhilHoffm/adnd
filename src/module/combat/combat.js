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
             
            // rolling init with weapon, start tracking
            const usingWeapon = initOptions?.useWeapon;
            if (usingWeapon) {
                const weaponId = initOptions?.item.id;                
                const weaponAttacksPerRounds = combatant.actor.getBestAttackRate(initOptions?.item);
                const arAttacksPerRound = combatant.actor.calculateAttacksPer(weaponAttacksPerRounds);
                let attacksPerRoundTracking = await combatant.actor.getFlag('ars', 'attacksPerRoundTracking');
                let currentCombat = game.combat;
                let currentRound = 1;
                if (currentCombat) 
                    currentRound = currentCombat.round || 1;

                // object doesnt exist, create it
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

                    // get the last recorded round and compare that against the current round
                    const lastRound = attacksPerRoundTracking.currentRound;
                    const update = lastRound < currentRound;

                    // update the tracking object
                    if (update) {
                        const fullReset = currentRound - lastRound > 1; // its been more than 1 round since last changed, reset to index 0
                        const lastIndex = attacksPerRoundTracking.currentIndex;
                        const currentIndex = fullReset ? 0 :  arAttacksPerRound[lastIndex + 1] ? lastIndex + 1 : 0;
                        const remainingAttacks = arAttacksPerRound[currentIndex]; // get the new #attacks for this round                        
                        attacksPerRoundTracking.weaponId = weaponId;
                        attacksPerRoundTracking.currentRound = currentRound;
                        attacksPerRoundTracking.currentIndex = currentIndex;
                        attacksPerRoundTracking.remainingAttacks = remainingAttacks;
                    }
                }

                // save object to actor
                combatant.actor.setFlag('ars', 'attacksPerRoundTracking', attacksPerRoundTracking);
            }
        }

        /**
         * @summary - When making an attack, perform validation and special logic before comitting the attack, such as checking if they switched targets/weapons, thereby forfeiting their extra attacks
         * @param {*} dice
         * @returns
         */
        async function makeAttack(dice, target) {
            // Get the actor and weapon
            const actor = dice.actor;
            const weapon = dice.item;
            const weaponId = weapon.id;

            // Get the attacks per round tracking object
            let attacksPerRoundTracking = await actor.getFlag('ars', 'attacksPerRoundTracking');

            // If tracker doesn't exist, return
            if (!attacksPerRoundTracking) {
                ui.notifications.notify('No attacks per round tracking data found.');
                return;
            }
            
            // notty remaining attacks
            const remainingAttacks = attacksPerRoundTracking.remainingAttacks;
            if (remainingAttacks === 0) {
                ui.notifications.notify(`YOU'RE OUT OF ATTACKS !!!`);
                return; // Exit the function if no remaining attacks
            } else {
                ui.notifications.notify(`REMAINING ATTACKS: ${attacksPerRoundTracking.remainingAttacks}`);
            }

            // Check if the weapon has changed
            if (weaponId !== attacksPerRoundTracking.weaponId) {
                // attacksPerRoundTracking.remainingAttacks = 0;
                ui.notifications.notify(`ATTACKING WITH DIFFERENT WEAPON - FORFEIT YOUR REMAINING ATTACKS`);
            }

            // Update the attacks per round tracking object on the actor
            await actor.setFlag('ars', 'attacksPerRoundTracking', attacksPerRoundTracking);
        }

        /**
         * @summary - After committing an attack, update the flag with the new remaining attacks
         * @param {*} actor
         * @returns
         */
        async function updateTracking(actor) {
            // get tracking object if exists and update the remaining attacks
            const attacksPerRoundTracking = await actor.getFlag('ars', 'attacksPerRoundTracking');
            if (!attacksPerRoundTracking) 
                return;

            // update
            attacksPerRoundTracking.remainingAttacks = Math.max(0, attacksPerRoundTracking.remainingAttacks - 1);
            await actor.setFlag('ars', 'attacksPerRoundTracking', attacksPerRoundTracking);
        }

        /**
         * @summary - Returns display information on remaining attacks, to be consumed by other u.i., such as the modifier dialog
         * @param {*} actor
         * @returns
         */
        async function displayRemaining(actor) {
            const attacksPerRoundTracking = await actor.getFlag('ars', 'attacksPerRoundTracking');
            if (!attacksPerRoundTracking) 
                return '';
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

            // todo: check new method against this
            const variant = +game.ars.config.settings.systemVariant;

            // Split the input string and convert elements to numbers, ensuring valid values
            let [attacks, rounds] = strAttacksPerRound.split('/').map((val) => {
                let num = Number(val);
                return isNaN(num) || num < 1 ? 1 : num;
            });

            // Default rounds to 1 if undefined
            rounds = rounds || 1;
            rounds = rounds > 2 ? 2 : rounds;                    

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
