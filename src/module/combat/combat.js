import * as utilitiesManager from "../utilities.js";
import * as dialogManager from "../dialog.js";
import * as debug from "../debug.js";

let lastTurn;

/**
 * Extend Combat to tweak initiative order/etc
 */
export class OSRICCombat extends Combat {

    /**
     * Sort initiative lowest to highest
     * 
     * @param {Token} a 
     * @param {Token} b 
     */
    _sortCombatants(a, b) {
        // return ((a.initiative > b.initiative) ? 1 : -1);
        const ia = Number.isNumeric(a.initiative) ? a.initiative : 9999;
        const ib = Number.isNumeric(b.initiative) ? b.initiative : 9999;
        const ascendingInitiative = game.settings.get("osric", "InitiativeAscending");
        let ci = ascendingInitiative ? ia - ib : ib - ia;
        if (ci !== 0) return ci;
        let [an, bn] = [a.token?.name || "", b.token?.name || ""];
        let cn = an.localeCompare(bn);
        if (cn !== 0) return cn;
        return a.tokenId - b.tokenId;
    }

    _getLastInInitiative() {
        let lastInit = 0;
        this.combatants.forEach(element => {
            if (element.initiative > lastInit) lastInit = element.initiative;
        });
        return lastInit;
    }

    /**
     * @override to remove time passage (it's only advanced at end of round)
     * 
     * Advance the combat to the next turn
     * @return {Promise<Combat>}
     */
    async nextTurn() {
        debug.log("combat.jsnextTurn START");
        let turn = this.turn ?? -1;
        let skip = this.settings.skipDefeated;

        // Determine the next turn number
        let next = null;
        if (skip) {
            for (let [i, t] of this.turns.entries()) {
                if (i <= turn) continue;
                if (t.isDefeated) continue;
                next = i;
                break;
            }
        }
        else next = turn + 1;

        // Maybe advance to the next round
        let round = this.round;
        if ((this.round === 0) || (next === null) || (next >= this.turns.length)) {
            return this.nextRound();
        }

        // Update the encounter
        // const advanceTime = CONFIG.time.turnTime;
        // return this.update({ round: round, turn: next }, { advanceTime });
        return this.update({ round: round, turn: next });
    }

    /**
     * @override to make adjustments to time passage
     * 
     * Advance the combat to the next round
     * @return {Promise<Combat>}
     */
    async nextRound() {
        let turn = this.data.turn === null ? null : 0; // Preserve the fact that it's no-one's turn currently.
        if (this.settings.skipDefeated && (turn !== null)) {
            turn = this.turns.findIndex(t => !t.isDefeated);
            if (turn === -1) {
                ui.notifications.warn("COMBAT.NoneRemaining", { localize: true });
                turn = 0;
            }
        }
        // let advanceTime = Math.max(this.turns.length - (this.data.turn || 0), 0) * CONFIG.time.turnTime;
        // advanceTime += CONFIG.time.roundTime;
        // OSR systems advance time by round counter, not turns, per round.
        const advanceTime = Math.max(this.turns.length - (this.data.turn || 0), 0) * CONFIG.time.roundTime;
        return this.update({ round: this.round + 1, turn }, { advanceTime });
    }
    /**
     * @override time is roundTime, not turnTime for a round
     * 
     * Rewind the combat to the previous round
     * @return {Promise<Combat>}
     */
    async previousRound() {
        let turn = (this.round === 0) ? 0 : Math.max(this.turns.length - 1, 0);
        if (this.data.turn === null) turn = null;
        const round = Math.max(this.round - 1, 0);
        // let advanceTime = -1 * (this.data.turn || 0) * CONFIG.time.turnTime;
        let advanceTime = -1 * (this.data.turn || 0) * CONFIG.time.roundTime;
        if (round > 0) advanceTime -= CONFIG.time.roundTime;
        return this.update({ round, turn }, { advanceTime });
    }

    /**
     * @override no time for just previous persons play turn
     * 
     * Rewind the combat to the previous turn
     * @return {Promise<Combat>}
     */
    async previousTurn() {
        if ((this.turn === 0) && (this.round === 0)) return this;
        else if ((this.turn <= 0) && (this.turn !== null)) return this.previousRound();
        // const advanceTime = -1 * CONFIG.time.turnTime;
        // return this.update({ turn: (this.turn ?? this.turns.length) - 1 }, { advanceTime });
        return this.update({ turn: (this.turn ?? this.turns.length) - 1 });
    }
}

/**
 * 
 * function run from hook for preUpdateCombat
 * 
 * @param {*} combat 
 * @param {*} updateData 
 * @param {*} options 
 * @param {*} userId 
 */
