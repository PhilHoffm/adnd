export class SocketManager {

    /**
     * 
     * Handle socketed communications
     * 
     * type: String name of type of socketNotify
     * 
     * sendUserId: game.user.id of sender
     * targetUserId: game.user.id target
     * 
     * @param {*} context 
     */
    static async socketedCommunication(context) {
        switch (context.type) {
            // request received to target a token
            case "TargetToken": {
                if (game.user.id === context.targetUserId) {
                    const shiftKey = context.shiftKey;
                    const targetToken = canvas.tokens.get(context.tokenId);
                    // console.log("sockets.js socketedCommunication", { context, shiftKey, targetToken })
                    targetToken.setTarget(true, { user: game.user, releaseOthers: !shiftKey, groupSelection: true });
                    if (ui?.combat?.rendered)
                        ui.combat.render();

                }

            }
                break;
        }
    }

    /**
     * 
     * Send notification to sockets for target.user.id and process an action
     * 
     * @param {String} senderUserId game.user.id
     * @param {String} targetUserId target.user.id
     * @param {String} type 'TargetToken'
     * @param {Object} context {shiftKey: event.shiftKey, tokenId: targetToken.id}
     * @returns 
     */
    static notify(senderUserId, targetUserId, type = '', context = {}) {
        console.log("sockets.js socketNotify", { senderUserId, targetUserId, type, context });

        if (!senderUserId || !targetUserId || !type) return;

        const dataPacket = {
            requestId: randomID(16),
            type: type,

            senderUserId: senderUserId,
            targetUserId: targetUserId,

            ...context
        }
        // Emit a socket event
        game.socket.emit('system.ars', dataPacket);
    }

} // end SocketManager