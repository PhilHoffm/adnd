/**
 * Manage Active Effect instances through the Actor Sheet via effect control buttons.
 * @param {MouseEvent} event      The left-click event on the effect control
 * @param {Actor|Item} owner      The owning entity which manages this effect
 */
export function onManageActiveEffect(event, owner) {
    event.preventDefault();
    const a = event.currentTarget;
    const li = a.closest("li");
    const effect = li.dataset.effectId ? owner.effects.get(li.dataset.effectId) : null;
    switch (a.dataset.action) {
        case "create":
            return ActiveEffect.create({
                label: "New Effect",
                icon: "icons/svg/aura.svg",
                origin: owner.uuid,
                "duration.rounds": li.dataset.effectType === "temporary" ? 1 : undefined,
                disabled: li.dataset.effectType === "inactive"
            }, owner).create();
        case "edit":
            return effect.sheet.render(true);
        case "delete":
            return effect.delete();
        case "toggle":
            return effect.update({ disabled: !effect.data.disabled });
    }
}

/**
 * Prepare the data structure for Active Effects which are currently applied to an Actor or Item.
 * @param {ActiveEffect[]} effects    The array of Active Effect instances to prepare sheet data for
 * @return {object}                   Data for rendering
 */
export function prepareActiveEffectCategories(effects) {

    // console.error("effects.js", "prepareActiveEffectCategories effects:", effects);

    // Define effect header categories
    const categories = {
        temporary: {
            type: "temporary",
            label: "Temporary Effects",
            effects: []
        },
        passive: {
            type: "passive",
            label: "Passive Effects",
            effects: []
        },
        inactive: {
            type: "inactive",
            label: "Inactive Effects",
            effects: []
        }
    };

    // Iterate over active effects, classifying them into categories
    for (let e of effects) {
        e._getSourceName(); // Trigger a lookup for the source name
        if (e.data.disabled) categories.inactive.effects.push(e);
        else if (e.isTemporary) categories.temporary.effects.push(e);
        else categories.passive.effects.push(e);
    }

    return categories;
}

// /**
//  * Manage Active Effect instances through the Actor Sheet via effect control buttons.
//  * @param {MouseEvent} event      The left-click event on the effect control
//  * @param {Actor|Item} owner      The owning entity which manages this effect
//  */
// export function onManageAction_ActiveEffect(actionType, effectType, owner, actionData, effect, actionId) {
//     console.log("effects.js", "onManageAction_ActiveEffect", "actionType", actionType);
//     console.log("effects.js", "onManageAction_ActiveEffect", "effectType", effectType);
//     console.log("effects.js", "onManageAction_ActiveEffect", "owner", owner);
//     console.log("effects.js", "onManageAction_ActiveEffect", "actionData", actionData);
//     console.log("effects.js", "onManageAction_ActiveEffect", "effect", effect);
//     console.log("effects.js", "onManageAction_ActiveEffect", "actionId", actionId);

//     switch (actionType) {
//         case "create":
//             return ActiveEffect.create({
//                 label: "New Effect",
//                 icon: "icons/svg/aura.svg",
//                 origin: owner.uuid,
//                 "duration.rounds": effectType === "temporary" ? 1 : undefined,
//                 disabled: effectType === "inactive"
//             }, owner).create();
//         case "edit":
//             return effect.sheet.render(true);
//         case "delete":
//             return effect.delete();
//         case "toggle":
//             return effect.update({ disabled: !effect.data.disabled });
//     }
// }


/**
   * get the changes.key that matches 'keymatch' string
   * 
   * getEffectsByChangesKey("ATTACK", effects);
   * 
   * @param {String} keymatch 
   * @param {List of Effects} effects 
   */
export function getEffectsByChangesKey(keymatch, effects) {
    return effects.filter((e) => e.changes.find((ee) => ee.key === keymatch));
}

/**
 * Returns the total changes.value for list of effects as "1 + 2d6 + 3"
 * First, collect a list of effects that contain the values you want.
 * hand off to this function and get a total from all values appened together
 * 
 * getEffectChangesValueTotal("ATTACK",effectList)
 * 
 * @param {String} keymatch 
 * @param {List of effects} effectList 
 */
export function getEffectChangesValueTotal(keymatch, effectList) {
    let formula = "";
    effectList.forEach(element => {
        element.changes.forEach(chg => { if (keymatch === chg.key) formula.length > 0 ? (formula += " + " + chg.value) : formula = chg.value });
    });

    return formula;
}

/**
 * Evaluate a formula to it's total number value
 * 
 * @param {String} formula 
 */
export function evaluateFormulaValue(formula) {
    if (formula) {
        const fRoll = new Roll(String(formula));
        try {
            fRoll.evaluate();
        } catch (err) {
            ui.notifications.error(`effects.js, evaludateFormulaValue error: ${err}`);
            console.error("effects.js", "evaluateFormulaValue", { formula, err });
            return 0;
        }
        return fRoll.total;
    } else {
        return 0;
    }
}

/**
 * 
 * @param {*} sourceActor  The actor source of the action triggering the effect application
 * @param {*} targetActor  the actor target of the action effect.
 * @param {*} action  The action that contains the effect to apply to targetActor
 */
export function applyActionEffect(sourceActor, targetActor, action) {
    const effect = new ActiveEffect({}, targetActor);
    //TODO add in data path to handle @mod, @level/etc.
    const effectDuration = new Roll(String(action.actionEffect.durationFormula)).roll().total;
    effect._id = randomID(16);
    effect.label = action.name;
    effect.icon = action.img;
    effect.origon = `${sourceActor._id}`;
    effect.transfer = false;

    effect.duration.startTime = game.time.worldTime;
    if (game.combat) {
        effect.duration.startRound = game.combat.round;
        effect.duration.startTurn = game.combat.turn;
    }
    switch (action.actionEffect.durationType) {
        case "rounds":
            effect.duration.rounds = parseInt(effectDuration);
            break;
        case "turns":
            effect.duration.turns = parseInt(effectDuration);
            break;
        case "seconds":
            effect.duration.seconds = parseInt(effectDuration);
            break;

        default:
            effect.duration.rounds = parseInt(effectDuration);
            break;
    };
    //TODO get the "combat._id" if they are in combat and add here?
    // effect.duration.combat = ???

    effect.changes.key = action.actionEffect.key;
    effect.changes.value = action.actionEffect.value;
    effect.changes.mode = action.actionEffect.mode;
    // TODO what does .priority do?
    // effect.changes.priority = 

}