export async function _preUpdateCombat(combat, updateData, options, userId) {
    if (!game.user.isGM) return;
    const roundUpdate = hasProperty(updateData, "round");
    const turnUpdate = hasProperty(updateData, "turn");
    // console.log("combat.js _preUpdateCombat", { combat, updateData, options, userId, roundUpdate, turnUpdate });
}

/**
 * 
 * function run from hook for updateCombat
 * 
 * @param {*} combat 
 * @param {*} updateData 
 * @param {*} options 
 * @param {*} userId 
 */
export async function _updateCombat(combat, updateData, options, userId) {
    if (!game.user.isGM) return;
    debug.log("combat.js _updateCombat", { combat, updateData, options, userId });
    const roundUpdate = hasProperty(updateData, "round");
    const turnUpdate = hasProperty(updateData, "turn");
    // console.log("combat.js _updateCombat", { combat, updateData, options, userId, roundUpdate, turnUpdate });
    if (roundUpdate) {
        // start of the new round
        await reRollInitiative(combat);
        newRound(combat);
    } else
        if (turnUpdate) {
            const turnCount = getProperty(updateData, "turn");
            // next players turn
            // if (!newRoundStarted || (newRoundStarted && turnCount == 0)) {
            //     newRoundStarted = false;
            nextCombatantsTurn(combat);
            // }
        } else {
            // console.log("combat.js _updateCombat");
        }
}

/**
 * 
 * Next turn in the round of combat
 * 
 * @param {*} combat 
 */
export function nextCombatantsTurn(combat) {
    // console.log("combat.js nextCombatantsTurn", { combat });
    // if (combat && combat.combatant && combat.started && lastTurn != combat.combatant.id) {
    // processOngoingHealthAdjustments(combat.combatant);
    lastTurn = combat.combatant;
    // }
}

/**
 * 
 * Run "new round" processes.
 * 
 * @param {*} combat 
 */
export function newRound(combat) {
    debug.log("combat.js newRound", { combat });
    combat.combatants.forEach(entry => {
        debug.log("combat.js newRound", { entry });
        // reset our internal tracker for initiative rolled this round
        entry.actor.update({ 'data.manualInitiative': false });
        // clear saveCache
        processSaveCache(entry);

        //TODO this would be better on the turn start but the way
        // updateCombat/preUpdateCombat work with initiative rerolling
        // each round it's a mess and I couldn't get it working right.
        processOngoingHealthAdjustments(entry);
    });

}

/**
 * 
 * ReRoll initative at the start of a round.
 * 
 * @param {*} combat 
 */
export async function reRollInitiative(combat) {
    // console.log("combat.js reRollInitiative", { combat });
    const rollInitEachRound = game.settings.get("osric", "rollInitEachRound");
    if (rollInitEachRound) {
        // get npcs and roll their initiative
        // await combat.rollInitiative(npcs.map(t => t.id), { messageOptions: { rollMode: 'selfroll' } });
        // for (let c of combat.combatants) { await c.data.update({ initiative: null }); }
        combat.resetAll();
        combat.rollNPC();
        // const reRollIds = combat.combatants.filter(c => ['character', 'npc'].includes(c.actor.type)).map(c => c.id);
        // await combat.rollInitiative(reRollIds);
        // await combat.update({ turn: 0 });
    }
}


/**
 * 
 * Function usually related to combat
 * 
 */

/**
 * 
 * Process various changes/updates for start of new round
 * 
 * @param {*} tokenDocument 
 */
export function processSaveCache(tokenDocument) {
    // console.log("processStartRound tokenDocument", tokenDocument);
    // flush saveCache
    tokenDocument.unsetFlag("osric", "saveCache");
}

/**
 * 
 * Adjust health for regeneration on new round
 * 
 * @param {*} token 
 */

function processOngoingHealthAdjustments(combatant) {
    // console.log("processOngoingHealthAdjustments token", combatant);
    const regenValue = combatant.actor.data.data?.mods?.heal?.regen ?? 0;
    // console.log("processRegen regenValue", regenValue);
    if (regenValue) utilitiesManager.adjustActorHealth(combatant.actor, regenValue);
    if (!combatant.isDefeated) processOngoingDamage(combatant);
}

