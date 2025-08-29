/**
 *
 * Hooks
 *
 */

import { ARS } from './config.js';
import { ARSItem } from './item/item.js';
import { ARSActor } from './actor/actor.js';
import * as chatManager from './chat.js';
import * as utilitiesManager from './utilities.js';
import * as gmTools from './tools/gmtools.mjs';
import * as macrosManager from './macros.js';
import * as effectManager from './effect/effects.js';
import * as dialogManager from './dialog.js';
import * as initLibrary from './library.js';
import * as encounterUtilities from './utilities/encounters.mjs';

import * as debug from './debug.js';
import { ARSItemBrowserManagerV2, ARSItemBrowserV2 } from './apps/item-browserv2.mjs';
import { ARSActorBrowserManagerV2, ARSActorBrowserV2 } from './apps/actor-browserv2.mjs';
import { addTradeButton } from './apps/item-trade.js';
import { ARSCombatHUD } from './apps/combat-hudv2.mjs';
import { migrationChecks, changeLogChecks } from './system/migration.js';
import { ImportManager } from './apps/import-tools.js';
import { SocketManager } from './sockets.js';
import { Enrichers } from './text-enrichers.js';
import { ReminderManagerApp } from './desktop/reminders.mjs';
import * as canvasUtilities from './utilities/canvas.mjs';
import * as dataUtilities from './utilities/data.mjs';

/**
 * Initializes and registers various Foundry VTT hooks for the Advanced Roleplay System (ARS).
 *
 * This module sets up hooks to handle actor and item creation, active effect application,
 * chat message rendering, socket communication, and other game-related events.
 *
 * Hooks include:
 * - `createItem`: Handles post-creation logic for items.
 * - `applyActiveEffect`: Manages active effect durations for actors.
 * - `renderChatMessageHTML`: Customizes chat message rendering.
 * - `setup`: Placeholder for setup logic before the "ready" hook.
 * - `ready`: Initializes ARS-specific UI components, socket listeners, and settings.
 * - `getSceneControlButtons`: Adds custom scene control buttons for reminders and party tracking.
 * - `hotbarDrop`: Handles macro creation when items are dropped on the hotbar.
 * - `updateWorldTime`: Manages effect expirations and reminders based on world time updates.
 * - `arsUpdateToken`: Updates token data with a delay.
 * - `arsUpdateActor`: Updates actor data with a delay.
 * - `dropCanvasData`: Handles item and coin drops on the canvas and processes actor drops.
 * - `controlToken`: Activates the combat HUD for selected tokens.
 * - `renderActorDirectory`: Adds custom buttons to the actor directory.
 * - `renderItemDirectory`: Adds custom buttons to the item directory.
 * - `renderRollTableDirectory`: Adds custom buttons to the roll table directory.
 * - `renderPlayers`: Adds a trade request button to the players' sidebar.
 * - `chatMessage`: Captures and processes custom chat commands (e.g., `/loadscene`).
 * - `sightRefresh`: Updates the combat tracker view based on token vision.
 * - `updateSetting`: Updates the system variant attribute on the document body.
 * - `postRollAbility`: Placeholder for post-ability roll logic.
 * - `postRollSave`: Placeholder for post-save roll logic.
 * - `postRollAttack`: Placeholder for post-attack roll logic.
 * - `postRollSkill`: Placeholder for post-skill roll logic.
 *
 * This module is designed to enhance the gameplay experience by providing
 * additional functionality and customization options for the ARS system.
 */
