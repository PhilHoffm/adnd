import * as utilitiesManager from '../utilities.js';
import { ARS } from '../config.js';
import { ARSRoll } from '../dice/rolls.js';
import * as dialogManager from '../dialog.js';
import * as debug from '../debug.js';

// #psionic - Psionics utlity class
export class ARSPsionics {
    constructor(actor = undefined, power = undefined) {
        this.actor = actor;
        this.power = power;
        this.targets = game.user.targets.size;
    }

    get isPsychicContent() {
        return this.actor && this.targets > 0 && this.power?.system.isAttackMode;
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
    static async getMaintainedPowerEffects(actor) {
        const ongoingEffects = actor.getActiveEffects().filter((effect) => {
            return effect.changes.some((change) => {
                return change.key.toLowerCase() === 'special.ongoing';
            });
        });
        const maintainedPowers = [];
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
                    maintainedPowers.push(effect);
                }
            }
        }

        // Filter active effects on the actor where the psionics flag is present and defensePower is true
        const defensePowers = actor.getActiveEffects().filter((effect) => {
            const psionicsFlag = effect.flags?.psionics;
            const defenseEffect = psionicsFlag && psionicsFlag.defensePower === true;
            return defenseEffect;
        });

        return {
            maintainedPowers,
            defensePowers,
        };
    }

    // effect driven psp, maintain a power, recovery and more to come
    static async ongoingPspEffect(data) {
        const { actor, _formula, effect, type, cycle } = data;
        const powerName = effect.name;
        const isMaintain = type === 'maintain';
        const time = `per ${cycle}`;
        const title = `<h3>${isMaintain ? `Maintaining <b>${powerName}</b>` : 'Recovering PSP'}</h3>`;
        const roll = new ARSRoll(_formula, actor.getRollData());
        await roll.roll();
        const powerCost = roll.total;

        if (isNaN(powerCost)) {
            throw new Error('Invalid PSP Cost - Not a Valid Number');
        }

        // Current and new PSP calculations
        const currentPSP = actor.system.psionics.psp.value;
        const newPSP = Math.max(currentPSP + powerCost, 0);

        // Update the actor's PSP value
        await actor.update({ 'system.psionics.psp.value': newPSP });

        // Generate chat message content
        const speaker = ChatMessage.getSpeaker({ actor: actor });
        const details = `<div class="pwr-details">${isMaintain ? `Maintenance Cost ${powerCost} ${time}` : `Recovering ${powerCost} ${time}`}</div>`;
        const insuffecientPSP =
            isMaintain && currentPSP - powerCost < 0 ? `<div class="use-pwr-insuffecient"><span>You have insufficient PSP</span></div>` : '';

        const msg = `${details}${insuffecientPSP}`;

        utilitiesManager.chatMessage(speaker, title, msg, '');
    }

    // when succeeding a defense power check - add an effect
    static async addDefensePowerEffect(actor, power) {
        const psp = actor.system.psionics.psp.value;
        const powerName = power.name;
        const cost = power.system.powercost;
        const icon = power.img;

        // Check if the effect already exists on the actor and if so, return
        if (actor.effects.some((eff) => eff.name === powerName)) return;

        const speaker = ChatMessage.getSpeaker({ actor });
        const hasSufficientPSP = psp >= cost;
        const title = `<h3 class="pwr-chat-output-header">Activate <b>${powerName}</b></h3>`;
        const msg = hasSufficientPSP
            ? `<b>${actor.name}</b> has activated <b>${powerName}</b> psionic defense.`
            : `<b>${actor.name}</b> has insufficient PSP to activate <b>${powerName}</b>.`;

        // If sufficient PSP, create the effect
        if (hasSufficientPSP) {
            const effectData = {
                label: powerName,
                icon,
                origin: actor.uuid,
                disabled: false,
                duration: {
                    rounds: power.duration || undefined,
                    startRound: game.combat ? game.combat.round : 0,
                },
                changes: [],
                flags: {
                    psionics: {
                        power,
                        defensePower: true,
                    },
                },
            };

            await actor.createEmbeddedDocuments('ActiveEffect', [effectData]);
        }

        utilitiesManager.chatMessage(speaker, title, msg, icon);
    }

    // use power message
    static async broadcastUsePower(actor, power) {
        const speaker = ChatMessage.getSpeaker({ actor });
        const {
            name: powerName,
            img: icon,
            system: { powercost: powerCost, maintenance = 0 },
        } = power;
        const currentPSP = actor.system.psionics.psp.value;
        const title = `<h3 class="pwr-chat-output-header">Use <b>${powerName}</b></h3>`;
        const insufficientPSPMessage = currentPSP < powerCost ? `<div class="use-pwr-insuffecient"><span>You have insufficient PSP</span></div>` : '';
        const msg = `
            <div class="pwr-details"><span>PSP Cost: ${powerCost}</span></div>
            <div class="pwr-details"><span>Maintenance Cost: ${maintenance}</span></div>
            ${insufficientPSPMessage}
            <div class="non-owner-only-view">${game.i18n.localize('ARS.unknownAction')}</div>
        `.trim();

        utilitiesManager.chatMessage(speaker, title, msg, icon);
    }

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
