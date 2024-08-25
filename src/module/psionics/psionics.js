import * as utilitiesManager from '../utilities.js';
import { ARS } from '../config.js';
import { ARSRoll } from '../dice/rolls.js';
import * as dialogManager from '../dialog.js';
import * as debug from '../debug.js';

// #psionic - Psionics utlity class
export class ARSPsionics {
    constructor(actor = undefined) {
        this.source = object;
    }

    // get inherent potential - the initial base PSP for a character
    static getInherentPotential(actor) {
        const { wis, con, int } = actor.system.abilities;
        const baseScores = { 15: 20, 16: 22, 17: 24, 18: 26 };
        const abilityModifiers = { 15: 0, 16: 1, 17: 2, 18: 3 };
        const wisdom = Math.max(1, Math.min(18, wis.value));
        const constitution = Math.max(1, Math.min(18, con.value));
        const intelligence = Math.max(1, Math.min(18, int.value));
        const baseScore = baseScores[wisdom] || 0;
        const inherentPotential = baseScore + (abilityModifiers[constitution] || 0) + (abilityModifiers[intelligence] || 0);

        return inherentPotential;
    }

    // compute psp gained on level up
    static gainPSPsOnLevelUp(actor) {
        const { wis } = actor.system.abilities;
        const abilityModifiers = { 15: 0, 16: 1, 17: 2, 18: 3 };
        const wisdom = Math.max(1, Math.min(18, wis.value));
        const modifier = abilityModifiers[wisdom] || 0;
        return 10 + modifier;
    }

    // get all effects on the actor relevant to maintaining a power or recovery
    static async getMaintainedPowerEffects(actor, powers) {
        const ongoingEffects = actor.getActiveEffects().filter((effect) => {
            return effect.changes.some((change) => {
                return change.key.toLowerCase() === 'special.ongoing';
            });
        });
        const filteredEffects = [];
        for (const effect of ongoingEffects) {
            const change = effect.changes.find((c) => c.key.toLowerCase() === 'special.ongoing');
            if (change && change.mode === CONST.ACTIVE_EFFECT_MODES.CUSTOM) {
                const details = JSON.parse(change.value);
                const type = details.type.toLowerCase();
                const formula = details.formula;
                const cycle = utilitiesManager.capitalize(details.cycle);
                const rate = parseInt(details.rate) || 1;
                const maintainingPower = type === 'pspmaintain' || type === 'psprecover';
                if (maintainingPower) {
                    effect.formula = formula;
                    effect.cycle = cycle;
                    effect.rate = rate;
                    filteredEffects.push(effect);
                }
            }
        }
        return filteredEffects;
    }

    // effect driven psp, maintain a power, recovery and more to come
    static async ongoingPSP(data) {
        const { actor, formula, effect, type, cycle } = data;
        const powerName = effect.name;
        const isMaintain = type === 'maintain';
        const isRecover = type === 'recover';
        const time = `per ${cycle}`;
        const title = `<h3>${isMaintain ? `Maintaining <b>${powerName}</b>` : `Recovering PSP`}</h3>`;
        const roll = new ARSRoll(formula, actor.getRollData());

        await roll.roll();
        const powerCost = roll.total;

        if (isNaN(powerCost)) {
            throw new Error('Invalid PSP Cost - Not a Valid Number');
        }

        // psp on actor and output
        const currentPSP = actor.system.psionics.psp.value;
        const newPSP = Math.max(currentPSP + powerCost, 0);

        // Update the actor's PSP value
        await actor.update({ 'system.psionics.psp.value': newPSP });

        const speaker = ChatMessage.getSpeaker({ actor: actor });
        const isFriendly = actor.getToken()?.disposition === game.ars.const.TOKEN_DISPOSITIONS.FRIENDLY;

        // Generate chat message content
        const details = isMaintain ? `Maintenance Cost ${roll.total} ${time}` : `Recovering ${roll.total} ${time}`;
        const insuffecientPSP =
            isMaintain && currentPSP - powerCost < 0
                ? `<div class="use-pwr-insuffecient"><span>You have insufficient PSP</span></div>`
                : '';

        const content = `
            <div class="flexcol use-power-summary">
                <div class="${isFriendly ? '' : 'gm-only-view'}" style="text-align: center;">
                    ${title}
                </div>
                <div class="use-pwr-cost">
                    <span>${details}</span>
                </div>                     
                ${insuffecientPSP}
                <div class="non-owner-only-view">${game.i18n.localize('ARS.unknownAction')}</div>
            </div>
        `;

        // Create the chat message
        ChatMessage.create({
            speaker: speaker,
            content: content,
            flags: {
                world: {
                    context: {
                        effect: effect,
                        actorUuid: actor.uuid,
                        itemUuid: effect.uuid,
                    },
                },
            },
        });
    }

    // disabled - manual process now - add an effect to the actor when using a power that contains maintenance cost
    // static addMaintainEffectForPower(actor, power) {
    //     const psp = actor.system.psionics.psp.value;
    //     const powerName = power.name;
    //     const maintenance = power.system.maintenance ?? 0;
    //     const icon = power.img;

    //     // Check if the effect already exists on the actor and if so, return
    //     let existingEffect = actor.effects.find((eff) => eff.name === powerName);
    //     if (existingEffect) return;

    //     // Check if the power has a maintenance cost
    //     if (maintenance && psp >= maintenance) {
    //         let effectData = {
    //             label: powerName,
    //             icon: icon,
    //             origin: actor.uuid,
    //             disabled: false,
    //             duration: {
    //                 rounds: power.duration || undefined,
    //                 startRound: game.combat ? game.combat.round : 0,
    //             },
    //             changes: [],
    //             flags: {
    //                 psionics: {
    //                     maintenance,
    //                 },
    //             },
    //         };
    //         actor.createEmbeddedDocuments('ActiveEffect', [effectData]);
    //         ui.notifications.notify(`Add Effect to Maintain Power: ${powerName}`);
    //     } else {
    //         ui.notifications.notify(`Insufficient PSP to Maintain Power: ${powerName}`);
    //     }
    // }

    // disabled - drain maintenance cost if holding a power
    // static async performMaintenancePspDrain(actor) {
    //     const powers = actor.powers;

    //     const sanitizeName = (name) => {
    //         return name.toLowerCase().replace(/[^a-zA-Z0-9]/g, '');
    //     };

    //     // Loop through each power the actor has
    //     for (let power of powers) {
    //         // attempt to find a matching 'hold' effect for the current power
    //         const powerName = sanitizeName(power.name);
    //         let effect = actor.effects.find((eff) => sanitizeName(eff.name) === `${powerName}`);

    //         // matching effect
    //         if (effect) {
    //             // Retrieve the maintenance cost from the power
    //             let maintenance = power.system.maintenance;

    //             // Assume the actor has a PSP pool stored in a data attribute
    //             let currentPSP = actor.system.psionics.psp.value;

    //             // Check if the actor has enough PSP to cover the maintenance cost
    //             if (currentPSP >= maintenance) {
    //                 // Deduct the maintenance cost from the PSP pool
    //                 let newPSP = currentPSP - maintenance;

    //                 // Update the actor's PSP value
    //                 await actor.update({
    //                     'system.psionics.psp.value': newPSP,
    //                 });

    //                 ui.notifications.notify(`${actor.name} maintains ${effect.name} and spends ${maintenance} PSP.`);
    //             } else {
    //                 // If not enough PSP, remove the effect
    //                 await effect.delete();
    //                 ui.notifications.notify(`${actor.name} could not maintain ${effect.name} due to insufficient PSP.`);
    //             }
    //         }
    //     }
    // }
}
