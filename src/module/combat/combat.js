import * as utilitiesManager from "../utilities.js";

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

    /**
 * @override to force rolling initiative each round in combat.*
 * 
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
        let advanceTime = Math.max(this.turns.length - (this.data.turn || 0), 0) * CONFIG.time.turnTime;
        advanceTime += CONFIG.time.roundTime;

        const rollInitEachRound = game.settings.get("osric", "rollInitEachRound");
        if (rollInitEachRound) {
            // allows all to roll initiative
            await this.resetAll();
            // get npcs and roll their initiative
            const npcs = this.turns.filter(t => (!t.actor || !t.players.length));
            console.log("combat.js nextRound npcs", npcs);
            await this.rollInitiative(npcs.map(t => t.id), { messageOptions: { rollMode: 'selfroll' } });
        }
        return this.update({ round: this.round + 1, turn }, { advanceTime });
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
export function processStartRound(tokenDocument) {
    // console.log("processStartRound tokenDocument", tokenDocument);

    // flush saveCache
    tokenDocument.unsetFlag("osric", "saveCache");
    // process Regeneration
    processRegen(tokenDocument.token);

    // process ongoing damage

}

/**
 * 
 * Adjust health for regeneration on new round
 * 
 * @param {*} token 
 */
function processRegen(token) {
    // console.log("processRegen token", token);
    if (token) {
        const regenValue = token.actor.data.data?.mods?.heal?.regen ?? 0;
        // console.log("processRegen regenValue", regenValue);
        if (regenValue) {
            utilitiesManager.adjustActorHealth(token.actor, regenValue);
        }
    }
}

/**
 * 
 * Run "new round" processes.
 * 
 * @param {*} combat 
 */