function processOngoingDamage(tokenDocument) {
    const modes = game.osric.const.ACTIVE_EFFECT_MODES;
    // console.log("combat.js processOngoingDamage", tokenDocument);
    // combat.combatant.id;
    for (const effect of tokenDocument.actor.data.effects) {
        if (!effect.data.disabled && !effect.isSuppressed) {
            for (const change of effect.data.changes) {
                if (change.mode == modes.CUSTOM && change.key.startsWith(`dmg.ongoing`)) {
                    // console.log("combat.js processOngoingDamage", { tokenDocument, dmgFormula, dmgType });
                    let match = change.key.match(/[\w\.]+\s(.*)$/i);
                    if (match && match[1]) {
                        const dmgFormula = match[1].trim();
                        const dmgType = change.value.trim();
                        // console.log("combat.js processOngoingDamage", { dmgFormula, dmgType });
                        const roll = new Roll(dmgFormula, tokenDocument.actor.getRollData()).roll({ async: true })
                            .then(async (roll) => {
                                if (game.dice3d) await game.dice3d.showForRoll(roll, game.user);
                                // calculate damage and result damage resists
                                const rolled = {
                                    rawformulas: [roll.formula],
                                    formulas: [roll.formula],
                                    results: [roll.result],
                                    totals: [roll.total],
                                    totalValues: roll.total,
                                };
                                let dmgDone = [];
                                dmgDone.push({
                                    dmg: roll.total,
                                    type: dmgType,
                                    roll: roll,
                                });
                                const targetToken = await canvas.tokens.get(tokenDocument.token.id);

                                const rdmg = await applyDamageAdjustments(targetToken.actor, targetToken, undefined, undefined, true, dmgDone);
                                // console.log("combat.js processOngoingDamage", { targetToken, rolled, roll, dmgDone, rdmg });
                                const card = await sendHealthAdjustChatCard(targetToken.actor, targetToken, true, rolled, rdmg.total, rdmg.types, '', 'Ongoing Damage');
                                utilitiesManager.adjustActorHealth(targetToken.actor, -rdmg.total);
                            });
                    }
                }
            }
        }
    }

}

/**
 * 
 * Process damage adjustments for resists, absorb/saves/etc.
 * 
 * @param {*} sourceActor 
 * @param {*} targetToken 
 * @param {*} sourceItem 
 * @param {*} sourceAction 
 * @param {*} bDamage 
 * @param {*} dmgDone 
 * @returns { total: damageTotalDone, types: damageTypes, absorbed: absorbedTotal }
 */
