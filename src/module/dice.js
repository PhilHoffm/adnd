import * as utilitiesManager from "./utilities.js";
import * as effectManager from "./effects.js";
import * as combatManager from "./combat/combat.js";
import * as debug from "./debug.js";

/**
 * 
 * @param {Object} sourceActor  Actor triggering the ability check
 * @param {Object} sourceItem   Item triggering the ability check (NA)
 * @param {Object} action   Source action for this check
 * @param {String} sFormula  Formula used for this check
 */
async function processAbilityCheck(sourceActor, sourceItem, action, sFormula) {
    const aTargets = game.user.targets;         // these are "targeted"
    const abilityType = action.abilityCheck.type;
    const bAbilityCheck = action.abilityCheck.type !== 'none';


    // console.log("dice.js processAbilityCheck", { sourceActor, sourceItem, action, sFormula });

    if (aTargets.size > 0 && bAbilityCheck) {
        aTargets.forEach(token => {
            const targetActor = token.actor;
            const nTarget = targetActor.data.data.abilities[abilityType].value;

            // console.log("dice.js processAbilityCheck", { token, targetActor, nTarget });

            let promise = new Promise(function (resolve, reject) {
                resolve(osricRoll(targetActor, targetActor.data,
                    game.i18n.localize('OSRIC.chat.check') + ` against ` + game.i18n.localize(`OSRIC.abilityTypes.${abilityType}`) + `, target ${nTarget}`,
                    sFormula, nTarget, false));
            });

            promise.then(
                roll => {
                    if (roll.bSuccess) {
                        //TODO add sound for success
                        switch (action.successAction) {

                            case "remove":
                                game.user.targets.delete(token);
                                game.user.updateTokenTargets([]);
                                break;
                        }

                    } else {
                        //TODO add sound for failure
                        // console.log("dice.js processAbilityCheck FAILED Ability CHECK!");
                    }
                }
            );
        });


    } else {
        // we really need a target to cast on...
        ui.notifications.error(`A target is required to force a ability check.`);
    }
}

/**
 * 
 * 
 * @param {*} event 
 * @param {Object} sourceActor  The actor triggering the ability check
 * @param {Object} sourceItem   The item triggering the ability check (NA)
 */
export async function rollCastAbility(sourceActor, sourceItem, sourceAction) {
    // console.log("dice.js", "rollCastAbility", "dataset", { sourceActor, sourceItem, sourceAction });
    let sFormula = "d20" + (sourceAction.abilityCheck.formula ? `+ ${sourceAction.abilityCheck.formula}` : '');

    processAbilityCheck(sourceActor, sourceItem, action, sFormula);
}


/**
 * 
 * This process save checks from spell/actions issued from chat cards.
 * 
 * @param {*} sourceActor 
 * @param {*} sourceItem 
 * @param {*} action 
 * @param {*} sFormula 
 */
async function processSave(sourceActor, sourceItem, action, sFormula) {
    let aTargets = game.user.targets;         // these are "targeted"
    const saveType = action.saveCheck.type;
    const bSaveCheck = saveType !== 'none';

    // console.log("dice.js processSave", { sourceActor, sourceItem, action, sFormula });

    if (aTargets.size > 0 && bSaveCheck) {
        for (let token of aTargets) {
            // console.log("dice.js processSave token", { token });
            deleteSaveCache(sourceActor, token);

            const targetActor = token.actor;
            const nTarget = targetActor.data.data.saves[saveType].value;

            /**
             * 
             * Special save modifiers, look for data.mods.saves.{type} with value \d+ (fire,cold,acid property optional)
             * 
             */
            let sEffectMods = "";
            const modes = game.osric.const.ACTIVE_EFFECT_MODES;
            for (const effect of targetActor.data.effects) {
                // console.log("dice.js processSave save effect mods ", effect)
                if (!effect.data.disabled) {
                    let nModifier = 0;
                    for (const change of effect.data.changes) {
                        // console.log("dice.js processSave save effect mods ", change)
                        if (change.mode == modes.CUSTOM && (change.key === `mods.saves.${saveType}` || change.key === `mods.saves.all`)) {
                            const [match, amount, remaining] = change.value.match(/^(\d+)( (.*))?/);
                            // console.log("dice.js processSave save effect mods ===>", { change, match, amount, remaining })
                            if (!remaining) { // this is a simple single value, no properties
                                nModifier += parseInt(amount);
                            } else if (amount && remaining) { // has amount and property(s)
                                if (action && action.properties.length) {
                                    const actionProperties = action.properties.split(",").map(function (entry) {
                                        return entry.trim().toLowerCase();
                                    });
                                    const effectProperties = remaining.split(",").map(function (entry) {
                                        return entry.trim().toLowerCase();
                                    });
                                    // console.log("dice.js processSave save effect mods ", { actionProperties, effectProperties })
                                    for (const actionProperty of actionProperties) {
                                        if (effectProperties.includes(actionProperty.toLowerCase())) {
                                            nModifier += parseInt(amount);
                                            break;
                                        }
                                    }
                                }
                            }
                        }
                    }
                    if (nModifier) {
                        sEffectMods += (sEffectMods.length ? '+' : '') + `${nModifier}`
                    }
                }
            }
            if (sEffectMods.length) sFormula += `+${sEffectMods}`;
            // ------- end effect save modifers 

            let promise = new Promise(function (resolve, reject) {
                resolve(osricRoll(targetActor, targetActor.data, `Save versus ` + game.i18n.localize(`OSRIC.saveTypes.${saveType}`), sFormula, nTarget, true));
            });

            promise.then(
                roll => {
                    if (roll.bSuccess) {
                        //TODO add sound for success
                        switch (action.successAction) {

                            case "halve":
                                // console.log("dice.js processSave SAVED", token);
                                setSaveCache(sourceActor, token);
                                break;

                            case "remove":
                                // console.log("dice.js processSave removing target:", { token });
                                game.user.targets.forEach((saved) => {
                                    if (saved.id === token.id) {
                                        saved.setTarget(false, { user: game.user, releaseOthers: false, groupSelection: true });
                                    }
                                });
                                break;
                        }

                    } else {
                        //TODO add sound for failure
                        // console.log("dice.js processSave FAILED SAVE!", token);
                    }
                });
        }// end for token


    } else {
        // we really need a target to cast on...
        ui.notifications.error(`A target is required to force a save check.`);
    }
}

