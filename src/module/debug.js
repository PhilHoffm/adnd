
/**
 * 
 * Wrapper for console.log() to only show in debug mode
 * 
 * @param  {...any} args 
 * 
 */
export function log(...args) {
    //const debugMode = game.settings.get("osric", "debugMode");
    if (game.osric.config.settings.debugMode) {
        console.log(args);
    }

}