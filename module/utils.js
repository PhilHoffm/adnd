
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

    let actionBundle = duplicate(getProperty(target, "data.data.actions") || []);

    let action = duplicate(game.system.template.Item['action']);
    if (action.templates instanceof Array) {
        action.templates.forEach((t) => {
            action = mergeObject(action, game.system.template.Item.templates[t]);
        });
    }
    // add save and ability check templates into action as well, will be action[x].save/action[x].abilityCheck
    action = mergeObject(action, game.system.template.Item['saveCheck']);
    action = mergeObject(action, game.system.template.Item['abilityCheck']);

    delete action.templates;

    actionBundle.push(action);

    await target.update({ "data.actions": actionBundle });
}

export async function deleteActionIn(event, target, data, dataPath = "data.actions") {
    console.log("utils.js", "delectActionIn", "event", event);
    console.log("utils.js", "delectActionIn", "target", target);
    console.log("utils.js", "delectActionIn", "data", data);
    console.log("utils.js", "delectActionIn", "dataPath", dataPath);

}