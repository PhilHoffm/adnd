
/**
 * 
 * Log if in debug mode
 * 
 * @param  {...any} args 
 * 
 */
export function log(...args) {
    // console.log("debug.js log", game.osric.config.settings.debugMode);
    if (game.osric?.config.settings.debugMode) {
        console.log(`DEBUG|`, ...args);
    }
}