import { OSRIC } from '../config.js';

/**
 * 
 * Action Management
 * 
 * Actions are objects on Item or Actors that are a
 * flexible system used to cast/melee/range/damage/heal/effects
 * 
 * 
 */
import { ActionSheet } from "../apps/action-sheet.js";

/**
 * Get the .actions objects on this object and return them
 * 
 * @param {Object} object 
 */
export function getActions(object) {
    console.log("action.js", "getActions", { object });
    let actionBundle = duplicate(getProperty(object, "data.data.actions") || []);
    return Object.values(actionBundle);
}

/**
 * 
 * Get a single action in object at index actionId
 * 
 * @param {Object} object  Actor/Item 
 * @param {Number} actionId Index of action to retreive 
 */
export function getAction(object, actionId) {
    console.log("action.js", "getAction", { object, actionId });
    return (getActions(object)[actionId]);
}
/**
 * 
 * Set the .actions objects to new value using actionBundle as source on object
 * 
 * @param {Object} object 
 * @param {Object} actionBundle 
 */
export async function setActions(object, actionBundle) {
    console.log("action.js", "setActions", { object, actionBundle });
    return await object.update({ "data.actions": actionBundle });
}

/**
 * 
 * This reindexes the actionBundle to take into account moves/removals/etc to maintain ordering
 * 
 * @param {*} actionBundle 
 */
function reIndexActions(actionBundle) {
    let index = 0;
    actionBundle.forEach((action) => {
        action.index = index;
        index++;
    });
}
/**
 * 
 * Manage action entries for Item or Actor 
 * 
 * @param {Object} object Item or Actor
 * @param {Number} index  The index number of the action to manipulate 
 * @param {String} actionToPerform The action to be performed, create, moveup (action order), movedown, edit or delete.
 */
export async function onManage_action(object, index, actionToPerform = 'create', actionGroup = "") {
    console.log("action.js", "onManage_action", { object, index, actionToPerform, actionGroup });

    if (actionToPerform === 'edit') {
        new ActionSheet(object, { actionId: index }).render(true);
    } else {
        let actionBundle = getActions(object);

        // console.log("item-sheet.js", "onManage_action", { item, dataset, actionToPerform, index, actionBundle });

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

                // set the default image on action to "cast" as it's the default new action type.
                action.img = OSRIC.icons.general.combat.cast;

                action.index = actionBundle.length;
                action.name = actionGroup ? actionGroup : 'New';
                actionBundle.push(action);
                break;

            case "moveup":
                if (index > 0) {
                    actionBundle.splice(index - 1, 0, actionBundle.splice(index, 1)[0]);
                    reIndexActions(actionBundle);
                }
                break;

            case "movedown":
                if (index < actionBundle.length - 1) {
                    actionBundle.splice(index + 1, 0, actionBundle.splice(index, 1)[0]);
                    reIndexActions(actionBundle);
                }
                break;

            case "edit":
                // should never get here.
                break;

            case "delete":
                actionBundle.splice(index, 1);
                reIndexActions(actionBundle);
                break;
        }

        return await setActions(object, actionBundle);
    }
}

/**
 * 
 * 
 * This allows us to have have the actions in groups that are by name. 
 * So I can then reference them by the group when pulling them into dice/chatCards.
 * 
 * Right now this requires a lot of "index" reorganizing. test out using object/key instead at somepoint?
 * 
 * @param {*} object 
 * @param {*} data 
 */
export function buildActionGroups(object, data) {
    console.log("action.js", "buildActionGroups", { object, game });
    if (object.data.data.actions) {
        let groupList = new Array();
        object.data.data.actions.forEach((action) => {
            if (!groupList.includes(action.name)) {
                groupList.push(action.name)
            }
        });

        groupList.forEach((actionName) => {
            data[actionName] = object.data.data.actions.filter((action) => { return action.name === actionName })
        });
    }

    return data;
}
