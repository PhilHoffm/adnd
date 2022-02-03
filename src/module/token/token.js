import * as effectManager from "../effects.js";
import * as chatManager from "../chat.js";
import * as utilitiesManager from "../utilities.js";
import * as macrosManager from "../macros.js";
import * as actionManager from "../apps/action.js";
import * as initLibrary from "../library.js"


export class OSRICToken extends Token {

    /** @override */
    _onCreate(tokenData, options) {
        // console.log("token.js _onCreate this", this)
        // console.log("token.js _onCreate", { tokenData, options })
        new Promise((resolve, reject) => {
            super._onCreate(tokenData, options)
            resolve();
        }).then(() => {
            if (this.actor.type === 'npc') {
                utilitiesManager.postNPCTokenCreate(this);
            }
        });
    }

}