export async function applyDamageAdjustments(sourceActor, targetToken, sourceItem, sourceAction, bDamage, dmgDone) {
    // console.log("combat.js processDamageModifications ", { sourceActor, targetToken, sourceItem, sourceAction, bDamage, dmgDone });

    let targetActor = targetToken ? targetToken.actor : undefined;
    let damageTotalDone = 0;
    let absorbedTotal = 0;
    let damageTypes = [];
    let clearSaveCache = false;


    /**
     * 
     * Return resisted total, only match a single damage type
     * 
     * @param {String} resistanceType (immune,resist,vuln) (-100%/-50%/+200%)
     * @param {Actor} targetActor 
     * @param {Integer} rollTotal 
     * @returns 
     */
    const _resistHelper = (targetActor, rollTotal, resistanceType = 'resist', dmgType) => {
        // console.log("combat.js processDamageModifications _resistHelper", { targetActor, rollTotal, resistanceType, dmgType });
        let newTotal = rollTotal;
        findOneMatch:
        for (const effect of targetActor.data.effects) {
            if (!effect.data.disabled && !effect.isSuppressed) {
                for (const change of effect.data.changes) {
                    if (change.key === `data.mods.${resistanceType}`) {
                        const resists = change.value.split(",").map(function (entry) {
                            return entry.trim().toLowerCase();
                        });
                        if (resists.includes(dmgType.toLowerCase())) {
                            switch (resistanceType) {
                                case 'immune':
                                    newTotal = 0;
                                    break;

                                case 'resist':
                                    newTotal = (Math.round(rollTotal * 0.5));
                                    break;

                                case 'vuln':
                                    newTotal = (Math.round(rollTotal * 2));
                                    break;

                            }
                            // we only match one
                            break findOneMatch;
                        }
                    }
                }
            }
        }
        return newTotal;
    };

    const saveCache = targetToken ? await targetToken.document.getFlag("osric", "saveCache") : undefined;
    const halfDamageFromSave = saveCache ? (saveCache.save === 'halve' && saveCache.sourceId === String(sourceActor.id)) : false;
    let checkedTargeted = false;
    // loop through each damage formula rolled
    for (let entry of dmgDone) {
        let rollTotal = entry.dmg;

        // console.log("combat.js processDamageModifications ", { entry, rollTotal });
        const damageType = entry.type;
        if (!damageTypes.includes(damageType)) damageTypes.push(damageType);


        // if this is damage, calculate resists
        if (bDamage && targetActor) {

            // Targeted damage is applied to the first damage done using it's damage type/etc
            //TODO figure out a way to add flavor that includes targeted damage applications
            if (!checkedTargeted) {
                checkedTargeted = true;
                const targetedFormulas = await getTargedEffectModifiers(sourceActor, targetActor, sourceItem);
                const targeted = targetedFormulas.filter(c => c.applyToField === 'damage').reduce((partialSum, a) => partialSum + a.modifier, 0) ?? 0;
                if (targeted) rollTotal += targeted;
            }

            // did they previously save and now damage is being sent
            // half damage if so.
            if (halfDamageFromSave) rollTotal = Math.round(rollTotal * 0.5);

            // check weapon for magic to hit potency and metal type that works
            if ((sourceItem && sourceItem.type === 'weapon')) {
                let specialMetal = false; // Need to know if we found special metal in item
                const targetMagicPotency = targetActor ? (targetActor.data.data.resistances ? targetActor.data.data.resistances.weapon.magicpotency : 0) : 0;
                const itemPotency = sourceItem && sourceItem.type === 'weapon' ? sourceItem.data.data.attack.magicPotency : 0;
                // we also include the action entry from the weapon, incase special settings are used for this attack
                const actionPotency = sourceAction ? sourceAction.magicpotency : 0;
                const actionProperties = sourceAction ? Object.values(sourceAction.properties) : [];
                const itemProperties = sourceItem ? Object.values(sourceItem.data.data.attributes.properties) : [];
                const magicPotency = actionPotency >= itemPotency ? actionPotency : itemPotency;
                const propertiesList = itemProperties.concat(actionProperties).map(entry => { return entry.trim().toLowerCase() });

                const metals = targetActor.type === 'npc' ? Object.values(targetActor.data.data.resistances?.weapon?.metals) : undefined;
                if (metals && metals.length && propertiesList && propertiesList.length) {
                    for (const metal of metals) {
                        if (propertiesList.includes(metal.type.toLowerCase().trim())) {
                            switch (metal.protection) {
                                case 'halve':
                                    rollTotal = Math.round(rollTotal * 0.5);
                                    break;
                                case 'full':
                                    break;
                            }
                            if (!specialMetal) specialMetal = true;
                            break;
                        }
                    }
                }
                // if no special metals, check magicpotency last
                if (!specialMetal && (magicPotency < targetMagicPotency)) { // check this last
                    rollTotal = 0;
                }
            } // end of weapon magic/metal resists

            // TODO add flavor for resists and absorb

            //TODO resist static amount of damage type like resist.fire 2 and resist 2 fire damage
            // const resistStatic = targetActor.data.resists.filter(function (eff) { return eff.hasAmount });

            // calculate the total "perdiceValue"
            let resistPerdiceValue;
            if (targetActor.data.data.mods.resists?.perdice?.[damageType]) {
                resistPerdiceValue = targetActor.data.data.mods.resists?.perdice?.[damageType]
            } else if (targetActor.data.data.mods.resists?.perdice?.all) {
                resistPerdiceValue = targetActor.data.data.mods.resists.perdice.all
            }
            let resistsPerdice = parseInt(resistPerdiceValue || 0);
            // process perdice modifications first!
            if (resistsPerdice && Number.isNumeric(resistsPerdice)) {
                rollTotal = 0;
                // best effort to not lose modifiers outside of die rolls
                const perRollTotal = entry.roll.total;
                const diceRollResults = entry.roll.dice[0].total ? entry.roll.dice[0].total : 0;
                const otherTerms = diceRollResults ? (perRollTotal - diceRollResults) : 0;
                for (let dieRoll of entry.roll.dice) {
                    for (let perRolled of dieRoll.results) {
                        rollTotal += Math.max((perRolled.result + (parseInt(resistsPerdice))), 1);
                        // we set the adjusted value, it changes the chat card but the roll.total does not change because of this
                        // rolled.result = Math.max((rolled.result + (perdiceValue)), 1);
                    }
                }
                rollTotal += otherTerms;
            }

            // resists by amount 50%/100%/-100%/whatever entered reduced damage
            let resist;
            try {
                resist = targetActor.data.data.mods.resists[damageType];
            } catch { }
            if (resist && Number.isNumeric(resist)) {
                const amount = parseInt(resist);
                if (amount && amount != 0) {
                    const resistAmount = (amount * 0.01); // get percent multiplier
                    rollTotal -= Math.round(rollTotal * resistAmount); // get Adjusted damage amount.
                }
            }

            //// data.mods.{resist|immune|vuln} value = type like fire,cold,slashing
            rollTotal = _resistHelper(targetToken.actor, rollTotal, 'immune', damageType);
            rollTotal = _resistHelper(targetToken.actor, rollTotal, 'resist', damageType);
            rollTotal = _resistHelper(targetToken.actor, rollTotal, 'vuln', damageType);
            ////

            // Abbsorb damage
            // let absorbEffects = effectManager.getEffectsByChangesKey('ABSORB', targetToken.actor.data.effects);
            let effectsBundle = duplicate(targetToken.actor.data.effects);
            let absorbed = 0;
            let depletedEffect = []
            let updatedEffects = false;
            effectsBundle.forEach((effect, efindex) => {
                if (!effect.disabled && !effect.isSuppressed) {
                    effect.changes.forEach((change, index) => {
                        if (rollTotal > 0 && change.key === 'ABSORB') {
                            const rollTotalOrig = rollTotal;
                            let [match, amount, dmgtype] = change.value.match(/^(\d+) (\w+)$/);
                            if (amount && dmgtype) {
                                updatedEffects = true;
                                amount = parseInt(amount);
                                if (dmgtype === damageType || dmgtype === 'none' || dmgtype === 'all') {
                                    let amountleft = amount;
                                    const absorbDiff = rollTotal - amount;
                                    if (absorbDiff < 0) { // absorbed it all, save the rest
                                        amountleft = Math.abs(absorbDiff);
                                        absorbed += rollTotal;
                                        rollTotal = 0;
                                    } else {
                                        rollTotal = absorbDiff;
                                        amountleft = 0;
                                        depletedEffect.push(effect._id);
                                        absorbed += amount;
                                    }
                                    change.value = `${amountleft} ${dmgtype}`;
                                    if (dmgtype === 'none') {
                                        // a none absorb effect only tracks absorbtion but doesn't absorb the damage.
                                        rollTotal = rollTotalOrig;
                                        absorbed = 0;
                                    }
                                }
                            }
                        }
                    });
                }
            });
            if (updatedEffects) {
                utilitiesManager.runAsGM({
                    sourceFunction: 'applyDamageAdjustments',
                    operation: 'actorUpdate',
                    user: game.user.id,
                    // targetActorId: targetToken.actor.id,
                    targetTokenId: targetToken.id,
                    // sourceActorId: sourceActor.id,
                    update: { 'effects': effectsBundle },
                });
            }
            if (depletedEffect.length)
                utilitiesManager.runAsGM({
                    operation: 'deleteActiveEffect',
                    user: game.user.id,
                    targetActorId: targetToken.actor.id,
                    targetTokenId: targetToken.id,
                    sourceActorId: sourceActor.id,
                    effectIds: depletedEffect,
                });

            absorbedTotal += absorbed;
            console.log("dice.js absorbed total =", absorbed);
            // end absorb section
        }

        if (clearSaveCache) { // we used up the save for 1/2, clear flag
            deleteSaveCache(targetToken);
            clearSaveCache = false;
        }
        console.log("dice.js  applyDamageAndChat Adjusted total = ", rollTotal);
        damageTotalDone += rollTotal;
        if (!clearSaveCache) clearSaveCache = halfDamageFromSave;
    } // end for dmg
    // targetToken, damageTotalDone, bDamage, damageTypes

    return ({ total: damageTotalDone, types: damageTypes, absorbed: absorbedTotal })
}
/**
 * 
 * Make a chat card for incoming damage and send it.
 * 
 * @param {*} sourceActor 
 * @param {*} targetToken 
 * @param {*} bDamage 
 * @param {*} rolled 
 * @param {*} damageTotalDone 
 * @param {*} damageTypes 
 * @param {*} damageFlavor 
 */
