/**
 * 
 * @param {*} event 
 */
export function rollAttack(event) {
    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;
    const aTargets = game.user.targets || undefined;

    console.log("dice.js","rollAttack","aTargets",aTargets);
    // console.log("dice.js","rollAttack","event",event);
    // console.log("dice.js","rollAttack","element",element);
    
    let sourceActor = this.actor;
    let sFormula = dataset.roll || "d20";
    let data = this.actor.data.data;
    let nTarget = dataset.target || undefined;
    let sourceItem = this.actor.getOwnedItem(dataset.id);

    // console.log("dice.js","rollAttack","sourceActor--->",sourceActor);
    // console.log("dice.js","rollAttack","sourceItem--->",sourceItem);
     //console.log("dice.js","rollAttack","data--->",data);
    // console.log("dice.js","rollAttack","dataset--->",JSON.stringify(dataset));
    // console.log("dice.js","rollAttack","dataset.id--->",dataset.id);

    let label = sourceItem.name + ` attack`;

    console.log("aTargets",aTargets)
    console.log("aTargets.length:",aTargets.length)

    //TODO this seems crude, figure out JS way to get this to work, .length doesnt
    let nTargetCount = 0;
    aTargets.forEach(target => {nTargetCount+=1;} );

    if (nTargetCount > 0) {
        aTargets.forEach(target => {
            console.log("TARGET name:",target.data.name)
            console.log("TARGET data:",target.data)
            //const targetActor = target.data.actorData;
            //nTarget = targetActor.attributes.ac.value;
            osricAttackRoll(sourceActor,data, label, sFormula, target);
        });
    } else {
        return osricAttackRoll(sourceActor,data, label, sFormula);
    }

}

async function osricAttackRoll(source=null,data=null, sLabel="Attacking ", sFormula="d20", tokenTarget=undefined) {
    // console.log("dice.js","osricRoll","source",JSON.stringify(source));
    // console.log("dice.js","osricRoll","data",JSON.stringify(data));
    const nTHACO     = source.data.attributes.thaco.value;
    let bHasTarget   = false;
    let nTargetAC = 10;
    let sNameTarget = "Unknown";
    console.log("tokenTarget",tokenTarget)
    if (tokenTarget !== undefined) {
        bHasTarget = true;
        nTargetAC = tokenTarget.data.actorData.attributes.ac.value;
        sNameTarget = tokenTarget.data.name || "Unknown";

    }

    //let roll = new Roll(dataset.roll, this.actor.data.data);
    let speaker = ChatMessage.getSpeaker({ actor: source});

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
    const roll = _roll();
    //await _d20RollDialog({template, title, parts, data, rollMode: messageOptions.rollMode, dialogOptions, roll: _roll});

    // Create a Chat Message
    if ( roll ) {
        const nACHit        = (nTHACO-roll.total);
        const naturalRoll   = roll.dice[0].total;
        const bFumbled      = naturalRoll == 1;
        const bCriticaled   = naturalRoll == 20;
        const bSuccess      = nACHit <= nTargetAC;

        if (bHasTarget) {
            sLabel += " against " + sNameTarget + " target AC:" + nTargetAC + " " + (bSuccess ? "HIT":"MISSED");
            sLabel += " by " +  Math.abs((nTargetAC-nACHit));
            roll.bSuccess = bSuccess;
        } else {
            sLabel += ", hit AC:" + nACHit;
        }

        roll.toMessage({speaker: speaker,flavor: sLabel}, {});
    }
    return roll;    
}

/**
 * 
 * @param {*} event 
 */
export function rollAbility(event) {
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

        return osricRoll(source,data, label, sFormula, nTarget, false);
   }
    return null;
}

/**
 * 
 * @param {*} event 
 */
export function rollSave(event) {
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

        return osricRoll(source,data, label, sFormula, nTarget, true);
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
async function osricRoll(source=null,data=null, sLabel="Rolling ", sFormula="d20", nTarget=20, bAscendingCheck=true) {
    
    // console.log("dice.js","osricRoll","source",JSON.stringify(source));
    // console.log("dice.js","osricRoll","data",JSON.stringify(data));

    //let roll = new Roll(dataset.roll, this.actor.data.data);
    let speaker = ChatMessage.getSpeaker({ actor: source});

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
    if ( roll ) {
        let bSuccess = false;
        const naturalRoll   = roll.dice[0].total;
        const bFumbled      = naturalRoll == 1;
        const bCriticaled   = naturalRoll == 20;
        if (bAscendingCheck) {
            bSuccess = roll.total >= nTarget;
        } else {
            bSuccess = roll.total <= nTarget;
        }
        sLabel += ". " + (bSuccess ? "SUCCESS!":"FAILED!");
        if (!bAscendingCheck) {
            sLabel += " by " +  Math.abs((nTarget-roll.total));
        }
        roll.bSuccess = bSuccess;
        roll.toMessage({speaker: speaker,flavor: sLabel}, {});
    }
    return roll;    
}
