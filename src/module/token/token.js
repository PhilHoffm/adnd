import * as effectManager from "../effects.js";
import * as chatManager from "../chat.js";
import * as utilitiesManager from "../utilities.js";
import * as macrosManager from "../macros.js";
import * as actionManager from "../apps/action.js";
import * as initLibrary from "../library.js"


export class OSRICToken extends Token {

    /** @override */
    _onCreate(tokenData, options) {
        console.log("token.js _onCreate this", this)
        console.log("token.js _onCreate", { tokenData, options })
        new Promise((resolve, reject) => {
            super._onCreate(tokenData, options)
            console.log("token.js _onCreate bars", this.hud.bars)
            resolve();
        }).then(() => {
            if (this.actor.type === 'npc') {
                utilitiesManager.postNPCTokenCreate(this);
            }
        });



        //     // Initialize Tokens on the Sight Layer if the Token could be a vision source or emits light
        //     const refreshVision = this.data.vision && this.observer;
        //     const refreshLighting = this.emitsLight;
        //     if ( refreshVision || refreshLighting ) {
        //       this.updateSource({defer: true});
        //       canvas.perception.schedule({
        //         sight: {refresh: refreshVision},
        //         lighting: {refresh: refreshLighting}
        //       });
        //     }

        //     // Draw the object and display the new Token
        //     this.draw().then(() => {
        //       if ( !game.user.isGM && this.isOwner ) this.control({pan: true});
        //       this.visible = this.isVisible;
        //     });
        //   }
    }


}
