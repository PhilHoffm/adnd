import * as utilitiesManager from "./utilities.js";

/**
 * Manage Active Effect instances through the Actor Sheet via effect control buttons.
 * @param {MouseEvent} event      The left-click event on the effect control
 * @param {Actor|Item} owner      The owning entity which manages this effect
 */
export async function onManageActiveEffect(event, owner) {
    event.preventDefault();
    const a = event.currentTarget;
    const li = a.closest("li");
    const effect = li.dataset.effectId ? owner.effects.get(li.dataset.effectId) : null;

    console.log("effects.js", "onManageActiveEffect", { event, owner, a, li, effect });

    switch (a.dataset.action) {
        case "create":
            return await owner.createEmbeddedDocuments("ActiveEffect", [{
                label: "New Effect",
                icon: "icons/svg/aura.svg",
                origin: owner.uuid,
                "duration.rounds": li.dataset.effectType === "temporary" ? 1 : undefined,
                // disabled: li.dataset.effectType === "inactive"
                disabled: true
            }]);
        // return ActiveEffect.create({
        //     label: "New Effect",
        //     icon: "icons/svg/aura.svg",
        //     origin: owner.uuid,
        //     "duration.rounds": li.dataset.effectType === "temporary" ? 1 : undefined,
        //     disabled: li.dataset.effectType === "inactive"
        // }, owner).create();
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

    // console.log("effects.js", "prepareActiveEffectCategories effects:", effects);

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
        // e._getSourceName(); // Trigger a lookup for the source name
        console.log("effects.js prepareActiveEffectCategories e:", e);
        console.log("effects.js prepareActiveEffectCategories e.isTemporary:", e.isTemporary);
        if (e.disabled) categories.inactive.effects.push(e);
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
    // console.log("effects.js", "getEffectsByChangesKey", { keymatch, effects });
    return effects.filter((e) => e.changes?.find((ee) => ee.key === keymatch));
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
        element.changes.forEach(chg => {
            if (keymatch === chg.key) {
                console.log("effects.js", "getEffectChangesValueTotal", "formula 1", formula)
                if (chg.value.length > 0) {
                    formula.length > 0 ? (formula += " + " + chg.value) : formula = chg.value
                }
                console.log("effects.js", "getEffectChangesValueTotal", "formula 2", formula)
            }
        });
    });

    return formula;
}


/**
 * Evaluate a formula to it's total number value
 * 
 * If this function is async it breaks derivedData from actor.js in
 * Possible solutions Roll.replaceFormulaData and Roll.safeEval
 * https://foundryvtt.com/api/Roll.html#.replaceFormulaData
 * 
 * @param {String} formula 
 */
