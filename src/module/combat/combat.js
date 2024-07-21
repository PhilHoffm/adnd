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
        async function onInitiativeRoll(actor, weapon) {
            let aprTracker = getAPRTracker(actor);
            if (!aprTracker || aprTracker.weaponName !== weapon.name) {
                await resetAPRTracker(actor, weapon);
            } else {
                trackAPR(actor);
            }
        }

        async function resetAPRTracker(actor, weapon) {
            let attacksPerRound = getAttacksPerRound(weapon);
            let aprTracker = {
                weaponName: weapon.name,
                attacksPerRound: attacksPerRound,
                aprIndex: 0,
                attacksThisRound: attacksPerRound[0],
                startRound: game.combat.current.round,
            };
            await actor.update({ 'system.aprTracker': aprTracker });
        }

        function trackAPR(actor) {
            let aprTracker = actor.system.aprTracker;
            let currentRound = game.combat.current.round;
            if (currentRound > aprTracker.startRound) {
                let index = aprTracker.aprIndex;
                aprTracker.aprIndex = (index + 1) % aprTracker.attacksPerRound.length;
                aprTracker.attacksThisRound = aprTracker.attacksPerRound[aprTracker.aprIndex];
                aprTracker.startRound = currentRound;
                actor.update({ 'system.aprTracker': aprTracker });
            }
        }

        async function onAttackRoll(actor) {
            let aprTracker = actor.system.aprTracker;
            if (aprTracker.attacksThisRound > 0) {
                aprTracker.attacksThisRound -= 1;
                if (aprTracker.attacksThisRound === 0) {
                    let index = aprTracker.aprIndex;
                    aprTracker.aprIndex = (index + 1) % aprTracker.attacksPerRound.length;
                }
                await actor.update({ 'system.aprTracker': aprTracker });
            } else {
                console.log('No attacks left this round!');
            }
        }

        function getAttacksPerRound(weapon) {
            // Logic to determine attacks per round based on weapon and proficiency
            // Placeholder logic: return [1, 2] as an example
            return [1, 2];
        }

        async function onCombatEnd(actor) {
            await actor.update({ 'system.aprTracker': null });
        }

        function getAPRTracker(actor) {
            return actor.system.aprTracker;
        }

        return {
            onInitiativeRoll,
            resetAPRTracker,
            trackAPR,
            onAttackRoll,
            getAttacksPerRound,
            onCombatEnd,
            getAPRTracker,
        };
    }
}