export async function sendHealthAdjustChatCard(sourceActor, targetToken, bDamage, rolled, damageTotalDone, damageTypes, damageFlavor = '', sourceName = '', rollMode = game.settings.get("core", "rollMode")) {
    console.log("combat.js sendHealthAdjustChatCard", { sourceActor, targetToken, bDamage, rolled, damageTotalDone, damageTypes, damageFlavor })
    let damageTypesLocalized = []
    damageTypes.forEach((dmgType) => {
        damageTypesLocalized.push(game.i18n.localize("OSRIC.damageTypes." + dmgType));
    });

    const damageTypeString = damageTypesLocalized.join();
    const formulasString = rolled.formulas.join(" + ");
    const rawFormulasString = rolled.rawformulas.join(" + ");
    const resultsString = rolled.results.join(" + ");
    const totalsString = rolled.totals.join(" + ");

    let sFlavor = undefined;
    let nHPAdjustment = Math.max(damageTotalDone, 0);
    let nHPDiff = nHPAdjustment;
    if (targetToken) {
        const sNameTarget = targetToken.name;
        let hpPath = targetToken.actor.data.data.attributes.hp;
        const nTargetHPOriginalValue = hpPath.value;
        let nTargetHPResult = nTargetHPOriginalValue;

        // console.log("dice.js applyDamageAndChat applyDamageAndChat nTargetHPOriginalValue nTargetHPResult", { nTargetHPOriginalValue, nTargetHPResult });

        if (bDamage) {
            nTargetHPResult = Math.clamped((hpPath.value - nHPAdjustment), hpPath.min, hpPath.max);
        } else {
            nTargetHPResult = Math.clamped((hpPath.value + nHPAdjustment), hpPath.min, hpPath.max);
        }

        nHPDiff = Math.abs(nTargetHPOriginalValue - nTargetHPResult);

        // console.log("dice.js applyDamageAndChat nTargetHPOriginalValue", { nTargetHPOriginalValue, nTargetHPResult, nHPDiff });
        utilitiesManager.runAsGM({
            sourceFunction: 'sendHealthAdjustChatCard',
            operation: 'adjustTargetHealth',
            user: game.user.id,
            targetTokenId: targetToken.id,
            targetActorId: targetToken.actor.id,
            targetHPresult: nTargetHPResult
        });

        //TODO this needs to be made more understandable !!
        sFlavor = sNameTarget + (bDamage ? " took " : " recieved ") + damageTotalDone + (bDamage ? " " + damageTypeString + " damage" : " healing") + (damageFlavor ? ` ${damageFlavor}` : "") + (bDamage ? "" : ` from ${sourceName}`) + ".";

    } else {
        sFlavor = sourceName + (bDamage ? " does " : " does ") + damageTotalDone + (bDamage ? " " + damageTypeString + " damage" : " healing") + (damageFlavor ? ` ${damageFlavor}` : "") + "."
    }

    let speaker = ChatMessage.getSpeaker({ actor: sourceActor });
    const roll = {
        formula: formulasString,
        rawformula: rawFormulasString,
        result: resultsString,
        total: rolled.totalValues,
    }
    let cardData = {
        speaker: speaker,
        flavor: sFlavor,
        tooltip: resultsString,
        isDamage: bDamage,
        adjustment: nHPDiff,
        "roll": roll,
        "sourceActorId": sourceActor.id,
        "targetActorId": targetToken?.actor.id,
        "targetToken": targetToken,
        "owner": sourceActor.id,
        "game": game,
    };

    const content = await renderTemplate("systems/osric/templates/parts/chat/chatCard-healthAdjust.hbs", cardData);

    let chatData = {
        content: content,
        user: game.user.id,
        speaker: ChatMessage.getSpeaker(),
        rollMode: rollMode,
        roll: roll,
    };
    ChatMessage.applyRollMode(chatData, rollMode);
    ChatMessage.create(chatData);
} // end makeHealthAdjustChatCard