/**
 * This is triggered when someone clicks the "SAVE" button in a chat card.
 * 
 * @param {*} event 
 * @param {*} sourceActor 
 * @param {*} sourceItem 
 */
export async function rollCastSave(sourceActor, sourceItem, sourceAction) {
    // console.log("dice.js", "rollCastSave", { sourceActor, sourceItem, sourceAction });
    let sFormula = `d20` + (sourceAction.saveCheck.formula ? `+ ${sourceAction.saveCheck.formula}` : ``);

    processSave(sourceActor, sourceItem, sourceAction, sFormula);
}


/**
 * 
 * This is run when the "cast" option in a chat card is pressed
 * 
 * @param {*} event 
 * @param {*} sourceActor 
 * @param {*} sourceItem 
 */
export async function rollCast(sourceActor, sourceItem, bCastSpell = false,
    slotIndex = undefined, slotType = undefined, slotLevel = undefined, sourceAction = undefined) {

    // console.log("dice.js rollCast", { sourceActor, sourceItem, bCastSpell, slotIndex, slotType, slotLevel, sourceAction });
    const bSaveCheck = sourceAction.saveCheck.type !== 'none';
    const bAbilityCheck = sourceAction.abilityCheck.type !== 'none';

    // console.log("dice.js", "rollCast", "dataset", { slotType });

    let sFormula = "d20";
    // const spellUsed = sourceActor.data.data.spellInfo.memorization[slotType][slotLevel][slotIndex].cast || false;
    if (bCastSpell && utilitiesManager.isMemslotUsed(sourceActor, slotType, slotLevel, slotIndex)) {
        console.log("dice.js rollCast spell slot used already!");
        ui.notifications.error(`${sourceItem.name} has no more uses left.`);
        if (!game.user.isGM) return;
    }
    else if (!bCastSpell && sourceAction && game.osric.config.chargedActions.includes(sourceAction.type) && sourceAction.resource.type != 'none') {
        if (!await utilitiesManager.useActionCharge(sourceActor, sourceAction)) {
            const resourceUsed = game.i18n.localize(game.osric.config.consumed[sourceAction.resource.type] ?? 'uses');
            console.log(`dice.js rollAttack ${sourceAction.name} has no more ${resourceUsed} left.`);
            ui.notifications.error(`${sourceAction.name} has no more ${resourceUsed} left.`);
            if (!game.user.isGM) return;
        }
    }

    if (bSaveCheck) {
        processSave(sourceActor, sourceItem, sourceAction, `${sFormula} + ${sourceAction.saveCheck.formula}`);
    }
    if (bAbilityCheck) {
        processAbilityCheck(sourceActor, sourceItem, sourceAction, `${sFormula} + ${sourceAction.abilityCheck.formula}`);
    }

    //TODO processCheck here?

    if (bCastSpell) {
        utilitiesManager.memslotSetUse(sourceActor, slotType, slotLevel, slotIndex, true);
    }

    // no save or ability, at least throw up a "this was cast"
    if (!bSaveCheck && !bAbilityCheck) {
        ChatMessage.create({
            speaker: { actor: sourceActor, },
            //speaker: { actor: {}, alias: 'Turn Marker' },
            content:
                `<div class="flexrow" style="text-align: center;">
                  <div><h3>Cast <b>${sourceAction.name}</b></h3></div>
                 </div>`

        });
    }

    //TODO add sound triggered using spell sound if configured
}

