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

        // Base scores and ability modifiers
        const baseScores = { 15: 20, 16: 22, 17: 24, 18: 26 };
        const abilityModifiers = { 15: 0, 16: 1, 17: 2, 18: 3 };

        // Normalize ability scores between 1 and 18
        const wisdom = Math.min(18, Math.max(1, wis.value));
        const constitution = Math.min(18, Math.max(1, con.value));
        const intelligence = Math.min(18, Math.max(1, int.value));

        // Calculate the base score and inherent potential
        const baseScore = baseScores[wisdom] || 0;
        const conMod = abilityModifiers[constitution] || 0;
        const intMod = abilityModifiers[intelligence] || 0;
        const inherentPotential = baseScore + conMod + intMod;

        // Create chat message content
        const chatContent = `
        <h2>${actor.name}'s Inherent Potential</h2>
        <p><strong>Wisdom:</strong> ${wisdom}</p>
        <p><strong>Base Score (from Wisdom):</strong> ${baseScore}</p>
        <p><strong>Constitution:</strong> ${constitution} (Modifier: ${conMod})</p>
        <p><strong>Intelligence:</strong> ${intelligence} (Modifier: ${intMod})</p>        
        <p><strong>Inherent Potential:</strong> ${inherentPotential} PSP</p>
        `;

        // Send the chat message
        ChatMessage.create({
            content: chatContent,
            speaker: ChatMessage.getSpeaker({ actor }),
        });

        // Return the inherent potential
        return inherentPotential;
    }

    // compute psp gained on level up
    static gainPSPsOnLevelUp(actor) {
        const { wis } = actor.system.abilities;
        const abilityModifiers = { 15: 0, 16: 1, 17: 2, 18: 3 };

        // Normalize wisdom score between 1 and 18
        const wisdom = Math.min(18, Math.max(1, wis.value));

        // Get the modifier based on Wisdom
        const modifier = abilityModifiers[wisdom] || 0;

        // Calculate PSP gain
        const pspsGained = 10 + modifier;

        // Create a chat card to display the results
        const chatContent = `
            <h2>${actor.name}'s PSP Gain on Level Up</h2>
            <p><strong>Wisdom:</strong> ${wisdom}</p>
            <p><strong>Wisdom Modifier:</strong> ${modifier}</p>
            <p><strong>PSPs Gained:</strong> ${pspsGained}</p>
        `;

        // Send the chat message
        ChatMessage.create({
            content: chatContent,
            speaker: ChatMessage.getSpeaker({ actor }),
        });

        // Return PSPs gained
        return pspsGained;
    }

    // #region ie psionics

    // Function to determine if an actor is psionic and, if so, generate Psionic Strength
    static async checkIfPsionic(actor) {
        // Get the relevant mental abilities: Intelligence, Wisdom, Charisma
        const intScore = actor.system.abilities.int.value;
        const wisScore = actor.system.abilities.wis.value;
        const chaScore = actor.system.abilities.cha.value;

        // Psionics require at least one mental ability at 16 or above
        if (intScore < 16 && wisScore < 16 && chaScore < 16) {
            return ChatMessage.create({
                speaker: ChatMessage.getSpeaker({ actor }),
                content: `${actor.name} has no chance to be psionic because none of their mental abilities are 16 or above.`,
            });
        }

        // Calculate the chance to be psionic
        let psionicChance = 1; // Base chance
        if (intScore > 16) {
            psionicChance += Math.floor((intScore - 16) * 2.5); // +2.5% per point of Int over 16
        }
        if (wisScore > 16) {
            psionicChance += Math.floor((wisScore - 16) * 1.5); // +1.5% per point of Wis over 16
        }
        if (chaScore > 16) {
            psionicChance += Math.floor((chaScore - 16) * 1.5); // +1.5% per point of Cha over 16
        }

        // Roll percentage to determine if the actor is psionic (with 3D dice animation)
        let roll = await new Roll('1d100').roll({ async: true });
        game.dice3d?.showForRoll(roll); // Show 3D dice roll if Dice So Nice is enabled
        const isPsionic = roll.total <= psionicChance;

        // Prepare message content
        let resultMessage;
        if (isPsionic) {
            // If the actor is psionic, generate Psionic Strength
            const { psionicStrength, psionicAbility } = await generatePsionicStrength(actor);
            resultMessage =
                `${actor.name} is psionic! Rolled ${roll.total} against a ${psionicChance}% chance.\n` +
                `**Psionic Strength:** ${psionicStrength}\n**Psionic Ability:** ${psionicAbility}`;
        } else {
            resultMessage = `${actor.name} is not psionic. Rolled ${roll.total} against a ${psionicChance}% chance.`;
        }

        // Display the result in a chat message
        await roll.toMessage({
            flavor: `${actor.name} is checking if they are psionic!`,
            content: resultMessage,
            speaker: ChatMessage.getSpeaker({ actor }),
        });

        return isPsionic;
    }

    // Function to generate Psionic Strength for a psionic character
    static async generatePsionicStrength(actor) {
        // Get the relevant mental abilities: Intelligence, Wisdom, Charisma
        const intScore = actor.system.abilities.int.value;
        const wisScore = actor.system.abilities.wis.value;
        const chaScore = actor.system.abilities.cha.value;

        // Calculate the base psionic strength by subtracting 12 from each score
        let intBase = Math.max(0, intScore - 12);
        let wisBase = Math.max(0, wisScore - 12);
        let chaBase = Math.max(0, chaScore - 12);

        // Total of the mental attributes adjustments
        let psionicBase = intBase + wisBase + chaBase;

        // Check if two or three scores are above 16 to apply the multiplier
        const highMentalScores = [intScore, wisScore, chaScore].filter((score) => score > 16).length;
        if (highMentalScores >= 2) {
            psionicBase *= highMentalScores === 3 ? 4 : 2;
        }

        // Roll 1d100 to add to the base psionic strength
        const roll = await new Roll('1d100').roll({ async: true });
        if (game.dice3d) {
            // Await the display of the 3D dice roll
            await game.dice3d.showForRoll(roll);
        }

        const psionicStrength = psionicBase + roll.total;

        // Calculate Psionic Ability (Psionic Strength * 2)
        const psionicAbility = psionicStrength * 2;

        // Create a chat card to display the results
        const chatContent = `
        <h2>${actor.name}'s Psionic Strength</h2>
        <p><strong>Intelligence:</strong> ${intScore}</p>
        <p><strong>Wisdom:</strong> ${wisScore}</p>
        <p><strong>Charisma:</strong> ${chaScore}</p>
        <p><strong>Base Psionic Strength:</strong> ${psionicBase}</p>
        <p><strong>1d100 Roll:</strong> ${roll.total}</p>
        <p><strong>Total Psionic Strength:</strong> ${psionicStrength}</p>
        <p><strong>Psionic Ability (Strength x2):</strong> ${psionicAbility}</p>
        `;

        // Send the chat message
        ChatMessage.create({
            content: chatContent,
            speaker: ChatMessage.getSpeaker({ actor }),
        });

        // Return the psionic strength and psionic ability
        return { psionicStrength, psionicAbility };
    }

    // Utility function to find the correct key based on a number
    static async findPsionicPercentileRange(number, rangeType = 1) {
        const rPsionicCombatTable = {
            '01-25': [1, 25],
            '26-50': [26, 50],
            '51-75': [51, 75],
            '76-100': [76, 100],
            '101-125': [101, 125],
            '126+': [126, Infinity], // For '126+', we use Infinity as the upper bound
        };
        const rPsionicCombatDefenselessTable = {
            '10-59': [10, 59],
            '60-109': [60, 109],
            '110-159': [110, 159],
            '160-209': [160, 209],
            '210-259': [210, 259],
            '260-309': [260, 309],
            '310+': [310, Infinity], // For '310+', we use Infinity as the upper bound
        };
        const rPsionicBlastNonPsionicTable = {
            '0-5': [0, 5],
            '6-9': [6, 9],
            '10-13': [10, 13],
            '14-17': [14, 17],
            '18-21': [18, 21],
            '22-25': [22, 25],
            '26-29': [26, 29],
            '30-33': [30, 33],
            '34-35': [34, 35],
            '36-37': [36, 37],
            '38+': [38, Infinity], // For '38+', we use Infinity as the upper bound
        };
        const rPsionicBlastNonPsionicResultTable = {
            '0-5': [0, 5],
            '6-9': [6, 9],
            '10-13': [10, 13],
            '14-17': [14, 17],
            '18-21': [18, 21],
            '22-25': [22, 25],
            '26-29': [26, 29],
            '30-33': [30, 33],
            '34-35': [34, 35],
            '36-37': [36, 37],
            '38+': [38, Infinity], // For '38+', we use Infinity as the upper bound
        };

        // Determine which range set to use
        let ranges;
        switch (rangeType) {
            case 1:
                ranges = rPsionicCombatTable;
                break;
            case 2:
                ranges = rPsionicCombatDefenselessTable;
                break;
            case 3:
                ranges = rPsionicBlastNonPsionicTable;
                break;
            case 4:
                ranges = rPsionicBlastNonPsionicResultTable;
                break;
        }

        if (!ranges) return null;

        // Iterate through the ranges to find the correct one
        for (let key in ranges) {
            const [min, max] = ranges[key];
            if (number >= min && number <= max) {
                return key;
            }
        }

        // If the number doesn't fit in any range, return null
        return null;
    }

    // Utility function to find the correct key in a row of keys
    static async findBestMatchingCondition(intellect, rangeNumber) {
        const parseRange = (rangeStr) => {
            const [min, max] = rangeStr.split('-').map(Number);
            return { min, max };
        };

        // Find the correct intelligence range
        const intelligenceRangeKey = findPsionicPercentileRange(intellect, 4);
        if (!intelligenceRangeKey) {
            return 'No matching intelligence range found.';
        }

        // Get the relevant row from the psionicAttackPercentageTable
        const row = psionicAttackPercentageTable[intelligenceRangeKey];

        // Iterate through the properties of the row to find the best matching range
        for (let rangeKey in row) {
            const { min, max } = parseRange(rangeKey);
            if (rangeNumber >= min && rangeNumber <= max) {
                return row[rangeKey]; // Return the condition (death, coma, etc.)
            }
        }

        // If no matching range is found, return null
        return 'No matching condition found for the given range.';
    }

    // #endregion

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

            const newPSPAttack = isMaintain
                ? Math.max(0, currentPSPAttack - dividedCost)
                : Math.min(actor.system.psionics.pspattack.base, currentPSPAttack + dividedCost);
            const newPSPDefense = isMaintain
                ? Math.max(0, currentPSPDefense - dividedCost)
                : Math.min(actor.system.psionics.pspdefense.base, currentPSPDefense + dividedCost);

            await actor.update({
                'system.psionics.pspattack.value': newPSPAttack,
                'system.psionics.pspdefense.value': newPSPDefense,
            });

            if (isMaintain && (currentPSPAttack < dividedCost || currentPSPDefense < dividedCost)) {
                insuffecientPSPMessage = `<div class="use-pwr-insuffecient"><span>You have insufficient PSP</span></div>`;
            }
        } else {
            const currentPSP = actor.system.psionics.psp.value;
            const newPSP = isMaintain
                ? Math.max(0, currentPSP - powerCost)
                : Math.min(currentPSP + powerCost, actor.system.psionics.psp.base);

            await actor.update({ 'system.psionics.psp.value': newPSP });

            if (isMaintain && currentPSP < powerCost) {
                insuffecientPSPMessage = `<div class="use-pwr-insuffecient"><span>You have insufficient PSP</span></div>`;
            }
        }

        const speaker = ChatMessage.getSpeaker({ actor });
        const details = `<div class="pwr-details">${
            isMaintain ? `Maintenance Cost ${powerCost} ${time}` : `Recovering ${powerCost} ${time}`
        }</div>`;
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
        const currentPSP = actor.system.psionics.psp.value;
        const currentPSPAttack = actor.system.psionics.pspattack.value;
        const currentPSPDefense = actor.system.psionics.pspdefense.value;

        const title = `<h3 class="pwr-chat-output-header">Use <b>${name}</b></h3>`;
        const maintain = `<div class="pwr-details"><span>Maintenance Cost: ${maintenance}</span></div>`;

        let msg = '';
        let insufficientMessage = '';
        if (usePsionics1e) {
            msg = `<div class="pwr-details hide-2e"><span>PSP Atk Cost: ${powerCostAttack}</span></div>
                   <div class="pwr-details hide-2e"><span>PSP Def Cost: ${powerCostDefense}</span></div>`;

            insufficientMessage = [
                currentPSPAttack < powerCostAttack
                    ? `<div class="use-pwr-insuffecient hide-2e"><span>You have insufficient Attack PSP</span></div>`
                    : '',
                currentPSPDefense < powerCostDefense
                    ? `<div class="use-pwr-insuffecient hide-2e"><span>You have insufficient Defense PSP</span></div>`
                    : '',
            ].join('');
        } else {
            msg = `<div class="pwr-details"><span>PSP Cost: ${powerCost}</span></div>`;
            insufficientMessage =
                currentPSP < powerCost
                    ? `<div class="use-pwr-insuffecient hide-1e"><span>You have insufficient PSP</span></div>`
                    : '';
        }

        msg = `${msg}${insufficientMessage}${maintain}<div class="non-owner-only-view">${game.i18n.localize(
            'ARS.unknownAction'
        )}</div>`.trim();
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
        const { isPsionic, closedMind } = defendingActor.system.psionics;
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
        const defenderDetails =
            defenderRoll && isPsionic
                ? `<hr><div class="pwr-details"><b>${
                      defenderActor.name
                  }</b> - Roll: ${defenderResult}, Target: ${defenderCheckTarget}, Check Diff: ${
                      defenderCheckDiff !== false ? defenderCheckDiff : 'N/A'
                  }</div>`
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
}
