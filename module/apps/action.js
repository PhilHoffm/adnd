import { ActionSheet } from "../apps/action-sheet.js";
/**
 * Get the actions for this object
 * 
 */
function _getActions(object) {
    console.log("action.js", "_getActions", { object });
    let actionBundle = duplicate(getProperty(object, "data.data.actions") || []);
    return Object.values(actionBundle);
}

export async function _setActions(object, actionBundle) {
    console.log("action.js", "_setActions", { object, actionBundle });
    return await object.update({ "data.actions": actionBundle });
}

export async function _onManage_action(object, index, actionToPerform) {
    console.log("action.js", "_onManage_action", { object, index, actionToPerform });

    if (actionToPerform === 'edit') {
        new ActionSheet(object, { actionId: index }).render(true);
    } else {
        let actionBundle = _getActions(object);

        // console.log("item-sheet.js", "_onManage_action", { item, dataset, actionToPerform, index, actionBundle });

        switch (actionToPerform) {
            case "create":
                let action = duplicate(game.system.template.Item['action']);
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
                break;

            case "moveup":
                if (index > 0) {
                    actionBundle.splice(index - 1, 0, actionBundle.splice(index, 1)[0]);
                }
                break;

            case "movedown":
                if (index < actionBundle.length - 1) {
                    actionBundle.splice(index + 1, 0, actionBundle.splice(index, 1)[0]);
                }
                break;

            case "edit":
                // should never get here.
                break;

            case "delete":
                actionBundle.splice(index, 1);
                break;
        }

        return await _setActions(object, actionBundle);
    }
}