/**
 * 
 * Return targeted effects formula that are triggered with this action
 * 
 * Trigger on alignement
 * target.alignment.{attack|damage}.{alignment} value is formula
 * 
 * Trigger on creature type
 * target.type.{attack|damage}.{creatureType} value is formula
 * 
 * @param {*} sourceActor Source actor
 * @param {*} targetActor Target actor
 * @param {*} sourceItem  Item used while making this attack (optional)
 * @returns [{
                formula: formula,
                modifier: addMod,
                applyToField: field,
                appliedFor: `target alignement ${field}`,
            }]
*/
export async function getTargedEffectModifiers(sourceActor, targetActor, sourceItem = undefined) {
    let targeted = [];
    const modes = game.osric.const.ACTIVE_EFFECT_MODES;
    for (const effect of sourceActor.data.effects) {
        // effect enabled and is the source of the effect from the item used or directly on the actor taking the action?
        if (!effect.data.disabled && !effect.isSuppressed &&
            ((sourceItem && effect.data.origin === sourceItem.uuid) ||
                effect.data.origin === sourceActor.uuid)) {
            for (const change of effect.data.changes) {
                // find alignments
                if (change.mode == modes.CUSTOM && (change.key.startsWith('target.alignment.'))) {
                    const targetSplit = change.key.split('.');
                    if (targetSplit.length == 4) {
                        const sourceAlignment = targetActor.data.data.details.alignment;
                        const targetAlignment = targetSplit[3];
                        // match ne or neutralevil, lg or lawfulgood, n or neutral...etc
                        if (sourceAlignment === targetAlignment || game.osric.config.alignmentLongNameMap[targetAlignment] === targetAlignment) {
                            const field = targetSplit[2];
                            const formula = change.value.trim();
                            const addMod = await utilitiesManager.evaluateFormulaValue(formula, sourceActor.getRollData());
                            targeted.push({
                                formula: formula,
                                modifier: addMod,
                                applyToField: field,
                                appliedFor: `target alignement ${field}`,
                            })
                        }
                    }
                } // end alignment

                // find creature types
                if (change.mode == modes.CUSTOM && (change.key.startsWith('target.type.'))) {
                    const targetSplit = change.key.split('.');
                    if (typeSplit.length == 4) {
                        const targetType = targetActor.data.data.details.type;
                        const findTypes = targetSplit[3].trim().toLowerCase();
                        if (findTypes.includes(targetType)) {
                            if (targetType === findType.trim().toLowerCase()) {
                                const field = targetSplit[2];
                                const formula = change.value.trim();
                                const addMod = await utilitiesManager.evaluateFormulaValue(formula, sourceActor.getRollData());
                                targeted.push({
                                    formula: formula,
                                    modifier: addMod,
                                    applyToField: field,
                                    appliedFor: `target type ${field}`,
                                });
                            }
                        }
                    }
                }// end target type

            }
        }
    }
    return targeted;
}

