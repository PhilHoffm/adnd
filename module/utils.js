import { ActionSheet } from "./apps/action-sheet.js";
/**
 * 
 * @param {Object} target  The object to put the action in
 * @param {Object} data    The data object location to place data in target
 * @param {String} dataPath The path in the data object to place the actions
 */
export async function createActionIn(event, target, data) {
    // console.log("utils.js", "createActionIn", "event", event);
    console.log("utils.js", "createActionIn", "target", target);
    // console.log("utils.js", "createActionIn", "data", data);

    // let actionBundle = duplicate(getProperty(target, "data.data.actions") || []);

    let actionBundle = target.getFlag("osric", "actions") || [];

    // actionBundle = Object.values(actionBundle);

    console.log("utils.js", "createActionIn", "game.system.template.Item", game.system.template.Item);

    let action = duplicate(game.system.template.Item['action']);

    console.log("utils.js", "createActionIn", "action", action);

    if (action.templates instanceof Array) {
        action.templates.forEach((t) => {
            action = mergeObject(action, game.system.template.Item.templates[t]);
        });
    }

    // add save and ability check templates into action as well, will be action[x].save/action[x].abilityCheck
    action = mergeObject(action, game.system.template.Item['saveCheck']);
    action = mergeObject(action, game.system.template.Item['abilityCheck']);
    if (!action._id) {
        action._id = randomID(16);
    }
    if (!action.id) {
        action.id = action._id;
    }
    delete action.templates;

    actionBundle.push(action);

    await target.setFlag("osric", "actions", actionBundle);
    // await target.update({ "data.actions": actionBundle });
}

export async function deleteActionIn(event, target) {
    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;
    //console.log("utils.js", "delectActionIn", "event", event);
    //console.log("utils.js", "delectActionIn", "target", target);
    //console.log("utils.js", "delectActionIn", "actionId", actionId);
    //const actionId = $(event.currentTarget).parents(".action").data("id");
    const actionId = dataset.id;

    let actionBundle = target.getFlag("osric", "actions") || [];
    // let actionBundle = duplicate(getProperty(target, "data.data.actions") || []);
    // actionBundle = Object.values(actionBundle);
    actionBundle.splice(actionId, 1);
    await target.setFlag("osric", "actions", actionBundle);
    // await target.update({ "data.actions": actionBundle });
}

export function getActionIn(target, actionId) {
    // const actionBundle = getProperty(target, "data.data.actions");
    const actionBundle = target.getFlag("osric", "actions") || [];
    console.log('utils.js', 'getActionIn', 'actionBundle', actionBundle);
    const action = actionBundle[actionId];
    return action;
}

/**
 * Open the ActionSheet window to edit a record 
 * 
 * @param {*} event 
 */
export function _onActionEdit(event) {
    event.preventDefault();
    const actionId = event.currentTarget.dataset.id;
    new ActionSheet(this.item, { actionId: actionId }).render(true);
}