export default function () {
    /**
     * Hook to set default values for new actors
     */

    console.log('hooks.js DEFAULT()');

    /**
     *
     * Hook run on items created.
     *
     * We do some work here so we can see if the item is owned
     *
     */
    Hooks.on('createItem', (item, options, userId) => {
        if (!game.user.isDM) return;
        // console.log("hooks.js createItem", { item, options, userId });
        // if (item.type === 'spell') initLibrary.refreshWorldSpellsList();
        item.postCreateItem();
    });

    Hooks.on('applyActiveEffect', (actor, effectData, change, value, changes) => {
        if (!game.user.isDM) return;
        // console.log("hooks.js applyActiveEffect", { actor, effectData, change, value, changes });

        if (['character', 'npc'].includes(actor.type)) {
            // if the duration.seconds has a value and startTIme is 0, set it.
            if (
                !effectData.effect.disabled &&
                !effectData.effect.isSuppressed &&
                effectData.effect.duration.seconds &&
                !effectData.effect.duration.startTime
            ) {
                effectData.effect.update({
                    'duration.startTime': game.time.worldTime,
                });
            }
        }
    });

    // intercept messages and show/hide buttons based on owner/isGM
    Hooks.on('renderChatMessageHTML', (msg, element, context) => {
        // console.log('hooks.js renderChatMessageHTML', { msg, element, context });
        chatManager.renderChatMessages(msg, element, context);
    });

    /**
     * Do anything after initialization but before "ready"
     */
    Hooks.once('setup', function () {});

    /**
     *
     * Hook to capture socket requests to run action as GM
     *
     */
    Hooks.on('ready', async () => {
        console.log('hooks.js Hook:ready!!!!!');

        await initLibrary.default();
        // pre-create the browser so it doesn't take long time to load
        // when they click it later.
        // if (!game.ars.ui?.itembrowser) {
        game.ars.ui = {
            // itembrowser: new ARSItemBrowser(),
            itembrowser: new ARSItemBrowserV2(),
            actorbrowser: game.user.isGM ? new ARSActorBrowserV2() : undefined,
        };
        // }

        game.socket.on('system.ars', (context) => {
            console.log('hooks.js game.socket.on', { context });
            // process commands only GM can perform
            if (context.type === 'runAsGM') {
                if (game.user.isGM) utilitiesManager.processGMCommand(context);
            } else {
                // throw messages around between all players
                // used for request trade mostly right now
                SocketManager.socketedCommunication(context);
            }
        });

        // last thing we do is initiallize the party-tracker bits
        if (game.user.isDM) {
            migrationChecks();

            changeLogChecks();

            game.ars.ui.reminderManager = new ReminderManagerApp();
        }

        // on ready - set important data to body based on settings/configuration
        const variant = game.settings.get('ars', 'systemVariant');
        const usePsionics = game.settings.get('ars', 'usePsionics'); // #psionic
        const usePsionicsV1 = game.settings.get('ars', 'usePsionicsV1');
        const useExperimental = game.settings.get('ars', 'useExperimental');
        const isGM = game.user.isGM;
        document.body.setAttribute('data-user', isGM ? 'gm' : 'player');
        document.body.setAttribute('data-system-variant', variant);
        document.body.classList.toggle('psionics-enabled', usePsionics);
        document.body.classList.toggle('psionics-enabled-v1', usePsionicsV1);
        document.body.classList.toggle('experimental-enabled', useExperimental);
        // addTradeButton();

        dataUtilities.setDamageTypes(game.settings.get('ars', 'extraDamageTypes'));
    });

    Hooks.on('getSceneControlButtons', (buttons) => {
        /**
         * Place the CLOCK icon to manage the "Reminders"
         */
        if (game.user.isGM) {
            if (buttons.tokens) {
                buttons.tokens.tools.reminderControl = {
                    name: 'reminderControl', // this needs to match the tools.NAMEHERE
                    // order: 99,
                    title: 'ARS.reminders.title',
                    toolclip: {
                        heading: 'ARS.reminders.title',
                        items: foundry.applications.ui.SceneControls.buildToolclipItems([
                            { paragraph: 'ARS.reminders.details' },
                        ]),
                    },
                    icon: 'fas fa-clock', // FontAwesome clock icon
                    button: true,
                    onClick: () => game.ars.ui.reminderManager.render(true),
                    visible: game.user.isGM,
                };
                if (!ui.party.initialized) ui.party.initializePartyTracker();
                buttons.tokens.tools.partyTracker = {
                    name: 'partyTracker',
                    order: 99,
                    title: 'ARS.party.titleControl',
                    toolclip: {
                        heading: 'ARS.party.titleControl',
                        items: foundry.applications.ui.SceneControls.buildToolclipItems([
                            { paragraph: 'ARS.party.descriptionControl' },
                        ]),
                    },
                    icon: 'fas fa-users',
                    button: true,
                    onClick: () => {
                        ui.party.render(true);
                    },
                    visible: game.user.isGM,
                };

                // Disable blocking DM from moving tokens through walls by default
                buttons.tokens.tools.unconstrainedMovement.active = true;
            }
        }
        // end reminders
    });

    // Wait to register hotbar drop hook on ready so that modules could register earlier if they want to
    Hooks.on('hotbarDrop', (bar, data, slot) => {
        // console.log("hooks.js hotbarDrop", { bar, data, slot });
        macrosManager.createARSMacro(data, slot);
        return false;
    });

    Hooks.on('updateWorldTime', async (worldTime, advanceTime) => {
        console.log('Game Time Update Detected:', { worldTime, advanceTime });

        // Ensure this runs only for the GM
        if (!game.user.isDM) return;

        // Handle effect expirations (assuming this is necessary for your system)
        await effectManager.manageEffectExpirations(worldTime);

        if (game.ars?.ui?.reminderManager?.checkReminders) {
            await game.ars.ui.reminderManager.checkReminders(worldTime);
        }
    });

    /**
     * arsUpdateToken hook from actor.js
     */
    Hooks.on('arsUpdateToken', (actor, token, data, delay = 300) => {
        console.log('hooks.js Hook: arsUpdateToken', { actor, token, data });
        utilitiesManager.delayExecution(() => token.update(data), delay);
        // const _timeout1 = setTimeout(async () => await token.update(data), delay);
    });
    /**
     * hook to apply actor updates via hook
     */
    Hooks.on('arsUpdateActor', (actor, data) => {
        console.log('hooks.js Hook: arsUpdateActor', { actor, data });
        if (actor.isOwner) {
            // const _timeout1 = setTimeout(async () => await actor.update(data), 300);
            utilitiesManager.delayExecution(() => actor.update(data), 300);
        }
    });

    /**
     * When something dropped on canvas
     */
    Hooks.on('dropCanvasData', async function (canvas, object) {
        console.log('Hooks:dropCanvasData', { canvas, object });
        const dropTarget = canvas.tokens.placeables.find((token) => {
            const maximumX = token.x + (token.hitArea?.right ?? 0);
            const maximumY = token.y + (token.hitArea?.bottom ?? 0);
            return object.x >= token.x && object.y >= token.y && object.x <= maximumX && object.y <= maximumY;
        });
        /**
         * Helper Function
         *
         * Spawn a lootable at a specified location when an item is dropped.
         *
         * @param {Object} coords - The coordinates where the token will be placed.
         * @param {number} coords.x - The x-coordinate for the token.
         * @param {number} coords.y - The y-coordinate for the token.
         * @param {Actor} sourceActor - The actor from which the item originates.
         * @param {Item} sourceItem - The item being dropped.
         */
        async function dropLootableItem(coords, sourceActor, sourceItem) {
            // Ensure proper input validation
            if (!coords?.x || !coords?.y || !sourceItem) {
                ui.notifications.error('Drop Item on Map: Invalid arguments passed to dropLootableItem function.');
                return;
            }

            if (!sourceActor && !game.user.isGM) {
                ui.notifications.error('Drop Item on Map: Not a GM and no actor for item dropped.');
                return;
            }

            const gameScene = game.scenes.current;
            await canvasUtilities.gmDropItemOnMap(gameScene, coords, sourceActor, sourceItem);
        }

        /**
         *
         * Handle item/coin drag/drops on tokens
         * Handle encounter drops on map
         *
         */
        function _processActorDrop(obj) {
            const actor = dropTarget?.actor;
            if (actor && actor.isOwner) {
                if (['character', 'npc', 'lootable', 'merchant'].includes(actor.type) && actor.sheet) {
                    actor.sheet._handleOnDrop({}, obj);
                }
            }
        }

        switch (object.type) {
            case 'Actor':
                const actor = await fromUuid(object.uuid);
                if (actor && actor.type == 'character') {
                    // Handle character drops
                    if (ui.party.members.size > 0) {
                        // Notify party members about the drop
                        // search for actor.id in ui.party.members which is a map set.
                        const member = ui.party.members.get(actor.id);
                        if (!member) {
                            ui.notifications.warn(
                                `Character "${actor.name}" placed into scene, but not in party (Press 'P' to see Party Sheet to add).`,
                                { permanent: true }
                            );
                        }
                    }
                }
                break;

            case 'Item':
                // items from lootables have data
                if (object.hasOwnProperty('data')) {
                    _processActorDrop(object);
                    return false;
                } else {
                    // items from the world/compendium do not have .data, just itemid
                    // const item = await utilitiesManager.getItem(object.id);
                    const item = await fromUuid(object.uuid);
                    if (item instanceof ARSItem) {
                        if (item.type === 'encounter') {
                            encounterUtilities.encounterDrop(item, object);
                            return false;
                        } else if (dropTarget) {
                            _processActorDrop(object);
                            return false;
                        } else {
                            const actor = item.parent instanceof ARSActor ? item.parent : undefined;
                            if (actor) {
                                if (
                                    await dialogManager.confirm(
                                        `Drop ${item.name}${item.system.quantity > 1 ? 's' : ''} (${item.system.quantity})?`,
                                        `Confirm Drop Item`
                                    )
                                )
                                    dropLootableItem(object, actor, item);
                            } else if (game.user.isGM) {
                                dropLootableItem(object, undefined, item);
                            }
                        }
                    }
                    // else {
                    //     // no a encounter item, we allow rest to fall through as normal drops to actor sheet
                    //     _processActorDrop(object);
                    //     return false;
                    // }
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
    // Hooks.on('renderTokenHUD', async (hud, html, token) => {
    // });

    /** hook triggers when user clicks on token. */
    Hooks.on('controlToken', async (token, selected) => {
        // console.log('hooks.js controlToken', { token, selected });
        await ARSCombatHUD.activateCombatHud(token, selected);
    });

    Hooks.on('renderActorDirectory', (app, html, data, options) => {
        // console.log('hooks.js renderActorDirectory', { app, html, data, options });
        ARSActorBrowserManagerV2.addActorBrowserButton(app, html);
        ImportManager.addImportActorButton(app, html);
    });
    Hooks.on('renderItemDirectory', (app, html, data, options) => {
        // console.log('hooks.js renderItemDirectory', { app, html, data, options });
        ARSItemBrowserManagerV2.addItemBrowserButton(app, html);
    });
    Hooks.on('renderRollTableDirectory', (app, html, data, options) => {
        // console.log('hooks.js renderRollTableDirectory', { app, html, data, options });
        ImportManager.addImportTableButton(app, html);
    });

    Hooks.on('renderPlayers', (app, html, data, options) => {
        // console.warn('hooks.js renderPlayers', { app, html, data, options });
        if (!document.getElementById('trade-request-button')) addTradeButton(app, html);
    });

    // Hooks.on('renderActorSheet', (app, html, data) => {
    //     console.log('hooks.js renderActorSheet', { app, html, data });
    // });

    /**
     * capture command line options
     * /award
     * /loadscene id
     *
     */
    Hooks.on('chatMessage', (app, message, data) => {
        // ......applications.Award.chatMessage(message)
        console.log('hooks.js chatMessage', { app, message, data });

        // parse loadscene UUID and activate
        const loadSceneRegex = /\/loadscene\s([a-zA-Z0-9]{16})/;
        if (loadSceneRegex.test(message)) {
            if (game.user.isGM) {
                try {
                    const match = message.match(loadSceneRegex);
                    const sceneId = match[1];
                    Enrichers.loadScene(sceneId);
                    return false;
                } catch (err) {
                    ui.notifications.error(`Error in hooks.js chatMessage ${err}`);
                    return false;
                }
            }
        }
        // Check if the message starts with your command
        if (message.startsWith('/readycheck')) {
            // Only allow GMs to use this command
            if (!game.user.isGM) {
                ui.notifications.warn('Only GMs can use this command.');
                return false; // Prevents the message from being sent to chat
            }

            // Your GM-only command logic here
            ChatMessage.create({
                content: `<b>Making a Ready check!</b>`,
                whisper: [game.user.id], // Only whisper to the GM who used the command
            });
            gmTools.readyCheckAllPlayers();

            return false; // Prevents the message from being sent to chat
        }

        return true;
    });

    // hook tags for token vision updates to use for updating CT views.
    // lightingRefreshm, sightRefresh
    Hooks.on('sightRefresh', (sightLayer) => {
        if (!game.user.isDM) {
            if (game.ars.config.settings.ctShowOnlyVisible) {
                ui.combat.render();
            }
        }
    });

    // updateSetting
    Hooks.on('updateSetting', (setting, value, diff, id) => {
        // console.log("hooks.js updateSetting", { setting, value, diff, id })
        // initLibrary.buildPackItemList();
        const variant = game.settings.get('ars', 'systemVariant');
        if (setting.key === 'ars.systemVariant') {
            document.body.setAttribute('data-system-variant', variant);
        }
    });

    Hooks.on('postRollAbility', (target, success, type, sourceActor) => {
        // console.log("hooks.js postAbilityRoll", { target, success, type, sourceActor });
    });

    Hooks.on('postRollSave', (target, success, type, sourceActor) => {
        // console.log("hooks.js postSaveRoll", { target, success, type, sourceActor });
    });

    Hooks.on('postRollAttack', (target, success, sourceActor, sourceItem, sourceAction) => {
        // console.log("hooks.js postAttackRoll", { target, success, sourceActor, sourceItem, sourceAction });
    });

    Hooks.on('postRollSkill', (target, success, type) => {
        // console.log("hooks.js postSkillRoll", { target, success, type });
    });
} // end hooks initializations
