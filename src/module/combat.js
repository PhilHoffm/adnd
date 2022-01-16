/**
 * 
 * Function usually related to combat
 * 
 */
import * as utilitiesManager from "./utilities.js";
import * as debug from "./debug.js"
/**
 * 
 * Process various changes/updates for start of new round
 * 
 * @param {*} tokenDocument 
 */
export function processStartRound(tokenDocument) {
    // console.log("processStartRound tokenDocument", tokenDocument);

    // flush saveCache
    tokenDocument.unsetFlag("osric", "saveCache");
    // process Regeneration
    processRegen(tokenDocument.token);

    // process ongoing damage

}

/**
 * 
 * Adjust health for regeneration on new round
 * 
 * @param {*} token 
 */
function processRegen(token) {
    // console.log("processRegen token", token);
    if (token) {
        const regenValue = token.actor.data.data?.mods?.heal?.regen ?? 0;
        // console.log("processRegen regenValue", regenValue);
        if (regenValue) {
            utilitiesManager.adjustActorHealth(token.actor, regenValue);
        }
    }
}