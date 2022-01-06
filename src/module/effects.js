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

    console.log("effects.js onManageActiveEffect", { event, owner, a, li, effect });

    switch (a.dataset.action) {
        case "create":
            return await owner.createEmbeddedDocuments("ActiveEffect", [{
                label: "New Effect",
                icon: "icons/svg/aura.svg",
                origin: owner.uuid,
                "duration.rounds": li.dataset.effectType === "temporary" ? 1 : undefined,
                // disabled: li.dataset.effectType === "inactive"
                disabled: false
            }]);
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
    return effects.filter((e) => e.data.changes?.find((ee) => ee.key === keymatch));
}

/**
 * 
 * Returns effects with remaining uses of keymatch
 * 
 * @param {String} keymatch  MIRRORIMAGE or STONESKIN 
 * @param {Array of Object} effects array
 * @returns array of effects
 */
export function getEffectKeyWithUses(keymatch, effects) {
    const filtered = effects.filter((effect) => {
        if (!effect.disabled) {
            for (let step = 0; step < effect.data.changes.length; step++) {
                const nCount = parseInt(effect.data.changes[step].value || 0)
                return (nCount && effect.data.changes[step].key === keymatch);
            }
        }
    });
    return filtered;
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
 * @param {String} formula 
 */
export function evaluateFormulaValue(formula, data = null) {
    if (formula) {
        let fRoll;
        try {
            fRoll = new Roll(String(formula), data).roll({ async: false });
        } catch {
            return 0
        }
        return Math.round(fRoll.total); // round it off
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
    const _evaluateFormulaValue = (match, p1, offset, string) => {
        // console.log("effects.js _evaluateFormulaValue ", { match, p1, offset, string });
        let formula = p1.replace(/[\[\]]/g, '');
        return evaluateFormulaValue(formula, targetToken.actor.data.data);
    }
    const _evalKeys = (changes) => {
        changes.forEach((value, index) => {
            const regEx = new RegExp("(\\[.*\\])", "ig");
            if (changes[index].key.match(regEx)) {
                changes[index].key = changes[index].key.replace(regEx, _evaluateFormulaValue)
            }
            if (changes[index].value.match(regEx)) {
                changes[index].value = changes[index].value.replace(regEx, _evaluateFormulaValue)
            }
        })
        return changes;
    };

    console.log("effects.js applyActionEffect", { sourceActor, targetToken, action });

    // console.log("effects.js", "applyActionEffect", { ef });
    let durationRollResult;
    if (action.effect.duration.formula) durationRollResult = await new Roll(String(action.effect.duration.formula), sourceActor.data.data).roll({ async: true });
    const effectDuration = action.effect.duration.formula ? durationRollResult.total : 0
    //TODO: support apply time variables in KEY/VALUE parameters in changes using targetToken.actor.data
    // let newChanges = action.effect.changes; // loop through changes, update key/value looking for evaluation of things like "[1d8]" or [@abilities.str.value/2] sorta things.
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
        "changes": _evalKeys(duplicate(action.effect.changes)),
    }], { parent: targetToken.actor });
    const appliedEffect = Object.values(effect)[0];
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

    let deleted = false;
    try {
        deleted = await targetToken.deleteEmbeddedDocuments("ActiveEffect", [effectId]);
    } catch { }
    // console.log("effects.js", "undoEffect", { deleted });
    if (!deleted) {
        ui.notifications.error(`Unable to find effect ${effectId} on ${targetToken.name}.`);
    } else {
        ui.notifications.error(`Removed effect ${deleted.label} on ${targetToken.name}.`);
    }
}