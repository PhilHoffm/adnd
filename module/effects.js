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
async function applyActionEffect(sourceActor, targetActor, action) {
    console.log("effects.js", "applyActionEffect", { sourceActor, targetActor, action });
    const effectDuration = new Roll(String(action.effectList[0].durationFormula)).roll().total;

    const effect = ActiveEffect.create({
        label: action.name,
        icon: action.icon,
        origin: `${targetActor.uuid}`,
        _id: randomID(16),
        "duration.rounds": effectDuration,
        transfer: false,
        "duration.startTime": game.time.worldTime,
    }, targetActor);

    console.log("effects.js", "applyActionEffect", { effect });

    effect.data.changes = [];
    effect.data.changes[0] = {
        "key": action.effectList[0].key,
        "value": action.effectList[0].value,
        "mode": action.effectList[0].mode
    };
    await effect.create();

    // targetActor.createEmbeddedEntity("ActiveEffect", effect.data);

    // let dataEffects = duplicate(Object.values(targetActor.effects));

    // console.log("effects.js", "applyActionEffect", { dataEffects });
    // console.log("effects.js", "applyActionEffect", typeof dataEffects);

    // dataEffects.push(effect);
    // targetActor.update("effects", dataEffects);



    //TODO add in data path to handle @mod, @level/etc.
    //TODO right now we're only allowing one effect to be applied per, so [0]

    // effect._id = randomID(16);

    // effect.duration.startTime = game.time.worldTime;

    // if (game.combat) {
    //     effect.duration.startRound = game.combat.round;
    //     effect.duration.startTurn = game.combat.turn;
    //     //TODO get the "combat._id" if they are in combat and add here?
    //     // effect.duration.combat = game.combat.id;
    // }

    // effect.changes.key = action.effectList[0].key;
    // effect.changes.value = action.effectList[0].value;
    // effect.changes.mode = action.effectList[0].mode;

    // TODO what does .priority do?
    // effect.changes.priority = 

    // effect.apply(targetActor, );

    // return effect;
}

export async function applyEffect(sourceActor, sourceAction) {

    console.log("effects.js", "applyEffect", { sourceActor, sourceAction });

    const targets = game.user.targets || undefined; // these are "targeted"
    //const aTargets =canvas.tokens.controlled;      // these are "selected"
    if (targets.size > 0) {
        targets.forEach(target => {
            console.log("effects.js", "applyEffect", { target });
            applyActionEffect(sourceActor, target.actor, sourceAction);
            // let promise = new Promise(function (resolve, reject) {
            //     resolve(applyActionEffect(sourceActor, target.actor, sourceAction));
            // });

            // promise.then();
        });
    } else {
        ui.notifications.error(`Need target to apply effect.`);
    }
}
