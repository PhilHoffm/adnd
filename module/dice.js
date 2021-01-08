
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
        sLabel += ". [" + (bSuccess ? "SUCCESS!":"FAILED!") + "]";
        if (!bAscendingCheck) {
            sLabel += " by " +  Math.abs((nTarget-roll.total));
        }
        roll.bSuccess = bSuccess;
        roll.toMessage({speaker: speaker,flavor: sLabel}, {});
    }
    return roll;    
}