export function newRound(combat) {
    console.log("combat.js newRound", { combat });
    const modes = game.osric.const.ACTIVE_EFFECT_MODES;
    combat.combatants.forEach(entry => {
        // clear saveCache
        processStartRound(entry);
    });

    //TODO damage overtime here?
    if (combat && combat.combatant && combat.started) {
        console.log("combat.js newRound", combat.combatant);
        // combat.combatant.id;
        for (const effect of combat.combatant.actor.data.effects) {
            if (!effect.data.disabled) {
                for (const change of effect.data.changes) {
                    if (change.mode == modes.CUSTOM && change.key === `mods.dmg.ongoing`) {
                        //TODO have formula space damage type
                        const dmgFormula = change.value.trim();
                        console.log("combat.js newRound", { dmgFormula });
                        const roll = new Roll(dmgFormula, combat.combatant.actor.data).roll({ async: true })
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
                                    type: '',
                                    roll: roll,
                                });
                                //TODO apply resists to damage.
                                const targetToken = await canvas.tokens.get(combat.combatant.token.id);

                                const rdmg = await processDamageModifications(targetToken.actor, targetToken, undefined, undefined, true, dmgDone);
                                //TODO add chat Card for this
                                console.log("combat.js newRound", { targetToken, rolled, roll, dmgDone, rdmg });
                                const card = await sendHealthAdjustChatCard(targetToken.actor, targetToken, rdmg.total, true, rdmg.types, rolled);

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
 * @returns 
 */
export async function processDamageModifications(sourceActor, targetToken, sourceItem, sourceAction, bDamage, dmgDone) {

    console.log("combat.js processDamageModifications ", { sourceActor, targetToken, sourceItem, sourceAction, bDamage, dmgDone });

    let targetActor = targetToken.actor;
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
        console.log("combat.js processDamageModifications _resistHelper", { targetActor, rollTotal, resistanceType, dmgType });
        let newTotal = rollTotal;
        findOneMatch:
        for (const effect of targetActor.data.effects) {
            if (!effect.data.disabled) {
                console.log("combat.js processDamageModifications _resistHelper", { effect });
                for (const change of effect.data.changes) {
                    console.log("combat.js processDamageModifications _resistHelper", { change });
                    if (change.key === `data.mods.${resistanceType}`) {
                        const resists = change.value.split(",").map(function (entry) {
                            return entry.trim().toLowerCase();
                        });
                        console.log("combat.js processDamageModifications _resistHelper", { change });
                        if (resists.includes(dmgType.toLowerCase())) {
                            switch (resistanceType) {
                                case 'immune':
                                    newTotal = 0;
                                    console.log("combat.js processDamageModifications _resistHelper immune");
                                    break;

                                case 'vuln':
                                    newTotal = (Math.round(rollTotal * 2));
                                    console.log("combat.js processDamageModifications _resistHelper vuln");
                                    break;

                                default:
                                    newTotal = (Math.round(rollTotal * 0.5));
                                    console.log("combat.js processDamageModifications _resistHelper resist/all others");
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


    // loop through each damage formula rolled
    for (let entry of dmgDone) {
        let rollTotal = entry.dmg;
        console.log("combat.js processDamageModifications ", { entry, rollTotal });
        const damageType = entry.type;
        if (!damageTypes.includes(damageType)) damageTypes.push(damageType);
        const saveCache = await targetToken.document.getFlag("osric", "saveCache");
        const halfDamageFromSave = saveCache ? (saveCache.save === 'halve' && saveCache.sourceId === String(sourceActor.id)) : false;

        console.log("combat.js processDamageModifications ", { saveCache, halfDamageFromSave });

        // if this is damage, calculate resists
        if (bDamage) {
            // did they previously save and now damage is being sent
            // half damage if so.
            if (halfDamageFromSave) rollTotal = Math.round(rollTotal * 0.5);

            // check weapon for magic to hit potency and metal type that works
            if ((sourceItem && sourceItem.type === 'weapon')) {
                console.log("combat.js processDamageModifications ", { sourceItem });
                // console.log("dice.js metals section sourceItem", sourceItem)
                // console.log("dice.js metals section sourceAction", sourceAction)
                let specialMetal = false; // Need to know if we found special metal in item
                const targetMagicPotency = targetActor ? (targetActor.data.data.resistances ? targetActor.data.data.resistances.weapon.magicpotency : 0) : 0;
                const itemPotency = sourceItem && sourceItem.type === 'weapon' ? sourceItem.data.data.attack.magicPotency : 0;
                // we also include the action entry from the weapon, incase special settings are used for this attack
                const actionPotency = sourceAction ? sourceAction.magicpotency : 0;
                const actionProperties = sourceAction ? Object.values(sourceAction.properties) : [];
                const itemProperties = sourceItem ? Object.values(sourceItem.data.data.attributes.properties) : [];
                const magicPotency = actionPotency >= itemPotency ? actionPotency : itemPotency;
                // const magicPotency = itemPotency;
                const propertiesList = itemProperties.concat(actionProperties).map(entry => { return entry.trim().toLowerCase() });
                // const propertiesList = itemProperties.map(entry => { return entry.trim().toLowerCase() });

                const metals = sourceActor.type === 'npc' ? Object.values(targetActor.data.data.resistances?.weapon?.metals) : undefined;
                // console.log("dice.js metals section magicPotency", magicPotency)
                // console.log("dice.js metals section targetMagicPotency", targetMagicPotency)
                // console.log("dice.js metals section metals", metals)
                // console.log("dice.js metals section properties", propertiesList);

                if (metals && metals.length && propertiesList && propertiesList.length) {
                    // && Object.values(sourceItem.data.data.attributes.properties).length) {
                    // console.log("dice.js metals section itemProperties", itemProperties)
                    // targetActor.data.data.resistances.weapon.metals.forEach((metal) => {
                    for (const metal of metals) {
                        // console.log("dice.js metals section metal", metal)
                        if (propertiesList.includes(metal.type.toLowerCase().trim())) {
                            // console.log("dice.js metals section metal.protection", metal.protection)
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
                // if no special metals, check maticpotency last
                if (!specialMetal && (magicPotency < targetMagicPotency)) { // check this last
                    rollTotal = 0;
                }
                // console.log("dice.js metals section rollTotal", rollTotal, specialMetal)
            } // end of weapon magic/metal resists

            // TODO add flavor for resists and absorb

            //TODO resist static amount of damage type like resist.fire 2 and resist 2 fire damage
            // const resistStatic = targetActor.data.resists.filter(function (eff) { return eff.hasAmount });

            // calculate the total "perdiceValue"
            let resistPerdiceValue;
            if (targetActor.data?.mods?.resists?.perdice?.[damageType]) {
                resistPerdiceValue = targetActor.data?.mods?.resists?.perdice?.[damageType]
            } else if (targetActor.data?.mods?.resists?.perdice?.all) {
                resistPerdiceValue = targetActor.data.mods.resists.perdice.all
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
                // console.log("dice.js applyDamageAndChat perdice rollTotal", rollTotal);
            }

            // resists by amount 50%/100%/-100%/whatever entered reduced damage
            let resist;
            try {
                resist = targetActor.data.mods.resists[damageType];
            } catch { }
            // console.log("dice.js adjustHapplyDamageAndChatPRoll resist", { resist, damageType });
            if (resist && Number.isNumeric(resist)) {
                const amount = parseInt(resist);
                if (amount && amount != 0) {
                    const resistAmount = (amount * 0.01); // get percent multiplier
                    rollTotal -= Math.round(rollTotal * resistAmount); // get Adjusted damage amount.
                    // console.log("dice.js applyDamageAndChat resist", { amount, resistAmount, rollTotal });
                }
            }

            //// data.mods.{resist|immune|vuln} value = type like fire,cold,slashing
            console.log("combat.js processDamageModifications 1", { rollTotal });
            rollTotal = _resistHelper(targetToken.actor, rollTotal, 'immune', damageType);
            console.log("combat.js processDamageModifications 2", { rollTotal });
            rollTotal = _resistHelper(targetToken.actor, rollTotal, 'resist', damageType);
            console.log("combat.js processDamageModifications 3", { rollTotal });
            rollTotal = _resistHelper(targetToken.actor, rollTotal, 'vuln', damageType);
            console.log("combat.js processDamageModifications 4", { rollTotal });
            ////

            // Abbsorb damage
            // let absorbEffects = effectManager.getEffectsByChangesKey('ABSORB', targetToken.actor.data.effects);
            let effectsBundle = duplicate(targetToken.actor.data.effects);
            let absorbed = 0;
            // console.log("dice.js applyDamageAndChat absorb absorbEffects", { effectsBundle });
            let depletedEffect = []
            effectsBundle.forEach((effect, efindex) => {
                // console.log("dice.js absorb absorbEffects effect", { effect });
                if (!effect.disabled) {
                    effect.changes.forEach((change, index) => {
                        // console.log("dice.js absorb absorbEffects change", { change });
                        if (rollTotal > 0 && change.key === 'ABSORB') {
                            const rollTotalOrig = rollTotal;
                            let [match, amount, dmgtype] = change.value.match(/^(\d+) (\w+)$/);
                            // console.log("dice.js absorb absorbEffects amount", { amount, dmgtype });
                            if (amount && dmgtype) {
                                amount = parseInt(amount);
                                if (dmgtype === damageType || dmgtype === 'none' || dmgtype === 'all') {
                                    let amountleft = amount;
                                    const absorbDiff = rollTotal - amount;
                                    // console.log("dice.js absorb absorbEffects", { absorbDiff, amount, dmgtype });
                                    if (absorbDiff < 0) { // absorbed it all, save the rest
                                        amountleft = Math.abs(absorbDiff);
                                        // console.log("dice.js applyDamageAndChat absorbed", rollTotal);
                                        absorbed += rollTotal;
                                        rollTotal = 0;
                                    } else {
                                        rollTotal = absorbDiff;
                                        amountleft = 0;
                                        // console.log("dice.js absorb effect", effect);
                                        depletedEffect.push(effect._id);
                                        // console.log("dice.js applyDamageAndChat absorbed", amount);
                                        absorbed += amount;
                                    }
                                    change.value = `${amountleft} ${dmgtype}`;
                                    // console.log("dice.js absorb absorb", { change, rollTotal, amountleft });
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
            utilitiesManager.runAsGM({
                operation: 'tokenActorUpdate',
                user: game.user.id,
                targetActorId: targetToken.actor.id,
                targetTokenId: targetToken.id,
                sourceActorId: sourceActor.id,
                update: { 'effects': effectsBundle },
            });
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
            // console.log("dice.js applyDamageAndChat clearSaveCache", clearSaveCache);
            deleteSaveCache(sourceActor, targetToken);
            clearSaveCache = false;
        }
        console.log("dice.js  applyDamageAndChat Adjusted total = ", rollTotal);
        damageTotalDone += rollTotal;
        // console.log("dice.js applyDamageAndChat damageTotalDone", { damageTotalDone, absorbedTotal, rollTotal, clearSaveCache, halfDamageFromSave });
        if (!clearSaveCache) clearSaveCache = halfDamageFromSave;
    } // end for dmg

    // targetToken, damageTotalDone, bDamage, damageTypes

    return ({ total: damageTotalDone, types: damageTypes, absorbed: absorbedTotal })
}

/**
 * 
 * Make a chat card for incoming damage and send it.
 * 
 * @param {*} targetToken 
 * @param {*} damageTotalDone 
 * @param {*} bDamage 
 * @param {*} damageTypes 
 * @param {*} rolled 
 * @param {*} damageFlavor 
 */
export async function sendHealthAdjustChatCard(sourceActor, targetToken, damageTotalDone, bDamage, damageTypes, rolled, damageFlavor) {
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
            nTargetHPResult = Math.clamped((hpPath.value - nHPAdjustment),
                hpPath.min, hpPath.max);
        } else {
            nTargetHPResult = Math.clamped((hpPath.value + nHPAdjustment),
                hpPath.min, hpPath.max);
        }

        nHPDiff = Math.abs(nTargetHPOriginalValue - nTargetHPResult);

        // console.log("dice.js applyDamageAndChat nTargetHPOriginalValue", { nTargetHPOriginalValue, nTargetHPResult, nHPDiff });
        utilitiesManager.runAsGM({
            operation: 'adjustTargetHealth',
            user: game.user.id,
            targetTokenId: targetToken.id,
            targetActorId: targetToken.actor.id,
            targetHPresult: nTargetHPResult
        });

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

    let chatData = {
        user: game.user.id,
        speaker: ChatMessage.getSpeaker()
    };

    chatData.content = await renderTemplate("systems/osric/templates/parts/chat/chatCard-healthAdjust.hbs", cardData);

    //TODO check this for correctness later
    chatData.roll = true;
    ChatMessage.create(chatData);
} // end makeHealthAdjustChatCard

