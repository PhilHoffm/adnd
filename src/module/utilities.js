
import * as effectManager from "./effects.js";

/**
 * 
 * Request a action to be performed by the connected GM
 * 
 *           utilitiesManager.runAsGM({
 *               operation: 'applyActionEffect',
 *               user: game.user.id,
 *               sourceId: source.id,
 *               targetId: target.id,
 *               sourceAction: sourceAction
 *           });
 * 
 * @param {Object} data Requested command data
 */
export function runAsGM(data = {}) {
    if (game.user.isGM) {
        runGMCommand(data);
    } else {
        const dataPacket = {
            requestId: randomID(16),
            ...data
        }
        // Emit a socket event
        game.socket.emit('system.osric', dataPacket);
    }
}

/**
 * 
 * Process the requested GM Command
 * 
 * @param {*} data Requested command data
 */
export function processGMCommand(data = {}) {
    const findGM = game.user === game.users.filter((user) => user.isGM && user.active).sort((a, b) => a.id - b.id)[0];
    if (!findGM) {
        ui.notifications.error(`No GM connected to process requested command.`);
    } else {
        if (!game.osric.runAsGMRequestIds[data.requestId]) {

            console.log("utilities.js processGMCommand", { data });

            // We do this to make sure the command is only run once if more than 
            // one GM is on the server
            game.osric.runAsGMRequestIds[data.requestId] = data.requestId;

            /**
             * "data" is serialized and deserialized so the type is lost.
             * Because of that we just exchange IDs when we need protos/etc 
             * and load them where needed
             * 
             */
            // let source = data.sourceId ? canvas.tokens.get(data.sourceId) : undefined;
            // let target = data.targetId ? canvas.tokens.get(data.targetId) : undefined;

            // const sourceActor = data.sourceActorId ? game.actors.get(data.sourceActorId) : undefined;
            // const targetActor = data.targetActorId ? game.actors.get(data.targetActorId) : undefined;
            // const targetToken = data.targetTokenId ? canvas.tokens.get(data.targetTokenId) : undefined;

            console.log("utilities.js processGMCommand", { data });

            runGMCommand(data);
        } else {
            // requestId already processed
            console.log("utilities.js", "processGMCommand", "Unknown asGM request DUPLICATE ", { data });
            ui.notifications.error(`Duplicate asGM request command.`);
        }
    }

}

async function runGMCommand(data) {

    const sourceActor = data.sourceActorId ? game.actors.get(data.sourceActorId) : undefined;
    const targetActor = data.targetActorId ? game.actors.get(data.targetActorId) : undefined;
    const targetToken = data.targetTokenId ? canvas.tokens.get(data.targetTokenId) : undefined;

    switch (data.operation) {

        case "tokenActorUpdate":
            await targetToken.actor.update(data.update);
            break;

        case "deleteActiveEffect":
            targetToken.actor.deleteEmbeddedDocuments("ActiveEffect", data.effectIds);
            break;

        case "applyActionEffect":
            await effectManager.applyActionEffect(sourceActor, targetToken, data.sourceAction, data.user);
            break;

        case "adjustTargetHealth":
            setActorHealth(targetToken.actor, data.targetHPresult);
            if (targetToken.hasActiveHUD) canvas.tokens.hud.render();
            break;

        case "unsetFlag":
            targetActor.unsetFlag("osric", data.flag.tag);
            break;

        case "setFlag":
            targetActor.setFlag("osric", data.flag.tag, data.flag.data);
            break;

        default:
            console.log("utilities.js", "processGMCommand", "Unknown asGM request ", data.operation, { data });
            break;
    };
}

/**
 * 
 * Set new health value on token.
 * 
 * @param {*} targetActor  targetActor's health to adjust
 * @param {*} value  The new value of target tokens health
 */
export async function setActorHealth(targetActor, value) {
    console.log("utilities.js", "setActorHealth", { targetActor, value });
    await targetActor.update({ "data.attributes.hp.value": value });
    // set status markers for health values
    setHealthStatusMarkers(targetActor.data);
}
/**
 * 
 * If the actor hp is at min or lower, mark them defeated
 * 
 * @param {*} actorData 
 */
async function setHealthStatusMarkers(actorData) {
    console.log("utilities.js", "setDefeatedStatus", { actorData });
    // this is something we create on the actor when dropped on map
    const myTokenId = actorData.data.tokenId;
    const thisActorsToken = myTokenId ? canvas?.tokens.get(myTokenId) : undefined;

    if (thisActorsToken) {
        const defeated = actorData.data.attributes.hp.value <= actorData.data.attributes.hp.min;
        const alreadyDown = (thisActorsToken.actor?.effects.find(e => e.getFlag("core", "statusId") === CONFIG.Combat.defeatedStatusId));
        const status = CONFIG.statusEffects.find(e => e.id === CONFIG.Combat.defeatedStatusId);
        const effect = thisActorsToken.actor && status ? status : CONFIG.controlIcons.defeated;
        console.log("utilities.js", "setDefeatedStatus", { defeated, status, effect });
        // check to see if they need defeated mark or remove defeated mark
        if ((!defeated && alreadyDown) || (defeated && !alreadyDown)) {
            await thisActorsToken.toggleEffect(effect, { overlay: true, active: defeated });
        }
    }
}


/**
 * 
 * @param {Number} slotIndex 
 * @param {String} slotType arcaneSlots or divineSlots
 * @param {Boolean} bValue  Set true or false
 */
export async function memslotSetUse(actor, slotType, slotLevel, slotIndex, bValue) {
    let memSlots = duplicate(actor.data.data.spellInfo.memorization);
    memSlots[slotType][slotLevel][slotIndex].cast = bValue;
    await actor.update({ "data.spellInfo.memorization": memSlots })
}

/**
 * 
 * @param {String} slotType  arcaneSlots or divineSlots
 * @param {Number} slotIndex 
 * 
 */
export function isMemslotUsed(actor, slotType, slotLevel, slotIndex) {
    console.log("utilitis.js", "isMemslotUsed", { actor, slotType, slotLevel, slotIndex });
    const spellUsed = actor.data.data.spellInfo.memorization[slotType][slotLevel][slotIndex]?.cast || false;
    return spellUsed;
}