/**
 * 
 * Roll damage
 * 
 * @param {*} sourceActor 
 * @param {*} sourceItem 
 * @param {*} sourceAction 
 * @param {*} bCastSpell 
 * @param {*} bDamage 
 * @param {*} target 
 * @returns 
 */
export async function rollDamage(sourceActor, sourceItem, sourceAction, bCastSpell = false, bDamage = true, targetToken = undefined) {
    let bByWeapon = false;
    // console.log("dice.js rollDamage", { sourceActor, sourceItem, sourceAction, bDamage, target });

    const aTargets = targetToken ? { targetToken } : game.user.targets;         // these are "targeted"
    //const aTargets =canvas.tokens.controlled; // these are "selected"

    let damageFlavor, damageFormulas, largeDamageFormulas;
    if (sourceItem && sourceItem.type === 'weapon') {
        bByWeapon = true;
        const bHasTarget = (targetToken !== undefined);
        const targetActor = bHasTarget ? targetToken.actor : undefined;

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
        for (const profItem of sourceActor.data.proficiencies) {
            for (const weapon of Object.values(profItem.data.data.appliedto)) {
                if (weapon.id === sourceItem.id) {
                    const weaponDamageMod = await utilitiesManager.evaluateFormulaValue(profItem.data.data.damage);
                    profDamage += weaponDamageMod;
                }
            }
        } // end profs check

        switch (sourceItem.data.data.attack.type) {
            case "melee":
                bonusFormula.push("@data.abilities.str.dmg");
                bonusFormula.push("@mods.damage.melee");
                bonusFormula.push("@mods.damage.value");
                break
            case "thrown":
                bonusFormula.push("@data.abilities.str.dmg");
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

        const formulaTail = (profDamage ? `+${profDamage}` : '') + (bonusFormula.length ? ` + ` + bonusFormula.join('+') : '');
        const rawFormulaTail = (profDamage ? `+@proficiency` : '') + (bonusFormula.length ? ` + ` + bonusFormula.join('+') : '');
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
        bDamage = (sourceAction.type === 'damage');
        let formulaDamage = sourceAction.formula;
        let bonusFormula = [];
        if (!bDamage) {
            bonusFormula.push("@mods.heal.value");
        } else {
            switch (sourceAction.ability) {
                case "str":
                    bonusFormula.push("@data.abilities.str.dmg");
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
        damageFlavor = "";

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

    if (aTargets.size > 0 && bByWeapon) {
        for (let target of aTargets) {
            const bLargeDMG = !game.osric.config.notLargeCreature.includes(target.actor.data.data.attributes.size);
            if (sourceItem && bDamage) damageFlavor = bLargeDMG ? "[LARGE]" : "";
            if (bDamage && sourceItem && bLargeDMG) {
                adjustHPRoll(sourceActor, sourceItem, sourceAction, damageFlavor, targetToken, largeDamageFormulas, bDamage);
            } else {
                adjustHPRoll(sourceActor, sourceItem, sourceAction, damageFlavor, targetToken, damageFormulas, bDamage);
            }
        }
    } else {
        // Cast spell or no targets.
        return adjustHPRoll(sourceActor, sourceItem, sourceAction, damageFlavor, null, damageFormulas, bDamage);
    }

}

/**
 * Attack roll
 * 
 * @param {*} sourceActor 
 * @param {*} sourceItem 
 */
export async function rollAttack(sourceActor, sourceItem = undefined, sourceAction = undefined, acLocation = 'normal') {

    // console.log("dice.js rollAttack", { sourceActor, sourceItem, sourceAction });

    const aTargets = game.user.targets || undefined; // these are "targeted"
    // console.log("dice.js rollAttack", { sourceActor, sourceItem, sourceAction, aTargets });
    //const aTargets =canvas.tokens.controlled;      // these are "selected"
    // let sFormula = dataset.roll || "d20";
    // let data = sourceActor.data.data;

    const label = sourceItem ? `${sourceItem.name} attack` : `(Action) ${sourceAction.name}`;
    // if this is a weapon with ammo, use it
    if (sourceItem && game.osric.config.ammoAttacks.includes(sourceItem.data.data.attack.type)) {
        if (!await utilitiesManager.useWeaponAmmo(sourceActor, sourceItem)) {
            const resourceUsed = game.i18n.localize(game.osric.config.consumed['item']);
            console.log(`dice.js rollAttack ${sourceItem.name} has no more ${resourceUsed} left.`);
            ui.notifications.error(`${sourceItem.name} has no more ${resourceUsed} left.`);
            if (!game.user.isGM) return;
        }
    }
    // if this is an action with a "charged" use track it
    else if (sourceAction && game.osric.config.chargedActions.includes(sourceAction.type) && sourceAction.resource.type != 'none') {
        if (!await utilitiesManager.useActionCharge(sourceActor, sourceAction)) {
            const resourceUsed = game.i18n.localize(game.osric.config.consumed[sourceAction.resource.type] ?? 'uses');
            console.log(`dice.js rollAttack ${sourceAction.name} has no more ${resourceUsed} left.`);
            ui.notifications.error(`${sourceAction.name} has no more ${resourceUsed} left.`);
            if (!game.user.isGM) return;
        }
    }

    if (aTargets.size > 0) {
        for (let target of aTargets) {

            let roll = await osricAttackRoll(sourceActor, target, sourceItem, label, sourceActor, acLocation);

            const autoDamage = game.settings.get("osric", "autoDamage");
            const autoCheck = game.settings.get("osric", "autoCheck");
            if (roll.bSuccess && sourceItem && autoDamage) {
                rollDamage(sourceActor, sourceItem, sourceAction, false, true)
            } else if (roll.bSuccess && autoDamage && (sourceAction.type === 'damage' || sourceAction.type === 'heal')) {
                rollDamage(sourceActor, sourceItem, sourceAction, false, (sourceAction.type === 'damage'), target)
            }
            else if (roll.bSuccess && sourceAction && autoCheck && sourceAction.saveCheck.type !== 'none') {
                processSave(sourceActor, sourceItem, sourceAction, `d20` + (sourceAction.saveCheck.formula ? `+ ${sourceAction.saveCheck.formula}` : ``));
            } else if (roll.bSuccess && sourceAction && autoCheck && sourceAction.abilityCheck.type !== 'none') {
                processAbilityCheck(sourceActor, sourceItem, sourceAction, `d20 + ${sourceAction.abilityCheck.formula}`);
            }
            //TODO add processCheck entry here
        }
    } else {
        return osricAttackRoll(sourceActor, undefined, sourceItem, label, sourceAction, acLocation);
    }
}

/**
 * 
 * @param {Actor} source  Actor attacking
 * @param {Object} data   Abilities/modifiers data path
 * @param {String} sLabel     String displaced when attack made
 * @param {String} sFormula   "d20"
 * @param {Object} tokenTarget  Token Object
 */
//async function osricAttackRoll(source = null, data = null, sLabel = "Attacking ", sFormula = "d20", tokenTarget = undefined) {
async function osricAttackRoll(sourceActor = undefined, targetToken = undefined, weaponItem = undefined, sLabel = "Attacking ", sourceAction = undefined, acLocation = 'normal') {

    let sFormula = "d20";

    // console.log("dice.js osricAttackRoll", { sourceActor, targetToken, weaponItem, sLabel });
    // console.log("dice.js","osricAttackRoll","data",data);
    // console.log("dice.js","osricAttackRoll","tokenTarget",tokenTarget);

    const nTHACO = sourceActor.data.data.attributes.thaco.value;
    let bHasTarget = false;
    let nTargetAC = 10;
    let sNameTarget = "Unknown";
    if (targetToken !== undefined) {
        bHasTarget = true;
        // nTargetAC = targetToken.actor.data.data.attributes.ac.value;
        //TODO implement .shieldless/.nodex/.rear ac application
        nTargetAC = targetToken.actor.data.armorClass[acLocation];
        sNameTarget = targetToken.data.name || targetToken.actor.name;
    }

    let bonusFormula = [];
    let profHit = 0;
    if (weaponItem) {
        // add in modifier to hit from identified magic items
        if (weaponItem.data.data.attributes.identified && weaponItem.data.data.attack.magicBonus) {
            bonusFormula.push(`${weaponItem.data.data.attack.magicBonus}`);
        }

        // get the modifiers for hit from proficiencies
        for (const profItem of sourceActor.data.proficiencies) {
            for (const weapon of Object.values(profItem.data.data.appliedto)) {
                if (weapon.id === weaponItem.id) {
                    const weaponHitMod = await utilitiesManager.evaluateFormulaValue(profItem.data.data.hit);
                    profHit += weaponHitMod;
                }
            }
        } // end profs check

        switch (weaponItem.data.data.attack.type) {
            case "melee":
                bonusFormula.push("@data.abilities.str.hit");
                bonusFormula.push("@mods.attack.melee");
                bonusFormula.push("@mods.attack.value");
                break
            case "thrown":
                bonusFormula.push("@data.abilities.str.hit");
                bonusFormula.push("@data.abilities.dex.missile");
                bonusFormula.push("@mods.attack.thrown");
                bonusFormula.push("@mods.attack.value");
                break
            case "ranged":
                bonusFormula.push("@data.abilities.dex.missile");
                bonusFormula.push("@mods.attack.range");
                bonusFormula.push("@mods.attack.value");
                break
            default:
                break
        }
    } else if (sourceAction) {
        if (sourceAction.formula) bonusFormula.push(sourceAction.formula);
        switch (sourceAction.type) {
            case "melee":
                if (sourceAction.ability === 'str') {
                    bonusFormula.push("@data.abilities.str.hit");
                }
                bonusFormula.push("@mods.attack.melee");
                bonusFormula.push("@mods.attack.value");
                break;
            case "thrown":
                if (sourceAction.ability === 'str') {
                    bonusFormula.push("@data.abilities.str.hit");
                }
                if (sourceAction.ability === 'dex') {
                    bonusFormula.push("@data.abilities.dex.missile");
                }
                bonusFormula.push("@mods.attack.thrown");
                bonusFormula.push("@mods.attack.value");
                break;
            case "ranged":
                if (sourceAction.ability === 'dex') {
                    bonusFormula.push("@data.abilities.dex.missile");
                }
                bonusFormula.push("@mods.attack.range");
                bonusFormula.push("@mods.attack.value");
                break;

            default:
                break;
        }

    }

    // console.log("dice.js", "osricAttackRoll", "bonusFormula", bonusFormula);

    const _roll = async () => {
        // const lastFormula = sFormula + " + " + bonusFormula.join(" + ");
        // console.log("dice.js osricAttackRoll formulas", { sFormula, bonusFormula });
        const lastFormula = sFormula + (profHit ? `+ ${profHit}` : '') + (bonusFormula.length ? ('+' + bonusFormula.join("+")) : '');
        let roll;
        try {
            roll = await new Roll(lastFormula, sourceActor.data).roll({ async: true });
            if (game.dice3d) {
                await game.dice3d.showForRoll(roll, game.user);
            }
        } catch (err) {
            console.error(err);
            ui.notifications.error(`Dice roll evaluation failed: ${err.message}`);
            return null;
        }
        roll.rawformula = sFormula + (profHit ? `+ @proficiency` : '') + (bonusFormula.length ? ('+' + bonusFormula.join("+")) : '');
        return roll;
    };

    let roll = await _roll();

    // Create a Chat Message
    if (roll) {
        const nACHit = (nTHACO - roll.total);
        const naturalRoll = roll.dice[0].total;
        // console.log("dice.js attack roll natural roll = ", naturalRoll);
        const bFumbled = naturalRoll == 1;
        const bCriticaled = naturalRoll == 20;
        let bSuccess = nACHit <= nTargetAC;

        const itemName = sLabel;
        if (bHasTarget) {
            sLabel += " against " + sNameTarget;
            if (bSuccess) {

                //TODO add in checks for displacement here.

                // Mirror image/Stoneskin tests
                let effectsBundle = duplicate(targetToken.actor.data.effects);
                // console.log("dice.js attack mirror image effectsBundle", effectsBundle);
                let depletedEffect = [];
                effectsBundle.forEach((effect, efindex) => {
                    if (!effect.disabled && bSuccess) { // we check success incase we mirrored this already in the loop
                        effect.changes.forEach(change => {
                            if (change.key === 'MIRRORIMAGE' && bSuccess) {
                                const mirrorCount = parseInt(change.value);
                                if (mirrorCount > 0) {
                                    // check to see if hit mirror or target
                                    const checkRoll = Math.floor(Math.random() * (mirrorCount + 1)) + 1;
                                    // console.log("dice.js attack mirror image checkRoll!", checkRoll);
                                    if (checkRoll == 1) {
                                        //PC HIT
                                    } else {
                                        //MIRROR HIT
                                        // console.log("dice.js attack mirror image hit", mirrorCount);
                                        // remove a mirror
                                        change.value -= 1;
                                        bSuccess = false;
                                        sLabel += ' STRUCK MIRROR ';
                                        if (change.value <= 0) depletedEffect.push(effect._id);
                                    }
                                }
                            } else if (change.key === 'STONESKIN' && bSuccess) {
                                const stoneCount = parseInt(change.value);
                                if (stoneCount > 0) {
                                    //STONESKIN HIT
                                    // console.log("dice.js attack STONESKIN hit", stoneCount);
                                    // remove a mirror
                                    change.value -= 1;
                                    bSuccess = false;
                                    sLabel += ' STRUCK STONESKIN ';
                                    if (change.value <= 0) depletedEffect.push(effect._id);
                                }
                            }
                        });
                    }
                }); // end mirror/stone check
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
                // }
            }

            // console.log("config", game.osric.config)
            // check auto-hit/miss for dice
            if (game.osric.config.settings.autohitfail && bFumbled) {
                bSuccess = false;
            } else if (game.osric.config.settings.autohitfail && bCriticaled) {
                bSuccess = true;
            }

            roll.bSuccess = bSuccess;
        } else {
            //sLabel += ", hit AC:" + nACHit;
        }

        // Create a Chat Message
        const sourceSpeaker = ChatMessage.getSpeaker({ actor: sourceActor });
        let cardData = {
            isGM: game.user.isGM,
            config: game.osric.config,
            speaker: sourceSpeaker,
            flavor: sLabel,
            succeded: bSuccess,
            targetnumber: nTargetAC,
            hitnumber: nACHit,
            rolledcheck: roll.total,
            difference: Math.abs((nTargetAC - nACHit)),
            fumble: bFumbled,
            critical: bCriticaled,
            tooltip: await roll.getTooltip(),
            "roll": roll,
            "source": sourceActor,
            "target": targetToken,
            "targetname": sNameTarget,
            "weapon": weaponItem ? weaponItem : sourceAction,
            "weaponname": itemName,
            "action": sourceAction
        };

        const content = await renderTemplate("systems/osric/templates/parts/chat/chatCard-attack.hbs", cardData);
        let chatData = {
            content: content,
            user: game.user.id,
            speaker: sourceSpeaker,
            roll: roll,
            type: game.osric.const.CHAT_MESSAGE_TYPES.ROLL,
        };
        ChatMessage.create(chatData);

        // roll.toMessage({ speaker: speaker, flavor: sLabel }, {});
    }
    return roll;
}

/**
 * 
 * @param {*} sourceActor  Actor source of the damage
 * @param {*} damageFlavor Text appended to damage details [LARGE] /etc...
 * @param {*} weaponTarget  Token that is targeted (if any) by a WEAPON
 * @param {*} sourceItem  Item that is the source of the damage (if any)
 * @param {*} damageFormulas Array of objects dmg.formular and dmg.type
 * @param {*} bDamage   Is the hp adjustment damage or healing
 */
async function adjustHPRoll(sourceActor, sourceItem = undefined, sourceAction = undefined, damageFlavor = "", targetToken = undefined, damageFormulas = {}, bDamage = true) {

    const sourceName = sourceAction ? sourceAction.name : sourceItem.name;
    // console.log("dice.js adjustHPRoll", { sourceActor, sourceItem, sourceAction, damageFlavor, sourceName, targetToken, damageFormulas, bDamage });

    const _roll = async (localFormula) => {
        let roll;
        try {
            roll = await new Roll(localFormula, sourceActor.data).roll({ async: true });
            // this generates chatCards, I just want dice rolls!
            // roll.toMessage({ speaker: speaker }, { create: true });
            // show roll with dice so nice DsN
            if (game.dice3d) {
                await game.dice3d.showForRoll(roll, game.user);
            }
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
    for (let dmg of damageFormulas) {
        const diceRoll = dmg.formula;
        const damageType = dmg.type;
        // if (!damageTypes.includes(damageType)) damageTypes.push(damageType);
        const roll = await _roll(diceRoll);
        // console.log("dice.js adjustHPRoll Roll value = ", roll);
        // console.log("dice.js adjustHPRoll Roll total before resists = ", roll.total);
        rolled.formulas.push(roll.formula);
        rolled.rawformulas.push(dmg.rawformula);
        rolled.results.push(roll.result);
        rolled.totals.push(roll.total);
        rolled.totalValues += parseInt(roll.total);
        dmgDone.push({
            dmg: roll.total,
            type: damageType,
            roll: roll,
        });
    } // end for damageFormulas


    // /**
    //  * 
    //  * Apply damage to target(s) and show chat card
    //  * 
    //  * @param {*} sourceActor 
    //  * @param {*} sourceItem 
    //  * @param {*} rolled 
    //  * @param {*} dmgDone 
    //  * @param {*} bDamage 
    //  */
    // async function _applyDamageAndChat(sourceActor, sourceItem, sourceName) {
    // } // end applyDamageAndChat

    let aTargets = game.user.targets;
    // if someone is using a weapon, flush and set to only that one target
    // since they roll damage for each target individually
    if (targetToken) aTargets = new Set().add(targetToken);

    if (!aTargets.size > 0) {
        let damageTypes = [];
        let damageTotalDone = 0;
        for (let entry of dmgDone) {
            damageTotalDone += entry.dmg;
            if (!damageTypes.includes(entry.type)) damageTypes.push(entry.type);
        }

        const rdmg = await combatManager.processDamageModifications(sourceActor, targetToken, sourceItem, sourceAction, bDamage, dmgDone);
        await combatManager.sendHealthAdjustChatCard(sourceActor, targetToken, bDamage, rolled, rdmg.total, rdmg.types, damageFlavor, sourceName);
    } else {
        for (let targetToken of aTargets) {

            const rdmg = await combatManager.processDamageModifications(sourceActor, targetToken, sourceItem, sourceAction, bDamage, dmgDone);
            await combatManager.sendHealthAdjustChatCard(sourceActor, targetToken, bDamage, rolled, rdmg.total, rdmg.types, damageFlavor), sourceName;
        } // end for targetToken
    }
}


/**
 * 
 * @param {*} event 
 */
export function rollAbility(event) {

    // console.log("dice.js rollAbility");

    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;

    //console.log("dice.js","rollSave","data",JSON.stringify(data));

    if (dataset.roll) {
        let source = this.actor;
        let sFormula = dataset.roll;
        const nTarget = dataset.target;

        let label = `Checking ${dataset.label}`;

        // if (nTarget) {
        //     label += " target " + nTarget;
        // }

        //TODO add @mods.check.*

        return osricRoll(source, source.data, label, sFormula, nTarget, false);
    }
    return null;
}

/**
 * 
 * @param {*} event 
 */
export function rollSave(event) {

    // console.log("dice.js rollSave", event);

    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;

    // console.log("dice.js rollSave", { element, dataset });

    if (dataset.saveType) {
        const saveType = dataset.saveType;
        let sourceActor = this.actor;
        const nTarget = dataset.target;

        const sFormula = `d20 + @mods.saves.all + @mods.saves.${saveType}`;
        let label = `Saving versus ${dataset.label}`;
        //TODO add @mods.save[saveType]?
        // console.log("dice.js rollSave", { sFormula });

        return osricRoll(sourceActor, sourceActor.data, label, sFormula, nTarget, true);
    }

    return null;
}

/**
 * General use roll for skills or saves. 
 * Give it a target and direction to check. 
 * Ascending means roll >= to target, not ascending means roll <= target.
 * 
 * @param {Object} source   Actor or Item
 * @param {Object} data     Data path of modifiers
 * @param {String} sLabel   Flavor label for roll
 * @param {String} sFormula  Dice formula
 * @param {Number} nTarget   Target of roll
 * @param {Boolean} bAscendingCheck  Target value is ascending/greater|equal?
 */
export async function osricRoll(source = null, data = null, sLabel = "Rolling ", sFormula = "d20", nTarget = 20, bAscendingCheck = true) {

    // console.log("dice.js osricRoll", { source, data, sLabel, sFormula, nTarget, bAscendingCheck });

    const _roll = async () => {
        // Execute the roll
        let roll;
        try {
            roll = await new Roll(sFormula, data).roll({ async: true });
            if (game.dice3d) {
                await game.dice3d.showForRoll(roll, game.user);
            }
        } catch (err) {
            console.error(err);
            ui.notifications.error(`Dice roll evaluation failed: ${err.message}`);
            return null;
        }
        return roll;
    };

    // Create the Roll instance
    const roll = await _roll();
    //await _d20RollDialog({template, title, parts, data, rollMode: messageOptions.rollMode, dialogOptions, roll: _roll});


    if (roll) {
        roll.rawformula = sFormula;
        let bSuccess = false;
        const naturalRoll = roll.dice[0].total;
        // if (game.osric.config.settings.useAutoHitFailDice)
        const bFumbled = naturalRoll == 1;
        const bCriticaled = naturalRoll == 20;
        if (bAscendingCheck) {
            bSuccess = roll.total >= nTarget;
        } else {
            bSuccess = roll.total <= nTarget;
        }

        // Create a Chat Message
        const sourceSpeaker = ChatMessage.getSpeaker({ actor: source });
        let cardData = {
            isGM: game.user.isGM,
            speaker: sourceSpeaker,
            flavor: sLabel,
            passedcheck: bSuccess,
            targetnumber: nTarget,
            rolledcheck: roll.total,
            difference: bAscendingCheck ? Math.abs((roll.total - nTarget)) : Math.abs((nTarget - roll.total)),
            fumble: bFumbled,
            critical: bCriticaled,
            tooltip: await roll.getTooltip(),
            "roll": roll,
            "source": source,
            "data": data
        };

        const content = await renderTemplate("systems/osric/templates/parts/chat/chatCard-check.hbs", cardData);
        let chatData = {
            content: content,
            user: game.user.id,
            speaker: sourceSpeaker,
            roll: roll,
            type: game.osric.const.CHAT_MESSAGE_TYPES.ROLL,
        };
        ChatMessage.create(chatData);

        roll.bSuccess = bSuccess;
        // await roll.toMessage({ speaker: speaker, flavor: sLabel }, {});
    }


    return roll;
}

/**
 * 
 * Roll a skill check for actor using skillItem (item)
 * 
 * @param {*} actor  The actor to perform the check
 * @param {*} skillItem  The skill item object
 * @returns 
 */
export async function rollSkillCheck(actor, skillItem) {
    // console.log("dice.js rollSkillCheck", { actor, skillItem });
    const ascending = (skillItem.data.data.features.type === 'ascending');
    const targetType = ascending ? "above" : "below";
    let formula = skillItem.data.data.features.formula;

    let target, checkName;

    // this is an ability check type.
    if (skillItem.data.data.features.ability !== 'none') {
        target = actor.data.data.abilities[skillItem.data.data.features.ability].target;
        checkName = game.i18n.localize(`OSRIC.abilityTypes.${skillItem.data.data.features.ability}`);
    } else {
        // this is a skill check, general type
        checkName = skillItem.name;
        target = skillItem.data.data.features.target;
    }
    target = await utilitiesManager.evaluateFormulaValue(target, actor.data);
    target = parseInt(target);

    /// apply modifiers, set label, run roll
    let mod = 0;
    // array of all the "direct" modifiers to this skill. These are manually set on the skill for customization
    ['class', 'background', 'ability', 'armor', 'item', 'race', 'other'].forEach(modType => {

        // console.log("dice.js rollSkillCheck", { modType });
        // console.log("dice.js rollSkillCheck skillItem.data.data.features.modifiers[modType]", skillItem.data.data.features.modifiers[modType]);

        mod += parseInt(skillItem.data.data.features.modifiers[modType]);
    });
    // not sure what use the formula will be in future but here it is.

    let modRollResult = 0;
    if (skillItem.data.data.features.modifiers.formula) {
        const roll = await new Roll(String(skillItem.data.data.features.modifiers.formula), actor.data).roll({ async: true });
        modRollResult = roll.total;
    }
    const modForumula = skillItem.data.data.features.modifiers.formula ? modRollResult : 0;
    // total up all the mods into target. On decending checks we add the "direct" mods to the "target" (the higher the easier to success)
    if (ascending) {
        target -= mod;
    } else {
        target += mod;
    }
    // console.log("dice.js", "rollSkillCheck", { target, mod, ascending, modForumula, targetType });
    if (modForumula) formula = `${formula}+${modForumula}`;

    const label = `Checking ${checkName}, target at or ${targetType} ${target}`;
    return osricRoll(actor, actor.data, label, formula, target, ascending);
}

/**
 * 
 * This takes a dice string like 2-5 and figures out a way 
 * to make it a dice roll (2d3-1, 1d4+1/etc)
 * 
 * Old NPC entries have this ;(
 * 
 * @param {String} diceString 
 * @returns 
 */
export function diceFixer(diceString) {
    let fixedRoll = "";
    const rollValues = diceString.match(/^(\d+)[\-](\d+)$/);
    let nCount = rollValues[1];
    let nSize = rollValues[2];
    if (nCount === 1) {
        fixedRoll = `${nCount}d${nSize}`
    } else {
        const nSizeAdjusted = Math.floor(nSize / nCount);
        const nRemainder = nSize % nCount; // nSize - (nSizeAdjusted * nCount);

        if (nCount > nSizeAdjusted) {
            fixedRoll = `${nSizeAdjusted}d${nCount}`;
        } else {
            fixedRoll = `${nCount}d${nSizeAdjusted}`;
        }

        if (nRemainder > 0) {
            fixedRoll += `+${nRemainder}`
        } else if (nRemainder < 0) {
            fixedRoll += `${nRemainder}`
        }
    }

    return fixedRoll;
}

/**
 * 
 *  Clear save Cache
 * 
 * @param {Actor} sourceActor 
 * @param {Token} targetToken 
 */
async function deleteSaveCache(sourceActor, targetToken) {
    await utilitiesManager.runAsGM({
        operation: "unsetFlag",
        user: game.user.id,
        targetTokenId: targetToken.id,
        targetActorId: targetToken.actor.id,
        sourceActorId: sourceActor.id,
        flag: {
            tag: 'saveCache',
        }
    });
}

/**
 * 
 * Set the saveCache for follow up spell damage reductions
 * 
 * @param {Actor} sourceActor 
 * @param {Token} targetToken 
 */
async function setSaveCache(sourceActor, targetToken) {
    await utilitiesManager.runAsGM({
        operation: "setFlag",
        user: game.user.id,
        targetTokenId: targetToken.id,
        targetActorId: targetToken.actor.id,
        sourceActorId: sourceActor.id,
        flag: {
            tag: 'saveCache',
            data: { save: 'halve', sourceId: sourceActor.id }
        }
    });
}