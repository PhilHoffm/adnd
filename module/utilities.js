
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
 * @param {Object} data 
 */
export function runAsGM(data = {}) {
    const dataPacket = {
        requestId: randomID(16),
        ...data
    }
    // Emit a socket event
    game.socket.emit('system.osric', dataPacket);
}