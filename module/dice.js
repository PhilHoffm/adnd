/**
 * Roll damage
 * 
 * @param {Object} dataset 
 * @param {Actor} sourceActor 
 * @param {Item} sourceItem 
 */
export async function rollDamage(dataset, sourceActor, sourceItem) {

    console.log("dice.js", "rollDamageFromChat");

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
 * @param {*} dataset 
 * @param {*} sourceActor 
 * @param {*} sourceItem 
 */
export async function rollAttack(dataset, sourceActor, sourceItem) {

    console.log("dice.js", "rollAttackFromChat", { dataset, sourceActor, sourceItem });

    const aTargets = game.user.targets || undefined; // these are "targeted"
    //const aTargets =canvas.tokens.controlled;      // these are "selected"
    let sFormula = dataset.roll || "d20";
    let data = sourceActor.data.data;

    let label = sourceItem.name + ` attack`;

    if (aTargets.size > 0) {
        aTargets.forEach(target => {
            // console.log("TARGET name:",target.data.name)
            // console.log("TARGET data:",target.data)
            // const targetActor = target.data.actorData;
            // nTarget = targetActor.attributes.ac.value;

            let promise = new Promise(function (resolve, reject) {
                resolve(osricAttackRoll(sourceActor, target, sourceItem, label));
            });

            promise.then(
                roll => {
                    //TODO add option to not auto-roll-damage?
                    if (roll.bSuccess) {
                        const sTargetSize = target.actor.data.data.attributes.size;
                        const bLargeDMG = (sTargetSize !== 'tiny' && sTargetSize !== 'small' && sTargetSize !== 'medium');
                        adjustHPRoll(sourceActor, target, sourceItem, true, bLargeDMG);
                    }
                });
        });
    } else {
        return osricAttackRoll(sourceActor, undefined, sourceItem, label);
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
async function osricAttackRoll(sourceActor = undefined, targetToken = undefined, weaponItem = undefined, sLabel = "Attacking ") {

    let sFormula = "d20";

    //console.log("dice.js","osricRoll","source",source);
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

    //TODO check weapon type for melee/range/thrown and add in @attributes.dex.missle or @attributes.str.{hit|damage}

    let bonusFormula = [];
    if (weaponItem) {
        switch (weaponItem.data.data.attack.type) {
            case "melee":
                bonusFormula.push("@abilities.str.hit");
                break
            case "thrown":
                bonusFormula.push("@abilities.str.hit");
                bonusFormula.push("@abilities.dex.missile");
                break
            case "ranged":
                bonusFormula.push("@abilities.dex.missile");
                break
            default:
                break
        }

    }


    const _roll = () => {
        const lastFormula = sFormula + " + " + bonusFormula.join(" + ");
        console.log("dice.js", "osricAttackRoll", "lastFormula", lastFormula)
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
    let formulaDamage = (bLargeDMG ? weaponItem.data.data.damage.large : weaponItem.data.data.damage.normal);

    console.log("sourceActor", sourceActor)
    console.log("sourceActor.data.data", sourceActor.data.data)
    console.log("weaponITem", weaponItem)

    //console.log("formulaDamage",formulaDamage);

    // TODO get modifiers for str/dex for melee/missile/thrown weapons
    let bonusFormula = [];
    switch (weaponItem.data.data.attack.type) {
        case "melee":
        case "thrown":
            bonusFormula.push("@abilities.str.dmg");
            break
        case "ranged":
            break
        default:
            break
    }

    const otherdmg = Object.values(weaponItem.data.data.damage.otherdmg);

    let damageFormulas = [formulaDamage + " + " + bonusFormula.join(" + ")];
    let damageTypes = [weaponItem.data.data.damage.type]

    if (otherdmg.length) {
        //TODO do something with partsDamageTypes
        otherdmg.forEach(partFormula => {
            console.log("partFormula", partFormula)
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
        // if (finalRoll === undefined) {
        //     finalRoll = roll.toJSON();
        //     console.log("finalRoll", finalRoll);
        // }
        console.log("Roll total before resists = ", roll.total);
        if (roll) {
            // finalRoll.dice.push(roll.dice);
            // finalRoll.results.push(roll.results);
            // finalRoll.terms.push(roll.terms);
            let rollTotal = roll.total;
            if (bHasTarget) {
                const perdices = targetActor.data.resists.filter(function (item) { return item.data.type === 'perdice' });
                const resists = targetActor.data.resists.filter(function (item) { return item.data.type === 'resist' });
                const immunties = targetActor.data.resists.filter(function (item) { return item.data.type === 'immune' });
                const vulns = targetActor.data.resists.filter(function (item) { return item.data.type === 'vulnerable' });


                // calculate the total "perdiceValue"
                let perdiceValue = 0;
                perdices.forEach(item => {
                    if (damageType === item.data.kind) {
                        console.log("target perdices resisting ", damageType);
                        perdiceValue += item.data.value;
                    }
                });
                // process perdice modifications first!
                if (perdiceValue != 0) {
                    rollTotal = 0;
                    // best effort to not lose modifiers outside of die rolls
                    const otherTerms = roll.total - roll.results[0];
                    for (let dieRoll of roll.dice) {
                        console.log("perdice dieRoll", dieRoll);
                        for (let rolled of dieRoll.results) {
                            console.log("perdice dieRoll result", rolled.result);
                            rollTotal += Math.max((rolled.result + (perdiceValue)), 1);
                            // we set the adjusted value, it changes the chat card but the roll.total does not change because of this
                            rolled.result = Math.max((rolled.result + (perdiceValue)), 1);
                        }
                    }
                    rollTotal += otherTerms;
                    console.log("perdice rollTotal", rollTotal);
                }

                // // per dice modifications first!
                // perdices.forEach(item => {
                //     if (damageType === item.data.kind) {
                //         console.log("target perdices resisting ", damageType);
                //         rollTotal = 0;
                //         // best effort to not lose modifiers outside of die rolls
                //         const otherTerms = roll.total - roll.results[0];
                //         for (let dieRoll of roll.dice) {
                //             console.log("switch diceRoll dieRoll", dieRoll);
                //             for (let rolled of dieRoll.results) {
                //                 rollTotal += Math.max((rolled.result + (item.data.value)), 1);
                //                 rolled.result = Math.max((rolled.result + (item.data.value)), 1);
                //             }
                //         }
                //         rollTotal += otherTerms;
                //     }
                // });

                // resists 50% reduced damage
                let bResisted = false;
                resists.forEach(item => {
                    if (damageType === item.data.kind && !bResisted) {
                        bResisted = true;
                        console.log("target resists resisting ", damageType);
                        rollTotal = Math.round(rollTotal * 0.5);
                    }
                });

                // immunities, 
                let bImmuned = false;
                immunties.forEach(item => {
                    if (damageType === item.data.kind && !bImmuned) {
                        bImmuned = true;
                        console.log("target immunties resisting ", damageType);
                        rollTotal = 0;
                    }
                });

                // vulnerable, double damage
                let bVulned = false;
                vulns.forEach(item => {
                    if (damageType === item.data.kind && bVulned) {
                        bVulned = true;
                        console.log("target vulns resisting ", damageType);
                        rollTotal *= 2;
                    }
                });


                // targetActor.data.resists.forEach(item => {
                //     if (damageType === item.data.kind) {
                //         console.log("target resisting ", damageType);
                //         switch (item.data.type) {
                //             case "resist":
                //                 rollTotal = Math.round(rollTotal * 0.5);
                //                 break
                //             case "immune":
                //                 rollTotal = 0;
                //                 break
                //             case "vulnerable":
                //                 rollTotal *= 2;
                //                 break
                //             case "perdice":
                //                 rollTotal = 0;
                //                 // best effort to not lose modifiers outside of die rolls
                //                 const otherTerms = roll.total - roll.results[0];
                //                 for (let dieRoll of roll.dice) {
                //                     console.log("switch diceRoll dieRoll", dieRoll);
                //                     for (let rolled of dieRoll.results) {
                //                         rollTotal += Math.max((rolled.result + (item.data.value)), 1);
                //                         rolled.result = Math.max((rolled.result + (item.data.value)), 1);
                //                     }
                //                 }
                //                 rollTotal += otherTerms;
                //                 break
                //             default:
                //                 break

                //         }

                //     }
                // });

            }

            console.log("Adjusted total = ", rollTotal);
            damageTotal += rollTotal;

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

                    //TODO get damage types and do something with them (reduction/immune/vuln)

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

        let label = `Saving versus ${dataset.label}`;

        if (nTarget) {
            label += " target " + nTarget;
        }

        return osricRoll(source, data, label, sFormula, nTarget, true);
    }

    return null;
}

/**
 * 
 * @param {Object} source   Actor or Item
 * @param {Object} data     Data path of modifiers
 * @param {String} sLabel   Flavor label for roll
 * @param {String} sFormula  Dice formula
 * @param {Number} nTarget   Target of roll
 * @param {Boolean} bAscendingCheck  Target is ascending?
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
    const roll = _roll();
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
        roll.toMessage({ speaker: speaker, flavor: sLabel }, {});
    }
    return roll;
}
