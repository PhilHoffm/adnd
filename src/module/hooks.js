/**
 * 
 * Hooks
 * 
 */

import { OSRICItem } from "./item/item.js";
import * as chatManager from "./chat.js";
import * as utilitiesManager from "./utilities.js";
import * as macrosManager from "./macros.js";
import * as chat from "./chat.js";
import * as effectManager from "./effect/effects.js";
import * as combatManager from "./combat/combat.js";
import * as initLibrary from "./library.js"
import * as encounterManager from "./item/encounter.js";
import { hudActions } from "./token/token-hud.js";
import * as debug from "./debug.js";
import { addPartyTab } from "./sidebar/party.js";
import { migrationChecks } from "./system/migration.js";

export default function () {
    /**
     * Hook to set default values for new actors
     */

    debug.log("hooks.js DEFAULT()");

    // //  preCreateActor doesn't work anymore in 0.8+, I moved to createActor
    // Hooks.on("preCreateActor", (document, createData, options, userId) => {
    //   debug.log("hooks.js preCreateActor createData", { document, createData, options, userId });
    // if (createData.type === "character") {
    //   debug.log("hooks.js", "createActor", "createData:PC");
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
    //   debug.log("hooks.js", "createActor", "createData:NPC");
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
    Hooks.on("createItem", async (item, options, userId) => {
        debug.log("hooks.js createItem", { item, options, userId });
        if (!item.isOwner) return;

        if (item.type === 'spell') initLibrary.refreshWorldSpellsList();

        item.postCreateItem();
    });
    /**
     * Hook to set defaults for new items
     * 
     */
    Hooks.on("preCreateItem", async (createData, options, userId) => {
        // debug.log("hooks.js preCreateItem", { createData, options, userId });
    });

    /**
     * This is for ActiveEffects
     */
    Hooks.on("applyActiveEffect", (actor, effectData) => {
        debug.log("hooks.js applyActiveEffect", { actor, effectData });
        if (['character', 'npc'].includes(effectData.effect.parent.type)) {
            debug.log("hooks.js applyActiveEffect========", effectData.effect.parent);
            // if the duration.seconds has a value and startTIme is 0, set it.
            if (!effectData.effect.data.disabled &&
                effectData.effect.data.duration.seconds &&
                !effectData.effect.data.duration.startTime) {
                effectData.effect.update({ 'duration.startTime': game.time.worldTime });
            }
            effectData.effect.parent.updateTokenLightVision();
        }
    });
    Hooks.on("createActiveEffect", (effect, options, id) => {
        debug.log("hooks.js createActiveEffect", { effect, options, id });
        if (['character', 'npc'].includes(effect.parent.type)) {
            debug.log("hooks.js createActiveEffect========", effect.parent);
            effect.parent.updateTokenLightVision();
        }

    });
    Hooks.on("deleteActiveEffect", (effect, options, id) => {
        debug.log("hooks.js deleteActiveEffect", { effect, options, id });
        if (['character', 'npc'].includes(effect.parent.type)) {
            debug.log("hooks.js deleteActiveEffect=====", effect.parent);
            effect.parent.updateTokenLightVision();
        }
    });



    Hooks.on("preCreateToken", async function (token, tokenData, options) {
        // debug.log("Hooks:preCreateToken", { token, tokenData, options });
        // debug.log("Hooks:preCreateToken END");
    });
    /**
     * Hook to run when a token is created
     */
    Hooks.on("createToken", async function (token, options, id) {
        debug.log("Hooks:createToken", { token, options, id });

        if (!game.user.isGM) return;

        if (token.actor.type === 'npc') {
            utilitiesManager.postNPCTokenCreate(token);
        }
        // debug.log("Hooks:createToken END", { token });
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
     * Do anything after initialization but before "ready"
     */
    Hooks.once('setup', function () {
    });

    /**
     * 
     * Hook to capture socket requests to run action as GM
     * 
     */
    Hooks.on("ready", async () => {
        // debug.log("hooks.js Hook:ready");

        migrationChecks();

        game.socket.on('system.osric', (data) => {
            // debug.log("hooks.js game.socket.on", { data });
            utilitiesManager.processGMCommand(data);
        });

        // Wait to register hotbar drop hook on ready so that modules could register earlier if they want to
        Hooks.on("hotbarDrop", (bar, data, slot) => macrosManager.createOSRICMacro(data, slot));

        await initLibrary.default();

        // last thing we do is initiallize the party-tracker bits
        game.party.initializePartyTracker();
    });

    /**
     * 
     * A hook event that fires whenever the contents of a Compendium pack were modified.
     * This hook fires for all connected clients after the update has been processed.
     * 
     */
    Hooks.on("updateCompendium", (object, documents, options, userId) => {
        // debug.log("hooks.js Hook:updateCompendium", { object, documents, options, userId });

        // we've disabled the compendium cache method
        // initLibrary.default();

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
    //   // debug.log("Hooks:hoverToken",{tokenData, onControl});
    //   // token.actor.data.data.attributes.hp.value = 15;
    //   // token.actor.data.data.attributes.hp.max = 15;

    //   debug.log("hoverToken:token",{tokenData});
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
    Hooks.on("preUpdateCombat", (combat, updateData, options, userId) => {
        // debug.log("hooks.js Hook: preUpdateCombat", { combat, updateData, options, userId });
        combatManager._preUpdateCombat(combat, updateData, options, userId);
    });
    Hooks.on("updateCombat", async (combat, updateData, options, userId) => {
        // debug.log("hooks.js Hook: updateCombat START ", { combat, updateData, options, userId });
        await combatManager._updateCombat(combat, updateData, options, userId);
    });

    //triggers when adding combatant to combat tracker. also preCreateCombatant 
    Hooks.on("createCombatant", async (combat, options, id) => {
        debug.log("hooks.js Hook: createCombatant", { combat, options, id });

        // to refresh initiative indicator
        if (combat.token.actor.type === 'character') {
            combat.token.actor.reRender();
        }
    });
    Hooks.on("deleteCombatant", async (combat, options, id) => {
        debug.log("hooks.js Hook: deleteCombatant", { combat, options, id });

        // to refresh initiative indicator
        if (combat.token.actor.type === 'character') {
            combat.token.actor.reRender();
        }
    });

    Hooks.on("updateWorldTime", async (worldTime, advanceTime) => {
        debug.log("hooks.js Hook: updateWorldTime", { worldTime, advanceTime });
        if (game.user.isGM) {
            effectManager.manageEffectExpirations(worldTime);
        }
    });
    /**
     * 
     * If needed you can manipulate data in updatedData before it's
     * sent to .update() and not trigger an additional derivedData() event
     * 
     */
    Hooks.on("preUpdateActor", (actor, updatedData) => {
        // debug.log("hooks.js Hook: preUpdateActor", { actor, updatedData });

        // if (updatedData.data.spellInfo) {
        //   debug.log("hooks.js", "Hook: preUpdateActor spellInfo", updatedData.data.spellInfo);
        //   const slotBundle = actor.buildSpellInfoBundle(updatedData);
        //   updatedData.data.spellInfo = slotBundle;
        // }

        // debug.log("hooks.js", "Hook: preUpdateActor __END");
    });

    /**
     * Hook to capture the drop item on actor sheet
     * 

     */
    // Hooks.on("dropActorSheetData", async function (targetActor, targetSheet, itemData) {
    // debug.log("Hooks:dropActorSheetData", { targetActor, targetSheet, itemData });
    // return true; // let super continue
    // });

    /**
     * When something dropped on canvas
     */
    Hooks.on("dropCanvasData", async function (canvas, object) {
        debug.log("Hooks:dropCanvasData", { canvas, object });

        switch (object.type) {

            case 'Item':
                const item = game.items.get(object.id);
                // debug.log("Hooks:dropCanvasData", { item });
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

    // dont use this but I tested it out.
    // Hooks.on("getChatLogEntryContext", chat.addChatMessageContextOptions);

    /**
     * Hook for when a token hud is rendered
     */
    Hooks.on('renderTokenHUD', async (hud, html, token) => {
        hudActions(hud, html, token);
    });

    Hooks.on("renderSidebar", async (app, html) => {
        // debug.log("hooks.js renderSidebar", { app, html })

        // add the partyTab
        addPartyTab(app, html);
    });

    Hooks.on("renderSidebarTab", async (app, html) => {
        // debug.log("hooks.js renderSidebarTab", { app, html })
    });

} // end hooks initializations