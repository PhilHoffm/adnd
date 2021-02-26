
/**
 * 
 * Request a action to be performed by the connected GM
 * 
 *        utilitiesManager.runAsGM({
 *           operation: 'applyEffect',
 *           user: game.user.id,
 *           actor: actor,
 *           actionEffect: actionEffect,
 *           targetsByID: targetsByTokenID
 *         })
 * 
 * @param {Object} data Requested command data
 */
export function runAsGM(data = {}) {
    const dataPacket = {
        requestId: randomID(16),
        ...data
    }
    // Emit a socket event
    game.socket.emit('system.osric', dataPacket);
}

/**
 * 
 * Process the requested GM Command
 * 
 * @param {*} data Requested command data
 */
export function processGMCommand(data = {}) {
    if (!game.osric.runAsGMRequestIds[data.requestId]) {
        // We do this to make sure the command is only run once if more than 
        // one GM is on the server
        game.osric.runAsGMRequestIds[data.requestId] = data.requestId;

        switch (data.operation) {
            case "applyActionEffect":
                /**
                 * "data" is serialized and deserialized so the type is lost.
                 * Because of that we just exchange IDs when we need protos/etc 
                 * and load them where needed
                 * 
                 */
                let source = canvas.tokens.get(data.sourceId);
                let target = canvas.tokens.get(data.targetId);

                console.log("utilities.js", "processGMCommand", { data, source, target });

                effectManager.applyActionEffect(source, target, data.sourceAction, data.user);
                break;

            //TODO allow players to apply damage to their targets

            default:
                console.log("utilities.js", "processGMCommand", "Unknown asGM request ", data.operation, { data });
                break;
        };
    } else {
        // requestId already processed
        console.log("utilities.js", "processGMCommand", "Unknown asGM request DUPLICATE ", { data });
    }
}