/**
 * 
 * Gets the damaged rolled
 * 
 * @param {*} dd 
 */
export async function getRolledDamage(dd) {
    const _roll = async (localFormula) => {
        let roll;
        let rollOptions = { maximize: dd.dmgAdj === 'max', async: true };
        try {
            roll = new Roll(localFormula, dd.source.getRollData(), { rollMode: dd.rollMode });
            debug.log("getRolledDamage 1", { roll })
            if (dd.dmgAdj === 'double') roll.alter(2, 0);
            await roll.roll(rollOptions);
            if (game.dice3d) await game.dice3d.showForRoll(roll, game.user);
        } catch (err) {
            console.error(err);
            ui.notifications.error(`Dice roll evaluation failed: ${err.message}`);
            return null;
        }

        return roll;
    };

    // calculate damage and result damage resists
    const rolled = {
        rawformulas: [],
        formulas: [],
        results: [],
        totals: [],
        totalValues: 0,
    };

    let dmgDone = [];
    for (let dmg of dd.dmgFormulas) {
        const diceRoll = dmg.formula;
        const damageType = dmg.type;
        const roll = await _roll(diceRoll);

        rolled.formulas.push(roll.formula);
        rolled.rawformulas.push(dmg.rawformula);
        rolled.results.push(roll.result);
        rolled.totals.push(roll.total);
        rolled.totalValues += parseInt(roll.total);

        let rolledTotal = roll.total;
        if (dd.dmgAdj === 'half') {
            rolledTotal = Math.max(Math.round(rolledTotal / 2), 1);
        } else if (dd.dmgAdj.match(/^x(\d+)/i)) { // look for x2, x3, x4/etc
            let match = dd.dmgAdj.match(/^x(\d+)/i);
            if (match && match[1]) {
                const multiplier = parseInt(match[1]);
                rolledTotal *= multiplier;
            }
        }
        // damage multipliers from mods.*'
        //TODO add flavor for this
        if (dd.source.data.data.mods?.damage?.multiplier) {
            const multiplier = parseInt(dd.source.data.data.mods.damage.multiplier);
            rolledTotal *= multiplier;
        }

        dmgDone.push({
            dmg: rolledTotal,
            type: damageType,
            roll: roll, sendHealthAdjustChatCard
        });
    } // end for damageFormulas

    const returnData = {
        rolled: rolled,
        dmgDone: dmgDone,
    }

    dd.data.dmgDone = dmgDone;
    dd.data.rolled = rolled;
    // return returnData;
}

/**
 * Populate damage formulas
 * 
 * @param {*} targetToken 
 * @param {*} dd 
 * @returns 
 */
