/**
 * 
 * Hooks
 * 
 */

import { OSRICItem } from "./item/item.js";
import * as chatManager from "./chat.js";
import * as utilitiesManager from "./utilities.js";
import * as macrosManager from "./macros.js";
import * as combatManager from "./combat.js";
import * as initLibrary from "./library.js"
import * as encounterManager from "./item/encounter.js";

export default function () {
    /**
     * Hook to set default values for new actors
     */

    // //  preCreateActor doesn't work anymore in 0.8+, I moved to createActor
    // Hooks.on("preCreateActor", (document, createData, options, userId) => {
    //   console.log("hooks.js preCreateActor createData", { document, createData, options, userId });
    // if (createData.type === "character") {
    //   console.log("hooks.js", "createActor", "createData:PC");
    //   mergeObject(createData,
    //     {
    //       "token.bar1": { "attribute": "attributes.hp" },           // Default Bar 1 to hp
    //       "token.displayName": CONST.TOKEN_DISPLAY_MODES.ALWAYS,    // Default display name to be on always
    //       "token.displayBars": CONST.TOKEN_DISPLAY_MODES.ALWAYS,    // Default display bars to be on always
    //       "token.disposition": CONST.TOKEN_DISPOSITIONS.FRIENDLY,   // Default disposition to friendly
    //       "token.name": createData.name                             // Set token name to actor name
    //     });
    //   // Default characters to HasVision = true and Link Data = true
    //   createData.token.vision = true;
    //   createData.token.actorLink = true;
    // } else if (createData.type === "npc") {
    //   // NPC settings
    //   console.log("hooks.js", "createActor", "createData:NPC");
    //   mergeObject(createData,
    //     {
    //       "token.bar1": { "attribute": "attributes.hp" },                 // Default Bar 1 to hp
    //       "token.displayName": CONST.TOKEN_DISPLAY_MODES.ALWAYS,          // Default display name to be on always for owner
    //       "token.displayBars": CONST.TOKEN_DISPLAY_MODES.OWNER,           // Default display bars to be on always for owner
    //       "token.disposition": CONST.TOKEN_DISPOSITIONS.HOSTILE,          // Default disposition to hostile
    //       "token.name": createData.name                                   // Set token name to actor name
    //     }, { insertValues: true });                                       // sometimes npcs dont have token.bar1, this makes sure it is created
    // }

    //   document.data.update(createData);
    // });

    /**
     * 
     * Hook run on items created. 
     * 
     * We do some work here so we can see if the item is owned
     * 
     */
    Hooks.on("createItem", async (createData, options, userId) => {
        // console.log("hooks.js createItem", { createData, options, userId });

        if (createData.isOwned) {
            // set quantity to 1 if it's set to 0
            // console.log("hooks.js createItem createData.actor", createData.actor);
            if (!createData.data.data.quantity) {
                createData.data.data.quantity = 1;
            }
            // look for inventory items, set default equip state
            if (!game.osric.config.nonInventoryTypes.includes(createData.data.type)) {
                switch (createData.data.type) {
                    case 'armor':
                    case 'weapon':
                        createData.data.data.location.state = game.osric.library.const.location.EQUIPPED;
                        break;
                    default:
                        createData.data.data.location.state = game.osric.library.const.location.CARRIED;
                        break;
                }
            }
        }


    });
    /**
     * Hook to set defaults for new items
     * 
     */
    Hooks.on("preCreateItem", async (createData, options, userId) => {
        // console.log("hooks.js preCreateItem", { createData, options, userId });
    });

    /**
     * This is for ActiveEffect mode CUSTOM, not used yet
     */
    Hooks.on("applyActiveEffect", (actor, effectData) => {
        // console.log("hooks.js applyActiveEffect", { actor, effectData });
    });

    Hooks.on("preCreateToken", async function (token, tokenData, options) {
        console.log("Hooks:preCreateToken", { token, tokenData, options });


        console.log("Hooks:preCreateToken END");
    });
    /**
     * Hook to run when a token is created
     */
    Hooks.on("createToken", async function (token, options, id) {
        console.log("Hooks:createToken", { token, options, id });

        // if (token.actor.type === 'npc') {
        //     utilitiesManager.postNPCTokenCreate(token);
        // }

        // console.log("Hooks:createToken END", { token });
    });

    /**
     * hooks to add listeners for chat
     */
    Hooks.on("renderChatLog", (app, html, data) => OSRICItem.chatListeners(html));
    Hooks.on("renderChatPopout", (app, html, data) => OSRICItem.chatListeners(html));

    // intercept messages and show/hide buttons based on owner/isGM
    Hooks.on("renderChatMessage", (app, html, data) => {

        chatManager.setVisibilityChatActionButtons(app, html, data);

    });

    /**
     * 
     * Hook to capture socket requests to run action as GM
     * 
     */
    Hooks.on("ready", async () => {
        console.log("hooks.js Hook:ready");
        game.socket.on('system.osric', (data) => {
            console.log("hooks.js game.socket.on", { data });
            utilitiesManager.processGMCommand(data);
        });

        // Wait to register hotbar drop hook on ready so that modules could register earlier if they want to
        Hooks.on("hotbarDrop", (bar, data, slot) => macrosManager.createOSRICMacro(data, slot));

        await initLibrary.default();
    });

    /**
     * 
     * A hook event that fires whenever the contents of a Compendium pack were modified.
     * This hook fires for all connected clients after the update has been processed.
     * 
     */
    Hooks.on("updateCompendium", (object, documents, options, userId) => {
        // console.log("hooks.js Hook:updateCompendium", { object, documents, options, userId });

        initLibrary.default();

        //
        // for (const actor of game.actors) {
        //     if (actor.hasSpellSlots && actor.sheet && actor.sheet.rendered) {
        //         actor.sheet.render(true); //refresh sheet since compendiums were updated and a spell might be gone/added
        //     }
        // }
    });

    /**
     *  Hover over token hook
     */
    // Hooks.on("hoverToken", async function(tokenData,onControl) {
    //   // console.log("Hooks:hoverToken",{tokenData, onControl});
    //   // token.actor.data.data.attributes.hp.value = 15;
    //   // token.actor.data.data.attributes.hp.max = 15;

    //   console.log("hoverToken:token",{tokenData});
    // })

    // /**
    //  * Hook for macros on items
    //  */
    // Hooks.once("ready", async function () {
    //   // Wait to register hotbar drop hook on ready so that modules could register earlier if they want to
    //   Hooks.on("hotbarDrop", (bar, data, slot) => macrosManager.createOSRICMacro(data, slot));
    // });

    /**
     * Hook to manage start of new combat turn
     * 
     */
    Hooks.on("preUpdateCombat", (combat, data) => {
        // console.log("hooks.js Hook: preUpdateCombat 1 ", { combat, data });
        // combat.combatants.forEach(entry => {
        //     // clear saveCache
        //     console.log("hooks.js Hook: preUpdateCombat 2 entry.actor.token", entry.actor.token);
        //     entry.actor.token.unsetFlag("osric", "saveCache");
        //     //
        //     combatManager.processRegen(entry.actor.token);
        // });
        console.log("hooks.js Hook: preUpdateCombat 3 END");
    });

    Hooks.on("updateCombat", (combat, data, options) => {
        console.log("hooks.js Hook: updateCombat START ", { combat, data, options });

        if (data.round > 0) {
            console.log("hooks.js Hook: updateCombat ROUND");
            combat.combatants.forEach(entry => {
                // clear saveCache
                console.log("hooks.js Hook: updateCombat 2 entry", entry);
                combatManager.processStartRound(entry);
            });
        } else if (data.turn > 0) {
            // track turn stuff
            console.log("hooks.js Hook: updateCombat TURN");
        } else {
            console.log("hooks.js Hook: updateCombat ?????");
        }
        console.log("hooks.js Hook: updateCombat 4 END");
    });
    /**
     * 
     * If needed you can manipulate data in updatedData before it's
     * sent to .update() and not trigger an additional derivedData() event
     * 
     */
    Hooks.on("preUpdateActor", (actor, updatedData) => {
        // console.log("hooks.js Hook: preUpdateActor", { actor, updatedData });

        // if (updatedData.data.spellInfo) {
        //   console.log("hooks.js", "Hook: preUpdateActor spellInfo", updatedData.data.spellInfo);
        //   const slotBundle = actor.buildSpellInfoBundle(updatedData);
        //   updatedData.data.spellInfo = slotBundle;
        // }

        // console.log("hooks.js", "Hook: preUpdateActor __END");
    });

    //     * Seems to be gone now in 0.9+
    // Hooks.on("updateActiveEffect", (actor, updatedData) => {
    //     console.log("hooks.js Hook: updateActiveEffect", { actor, updatedData });

    //     // const slotBundle = actor.buildSpellInfoBundle(actor.data);
    //     // actor.update({ "data.spellInfo": slotBundle });

    //     // console.log("hooks.js", "Hook: updateActiveEffect __END");
    // });

    /**
     * Hook to capture the drop item on actor sheet
     * 

     */
    Hooks.on("dropActorSheetData", async function (actor, actorSheet, item) {
        console.log("Hooks:dropActorSheetData", { actor, actorSheet, item });
    });

    /**
     * When something dropped on canvas
     */
    Hooks.on("dropCanvasData", async function (canvas, object) {
        console.log("Hooks:dropCanvasData", { canvas, object });

        switch (object.type) {

            case 'Item':
                const item = game.items.get(object.id);
                console.log("Hooks:dropCanvasData", { item });
                if (item) {
                    switch (item.type) {
                        case 'encounter':
                            encounterManager.encounterDrop(item, object);
                            break;
                    }
                }
                break;

        }

    });


}