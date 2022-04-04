
/**
 * 
 * Log if in debug mode
 * 
 * @param  {...any} args 
 * 
 */
export function log(...args) {
    const debugMode = game.settings?.get("osric", "debugMode") || true;
    if (debugMode) {
        console.log(`DEBUG|`, ...args);
    }
}