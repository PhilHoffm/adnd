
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
        const caller_line = (new Error).stack.split("\n");
        console.log(`DEBUG|${caller_line[2]}`, ...args);
    }
}