// /**
//  * rollDamage from weapon in inventory
//  * 
//  * @param {*} event 
//  */
// export function rollDamage(event) {

//     console.log("dice.js", "rollDamage");

//     event.preventDefault();
//     let sourceActor = this.actor;
//     const element = event.currentTarget;
//     const dataset = element.dataset;

//     const aTargets = game.user.targets;         // these are "targeted"
//     //const aTargets =canvas.tokens.controlled; // these are "selected"
//     let sourceItem = sourceActor.getOwnedItem(dataset.id);
//     const bLargeDMG = (dataset.damagesizetype === 'large');
//     const bDamage = true; // TODO we'll need to check if the item heals at some point and flip this

//     if (aTargets.size > 0) {
//         aTargets.forEach(target => {
//             adjustHPRoll(sourceActor, target, sourceItem, bDamage, bLargeDMG);
//         });
//     } else {
//         return adjustHPRoll(sourceActor, undefined, sourceItem, bDamage, bLargeDMG);
//     }
// }


/**
 * Roll damage from a chat-Card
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


// /**
//  * 
//  * @param {*} event 
//  */
// export function _rollAttack(event) {

//     console.log("dice.js", "rollAttack");

//     event.preventDefault();
//     const element = event.currentTarget;
//     const dataset = element.dataset;
//     const aTargets = game.user.targets || undefined; // these are "targeted"
//     //const aTargets =canvas.tokens.controlled;      // these are "selected"
//     let sourceActor = this.actor;
//     let sFormula = dataset.roll || "d20";
//     let data = this.actor.data.data;
//     let sourceItem = this.actor.getOwnedItem(dataset.id);

//     let label = sourceItem.name + ` attack`;

//     if (aTargets.size > 0) {
//         aTargets.forEach(target => {
//             // console.log("TARGET name:",target.data.name)
//             // console.log("TARGET data:",target.data)
//             // const targetActor = target.data.actorData;
//             // nTarget = targetActor.attributes.ac.value;

//             let promise = new Promise(function (resolve, reject) {
//                 resolve(osricAttackRoll(sourceActor, data, label, sFormula, target));
//             });

//             promise.then(
//                 roll => {
//                     //TODO add option to not auto-roll-damage?
//                     if (roll.bSuccess) {
//                         const sTargetSize = target.actor.data.data.attributes.size;
//                         const bLargeDMG = (sTargetSize !== 'tiny' && sTargetSize !== 'small' && sTargetSize !== 'medium');
//                         adjustHPRoll(sourceActor, target, sourceItem, true, bLargeDMG);
//                     }
//                 });
//         });
//     } else {
//         return osricAttackRoll(sourceActor, data, label, sFormula);
//     }
// }

/**
 * Attack roll from chat-Card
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
                resolve(osricAttackRoll(sourceActor, data, label, sFormula, target));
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
        return osricAttackRoll(sourceActor, data, label, sFormula);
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
async function osricAttackRoll(source = null, data = null, sLabel = "Attacking ", sFormula = "d20", tokenTarget = undefined) {

    //console.log("dice.js","osricRoll","source",source);
    // console.log("dice.js","osricRoll","data",data);
    // console.log("dice.js","osricRoll","tokenTarget",tokenTarget);

    const nTHACO = source.data.data.attributes.thaco.value;
    let bHasTarget = false;
    let nTargetAC = 10;
    let sNameTarget = "Unknown";
    if (tokenTarget !== undefined) {
        bHasTarget = true;
        nTargetAC = tokenTarget.actor.data.data.attributes.ac.value;
        sNameTarget = tokenTarget.data.name || tokenTarget.actor.name;
    }

    //let roll = new Roll(dataset.roll, this.actor.data.data);
    let speaker = ChatMessage.getSpeaker({ actor: source });

    //TODO check weapon type for melee/range/thrown and add in @attributes.dex.missle or @attributes.str.{hit|damage}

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
    const targetActor = bHasTarget ? targetToken.data.actorData : undefined;
    let formulaDamage = (bLargeDMG ? weaponItem.data.data.damage.large : weaponItem.data.data.damage.normal);

    //console.log("formulaDamage",formulaDamage);

    // TODO get modifiers for str/dex for melee/missile/thrown weapons

    const _roll = () => {
        // Execute the roll
        let roll = new Roll(formulaDamage, sourceActor.data.data);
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
    //await _rollDialog({template, title, parts, data, rollMode: messageOptions.rollMode, dialogOptions, roll: _roll});

    // Create a Chat Message
    if (roll) {
        let sFlavor = undefined;
        if (bHasTarget) {
            const sNameTarget = targetToken.name;
            let hpPath = targetToken.actor.data.data.attributes.hp;
            const nTargetHPOriginalValue = hpPath.value;
            let nTargetHPResult = nTargetHPOriginalValue;
            let nHPAdjustment = Math.max(roll.total, 1);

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

            sFlavor = sNameTarget + (bDamage ? " took " : " recieved ") + roll.total + (bDamage ? " damage" : " healing") + (bLargeDMG ? " [LARGE]" : "") + ".";// + ", change of " + nDiffHP + " health.";

        } else {
            sFlavor = weaponItem.name + (bDamage ? " does " : " does ") + roll.total + (bDamage ? " damage" : " healing") + (bLargeDMG ? " [LARGE]" : "") + "."
        }
        let speaker = ChatMessage.getSpeaker({ actor: sourceActor });
        roll.toMessage({ speaker: speaker, flavor: sFlavor }, {});
    }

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
