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
import * as combatManager from "./combat/combat.js";
import * as initLibrary from "./library.js"
import * as encounterManager from "./item/encounter.js";
import * as debug from "./debug.js";

export default function () {
    /**
     * Hook to set default values for new actors
     */

    debug.log("hooks.js DEFAULT()");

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
    Hooks.on("createItem", async (item, options, userId) => {
        debug.log("hooks.js createItem", { item, options, userId });
        debug.log("hooks.js createItem", game.user.isGM);
        if (!game.user.isGM) return;

        if (item.type === 'spell') initLibrary.refreshWorldSpellsList();

        item.postCreateItem();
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
        // console.log("Hooks:preCreateToken", { token, tokenData, options });
        // console.log("Hooks:preCreateToken END");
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
        // console.log("hooks.js Hook:ready");
        game.socket.on('system.osric', (data) => {
            // console.log("hooks.js game.socket.on", { data });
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
    Hooks.on("preUpdateCombat", (combat, updateData, options, userId) => {
        // console.log("hooks.js Hook: preUpdateCombat", { combat, updateData, options, userId });
        combatManager._preUpdateCombat(combat, updateData, options, userId);
    });
    Hooks.on("updateCombat", async (combat, updateData, options, userId) => {
        // console.log("hooks.js Hook: updateCombat START ", { combat, updateData, options, userId });
        await combatManager._updateCombat(combat, updateData, options, userId);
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
    Hooks.on("dropActorSheetData", async function (targetActor, targetSheet, itemData) {
        debug.log("Hooks:dropActorSheetData", { targetActor, targetSheet, itemData });

        // if loot item we need to manage
        if (itemData.loot) {
            itemData.data.data.quantity = 1;
            const token = await fromUuid(itemData.actorUuid);
            const actor = token.actor;
            // item coming from actor
            if (actor) {
                // check quantity?
                const item = await actor.getEmbeddedDocument("Item", itemData.itemId);
                const itemCount = (parseInt(item.data.data.quantity) || 0) - 1;
                if (itemCount <= 0) {
                    // actor.deleteEmbeddedDocuments("Item", [itemData.itemId]);
                    utilitiesManager.runAsGM({
                        operation: 'deleteEmbeddedDocuments',
                        user: game.user.id,
                        targetTokenId: token.id,
                        targetItemId: itemData.itemId,
                    });
                } else {
                    // update the removed quantity
                    utilitiesManager.runAsGM({
                        operation: 'itemUpdate',
                        user: game.user.id,
                        targetTokenId: token.id,
                        targetItemId: itemData.itemId,
                        update: { 'data.quantity': itemCount },
                    });
                    // item.update({ 'data.quantity': itemCount });
                }
            }
        }

        return true; // let super continue
    });

    /**
     * When something dropped on canvas
     */
    Hooks.on("dropCanvasData", async function (canvas, object) {
        // console.log("Hooks:dropCanvasData", { canvas, object });

        switch (object.type) {

            case 'Item':
                const item = game.items.get(object.id);
                // console.log("Hooks:dropCanvasData", { item });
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
        // const actor = game.actors.get(token.actorId);
        const actor = hud.object.actor;
        debug.log("hooks.js renderTokenHUD START", { hud, html, token, actor })
        // debug.log("hooks.js renderTokenHUD html parent 1", html.parent().parent())
        // debug.log("hooks.js renderTokenHUD html ownerDoc", html[0].ownerDocument)
        // debug.log("hooks.js renderTokenHUD html parentNode", html[0].ownerDocument.querySelector('#ui-bottom'))
        // const topParent = html.parent().parent();
        const doc = html[0].ownerDocument;
        const footer = html[0].ownerDocument.querySelector('#ui-bottom');
        // debug.log("hooks.js renderTokenHUD html footer", footer)

        // see if previous actions exist and if so remove them
        const previousActions = footer.querySelector('.action-buttons-menu');
        if (previousActions) previousActions.remove();

        // add weapon & skill section
        const weaponsDisplay = await renderTemplate('systems/osric/templates/parts/actor/weaponlist-block-mini.hbs',
            {
                actor: actor,
                data: actor.data.data,
            })
        const skillsDisplay = await renderTemplate('systems/osric/templates/parts/actor/skills-block-mini.hbs',
            {
                actor: actor,
                data: actor.data.data,
            })
        // html.find('div.right').append(weaponsDisplay);
        // html.find('div.left').append(skillsDisplay);

        // html.find('.chatCard-roll').click((event) => {
        //     actor.sheet._itemChatRoll.bind(actor.sheet)(event);
        // });


        // if (!actor.sheet.rendered) {
        //     const sheet = actor.sheet.render(true);
        //     sheet.close();
        // }
        // add spell memorization section
        const spellsDisplay = await renderTemplate('systems/osric/templates/parts/actor/memorization-block-mini.hbs',
            {
                actor: actor,
                data: actor.data.data,
            })
        // html.find('div.left').prepend(spellsDisplay);
        // html.find('.spellCard-roll').click((event) => {
        //     actor.sheet._itemChatRoll.bind(actor.sheet)(event);
        // });


        // add a action based selection to TokenHUD when right clicked for quick access
        const actionsDisplay = await renderTemplate('systems/osric/templates/parts/actor/actions-block-list-mini.hbs',
            {
                actor: actor,
                data: actor.data.data,
                actions: actor.data.data.actions,
                actionList: actor.data.data.actionList,
                actionCount: Object.keys(actor.data.data.actionList).length
            })

        // html.find('div.right').prepend(actionsDisplay);
        // html.find('.actionCard-roll').click((event) => {
        //     actor.sheet._actionChatRoll.bind(actor.sheet)(event);
        // });

        // add a actorID tag so we can compare. If they click from one token to another display doesnt change
        let actionButtonText = `<ol class="action-buttons-menu" data-id="${actor.id}">`;
        const actionHTMLText = actionButtonText.concat(
            `<li>`, skillsDisplay, `</li>`,
            `<li>`, weaponsDisplay, `</li>`,
            `<li>`, spellsDisplay, `</li>`,
            `<li>`, actionsDisplay, `</li>`,
            `</ol>`)
        const allActionsHTML = footer.insertAdjacentHTML('afterbegin', actionHTMLText);
        // const allActionsHTMLstart = footer.insertAdjacentHTML('afterbegin', `<ol class="action-buttons-menu" data-id="${actor.id}">`);
        // const skillsHTML = footer.insertAdjacentHTML('afterbegin', skillsDisplay)
        // const weaponsHTML = footer.insertAdjacentHTML('afterbegin', weaponsDisplay)
        // const spellsHTML = footer.insertAdjacentHTML('afterbegin', spellsDisplay)
        // const actionCardHTML = footer.insertAdjacentHTML('afterbegin', actionsDisplay)
        // const allActionsHTMLend = footer.insertAdjacentHTML('afterbegin', `</ol>`);

        // weapon/skills
        const charCardRoll = footer.querySelectorAll(".chatCard-roll");
        charCardRoll.forEach(chatCard => {
            chatCard.addEventListener("click", event => {
                actor.sheet._itemChatRoll.bind(actor.sheet)(event);
            });
        });

        // memslots
        const spellCardRoll = footer.querySelectorAll(".spellCard-roll");
        spellCardRoll.forEach(spellCard => {
            spellCard.addEventListener("click", event => {
                actor.sheet._itemChatRoll.bind(actor.sheet)(event)
            });
        });

        // actions
        const actionCardRoll = footer.querySelectorAll(".actionCard-roll");
        actionCardRoll.forEach(actionCard => {
            actionCard.addEventListener("click", event => {
                actor.sheet._actionChatRoll.bind(actor.sheet)(event)
            });
        });

        // store blocks we made so we can remove
        const allActions = footer.querySelector('.action-buttons-menu');
        // const actorDataHTML = footer.insertAdjacentHTML('afterbegin', `<div class="mini-hud-actor-id" data-id="${actor.id}"></div>`);
        // const actorEl = footer.querySelector('.mini-hud-actor-id');
        const actorId = allActions.dataset.id;

        // const mal = footer.querySelector('.mini-actions-list');
        // const mwl = footer.querySelector('.mini-weapon-list');
        // const msl = footer.querySelector('.mini-spells-list');
        // const mskl = footer.querySelector('.mini-skills-list');

        const observer = new MutationObserver(function (mutations) {
            mutations.forEach(function (mutationRecord) {
                const ele = footer.querySelector('.action-buttons-menu');
                const menuList = footer.querySelectorAll(".action-buttons-menu");
                const id = ele.dataset.id;
                // if the new id doesnt match the old, nuke
                const switchedActors = (id != actorId);
                // (switchedActors || (!menuList || menuList.length > 1)) ||
                if (
                    (mutationRecord.target?.[mutationRecord.attributeName]?.display &&
                        mutationRecord.target[mutationRecord.attributeName].display === 'none')) {
                    // debug.log('hooks.js renderTokenHUD style', mutationRecord.target?.[mutationRecord.attributeName]?.display);
                    allActions.remove();
                    // mal.remove();
                    // mwl.remove();
                    // msl.remove();
                    // mskl.remove();
                    observer.disconnect();
                }
            });
        });
        // now we monitor the style for token-hud "display" and if it's set to none we clean up as the token-hud is hidden
        const tokenHudElement = doc.getElementById('token-hud')
        observer.observe(tokenHudElement, { attributes: true, attributeFilter: ['style'], childList: true, subtree: true });
    });


}