export async function getDamageFormulas(targetToken, dd) {

    const sourceActor = dd.source;
    const sourceItem = dd.item;
    const sourceAction = dd.action;
    const damageStyle = dd.dmgAdj;

    let damageFormulas, largeDamageFormulas;

    let damageFlavor = "";
    if (damageStyle !== 'normal') {
        damageFlavor = damageFlavor ? `${damageFlavor} <b>${damageStyle}</b>` : `<b>${damageStyle}</b>`;
    }

    if (sourceItem && sourceItem.type === 'weapon') {
        // add in magic bonus damage
        const weaponFormulaDamage = sourceItem.data.data.damage.normal;
        const weaponFormulaBonusDamage = sourceItem.data.data.damage.magicBonus;

        const largeWeaponFormulaDamage = sourceItem.data.data.damage.large;

        // addin bonus magic damage if the weapon is identified
        const formulaDamage = weaponFormulaDamage +
            ((weaponFormulaBonusDamage && sourceItem.data.data.attributes.identified) ? ` + ${weaponFormulaBonusDamage}` : "");

        const largeFormulaDamage = largeWeaponFormulaDamage +
            ((weaponFormulaBonusDamage && sourceItem.data.data.attributes.identified) ? ` + ${weaponFormulaBonusDamage}` : "");

        // console.log("dice.js rollDamage", { sourceActor, targetToken, targetActor, sourceItem, bDamage, weaponFormulaDamage, weaponFormulaBonusDamage, formulaDamage, largeFormulaDamage })

        let bonusFormula = [];
        let profDamage = 0;
        // get the modifiers for hit from proficiencies
        for (const profItem of sourceActor.data.data.proficiencies) {
            for (const weapon of Object.values(profItem.data.data.appliedto)) {
                if (weapon.id === sourceItem.id) {
                    const weaponDamageMod = await utilitiesManager.evaluateFormulaValue(profItem.data.data.damage, sourceActor.getRollData());
                    profDamage += weaponDamageMod;
                }
            }
        } // end profs check

        switch (sourceItem.data.data.attack.type) {
            case "melee":
                bonusFormula.push("@abilities.str.dmg");
                bonusFormula.push("@mods.damage.melee");
                bonusFormula.push("@mods.damage.value");
                break
            case "thrown":
                bonusFormula.push("@abilities.str.dmg");
                bonusFormula.push("@mods.damage.thrown");
                bonusFormula.push("@mods.damage.value");
                break
            case "ranged":
                bonusFormula.push("@mods.damage.range");
                bonusFormula.push("@mods.damage.value");
                break
            default:
                break
        }

        let targeted;
        if (targetToken) {
            const targetedFormulas = await getTargedEffectModifiers(sourceActor, targetToken.actor, sourceItem);
            targeted = targetedFormulas.filter(c => c.applyToField === 'damage').reduce((partialSum, a) => partialSum + a.modifier, 0) ?? 0;
            // debug.log("dice.js getDamageFormulas===========>", { targetedFormulas })
        }
        // debug.log("combat.js getDamageFormulas", dd.dmgSituational)
        dd.options.situational = await dialogManager.dialogGetSituational(-10000, 100000, 0, `Modifier`, `Attack`)
        if (isNaN(dd.situational.mod)) return null;

        const formulaTail =
            (profDamage ? `+${profDamage}` : '') +
            (dd.situational.mod != 0 ? `+ ${dd.situational.mod}` : '') +
            (bonusFormula.length ? ` + ` + bonusFormula.join('+') : '') +
            (targeted ? `+${targeted}` : '');

        const rawFormulaTail =
            (profDamage ? `+@proficiency` : '') +
            (dd.situational.mod != 0 ? `+ @situational` : '') +
            (bonusFormula.length ? ` + ` + bonusFormula.join('+') : '') +
            (targeted ? `+@targeted` : '');

        let formulaCalcs = formulaDamage + formulaTail;
        let largeFormulaCalcs = largeFormulaDamage + formulaTail;

        damageFormulas = [{
            formula: formulaCalcs,
            rawformula: `${formulaDamage}${rawFormulaTail}`,
            type: sourceItem.data.data.damage.type
        }];
        largeDamageFormulas = [{
            formula: largeFormulaCalcs,
            rawformula: `${largeFormulaDamage}${rawFormulaTail}`,
            type: sourceItem.data.data.damage.type
        }];

        const otherdmg = Object.values(sourceItem.data.data.damage.otherdmg);
        if (otherdmg.length) {
            otherdmg.forEach(partFormula => {
                damageFormulas.push({
                    formula: partFormula.formula,
                    rawformula: partFormula.formula,
                    type: partFormula.type
                });
                largeDamageFormulas.push({
                    formula: partFormula.formula,
                    rawformula: partFormula.formula,
                    type: partFormula.type
                });
            });
        }

    }
    else if (sourceAction && (sourceAction.type === 'damage' || sourceAction.type === 'heal')) {
        // debug.log("getDamageFormulas", { sourceAction })
        let formulaDamage = sourceAction.formula;
        let bonusFormula = [];
        if (sourceAction.type !== 'damage') {
            bonusFormula.push("@mods.heal.value");
        } else {
            switch (sourceAction.ability) {
                case "str":
                    bonusFormula.push("@abilities.str.dmg");
                    bonusFormula.push("@mods.damage.melee");
                    bonusFormula.push("@mods.damage.value");
                    break;
                case "dex":
                    bonusFormula.push("@mods.damage.range");
                    bonusFormula.push("@mods.damage.value");
                    break;

                case "none":
                    break;

                default:
                    break
            }
        }
        const otherdmg = Object.values(sourceAction.otherdmg);
        // Need to see if the bonusFormula exists and append if so
        let formulaCalcs;
        if (bonusFormula.length) {
            formulaCalcs = formulaDamage + " + " + bonusFormula.join(" + ")
        } else {
            formulaCalcs = formulaDamage;
        }
        damageFormulas = [{
            formula: formulaCalcs,
            rawformula: formulaCalcs,
            type: sourceAction.damagetype
        }];

        if (otherdmg.length) {
            otherdmg.forEach(partFormula => {
                damageFormulas.push({
                    formula: partFormula.formula,
                    rawformula: partFormula.formula,
                    type: partFormula.type
                });
            });
        }
    }

    const returnData = { damageFlavor: damageFlavor, damageFormulas: damageFormulas, largeDamageFormulas: largeDamageFormulas };
    // debug.log("getDamageFormulas", { damageFlavor: damageFlavor, damageFormulas: damageFormulas, largeDamageFormulas: largeDamageFormulas })
    return returnData;
}