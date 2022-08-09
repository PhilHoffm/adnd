/**
 * 
 * Hooks
 * 
 */

import { OSRICItem } from "./item/item.js";
import { OSRIC } from './config.js';
import * as chatManager from "./chat.js";
import * as utilitiesManager from "./utilities.js";
import * as macrosManager from "./macros.js";
import * as effectManager from "./effect/effects.js";
import * as combatManager from "./combat/combat.js";
import * as dialogManager from "./dialog.js";
import * as combatTracker from "./combat/combatTracker.js";
import * as initLibrary from "./library.js"
import * as encounterManager from "./item/encounter.js";
import { actionsHUD } from "./token/token-hud.js";
import * as debug from "./debug.js";
import { addPartyTab } from "./sidebar/party.js";
import { addBrowserButton } from "./apps/item-browser.js";
import { OSRICItemBrowser } from "./apps/item-browser.js";
import { migrationChecks } from "./system/migration.js";
import { DragHandler } from "./dragHandler.js";

export default function () {
    /**
     * Hook to set default values for new actors
     */

    debug.log("hooks.js DEFAULT()");

    /**
     * 
     * Hook run on items created. 
     * 
     * We do some work here so we can see if the item is owned
     * 
     */
    Hooks.on("createItem", async (item, options, userId) => {
        if (!game.user.isGM) return;
        debug.log("hooks.js createItem", { item, options, userId });
        // if (item.type === 'spell') initLibrary.refreshWorldSpellsList();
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
    Hooks.on("preCreateActiveEffect", (effect, effectData, options, userId) => {
        // debug.log("hooks.js preCreateActiveEffect", { effect, effectData, options, userId });
    });
    Hooks.on("applyActiveEffect", (actor, effectData) => {
        if (!game.user.isGM) return;
        // debug.log("hooks.js applyActiveEffect", { actor, effectData });

        if (['character', 'npc'].includes(effectData.effect.parent.type)) {
            // if the duration.seconds has a value and startTIme is 0, set it.
            if (!effectData.effect.data.disabled && !effectData.effect.isSuppressed &&
                effectData.effect.data.duration.seconds &&
                !effectData.effect.data.duration.startTime) {
                effectData.effect.update({ 'duration.startTime': game.time.worldTime });
            }
        }
    });
    /**
     * when a update is triggered for an effect we check vision/light on token settings
     */
    Hooks.on("updateItemLocationState", (actor, item) => {
        debug.log("hooks.js updateItemLocationState", { actor, item });
        actor.updateTokenLightVision();
    });

    Hooks.on("updateActiveEffect", (effect, options, id) => {
        if (!game.user.isGM) return;
        debug.log("hooks.js updateActiveEffect", { effect, options, id });
        if (['character', 'npc'].includes(effect.parent.type)) {
            effect.parent.updateTokenLightVision();
        }
    });
    Hooks.on("createActiveEffect", (effect, options, id) => {
        if (!game.user.isGM) return;
        debug.log("hooks.js createActiveEffect", { effect, options, id });
        if (['character', 'npc'].includes(effect.parent.type)) {
            effect.parent.updateTokenLightVision();
        }
    });
    Hooks.on("deleteActiveEffect", (effect, options, id) => {
        if (!game.user.isGM) return;
        debug.log("hooks.js deleteActiveEffect", { effect, options, id });
        if (['character', 'npc'].includes(effect.parent.type)) {
            effect.parent.updateTokenLightVision();
        }
    });
    Hooks.on("preCreateToken", async function (token, tokenData, options) {
        // debug.log("Hooks:preCreateToken", { token, tokenData, options });
    });
    /**
     * Hook to run when a token is created
     */
    Hooks.on("createToken", async function (token, options, id) {
        if (!game.user.isGM) return;
        debug.log("Hooks:createToken", { token, options, id });

        if (token.actor.type === 'npc') {
            utilitiesManager.postNPCTokenCreate(token);
        }
        // debug.log("Hooks:createToken END", { token });
    });

    function playAudioDeath(rollMode = "publicroll") {
        const audioPlayTriggers = game.settings.get("osric", "audioPlayTriggers");
        const audioTriggersVolume = game.settings.get("osric", "audioTriggersVolume");
        debug.log("dice.js playAudioMelee", { rollMode, audioPlayTriggers, audioTriggersVolume })
        if (audioPlayTriggers) {
            AudioHelper.play(
                {
                    src: OSRIC.sounds.combat['death'], volume: audioTriggersVolume
                }, rollMode === 'publicroll');
        }
    }
    Hooks.on("updateToken", (token, data, options, tokenId) => {
        // console.log("hooks.js updateToken----------------------->", { token, data, options, tokenId });
        if (!game.user.isGM) {
            if (data.hasOwnProperty('x') || data.hasOwnProperty('y') || data.hasOwnProperty('hidden')) {
                // refresh ct for vision changes since x/y changed?
                // this is for when other tokens move
                // debug.log("hooks.js updateToken data", { data });
                if (game.osric.config.settings.ctShowOnlyVisible) {
                    ui.combat.render();
                }
            }
            if (data?.actorData?.data?.attributes?.hp) {
                const alreadyDown = (token.actor?.effects.find(e => e.getFlag("core", "statusId") === CONFIG.Combat.defeatedStatusId));
                const defeated = (data.actorData.data.attributes.hp.value <= 0);
                if (!alreadyDown && defeated) {
                    playAudioDeath();
                    if (game.party?.getMembers().length && !alreadyDown && defeated) {
                        game.party.addDefeatedAward(token);
                    }
                }
            }
        }
    });

    /**
     * hooks to add listeners for chat
     */
    Hooks.on("renderChatLog", (app, html, data) => {
        chatManager.chatListeners(html);
    });
    Hooks.on("renderChatPopout", (app, html, data) => {
        chatManager.chatListeners(html);
    });

    // intercept messages and show/hide buttons based on owner/isGM
    Hooks.on("renderChatMessage", (app, html, data) => {
        // debug.log("hooks.js renderChatMessage", { app, html, data });
        chatManager.renderChatMessages(app, html, data);

    });

    Hooks.on("updateActor", (actor, data, diff, id) => {
        // debug.log("hooks.js updateActor", { actor, data, diff, id });

        if (actor.type === 'npc' && data.data?.attributes) {
            if (data.data.attributes.identified || data.data.attributes.identified == false) {

                // refresh the combat-tracker with new display modes
                ui.combat.render();

                // flip through messages and update the relevant ones
                game.messages.forEach((msg) => {
                    const tokenId = msg.data.speaker.token;
                    if (actor.token.id === tokenId) {
                        //triggers renderChatMessage which updates for display modes
                        ui.chat.updateMessage(msg);
                    }
                });
            }
        }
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
        await initLibrary.default();
        // pre-create the browser so it doesn't take long time to load
        // when they click it later.
        if (!game.osric.ui?.itembrowser) {
            game.osric.ui = {
                itembrowser: new OSRICItemBrowser()
            }
            // game.osric.ui.itembrowser.render();
        }
        // generate some data used in various places


        if (!game.user.isGM) return;

        game.socket.on('system.osric', (data) => {
            // debug.log("hooks.js game.socket.on", { data });
            utilitiesManager.processGMCommand(data);
        });

        migrationChecks();

        // last thing we do is initiallize the party-tracker bits
        game.party.initializePartyTracker();

    });

    // Wait to register hotbar drop hook on ready so that modules could register earlier if they want to
    Hooks.on("hotbarDrop", (bar, data, slot) => {
        // debug.log("hooks.js hotbarDrop", { bar, data, slot });
        macrosManager.createOSRICMacro(data, slot)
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
        combatTracker._preUpdateCombat(combat, updateData, options, userId);
    });
    Hooks.on("createCombat", async (combat, updateData, options, userId) => {
        // debug.log("hooks.js Hook: createCombat START ", { combat, updateData, options, userId });
    });
    Hooks.on("updateCombat", async (combat, updateData, options, userId) => {
        // debug.log("hooks.js Hook: updateCombat START ", { combat, updateData, options, userId });
        await combatTracker._updateCombat(combat, updateData, options, userId);
    });
    Hooks.on("preDeleteCombat", async (combat, updateData, options, userId) => {
        // debug.log("hooks.js Hook: preDeleteCombat START ", { combat, updateData, options, userId });
    });
    Hooks.on("deleteCombat", async (combat, updateData, options, userId) => {
        // debug.log("hooks.js Hook: deleteCombat START ", { combat, updateData, options, userId });
    });

    //triggers when adding combatant to combat tracker. also preCreateCombatant 
    Hooks.on("createCombatant", async (combat, options, id) => {
        // debug.log("hooks.js Hook: createCombatant", { combat, options, id });
    });
    Hooks.on("updateCombatant", async (combat, options, id) => {
        // debug.log("hooks.js Hook: updateCombatant", { combat, options, id });
    });
    Hooks.on("deleteCombatant", async (combat, options, id) => {
        // debug.log("hooks.js Hook: deleteCombatant", { combat, options, id });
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

        /**
         * 
         * Handle item/coin drag/drops on tokens
         * Handle encounter drops on map
         * 
         */

        function _processActorDrop(obj) {
            const dropTarget = canvas.tokens.placeables.find((token) => {
                const maximumX = token.x + (token.hitArea?.right ?? 0);
                const maximumY = token.y + (token.hitArea?.bottom ?? 0);
                return obj.x >= token.x && obj.y >= token.y && obj.x <= maximumX && obj.y <= maximumY;
            });

            const actor = dropTarget?.actor;
            if (actor) {
                if (["character", "npc", "lootable"].includes(actor.type) && actor.sheet) {
                    actor.sheet._handleOnDrop({}, obj);
                }
            }
        }

        switch (object.type) {
            case 'Item':
                // items from lootables have data
                if (object.hasOwnProperty('data')) {
                    _processActorDrop(object);
                    return false;
                } else {
                    // items from the world/compendium do not have .data, just itemid
                    const item = await utilitiesManager.getItem(object.id);
                    if ((item?.data?.type === 'encounter')) {
                        encounterManager.encounterDrop(item, object);
                        return false;
                    } else {
                        // no a encounter item, we allow rest to fall through as normal drops to actor sheet
                        _processActorDrop(object);
                        return false;
                    }
                }
                break;

            case 'Coin':
                _processActorDrop(object);
                return false;
                break;
        }

        return true;
    });

    // dont use this but I tested it out.
    // Hooks.on("getChatLogEntryContext", chat.addChatMessageContextOptions);

    /**
     * Hook for when a token hud is rendered
     */
    Hooks.on('renderTokenHUD', async (hud, html, token) => {
    });

    /** hook triggers when user clicks on token. */
    Hooks.on('controlToken', async (token, selected) => {
        // debug.log("hooks.js controlToken", { token, selected })

        // only GM can see the quick buttons
        if (game.user.isGM)
            actionsHUD(token, selected);
    });

    Hooks.on("renderSidebar", async (app, html) => {
        // debug.log("hooks.js renderSidebar", { app, html })
        // add the partyTab
        addPartyTab(app, html);
    });

    Hooks.on("renderSidebarTab", async (app, html) => {
        // debug.log("hooks.js renderSidebarTab", { app, html })
        addBrowserButton(app, html);
    });


    //TODO add custom command lines
    Hooks.on('chatMessage', async (log, data, chatData) => {
        if (data[0] !== '/') return;

        // check for valid command line
        // if (!cfn) return;

        // try {
        //     //run valid command like
        //     cfn(args, chatData);
        //     return false;
        // }
        // catch (error) {
        //     console.error({ command, args }, error);
        // }

    });

    // hook tags for token vision updates to use for updating CT views.
    // lightingRefreshm, sightRefresh 
    Hooks.on('sightRefresh', async (sightLayer) => {
        // debug.log("hooks.js sightRefresh", { sightLayer })

        // dont need this, siteRefresh only triggers for the user, not everyone
        // sightLayer.sources.forEach((tokenObject) => {
        //     debug.log("hooks.js sightRefresh", { tokenObject }, tokenObject.object.actor.id, game.user.data.character)
        //     if (game.user.data.character === tokenObject.object.actor.id) {
        //         ui.combat.render();
        //     }
        // });
        if (!game.user.isGM) {
            if (game.osric.config.settings.ctShowOnlyVisible) {
                ui.combat.render();
            }
        }
    });

    // updateSetting compendium setting
    Hooks.on('updateSetting', async (setting, value, diff, id) => {
        // debug.log("hooks.js updateSetting", { setting, value, diff, id })
        // initLibrary.buildPackItemList();
    });

    // Hooks.on('renderOSRICLootableSheet ', async (lootable, html, data) => {
    //     debug.log("hooks.js openOSRICLootableSheet", { lootable, html })
    // });


    //hooks for when lootable sheets close for lock flags
    Hooks.on('closeOSRICLootableSheet', async (lootable, html) => {
        // debug.log("hooks.js closeOSRICLootableSheet", { lootable, html }, lootable.alreadyBeeingLooted)
        // when pc closes the loot window, remove opened flag
        if (!game.user.isGM) {
            _unlockSheet(lootable);
        }
    });
    Hooks.on('closeOSRICNPCSheet', async (lootable, html) => {
        // debug.log("hooks.js closeOSRICNPCSheet", { lootable, html }, lootable.alreadyBeeingLooted)
        // when pc closes the loot window, remove opened flag
        if (!game.user.isGM) {
            _unlockSheet(lootable);
        }
    });
    // toggle the lock flag on a lootable npc
    function _unlockSheet(sheet) {
        if (!game.user.isGM) {
            utilitiesManager.runAsGM({
                sourceFunction: 'hooks.js: _unlockSheet',
                operation: 'actorUpdate',
                user: game.user.id,
                targetTokenId: sheet.object.token.id,
                update: { 'data.opened': null },
            });
        }
    }

    //TODO add sounds for each of these
    Hooks.on("postRollAbility", (target, success, type, sourceActor) => {
        debug.log("hooks.js postAbilityRoll", { target, success, type, sourceActor });
    });

    Hooks.on("postRollSave", (target, success, type, sourceActor) => {
        debug.log("hooks.js postSaveRoll", { target, success, type, sourceActor });
    });

    Hooks.on("postRollAttack", (target, success, sourceActor, sourceItem, sourceAction) => {
        debug.log("hooks.js postAttackRoll", { target, success, sourceActor, sourceItem, sourceAction });
    });

    Hooks.on("postRollSkill", (target, success, type) => {
        debug.log("hooks.js postSkillRoll", { target, success, type });
    });


    /**
     * hook for rendering settins config
     * 
     * we add some browser/selection options for a few things
     * 
     */
    Hooks.on("renderSettingsConfig", (app, html, data) => {

        let getAudioButton = $('<button>')
            .addClass('file-picker')
            .attr('type', 'button')
            .attr('data-type', "imagevideo")
            .attr('data-target', "img")
            .attr('title', "Browse Files")
            .attr('tabindex', "-1")
            .html('<i class="fas fa-file-import fa-fw"></i>')
            .click(function (event) {
                const fp = new FilePicker({
                    type: "audio",
                    wildcard: true,
                    current: $(event.currentTarget).prev().val(),
                    callback: path => {
                        $(event.currentTarget).prev().val(path);
                    }
                });
                return fp.browse();
            });

        let parent = $('input[name="osric.initRoundSound"]', html).closest('.form-group');
        $('input[name="osric.initRoundSound"]', html).css({ 'flex-basis': 'unset', 'flex-grow': 1 }).insertAfter($('input[name="osric.playRoundSound"]', html));
        parent.remove();

        getAudioButton.clone(true).insertAfter($('input[name="osric.initRoundSound"]', html));

        parent = $('input[name="osric.initTurnSound"]', html).closest('.form-group');
        $('input[name="osric.initTurnSound"]', html).css({ 'flex-basis': 'unset', 'flex-grow': 1 }).insertAfter($('input[name="osric.playTurnSound"]', html));
        parent.remove();

        getAudioButton.clone(true).insertAfter($('input[name="osric.initTurnSound"]', html));

        //replace the string entries with audio file browser options for these
        ['audioTriggerCheckSuccess', 'audioTriggerCheckFail', 'audioTriggerMeleeHit', 'audioTriggerMeleeMiss', 'audioTriggerMeleeCrit', 'audioTriggerRangeHit', 'audioTriggerRangeMiss', 'audioTriggerRangeCrit', 'audioTriggerDeath'].forEach(settingValue => {
            getAudioButton.clone(true).insertAfter($(`input[name="osric.${settingValue}"]`, html));
        })
    });

    // TODO: The below hooks probably shouldn't be hooks, but should be in the render methods of the sheets
    // They're also pretty much identical and should be commonized.

    Hooks.on('renderActorSheet', (sheet, html, data) => {
        let entity = sheet.document.documentName;
        if (["Actor", "Item", "JournalEntry"].includes(entity)) {
            sheet.dragHandler = new DragHandler(entity, sheet, html);
        }
    });

    Hooks.on('closeActorSheet', (sheet) => {
        sheet.dragHandler?.dispose();
    });

    Hooks.on('renderItemSheet', (sheet, html, data) => {
        let entity = sheet.document.documentName;
        if (["Actor", "Item", "JournalEntry"].includes(entity)) {
            sheet.dragHandler = new DragHandler(entity, sheet, html);
        }     
    });

    Hooks.on('closeItemSheet', (sheet) => {
        sheet.dragHandler?.dispose();
    });

    Hooks.on('renderJournalSheet', (sheet, html, data) => {
        let entity = sheet.document.documentName;
        if (["Actor", "Item", "JournalEntry"].includes(entity)) {
            sheet.dragHandler = new DragHandler(entity, sheet, html);
        } 
    });

    Hooks.on('closeJournalSheet', (sheet) => {
        sheet.dragHandler?.dispose();
    });


} // end hooks initializations

