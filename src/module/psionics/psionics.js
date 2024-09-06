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

    // !implement: get starting psp for psionics in 1e
    static getStartingPsp1e(actor) {
        return {
            pspAttack: 50,
            pspDefense: 50,
        };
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

        const contactPowers = actor.getActiveEffects().filter((effect) => {
            const psionicsFlag = effect.flags?.psionics;
            const contactPower = psionicsFlag && psionicsFlag.contactPower === true;
            return contactPower;
        });

        return {
            maintainedPowers,
            defensePowers,
            contactPowers,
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

        if (isNaN(powerCost)) throw new Error('Invalid PSP Cost - Not a Valid Number');

        const usePsionics1e = game.settings.get('ars', 'systemVariant') !== '2';
        let insuffecientPSPMessage = '';

        if (usePsionics1e) {
            const dividedCost = powerCost / 2;
            const currentPSPAttack = actor.system.psionics.pspattack.value;
            const currentPSPDefense = actor.system.psionics.pspdefense.value;

            const newPSPAttack = isMaintain ? Math.max(0, currentPSPAttack - dividedCost) : Math.min(actor.system.psionics.pspattack.base, currentPSPAttack + dividedCost);
            const newPSPDefense = isMaintain ? Math.max(0, currentPSPDefense - dividedCost) : Math.min(actor.system.psionics.pspdefense.base, currentPSPDefense + dividedCost);

            await actor.update({
                'system.psionics.pspattack.value': newPSPAttack,
                'system.psionics.pspdefense.value': newPSPDefense,
            });

            if (isMaintain && (currentPSPAttack < dividedCost || currentPSPDefense < dividedCost)) {
                insuffecientPSPMessage = `<div class="use-pwr-insuffecient"><span>You have insufficient PSP</span></div>`;
            }
        } else {
            const currentPSP = actor.system.psionics.psp.value;
            const newPSP = isMaintain ? Math.max(0, currentPSP - powerCost) : Math.min(currentPSP + powerCost, actor.system.psionics.psp.base);

            await actor.update({ 'system.psionics.psp.value': newPSP });

            if (isMaintain && currentPSP < powerCost) {
                insuffecientPSPMessage = `<div class="use-pwr-insuffecient"><span>You have insufficient PSP</span></div>`;
            }
        }

        const speaker = ChatMessage.getSpeaker({ actor });
        const details = `<div class="pwr-details">${isMaintain ? `Maintenance Cost ${powerCost} ${time}` : `Recovering ${powerCost} ${time}`}</div>`;
        const msg = `${details}${insuffecientPSPMessage}`;

        utilitiesManager.chatMessage(speaker, title, msg, '');
    }

    // 2E only - when succeeding a defense power check - add an effect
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
            ? `<div class="pwr-details"><b>${actor.name}</b> has activated <b>${powerName}</b> psionic defense.</div>`
            : `<div class="pwr-details"><b>${actor.name}</b> has insufficient PSP to activate <b>${powerName}</b>.</div>`;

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
    static async broadcastUsePower(actor, data) {
        const usePsionics1e = game.settings.get('ars', 'systemVariant') !== '2';
        const speaker = ChatMessage.getSpeaker({ actor });
        const { name, img, powerCost, powerCostAttack, powerCostDefense, maintenance } = data;
        const { value: currentPSP } = actor.system.psionics.psp;
        const { value: currentPSPAttack } = actor.system.psionics.pspattack;
        const { value: currentPSPDefense } = actor.system.psionics.pspdefense;

        const title = `<h3 class="pwr-chat-output-header">Use <b>${name}</b></h3>`;
        const maintain = `<div class="pwr-details"><span>Maintenance Cost: ${maintenance}</span></div>`;

        let msg = '';
        let insufficientMessage = '';
        if (usePsionics1e) {
            msg = `<div class="pwr-details hide-2e"><span>PSP Atk Cost: ${powerCostAttack}</span></div>
                   <div class="pwr-details hide-2e"><span>PSP Def Cost: ${powerCostDefense}</span></div>`;

            insufficientMessage = [
                currentPSPAttack < powerCostAttack ? `<div class="use-pwr-insuffecient hide-2e"><span>You have insufficient Attack PSP</span></div>` : '',
                currentPSPDefense < powerCostDefense ? `<div class="use-pwr-insuffecient hide-2e"><span>You have insufficient Defense PSP</span></div>` : ''
            ].join('');
        } else {
            msg = `<div class="pwr-details"><span>PSP Cost: ${powerCost}</span></div>`;
            insufficientMessage = currentPSP < powerCost ? `<div class="use-pwr-insuffecient hide-1e"><span>You have insufficient PSP</span></div>` : '';
        }

        msg = `${msg}${insufficientMessage}${maintain}<div class="non-owner-only-view">${game.i18n.localize('ARS.unknownAction')}</div>`.trim();
        utilitiesManager.chatMessage(speaker, title, msg, img);
    }

    // #region telepathic combat

    // actor, targets and power is attack mode
    get isPsychicContent() {
        return this.actor && this.targets > 0 && this.power?.system.isAttackMode;
    }

    // attack vs. defense modifiers
    static attackDefenseModifiers = {
        mindthrust: { mindblank: 5, thoughtshield: -2, mentalbarrier: -4, intellectfortress: -4, towerofironwill: -5 },
        egowhip: { mindblank: 5, thoughtshield: 0, mentalbarrier: -3, intellectfortress: -4, towerofironwill: -3 },
        idinsinuation: { mindblank: -3, thoughtshield: 2, mentalbarrier: 4, intellectfortress: -1, towerofironwill: -3 },
        psychiccrush: { mindblank: 1, thoughtshield: -3, mentalbarrier: -1, intellectfortress: -3, towerofironwill: -4 },
        psionicblast: { mindblank: 2, thoughtshield: 3, mentalbarrier: 0, intellectfortress: -1, towerofironwill: -2 },
    };

    // psychic contest automation
    static async broadcastPsionicContestResults(defendingActor, attackerRoll = {}, defenderRoll) {
        const {
            isPsionic,
            closedMind
        } = defendingActor.system.psionics;
        const {
            success: attackerSuccess,
            checkDiff: attackerCheckDiff,
            checkTarget: attackerCheckTarget,
            result: attackerResult,
            actor: attackerActor,
            power: attackerPower,
        } = attackerRoll;

        const {
            success: defenderSuccess = false,
            checkDiff: defenderCheckDiff = 0,
            checkTarget: defenderCheckTarget = 0,
            result: defenderResult = 0,
            actor: defenderActor = defendingActor,
            power: defenderPower = { name: 'No Defense' },
        } = defenderRoll || {};

        let contactMessage = 'Psychic Attack Failed';
        let effectLabel = '';
        let tangentLabel = '';
        let currentClosedMind = closedMind;
        const speaker = ChatMessage.getSpeaker({ actor: defendingActor });

        // Helper function to create or update the effect
        const applyEffect = async (label, tangent) => {
            // Remove any "Telepathic Tangent" effects from the attacker that are targeting the current defender
            await attackerActor.deleteEmbeddedDocuments(
                'ActiveEffect',
                attackerActor.effects
                    .filter(
                        (effect) =>
                            effect.label === 'Telepathic Tangent' &&
                            effect.flags?.psionics?.tangentTarget === defenderActor.name
                    )
                    .map((e) => e.id)
            );

            // Check if there's an existing effect with the specified label targeting the current defender
            const existingEffect = attackerActor.effects.find(
                (effect) => effect.label === label && effect.flags?.psionics?.tangentTarget === defenderActor.name
            );

            if (existingEffect) {
                // Update the existing effect
                await existingEffect.update({
                    icon: 'icons/magic/perception/third-eye-blue-red.webp',
                    origin: attackerActor.uuid,
                    disabled: false,
                    flags: {
                        psionics: {
                            contactPower: true,
                            tangentLabel: tangent,
                            tangentTarget: defenderActor.name,
                        },
                    },
                });
            } else {
                // Create a new effect
                await attackerActor.createEmbeddedDocuments('ActiveEffect', [
                    {
                        label,
                        icon: 'icons/magic/perception/third-eye-blue-red.webp',
                        origin: attackerActor.uuid,
                        disabled: false,
                        changes: [],
                        flags: {
                            psionics: {
                                contactPower: true,
                                tangentLabel: tangent,
                                tangentTarget: defenderActor.name,
                            },
                        },
                    },
                ]);
            }

            // If full contact is established, add a 'Mind Breached' effect to the defender
            const fullContact = tangent === 'Full Contact';
            if (fullContact) {
                const mindBreachedEffect = defenderActor.effects.find(
                    (effect) => effect.label === 'Telepathic Contact' && effect.origin === attackerActor.uuid
                );

                if (!mindBreachedEffect) {
                    await defenderActor.createEmbeddedDocuments('ActiveEffect', [
                        {
                            label: 'Telepathically Contacted',
                            icon: 'icons/magic/control/hypnosis-mesmerism-eye.webp',
                            origin: attackerActor.uuid,
                            disabled: false,
                            changes: [],
                            flags: {
                                psionics: {
                                    contactPower: true,
                                    tangentLabel: 'Mind Breached',
                                    tangentTarget: attackerActor.name,
                                },
                            },
                        },
                    ]);
                }
            }
        };

        if (game.dice3d) game.dice3d.showForRoll(attackerRoll, game.user, true);
        if (defenderRoll) {
            if (game.dice3d) game.dice3d.showForRoll(defenderRoll, game.user, true);
        }

        // Directly apply contact effect if non-psionic and attack successful
        if (!isPsionic && attackerSuccess) {
            await applyEffect('Telepathic Contact', 'Full Contact');
            contactMessage = 'Telepathic Contact Automatically Established';
        } else if (isPsionic) {
            if (attackerSuccess && (!defenderSuccess || attackerCheckDiff < defenderCheckDiff)) {
                currentClosedMind = Math.max(0, currentClosedMind - 1);
                await defendingActor.update({ 'system.psionics.closedMind': currentClosedMind });
                effectLabel = currentClosedMind === 0 ? 'Telepathic Contact' : 'Telepathic Tangent';
                tangentLabel = currentClosedMind === 2 ? '1 Finger' : currentClosedMind === 1 ? '2 Fingers' : 'Full Contact';
                contactMessage = currentClosedMind === 0 ? 'Telepathic Contact Established' : 'Telepathic Tangent Established';
                await applyEffect(effectLabel, tangentLabel);
            }
        }

        // Prepare the chat message
        const attackerDetails = `<div class="pwr-details"><b>${attackerActor.name}</b> - Roll: ${attackerResult}, Target: ${attackerCheckTarget}, Check Diff: ${attackerCheckDiff}</div>`;
        const defenderDetails = defenderRoll && isPsionic
            ? `<hr><div class="pwr-details"><b>${defenderActor.name}</b> - Roll: ${defenderResult}, Target: ${defenderCheckTarget}, Check Diff: ${defenderCheckDiff !== false ? defenderCheckDiff : 'N/A'}</div>`
            : '';

        const msg = `
            <div class="pwr-details">${attackerActor.name} <b>attacks</b> ${defenderActor.name}</div>
            <div class="pwr-details psi-opponent-results" style="margin-bottom: 10px;">${attackerPower.name} <b>vs</b> ${defenderPower.name}</div>
            <hr>
            ${attackerDetails}
            ${defenderDetails}
            <div class="pwr-details">${contactMessage}</div>
        `;

        // Send the chat message
        utilitiesManager.chatMessage(
            speaker,
            `<h3 class="pwr-chat-output-header"><b>${contactMessage}</b></h3>`,
            msg,
            'icons/magic/perception/third-eye-blue-red.webp'
        );
    }

    // #endregion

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