export function evaluateFormulaValue(formula) {
    if (formula) {
        // const fRoll = await new Roll(String(formula)).roll({ async: true });
        // this might break in 0.9 or higher when non-async rolls is removed?
        const fRoll = new Roll(String(formula)).roll({ async: false });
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
 * Create ActiveEffect from sourceActor on targetActor using action properties
 * 
 * @param {*} sourceActor  The actor source of the action triggering the effect application
 * @param {*} targetActor The token target of the action effect.
 * @param {*} action The action that contains the effect to apply to targetActor
 * @param {*} chatUser The user that executed the application (used for when GM has to apply the effect)
 * 
 */
export async function applyActionEffect(sourceActor, targetToken, action, chatUser = game.user.id) {
    console.log("effects.js", "applyActionEffect", { sourceActor, targetToken, action });

    // console.log("effects.js", "applyActionEffect", { ef });
    let durationRollResult = await new Roll(String(action.effect.duration.formula), sourceActor.data.data).roll({ async: true }).total;
    const effectDuration = action.effect.duration.formula ? durationRollResult : 0
    // const effect = ActiveEffect.create({
    //     label: action.name,
    //     icon: action.img,
    //     // id: randomID(16),
    //     origin: `${targetToken.actor.uuid}`,
    //     "duration.rounds": effectDuration,
    //     "duration.startTime": game.time.worldTime,
    //     "duration.startRound": game.combat?.round,
    //     "duration.startTurn": game.combat?.turn,
    //     transfer: false,
    //     "changes": action.effect.changes,
    // }, targetToken.actor);
    // const appliedEffect = await effect.create();
    const effect = await targetToken.actor.createEmbeddedDocuments("ActiveEffect", [{
        label: action.name,
        icon: action.img,
        // id: randomID(16),
        origin: `${targetToken.actor.uuid}`,
        "duration.rounds": effectDuration,
        "duration.startTime": game.time.worldTime,
        "duration.startRound": game.combat?.round,
        "duration.startTurn": game.combat?.turn,
        transfer: false,
        "changes": action.effect.changes,
    }]);
    const appliedEffect = Object.values(effect)[0];
    // const effect = await targetToken.actor.createEmbeddedDocuments("ActiveEffect", [{
    //     label: action.name,
    //     icon: action.img,
    //     // id: randomID(16),
    //     origin: `${targetToken.actor.uuid}`,
    //     "duration.rounds": effectDuration,
    //     "duration.startTime": game.time.worldTime,
    //     "duration.startRound": game.combat?.round,
    //     "duration.startTurn": game.combat?.turn,
    //     transfer: false,
    //     "changes": action.effect.changes,
    // }]);

    console.log("effects.js", "applyActionEffect", { appliedEffect });

    // if (game.combat) {
    //     effect.duration.startRound = game.combat.round;
    //     effect.duration.startTurn = game.combat.turn;
    //     //TODO get the "combat.id" if they are in combat and add here?
    //     // effect.duration.combat = game.combat.id;
    // }


    // TODO what does .priority do?
    // effect.changes.priority = 

    let cardData = {
        "action": action,
        "targetActor": targetToken.actor,
        "targetToken": targetToken,
        "sourceActor": sourceActor,
        "owner": sourceActor.id,
        "effect": appliedEffect,
        "game": game,
    };

    let chatData = {
        user: chatUser,
        speaker: ChatMessage.getSpeaker()
    };

    chatData.content = await renderTemplate("systems/osric/templates/parts/chat/chatCard-action-effectApplied.hbs", cardData);

    //TODO check this for correctness later
    chatData.roll = true;
    ChatMessage.create(chatData);
    // });
}

/**
 * Apply effect to sourceActor's targets using sourceAction properties
 * 
 * @param {*} sourceActor 
 * @param {*} sourceAction 
 */
export async function applyEffect(sourceActor, sourceAction) {
    console.log("effects.js", "applyEffect", { sourceActor, sourceAction });
    const targets = game.user.targets || undefined; // these are "targeted"
    //const aTargets =canvas.tokens.controlled;      // these are "selected"
    // game.actors.tokens[]
    if (targets.size) {
        targets.forEach(target => {
            console.log("effects.js", "applyEffect", { target });
            if (game.user.isGM) {
                applyActionEffect(sourceActor, target, sourceAction);
            } else {
                utilitiesManager.runAsGM({
                    operation: 'applyActionEffect',
                    user: game.user.id,
                    targetActorId: target.actor.id,
                    targetTokenId: target.id,
                    sourceActorId: sourceActor.id,
                    sourceAction: sourceAction
                });
            }
        });
    } else {
        ui.notifications.error(`Need target to apply effect.`);
    }
}

/**
 * Remove effect on actor by ID
 * 
 * @param {*} actor 
 * @param {*} effectId 
 */
// export async function undoEffect(token, effectId) {
export async function undoEffect(targetToken, effectId) {
    console.log("effects.js", "undoEffect", { targetToken, effectId });

    if (!game.user.isGM) return;

    const deleted = await targetToken.deleteEmbeddedDocuments("ActiveEffect", [effectId]);
    // console.log("effects.js", "undoEffect", { deleted });
    if (!deleted) {
        ui.notifications.error(`Unable to find effect ${effectId} on ${targetToken.name}.`);
    } else {
        ui.notifications.error(`Removed effect ${deleted.label} on ${targetToken.name}.`);
    }
}