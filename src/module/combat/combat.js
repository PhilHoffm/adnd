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
        // start tracking
        async function start(actor) {
            // actor is in active combat - round has started and they're in the CT
            const activeCombat =
                game.combat &&
                game.combat?.combatants.some((combatant) => combatant.actor?.id === actor.id) &&
                game.combat.started &&
                !game.combat.ended;

            // throw message if false
            if (!activeCombat) {
                ui.notifications.info(`${actor.name} must be active in combat to enable tracking.`);
                return;
            }

            // else, set the flag and rock n' roll
            ui.notifications.info(`${actor.name} start sequence tracking for attacks per round.`);
            await actor.setFlag('ars', 'attacksPerRoundPhase', 1);
        }

        // terminate tracking
        async function reset(actor) {
            await actor.unsetFlag('ars', 'attacksPerRoundPhase');
            ui.notifications.info(`${actor.name} reset sequence tracking for attacks per round.`);
        }

        // toggle segment
        async function advance(actor) {
            // attack per round - on new round - get tracking sequence 1 or 2
            let sequence = await actor.getFlag('ars', 'attacksPerRoundPhase');
            if (sequence) {
                sequence = sequence === 1 ? 2 : 1;
                await actor.setFlag('ars', 'attacksPerRoundPhase', sequence);
            }
        }

        // end combat cleanup
        async function end(combat) {
            // foreach combatant that has the tracking flag, remove the data
            for (let combatant of combat.combatants) {
                // Get the actor associated with the combatant
                let actor = combatant.actor;
                if (actor) {
                    // Reset a specific flag on the actor
                    await actor.unsetFlag('ars', 'attacksPerRoundPhase');
                    console.log(`Reset attacksPerRoundPhase flag for actor: ${actor.name}`);
                }
            }
        }

        return {
            start,
            reset,
            advance,
            end
        };
    }
}
