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


    console.log("dice.js", "processAbilityCheck", { sourceActor, sourceItem, action, sFormula });

    if (aTargets.size > 0 && bAbilityCheck) {
        aTargets.forEach(token => {
            const targetActor = token.actor;
            const nTarget = targetActor.data.data.abilities[abilityType].value;

            console.log("dice.js", "processAbilityCheck", { token, targetActor, nTarget });

            let promise = new Promise(function (resolve, reject) {
                resolve(osricRoll(targetActor, targetActor.data.data,
                    game.i18n.localize('OSRIC.chat.check') + ` against ` + game.i18n.localize(`OSRIC.abilityTypes.${abilityType}`) + `, target ${nTarget}`,
                    sFormula, nTarget, false));
            });

            promise.then(
                roll => {
                    if (roll.bSuccess) {
                        console.log("dice.js", "processAbilityCheck", "Success!", { token });
                        console.log("dice.js", "processAbilityCheck", "Success!", action.successAction);

                        //TODO add sound for success
                        switch (action.successAction) {

                            //TODO remove this target from sourceActors target list
                            case "remove":
                                game.user.targets.delete(token);
                                game.user.updateTokenTargets([]);
                                break;
                        }

                    } else {
                        //TODO add sound for failure
                        console.log("dice.js", "processAbilityCheck", "FAILED Ability CHECK!");
                    }
                });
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
export async function rollCastAbility(event, sourceActor, sourceItem) {
    console.log("dice.js", "rollCastAbility");
    const element = event.currentTarget;
    const dataset = element.dataset;
    const actionId = dataset.actionId;
    const closest = event.currentTarget.closest(".card-buttons");
    const bCastSpell = !closest.classList.contains("chatCard-action");
    let action;
    if (bCastSpell) {
        action = action = sourceItem.data.data.actions[actionId];
    } else {
        action = sourceActor.data.data.actions[actionId];
    }
    console.log("dice.js", "rollCastAbility", "dataset", { event, actionId, action });
    let sFormula = "d20" + (action.abilityCheck.formula ? `+ ${action.abilityCheck.formula}` : '');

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
    const aTargets = game.user.targets;         // these are "targeted"
    const saveType = action.saveCheck.type;
    const bSaveCheck = saveType !== 'none';

    console.log("dice.js", "processSave", { sourceActor, sourceItem, action, sFormula });

    if (aTargets.size > 0 && bSaveCheck) {
        aTargets.forEach(token => {
            // clear any previous save flags.
            token.unsetFlag("osric", "saveCache");

            // const cache = token.getFlag("osric", "saveCache");
            // console.log("dice.js", "processSave", "cache", { cache });

            const targetActor = token.actor;
            const nTarget = targetActor.data.data.saves[saveType].value;

            let promise = new Promise(function (resolve, reject) {
                resolve(osricRoll(targetActor, targetActor.data.data,
                    `Save versus ` + game.i18n.localize(`OSRIC.saveTypes.${saveType}`) + `, target ${nTarget}`,
                    sFormula, nTarget, true));
            });

            promise.then(
                roll => {
                    if (roll.bSuccess) {
                        console.log("dice.js", "processSave", "SAVED1!", { token });
                        console.log("dice.js", "processSave", "SAVED2!", action.successAction);

                        //TODO add sound for success
                        switch (action.successAction) {

                            //TODO flag this target for half-damage from next attack?... or auto damage and 1/2?
                            case "halve":
                                token.setFlag("osric", "saveCache", { save: 'halve', source: sourceActor.id })
                                break;

                            //TODO remove this target from sourceActors target list
                            case "remove":
                                game.user.targets.delete(token);
                                game.user.updateTokenTargets([]);
                                break;
                        }

                    } else {
                        //TODO add sound for failure
                        console.log("dice.js", "processSave", "FAILED SAVE!");
                    }
                });
        });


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
export async function rollCastSave(event, sourceActor, sourceItem) {
    console.log("dice.js", "rollCast");
    const element = event.currentTarget;
    const dataset = element.dataset;
    const actionId = dataset.actionId;
    const closest = event.currentTarget.closest(".card-buttons");
    const bCastSpell = !closest.classList.contains("chatCard-action");
    let action;
    if (bCastSpell) {
        action = action = sourceItem.data.data.actions[actionId];
    } else {
        action = sourceActor.data.data.actions[actionId];
    }
    console.log("dice.js", "rollCastSave", "dataset", { event, actionId, action });
    let sFormula = `d20 + ${action.saveCheck.formula}`;

    processSave(sourceActor, sourceItem, action, sFormula);
}


/**
 * 
 * This is run when the "cast" option in a chat card is pressed
 * 
 * @param {*} event 
 * @param {*} sourceActor 
 * @param {*} sourceItem 
 */
export async function rollCast(event, sourceActor, sourceItem) {
    console.log("dice.js", "rollCast");
    const element = event.currentTarget;
    const dataset = element.dataset;

    const actionId = dataset.actionId;

    const closest = event.currentTarget.closest(".card-buttons");
    const bCastSpell = !closest.classList.contains("chatCard-action");


    let slotIndex, slotType, action;
    if (bCastSpell) {
        slotIndex = closest.dataset.index;
        slotType = closest.dataset.type;
        action = sourceItem.data.data.actions[actionId];
    } else {
        action = sourceActor.data.data.actions[actionId];
    }

    // console.log("dice.js", "rollCast", "dataset", { event, dataset, actionId, action, slotIndex, slotType });

    const bSaveCheck = action.saveCheck.type !== 'none';
    const bAbilityCheck = action.abilityCheck.type !== 'none';

    // console.log("dice.js", "rollCast", "dataset", { slotType });

    let sFormula = "d20";

    if (bCastSpell && sourceActor.isMemslotUsed(slotType, slotIndex)) {
        console.log("dice.js", "rollCast", "spell slot used already!");
        ui.notifications.error(`${sourceItem.name} has no more uses left.`);
        return;
    }

    if (bSaveCheck) {
        processSave(sourceActor, sourceItem, action, `${sFormula} + ${action.saveCheck.formula}`);
    }
    if (bAbilityCheck) {
        processAbilityCheck(sourceActor, sourceItem, action, `${sFormula} + ${action.abilityCheck.formula}`);
    }

    //TODO processCheck here?

    //TODO mark spell/slot/whatever used here?
    if (bCastSpell) {
        sourceActor.memslotToggleUse(slotType, slotIndex, true);
    }

    //TODO add sound triggered using spell sound if configured
}

/**
 * Roll damage
 * 
 * @param {Object} dataset 
 * @param {Actor} sourceActor 
 * @param {Item} sourceItem 
 */
export async function rollDamage(dataset, sourceActor, sourceItem) {

    console.log("dice.js", "rollDamage");

    const aTargets = game.user.targets;         // these are "targeted"
    //const aTargets =canvas.tokens.controlled; // these are "selected"
    const bLargeDMG = (dataset.damagesizetype === 'large');
    const bDamage = true; // TODO we'll need to check if the item heals at some point and flip this

    if (aTargets.size > 0) {
        aTargets.forEach(target => {
            adjustHPRoll(sourceActor, target, sourceItem, bDamage, bLargeDMG);
        });
    } else {
        return adjustHPRoll(sourceActor, undefined, sourceItem, bDamage, bLargeDMG);
    }
}

/**
 * Attack roll
 * 
 * @param {*} sourceActor 
 * @param {*} sourceItem 
 */
export async function rollAttack(sourceActor, sourceItem = undefined, sourceAction = undefined) {

    console.log("dice.js", "rollAttack", { sourceActor, sourceItem, sourceAction });

    const aTargets = game.user.targets || undefined; // these are "targeted"
    //const aTargets =canvas.tokens.controlled;      // these are "selected"
    // let sFormula = dataset.roll || "d20";
    // let data = sourceActor.data.data;

    const label = sourceItem ? `${sourceItem.name} attack` : `(Action) ${sourceAction.name}`;

    if (aTargets.size > 0) {
        aTargets.forEach(target => {
            // console.log("TARGET name:",target.data.name)
            // console.log("TARGET data:",target.data)
            // const targetActor = target.data.actorData;
            // nTarget = targetActor.attributes.ac.value;

            let promise = new Promise(function (resolve, reject) {
                resolve(osricAttackRoll(sourceActor, target, sourceItem, label, sourceActor));
            });

            promise.then(
                roll => {
                    //TODO add option to not auto-roll-damage?
                    if (roll.bSuccess && sourceItem) {
                        const sTargetSize = target.actor.data.data.attributes.size;
                        const bLargeDMG = (sTargetSize !== 'tiny' && sTargetSize !== 'small' && sTargetSize !== 'medium');
                        adjustHPRoll(sourceActor, target, sourceItem, true, bLargeDMG, sourceAction);
                    } else if (roll.bSuccess && sourceAction && sourceAction.saveCheck.type !== 'none') {
                        processSave(sourceActor, sourceItem, sourceAction, `d20 + ${sourceAction.saveCheck.formula}`);
                    } else if (roll.bSuccess && sourceAction && sourceAction.abilityCheck.type !== 'none') {
                        processAbilityCheck(sourceActor, sourceItem, sourceAction, `d20 + ${sourceAction.abilityCheck.formula}`);
                    }
                    //TODO add processCheck entry here
                });
        });
    } else {
        return osricAttackRoll(sourceActor, undefined, sourceItem, label, sourceAction);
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
async function osricAttackRoll(sourceActor = undefined, targetToken = undefined, weaponItem = undefined, sLabel = "Attacking ", sourceAction = undefined) {

    let sFormula = "d20";

    console.log("dice.js", "osricRoll", { sourceActor, targetToken, weaponItem, sLabel });
    // console.log("dice.js","osricRoll","data",data);
    // console.log("dice.js","osricRoll","tokenTarget",tokenTarget);

    const nTHACO = sourceActor.data.data.attributes.thaco.value;
    let bHasTarget = false;
    let nTargetAC = 10;
    let sNameTarget = "Unknown";
    if (targetToken !== undefined) {
        bHasTarget = true;
        nTargetAC = targetToken.actor.data.data.attributes.ac.value;
        sNameTarget = targetToken.data.name || targetToken.actor.name;
    }

    //let roll = new Roll(dataset.roll, this.actor.data.data);
    let speaker = ChatMessage.getSpeaker({ actor: sourceActor });

    let bonusFormula = [];
    if (weaponItem) {
        switch (weaponItem.data.data.attack.type) {
            case "melee":
                bonusFormula.push("@abilities.str.hit");
                bonusFormula.push("@mods.attack.melee");
                break
            case "thrown":
                bonusFormula.push("@abilities.str.hit");
                bonusFormula.push("@abilities.dex.missile");
                bonusFormula.push("@mods.attack.thrown");
                break
            case "ranged":
                bonusFormula.push("@abilities.dex.missile");
                bonusFormula.push("@mods.attack.range");
                break
            default:
                break
        }
    } else if (sourceAction) {
        bonusFormula.push(sourceAction.formula);
        switch (sourceAction.type) {
            case "melee":
                if (sourceAction.ability === 'str') {
                    bonusFormula.push("@abilities.str.hit");
                }
                bonusFormula.push("@mods.attack.melee");
                break;
            case "thrown":
                if (sourceAction.ability === 'str') {
                    bonusFormula.push("@abilities.str.hit");
                }
                if (sourceAction.ability === 'dex') {
                    bonusFormula.push("@abilities.dex.missile");
                }
                bonusFormula.push("@mods.attack.thrown");
                break;
            case "ranged":
                if (sourceAction.ability === 'dex') {
                    bonusFormula.push("@abilities.dex.missile");
                }
                bonusFormula.push("@mods.attack.range");
                break;

            default:
                break;
        }

    }

    // console.log("dice.js", "osricAttackRoll", "bonusFormula", bonusFormula);

    const _roll = () => {
        const lastFormula = sFormula + " + " + bonusFormula.join(" + ");
        // console.log("dice.js", "osricAttackRoll", "lastFormula", lastFormula)
        // Execute the roll
        let roll = new Roll(lastFormula, sourceActor.data.data);
        try {
            roll.roll();
        } catch (err) {
            console.error(err);
            ui.notifications.error(`Dice roll evaluation failed: ${err.message}`);
            return null;
        }
        return roll;
    };

    // Create the Roll instance
    let roll = await _roll();
    //await _d20RollDialog({template, title, parts, data, rollMode: messageOptions.rollMode, dialogOptions, roll: _roll});

    // Create a Chat Message
    if (roll) {
        const nACHit = (nTHACO - roll.total);
        const naturalRoll = roll.dice[0].total;
        const bFumbled = naturalRoll == 1;
        const bCriticaled = naturalRoll == 20;
        const bSuccess = nACHit <= nTargetAC;

        // console.log("ACHIT",nACHit);
        // console.log("nTHACO",nTHACO);
        // console.log("roll.total",roll.total);

        //TODO add in checks for mirror image/displacement/stoneskin here.

        if (bHasTarget) {
            sLabel += " against " + sNameTarget + " target AC:" + nTargetAC + " " + (bSuccess ? "HIT" : "MISSED");
            sLabel += " by " + Math.abs((nTargetAC - nACHit));
            roll.bSuccess = bSuccess;
        } else {
            sLabel += ", hit AC:" + nACHit;
        }

        roll.toMessage({ speaker: speaker, flavor: sLabel }, {});
    }
    return roll;
}

/**
 * 
 * @param {Object} sourceActor  Actor record
 * @param {Object} targetToken  Token Targeted
 * @param {Object} weaponItem   Weapon item
 * @param {Boolean} bDamage  Is this damage or heal?
 * @param {Boolean} bLargeDMG are we using large weapon damage?
 * @param {Boolean} bCritical Is this a critical?
 */
async function adjustHPRoll(sourceActor, targetToken = undefined, weaponItem, bDamage = true, bLargeDMG = false, bCritical = false,) {
    const bHasTarget = (targetToken !== undefined);
    const targetActor = bHasTarget ? targetToken.actor : undefined;
    let formulaDamage = weaponItem ? (bLargeDMG ? weaponItem.data.data.damage.large : weaponItem.data.data.damage.normal) : "";

    // console.log("dice.js", "adjustHPRoll", "sourceActor", sourceActor)
    // console.log("dice.js", "adjustHPRoll", "sourceActor.data.data", sourceActor.data.data)
    // console.log("dice.js", "adjustHPRoll", "targetActor", targetActor)
    // console.log("dice.js", "adjustHPRoll", "weaponITem", weaponItem)
    //console.log("formulaDamage",formulaDamage);

    // TODO get modifiers for str/dex for melee/missile/thrown weapons
    let bonusFormula = [];
    if (weaponItem) {
        switch (weaponItem.data.data.attack.type) {
            case "melee":
                bonusFormula.push("@abilities.str.dmg");
                bonusFormula.push("@mods.damage.melee");
                break
            case "thrown":
                bonusFormula.push("@abilities.str.dmg");
                bonusFormula.push("@mods.damage.thrown");
                break
            case "ranged":
                bonusFormula.push("@mods.damage.range");
                break
            default:
                break
        }
    }

    const otherdmg = Object.values(weaponItem.data.data.damage.otherdmg);

    let damageFormulas = [formulaDamage + " + " + bonusFormula.join(" + ")];
    let damageTypes = [weaponItem.data.data.damage.type];
    let weaponMagicPotency = weaponItem.data.data.damage.type;

    if (otherdmg.length) {
        //TODO do something with partsDamageTypes
        otherdmg.forEach(partFormula => {
            // console.log("dice.js", "adjustHPRoll", "partFormula", partFormula)
            damageFormulas.push(partFormula.formula);
            damageTypes.push(partFormula.type);
        });
        //formulaDamage += " + " + partsFormulas.join(" + ");
    }

    const _roll = (localFormula) => {
        // Execute the roll
        //const lastFormula = formulaDamage + " + " + bonusFormula.join(" + ");
        //console.log("lastFormula", lastFormula)
        let roll = new Roll(localFormula, sourceActor.data.data);
        try {
            roll.roll();
        } catch (err) {
            console.error(err);
            ui.notifications.error(`Dice roll evaluation failed: ${err.message}`);
            return null;
        }
        return roll;
    };

    let damageTotal = 0;

    // calculate damage and result damage resists
    //let finalRoll = undefined;
    damageFormulas.forEach((value, index) => {
        const diceRoll = value;
        const damageType = damageTypes[index];
        const roll = _roll(diceRoll);

        // const EvalRoll = new Roll(`(min(10,@caster.levels.arcane))d6`, sourceActor.data.data).roll()
        // console.log("dice.js", "adjustHPRoll", "EvalTest total", EvalRoll.total);
        // console.log("dice.js", "adjustHPRoll", "EvalTest result", EvalRoll);

        // if (finalRoll === undefined) {
        //     finalRoll = roll.toJSON();
        //     console.log("finalRoll", finalRoll);
        // }

        console.log("dice.js", "adjustHPRoll", "Roll total before resists = ", roll.total);
        if (roll) {
            // finalRoll.dice.push(roll.dice);
            // finalRoll.results.push(roll.results);
            // finalRoll.terms.push(roll.terms);
            let rollTotal = roll.total;
            if (bHasTarget) {

                //TODO add magic to hit check, requires +1 magic to hit/etc.
                // what is npc's magic resist?
                if (weaponMagicPotency > 0) {

                }

                //TODO resistAmount
                // const resistAmount = targetActor.data.resists.filter(function (eff) { return eff.hasAmount });
                //TODO vulnerabilities perdice???
                // const vulnerabilitiesPerDice = targetActor.data.resists.filter(function (eff) { return eff.perDice });

                // calculate the total "perdiceValue"
                const resistsPerdice = helperResistFind('perDice', targetActor.data.resists);
                let perDiceFormula = "";
                for (let ef in resistsPerdice) {
                    if (damageType === ef.toLowerCase()) {
                        // console.log("dice.js", "adjustHPRoll", "perDiceFormula ef-->", ef);
                        perDiceFormula += (perDiceFormula.length > 0 ? " + " + resistsPerdice[ef].amount : resistsPerdice[ef].amount);
                    }
                }
                // process perdice modifications first!
                if (perDiceFormula.length > 0) {
                    const pRoll = new Roll(perDiceFormula);
                    pRoll.evaluate();
                    const perdiceValue = pRoll.total;
                    rollTotal = 0;
                    // best effort to not lose modifiers outside of die rolls
                    const otherTerms = roll.total - roll.results[0];
                    for (let dieRoll of roll.dice) {
                        for (let rolled of dieRoll.results) {
                            rollTotal += Math.max((rolled.result + (perdiceValue)), 1);
                            // we set the adjusted value, it changes the chat card but the roll.total does not change because of this
                            // rolled.result = Math.max((rolled.result + (perdiceValue)), 1);
                        }
                    }
                    rollTotal += otherTerms;
                    console.log("dice.js", "adjustHPRoll", "perdice rollTotal", rollTotal);
                }

                // resists 50% reduced damage
                const resistStandard = helperResistFind('simple', targetActor.data.resists);
                let bResisted = false;
                for (let ef in resistStandard) {
                    if (damageType === ef.toLowerCase() && !bResisted) {
                        bResisted = true;
                        rollTotal = Math.round(rollTotal * 0.5);
                    }
                }

                // immunities, 
                const immunitiesStandard = helperResistFind('simple', targetActor.data.immunities);
                let bImmuned = false;
                for (let ef in immunitiesStandard) {
                    if (damageType === ef.toLowerCase() && !bImmuned) {
                        bImmuned = true;
                        rollTotal = 0;
                    }
                }

                // vulnerable, double damage
                const vulnerabilitiesStandard = helperResistFind('simple', targetActor.data.vulnerabilities);
                let bVulned = false;
                for (let ef in vulnerabilitiesStandard) {
                    if (damageType === ef.toLowerCase() && !bVulned) {
                        bVulned = true;
                        rollTotal *= 2;
                    }
                }
                console.log("Adjusted total = ", rollTotal);
            }

            // damageTotal += rollTotal;

            //-----------------
            if (roll) {
                let sFlavor = undefined;
                if (bHasTarget) {
                    const sNameTarget = targetToken.name;
                    let hpPath = targetToken.actor.data.data.attributes.hp;
                    const nTargetHPOriginalValue = hpPath.value;
                    let nTargetHPResult = nTargetHPOriginalValue;
                    //let nHPAdjustment = Math.max(roll.total, 1);
                    let nHPAdjustment = Math.max(rollTotal, 1);

                    if (bDamage) {
                        nTargetHPResult = Math.clamped((hpPath.value - nHPAdjustment),
                            hpPath.min, hpPath.max);
                    } else {
                        nTargetHPResult = Math.clamped((hpPath.value + nHPAdjustment),
                            hpPath.min, hpPath.max);
                    }
                    // const nDiffHP = bDamage ? -(nTargetHPOriginalValue - nTargetHPResult):(nTargetHPOriginalValue + nTargetHPResult);
                    //console.log("targetToken==========>",targetToken)
                    const updates = { "data.attributes.hp.value": nTargetHPResult };
                    targetToken.actor.update(updates);

                    sFlavor = sNameTarget + (bDamage ? " took " : " recieved ") + rollTotal + (bDamage ? " " + game.i18n.localize("OSRIC.damageTypes." + damageType) + " damage" : " healing") + (bLargeDMG ? " [LARGE]" : "") + ".";// + ", change of " + nDiffHP + " health.";

                } else {
                    sFlavor = weaponItem.name + (bDamage ? " does " : " does ") + rollTotal + (bDamage ? " " + game.i18n.localize("OSRIC.damageTypes." + damageType) + " damage" : " healing") + (bLargeDMG ? " [LARGE]" : "") + "."
                }

                //TODO add in options in chatCard to "undo" damage for the DM
                let speaker = ChatMessage.getSpeaker({ actor: sourceActor });
                roll.toMessage({ speaker: speaker, flavor: sFlavor }, {});
            }

            //-----------------            
        }
    });
    // console.log("damageTotal = ", damageTotal);
    // console.log("finalRoll = ", finalRoll);
}

/**
 * Iterate through data looking for 
 * tag boolean and see if it's "true"
 * 
 * @param {Key to Evaluate} tag 
 * @param {Object} data 
 * 
 * @return {ArrayObject}
 */
function helperResistFind(tag = 'simple', data = {}) {
    let filteredList = {};
    for (let key in data) {
        if (data[key][tag]) {
            filteredList[key] = data[key];
        }
    }
    return filteredList;
}
/**
 * 
 * @param {*} event 
 */
export function rollAbility(event) {

    console.log("dice.js", "rollAbility");

    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;

    //console.log("dice.js","rollSave","data",JSON.stringify(data));

    if (dataset.roll) {
        let source = this.actor;
        let sFormula = dataset.roll;
        let data = this.actor.data.data;
        const nTarget = dataset.target;

        let label = `Checking ${dataset.label}`;

        if (nTarget) {
            label += " target " + nTarget;
        }

        //TODO add @mods.check.*

        return osricRoll(source, data, label, sFormula, nTarget, false);
    }
    return null;
}

/**
 * 
 * @param {*} event 
 */
export function rollSave(event) {

    console.log("dice.js", "rollSave");

    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;

    if (dataset.roll) {
        let source = this.actor;
        let sFormula = dataset.roll;
        let data = this.actor.data.data;
        const nTarget = dataset.target;
        //TODO set saveType
        //const saveType = dataset.saveTarget;

        let label = `Saving versus ${dataset.label}`;

        if (nTarget) {
            label += " target " + nTarget;
        }

        //TODO add @mods.save[saveType]?

        return osricRoll(source, data, label, sFormula, nTarget, true);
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
async function osricRoll(source = null, data = null, sLabel = "Rolling ", sFormula = "d20", nTarget = 20, bAscendingCheck = true) {

    console.log("dice.js", "osricRoll");

    // console.log("dice.js","osricRoll","source",JSON.stringify(source));
    // console.log("dice.js","osricRoll","data",JSON.stringify(data));

    //let roll = new Roll(dataset.roll, this.actor.data.data);
    let speaker = ChatMessage.getSpeaker({ actor: source });

    const _roll = () => {
        // Execute the roll
        let roll = new Roll(sFormula, data);
        try {
            roll.roll();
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

    // Create a Chat Message
    if (roll) {
        let bSuccess = false;
        const naturalRoll = roll.dice[0].total;
        const bFumbled = naturalRoll == 1;
        const bCriticaled = naturalRoll == 20;
        if (bAscendingCheck) {
            bSuccess = roll.total >= nTarget;
        } else {
            bSuccess = roll.total <= nTarget;
        }
        sLabel += ". " + (bSuccess ? "SUCCESS!" : "FAILED!");
        if (!bAscendingCheck) {
            sLabel += " by " + Math.abs((nTarget - roll.total));
        }
        roll.bSuccess = bSuccess;
        await roll.toMessage({ speaker: speaker, flavor: sLabel }, {});
    }
    return roll;
}
