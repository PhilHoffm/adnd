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
            // weapon attacks
            const usingWeapon = initOptions?.useWeapon;
            const useWeaponSpeed = game.ars.config.settings.initiativeUseSpeed;

            // if not using a weapon OR weapon speed is off, reset
            if (!usingWeapon || !useWeaponSpeed) {
                this.reset(combatant.actor);
                return;
            }

            const mostFirst = +game.ars.config.settings.systemVariant !== 2;
            const currentRound = game.combat?.round || 1;
            const weaponId = initOptions?.item.id;
            const weaponAttacksPerRounds = combatant.actor.getBestAttackRate(initOptions?.item);
            const arAttacksPerRound = combatant.actor.calculateAttacksPer(weaponAttacksPerRounds, mostFirst);
            let attacksPerRoundTracking = await combatant.actor.getFlag('ars', 'attacksPerRoundTracking');

            // new tracking object
            if (!attacksPerRoundTracking) {
                attacksPerRoundTracking = {
                    weaponId,
                    arAttacksPerRound,
                    index: 0,
                    remainingAttacks: arAttacksPerRound[0],
                    currentRound,
                };
            }
            // update/reset
            else {
                const lastRound = attacksPerRoundTracking.currentRound;
                const isNewRound = lastRound < currentRound;
                if (isNewRound) {
                    // get correct index and #attacks
                    const fullReset = currentRound - lastRound > 1 || weaponId !== attacksPerRoundTracking.weaponId;
                    const lastIndex = attacksPerRoundTracking.index;
                    const nextIndex = lastIndex + 1;
                    const index = fullReset || arAttacksPerRound[nextIndex] === undefined ? 0 : nextIndex;
                    const remainingAttacks = arAttacksPerRound[index];

                    // update object
                    Object.assign(attacksPerRoundTracking, {
                        weaponId,
                        currentRound,
                        index,
                        remainingAttacks,
                    });
                }
            }

            // save
            await combatant.actor.setFlag('ars', 'attacksPerRoundTracking', attacksPerRoundTracking);
        }

        /**
         * @summary - When making an attack, perform validation and special logic before comitting the attack, such as checking if they switched targets/weapons, thereby forfeiting their extra attacks
         * @param {*} dice
         * @returns
         */
        async function makeAttack(dice, target) {

            // todo: this method, apart from some notices, is pretty useless at this point. It serves as a mid point between selecting the attack
            // and actually comitting it. Now, originally, this was where I tried all validtion logic, like detecting target switch ect.. but
            // frankly, all of that is just a slipery slope and will just wind up creating a complex mess.
            // im leaving this in for now because it may come in handy later and its not doing any harm.

            // Get the actor and weapon
            const actor = dice.actor;
            const weapon = dice.item;
            const weaponId = weapon.id;

            // Get the attacks per round tracking object
            let attacksPerRoundTracking = await actor.getFlag('ars', 'attacksPerRoundTracking');

            // If tracker doesn't exist, return
            if (!attacksPerRoundTracking) {
                console.log(`attack tracking debug - no object found for ${actor.name}`);
                return;
            }

            // notty remaining attacks
            const remainingAttacks = attacksPerRoundTracking.remainingAttacks;
            if (remainingAttacks === 0) {
                ui.notifications.notify(`You're out of attacks this round!`);

                // Exit the function if no remaining attacks
                return;
            }
            // else {
            //     ui.notifications.notify(`REMAINING ATTACKS: ${attacksPerRoundTracking.remainingAttacks}`);
            // }

            // Check if the weapon has changed
            if (weaponId !== attacksPerRoundTracking.weaponId) {
                // attacksPerRoundTracking.remainingAttacks = 0;
                ui.notifications.notify(`You're attacking with a different weapon than what you rolled init with - which forfiets your additional attacks.`);
            }

            // Update the attacks per round tracking object on the actor
            await actor.setFlag('ars', 'attacksPerRoundTracking', attacksPerRoundTracking);
        }

        /**
         * @summary - After committing an attack, update the flag with the new remaining attacks
         * @param {*} actor
         * @param {*} reset - reset remaining attacks on new round
         * @returns
         */
        async function updateTracking(actor, reset) {
            // get tracking object if exists and update the remaining attacks
            const attacksPerRoundTracking = await actor.getFlag('ars', 'attacksPerRoundTracking');
            if (!attacksPerRoundTracking) return;

            // reset or decrement
            if (reset)
                attacksPerRoundTracking.remainingAttacks = 0;
            else {
                attacksPerRoundTracking.remainingAttacks = Math.max(0, attacksPerRoundTracking.remainingAttacks - 1);
            }

            // update            
            await actor.setFlag('ars', 'attacksPerRoundTracking', attacksPerRoundTracking);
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
            console.log(`attack tracking debug - ${actor.name} - reset and stop tracking`);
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
