/**
 * @file This file defines the ARSActorSheetV2 class, the core sheet implementation for all actors in the Advanced Roleplay System (ARS) for Foundry VTT v13+.
 * @module {ARSActorSheetV2}
 *
 * @description
 * The ARSActorSheetV2 class serves as the base for all actor sheets within the ARS, providing a modern and flexible user interface using the SheetV2 framework. It is designed to be highly extensible and supports a wide range of features out-of-the-box.
 *
 * Key Features:
 * - **SheetV2 Framework**: Built on Foundry's modern SheetV2 API for improved performance and rendering.
 * - **Dynamic Tabs and Parts**: Implements a flexible tab and template part system that adapts to different actor types (e.g., 'character', 'npc', 'lootable'). Tabs like 'spells' and 'psionics' are conditionally displayed based on actor capabilities.
 * - **Advanced Inventory Management**:
 *   - Full drag-and-drop support for items within the inventory and between actors.
 *   - Support for collapsible item containers to organize large inventories.
 *   - Bulk item selection and management actions.
 * - **Lootable Actors & Permissions**:
 *   - Specialized logic for 'lootable' actor types and dead NPCs, allowing players to loot them under specific conditions.
 *   - Overridden permission handling to grant players limited access to lootable sheets without full ownership.
 * - **Modern Event Handling**:
 *   - Utilizes native DOM event listeners instead of jQuery for better performance and compatibility.
 *   - A comprehensive set of event handlers for item management (create, edit, delete), rolling from the sheet, and other UI interactions.
 * - **Extensibility**: Designed to work with a suite of helper modules for managing context, inventory, spells, and other complex features, making it easier to maintain and extend.
 *
 * This class is central to the user experience for interacting with actors in ARS and serves as the foundation upon which more specialized sheets (like for characters or NPCs) can be built.
 */
import { ARS } from '../config.js';
import * as ARSPartyInventory from '../desktop/party-tracker.mjs';
// import * as ARSRequests from '../desktop/party-tracker-requests.mjs';
import * as utilitiesManager from '../utilities.js';
import * as actorUtilities from '../utilities/actor.mjs';
import * as uiUtilities from '../utilities/ui.mjs';
import * as dialogManager from '../dialog.js';
import { ARSDice } from '../dice/dice.js';
import { onManageActiveEffect, prepareActiveEffectCategories } from '../effect/effects.js';
import { isControlActive, isAltActive, isShiftActive } from '../utilities.js';
import * as debug from '../debug.js';
import { CombatManager } from '../combat/combat.js';
import { ARSPsionics } from '../psionics/psionics.js';
import { ARSItem } from '../item/item.js';

import {
    manageActionGroups,
    manageActions,
    toggleActionView,
    onDragActionStart,
    onDropAction,
    ARSActionGroup,
} from '../action/action.js';
import { ActorHelperUtils } from './actor-helper-utils.mjs';
// import { prepareContext } from './sheet/sheet-context.mjs';
import * as HelperContext from './sheet/sheet-context.mjs';
import { InventoryHelpers } from './sheet/sheet-inventory.mjs';
import { SpellHelpers } from './sheet/sheet-spells.mjs';
import * as LootableHelpers from './sheet/sheet-helper-lootables.mjs';
import { PsionicsHelpers } from './sheet/sheet-psionics.mjs';
import { ProvisionHelpers } from './sheet/sheet-provisions.mjs';
import * as SheetEvents from './sheet/sheet-events.mjs';

const { HandlebarsApplicationMixin, DocumentSheetV2 } = foundry.applications.api;

export class ARSActorSheetV2 extends HandlebarsApplicationMixin(foundry.applications.sheets.ActorSheetV2) {
    /**
     * Default options for the ARS actor sheet.
     * @type {object}
     */
    static DEFAULT_OPTIONS = {
        ...super.DEFAULT_OPTIONS,
        form: {
            submitOnChange: true,
            closeOnSubmit: false,
        },
        classes: ['ars', 'sheetv2', 'actorv2', 'actor-sheetv2'],
        window: {
            icon: 'fas fa-skull-crossbones',
            title: 'ARS.actor.sheet.title',
            resizable: true,
            minimizable: true,
        },
        position: {
            width: 630,
            height: 'auto',
            // width: 'auto',
            // height: 'auto',
        },
        actions: {
            editItem: ARSActorSheetV2.#editItem,
            deleteItem: ARSActorSheetV2.#deleteItem,
            createItem: ARSActorSheetV2.#createItem,
            makeAllItemsSavingsThrow: ARSActorSheetV2.#makeAllItemsSavingsThrow,
        },
    };

    /**
     * Template parts for the ARS actor sheet.
     * @type {object}
     */
    static PARTS = {
        ...super.PARTS,
        navbar: { template: 'systems/ars/templates/actor/parts/tab-navigation.hbs' },
    };

    /**
     * Tab configuration for the ARS actor sheet.
     * @type {object}
     */
    static TABS = {
        ...super.TABS,
    };

    /**
     * Handles form submission for the sheet.
     * @param {object} formConfig - The form configuration
     * @param {Event} event - The submit event
     * @returns {Promise<void>}
     */
    async _onSubmitForm(formConfig, event) {
        await super._onSubmitForm(formConfig, event);
    }

    /**
     * Prepares tab configuration, removing tabs based on actor type and state.
     * @param {string} group
     * @returns {object}
     */
    _prepareTabs(group) {
        const tabs = super._prepareTabs(group);

        if (group === 'primary') {
            if (['character', 'npc'].includes(this.document.type)) {
                if (!this.actor.hasSpellSlots) {
                    delete tabs.spells;
                }
                if (!this.actor.isPsionic) {
                    delete tabs.psionics;
                }
            }
        }

        return tabs;
    }

    /**
     * Called on first render, initializes bulk item selection.
     * @param {object} context
     * @param {object} options
     * @returns {Promise<void>}
     */
    async _onFirstRender(context, options) {
        await super._onFirstRender(context, options);
        // _createContextMenu goes here?
        this.bulkItemSelection = [];

        this._createContextMenu(this._getInitiativeContextMenuOptions, '.weapon-combat', {
            hookName: 'getInitiativeContextMenuOptions',
            fixed: true,
            jQuery: false,
            parentClassHooks: false,
        });

        this._createContextMenu(this._getInitiativeContextMenuOptions, '.memorization-slot', {
            hookName: 'getInitiativeContextMenuOptions',
            fixed: true,
            jQuery: false,
            parentClassHooks: false,
        });
    }

    /**
     * Prepares context data for rendering the sheet.
     * @param {object} options
     * @returns {Promise<object>}
     */
    async _prepareContext(options) {
        const superContext = await super._prepareContext(options);
        const helperConst = await HelperContext.prepareContext(this, options);
        return {
            ...superContext,
            ...helperConst,
            // verticalTabs: true,
            sheetv2: true,
        };
    }

    get title() {
        return `${utilitiesManager.capitalize(this.actor.type)}: ${this.actor.name}`;
    }

    /**
     * Determines if the actor can be looted by the current user.
     * @returns {boolean}
     */
    get canLoot() {
        return this.actor.isLootable && !this.actor.isOwner;
    }

    /**
     * is this npc dead?
     * @returns {boolean}
     */
    get isDead() {
        if (this.type === 'character') return false;
        // console.log("actor.js isDead", this.system.attributes.hp)
        return this.system.attributes.hp.max !== 0 && this.system.attributes.hp.value === 0;
    }

    /**
     * Determines if the actor is lootable based on type and state.
     * @returns {boolean}
     */
    get isLootable() {
        switch (this.type) {
            case 'npc':
                const npcLootable = game.ars.config.settings.npcLootable && !this.system.disablelooting;
                if (this.isToken && this.isDead && npcLootable) return true;
                break;

            case 'lootable':
                const lootable = this.system.lootable;
                // if this is loot actor and it's a token
                if (lootable && this.isToken) return true;
                break;
        }

        return false;
    }

    /**
     * Determines the permission level for the current user.
     * @returns {number}
     */
    get permission() {
        // give pcs limited view if the npc is lootable/merchant
        if (game.user.isGM) {
            return super.permission;
        }
        if (this.isLootable || this.type == 'merchant') {
            if (['lootable', 'npc', 'merchant'].includes(this.type))
                return Math.max(super.permission, CONST.DOCUMENT_OWNERSHIP_LEVELS.LIMITED);
        }
        return super.permission;
    }

    /**
     * Tests user permission for the actor, with special logic for lootable/merchant types.
     * @param {User} user
     * @param {number|string} permission
     * @param {object} options
     * @returns {boolean}
     */
    testUserPermission(user, permission, options) {
        if (game.user.isGM) {
            return super.testUserPermission(user, permission, options);
        } else if (this.isLootable || this.type == 'merchant') {
            if ([CONST.DOCUMENT_OWNERSHIP_LEVELS.LIMITED, 'LIMITED'].includes(permission) && !options) {
                return this.permission >= CONST.DOCUMENT_OWNERSHIP_LEVELS.LIMITED;
            }
        }
        return super.testUserPermission(user, permission, options);
    }

    /**
     * Deletes an item from the actor's inventory after confirmation.
     * @private
     * @static
     * @param {Event} event
     * @param {HTMLElement} target
     * @returns {Promise<void>}
     */
    static async #deleteItem(event, target) {
        const itemId = target.closest('[data-id]').dataset.id;
        const item = this.actor.items.get(itemId);
        if (!item) return;

        if (await dialogManager.confirm(`Are you sure you want to delete ${item.name}?`, 'Delete Item')) {
            // Delete the item
            return this.actor.deleteEmbeddedDocuments('Item', [item.id]);
        }
    }

    /**
     * Opens the item editor for the selected item.
     * @private
     * @static
     * @param {Event} event
     * @param {HTMLElement} target
     */
    static #editItem(event, target) {
        const itemId = target.closest('[data-id]').dataset.id;
        const item = this.actor.items.get(itemId);
        if (!item) {
            ui.notifications.error(`Item cannot be found in inventory.`);
            return;
        }
        // Open item editor
        item.sheet.render(true);
    }

    /**
     * Creates a new item in the actor's inventory.
     * @private
     * @static
     * @param {Event} event
     * @param {HTMLElement} target
     * @returns {Promise<boolean>}
     */
    static async #createItem(event, target) {
        // Prevent any event bubbling to parent elements
        event.preventDefault();

        // Create a new item in the actor's inventory
        const itemType = target.dataset.type || 'item';
        const name = `New ${itemType.capitalize()}`;
        const itemData = {
            name: name,
            type: itemType,
            img: ARS.icons.general.items[itemType] || 'icons/svg/item-bag.svg',
            data: {},
        };

        // Create the item in the actor's inventory
        const newItem = await this.actor.createEmbeddedDocuments('Item', [itemData]);
        if (newItem && newItem.length > 0) {
            newItem[0].sheet.render(true);
        } else {
            ui.notifications.error(`Failed to create new item of type ${itemType}.`);
        }

        // Explicitly return false to prevent any further propagation
        return false;
    }

    /**
     * Makes all items perform a saving throw.
     * @private
     * @static
     * @param {Event} event
     * @param {HTMLElement} target
     */
    static #makeAllItemsSavingsThrow(event, target) {
        this.actor.makeAllItemsSavingsThrow();
    }

    /**
     * Handles post-render logic and event binding for the actor sheet.
     * @param {object} context
     * @param {object} options
     * @returns {Promise<void>}
     */
    async _onRender(context, options) {
        await super._onRender(context, options);
        // Use native DOM element directly instead of jQuery
        const rootElement = this.element;

        const dragDropInfo = [
            {
                dragSelector: '.action-move-control',
                dropSelector: '.action-move-control',
            },
            {
                dragSelector: '.actionGroup-move-control',
                dropSelector: '.actionGroup-move-control',
            },
            {
                dragSelector: '.action-groupname',
                dropSelector: '.actions', // Drop on the container
            },
        ];

        // Drag and Drop
        for (const config of dragDropInfo) {
            new foundry.applications.ux.DragDrop({
                dragSelector: config.dragSelector,
                dropSelector: config.dropSelector,
                permissions: {
                    dragstart: () => this.actor.isOwner,
                    drop: () => this.actor.isOwner,
                },
                callbacks: {
                    drop: onDropAction.bind(this.actor),
                    dragover: this._onDragOver.bind(this),
                    dragstart: onDragActionStart.bind(this.actor),
                },
            }).bind(this.element);
        }

        // drag and drop for items
        new foundry.applications.ux.DragDrop({
            dragSelector: 'li.item',
            permissions: {
                dragstart: this._canDragStart.bind(this),
                drop: this._canDragDrop.bind(this),
            },
            callbacks: {
                dragstart: this._onDragStart.bind(this),
                dragover: this._onDragOver.bind(this),
                drop: this._onDrop.bind(this),
            },
        }).bind(this.element);

        ActorHelperUtils.disableOverriddenFields(rootElement, this.actor);

        // register lootable events for npcs and lootables
        if (['npc', 'lootable'].includes(this.actor.type)) {
            SheetEvents.registerLootableEvents(this, rootElement);
        }

        // This handles most of the common event registrations
        SheetEvents.registerSheetEvents(this, rootElement);

        // #region controls - only add event handlers that are not covered by SheetEvents.registerSheetEvents

        let actor = this.actor; // These are specialized handlers that aren't in SheetEvents

        // Register all spell-related event handlers
        SpellHelpers.registerSpellHandlers(this, rootElement);

        this.initializeCollapseables(rootElement);

        // Find all expand buttons and attach listeners to each one
        // for inventory containers
        rootElement.querySelectorAll('.btn_expand_all').forEach((button) => {
            button.addEventListener('click', (event) => {
                // Get all containers as an array for easier manipulation
                const containers = Array.from(rootElement.querySelectorAll('.item-list.inventory .container-collapse'));

                // Safely check first container's display state with optional chaining
                const open = containers[0]?.style.display === 'none';

                // Show or hide all containers
                containers.forEach((container) => {
                    container.style.display = open ? 'block' : 'none';
                });

                event.stopPropagation();
            });
        });

        // editor for character sheet
        rootElement.querySelectorAll('.editor-edit').forEach((button) => {
            button.addEventListener('click', (event) => {
                const { target } = event.currentTarget.closest('[data-target]').dataset;
                this.editingDescriptionTarget = target;
                this.render();
            });
        });

        rootElement.querySelectorAll('.btn_select_all').forEach((button) => {
            button.addEventListener('click', (event) => {
                const items = Array.from(rootElement.querySelectorAll('.item-list.inventory .item.item-entry'));
                const unselect = items[0]?.classList.contains('item-row-selection-highlight');
                if (unselect) items.forEach((item) => item.classList.remove('item-row-selection-highlight'));
                else {
                    items.forEach((item) => {
                        item.classList.add('item-row-selection-highlight');
                        const itemId = item.getAttribute('data-item-id') || item.getAttribute('data-id');
                        this.bulkItemSelection.push(itemId);
                    });
                }
                event.stopPropagation();
            });
        });
        rootElement.querySelectorAll('.btn_sort').forEach((btn) => {
            btn.addEventListener('click', function (event) {
                actorUtilities.sortActorItems(actor);
                event.stopPropagation();
            });
        });
        rootElement.querySelectorAll('.btn_toggle_search').forEach((btn) => {
            btn.addEventListener('click', function () {
                rootElement.querySelectorAll('.pnl_search_controls').forEach((control) => {
                    control.classList.toggle('open');
                });
            });
        });
        // Specialized handlers that need to remain in actor-sheetv2.mjs
        rootElement.querySelectorAll('.clone-covert-actor').forEach((btn) => {
            btn.addEventListener('click', async (event) => {
                ActorHelperUtils.cloneTokenToOther(actor);
            });
        });

        rootElement.querySelectorAll('.generate-random-name').forEach((button) => {
            button.addEventListener('click', (event) => {
                const element = event.currentTarget;
                const tokenId = element.getAttribute('data-token-uuid');
                actorUtilities.generateRandomName(this.actor, tokenId);
            });
        });
        rootElement.querySelectorAll('.item-context-controls').forEach((control) => {
            control.addEventListener('click', (event) => {
                const li = event.currentTarget.closest('.item');
                const item = this.actor.items.get(li.dataset.itemId);
                InventoryHelpers.openItemModifyContextMenu(this, event, item);
            });
        });
        rootElement.querySelectorAll('.item-image').forEach((element) => {
            element.addEventListener('click', (event) => {
                if (isControlActive()) {
                    // Bulk selection logic (from previous code)
                    event.stopImmediatePropagation();
                    const itemRow = element.parentElement;
                    if (itemRow.classList.contains('lock-selection')) {
                        ui.notifications.warn(
                            'You cannot select individual items within a selected container. Deselect the container first.'
                        );
                        return;
                    }
                    const itemId = itemRow.getAttribute('data-item-id') || itemRow.getAttribute('data-id');
                    if (!itemId) {
                        ui.notifications.error('Could not determine item ID for selection');
                        return;
                    }
                    const highlight = `item-row-selection-highlight`;
                    const isContainer = itemRow.hasAttribute('data-type') && itemRow.getAttribute('data-type') === 'container';
                    const containerElement = itemRow.nextElementSibling?.hasAttribute('data-container-id')
                        ? itemRow.nextElementSibling
                        : null;
                    const allChildrenInContainer = containerElement
                        ? Array.from(containerElement.querySelectorAll('.item-entry'))
                        : [];
                    const toggleOn = !itemRow.classList.contains(highlight);
                    if (isContainer && toggleOn) {
                        if (allChildrenInContainer.length) {
                            allChildrenInContainer.forEach((child) => {
                                child.classList.add('lock-selection');
                                child.classList.remove(highlight);
                                const childItemId = child.getAttribute('data-item-id') || child.getAttribute('data-id');
                                if (childItemId) {
                                    this.bulkItemSelection = this.bulkItemSelection.filter((id) => id !== childItemId);
                                }
                            });
                        }
                    } else if (isContainer && !toggleOn) {
                        if (allChildrenInContainer.length) {
                            allChildrenInContainer.forEach((child) => {
                                child.classList.remove('lock-selection');
                            });
                        }
                    }
                    if (this.bulkItemSelection.includes(itemId)) {
                        this.bulkItemSelection = this.bulkItemSelection.filter((id) => id !== itemId);
                        itemRow.classList.remove(highlight);
                    } else {
                        this.bulkItemSelection.push(itemId);
                        itemRow.classList.add(highlight);
                    }
                } else {
                    // Default image click logic
                    SheetEvents.onItemImageClicked(this, event, rootElement);
                }
            });
        });
        rootElement.querySelectorAll('.item-location-controls').forEach((control) => {
            control.addEventListener('click', (event) => {
                const li = event.currentTarget.closest('.item');
                const item = this.actor.items.get(li.dataset.itemId);
                InventoryHelpers.openItemLocationContextMenu(this, event, item);
            });
        });
        rootElement.querySelectorAll('.item-preview').forEach((btn) => {
            btn.addEventListener('click', (event) => {
                const element = event.currentTarget;
                const li = element.closest('li');
                const item = this.actor.getEmbeddedDocument('Item', li.dataset.id);
                const editable = isControlActive();

                if (!item) {
                    ui.notifications.error(`Item cannot be found in inventory.`);
                    return;
                }
                item.sheet.render(true, {
                    editable: editable,
                });
            });
        }); // Register provision-related event handlers
        ProvisionHelpers.registerProvisionHandlers(this, rootElement);
        rootElement.querySelectorAll('.item-view').forEach((btn) => {
            btn.addEventListener('click', async (ev) => {
                const li = ev.currentTarget.closest('.item');
                const item = await utilitiesManager.getItem(li.dataset.id);
                if (!item) {
                    ui.notifications.error(`Item cannot be found in world inventory.`);
                    return;
                }
                item.sheet.render(true);
            });
        }); // Setup inventory search and filtering functionality
        const setupSearchAndFilter = () => {
            const filterSelect = rootElement.querySelector('.sel_inventory_filter');
            const searchInput = rootElement.querySelector('.txt_inventory_search');

            const updateSearch = () => {
                const filter = filterSelect?.value || '';
                const searchQuery = searchInput?.value || '';
                uiUtilities.filterHelper(rootElement, filter);
                uiUtilities.searchHelper(rootElement, searchQuery, filter);
            };

            rootElement.querySelectorAll('.sel_inventory_filter').forEach((select) => {
                select.addEventListener('change', updateSearch);
            });

            rootElement.querySelectorAll('.txt_inventory_search').forEach((input) => {
                input.addEventListener('keyup', updateSearch);
            });
        };

        setupSearchAndFilter();

        if (this.actor.isOwner) {
            // /**
            //  * This is a context menu for weapons and mem-slots to roll initiative with them
            //  */
            // new foundry.applications.ux.ContextMenu(rootElement, '.weapon-combat', this.combatItemContext, {
            //     jQuery: false,
            // });
            // new foundry.applications.ux.ContextMenu(rootElement, '.memorization-slot', this.combatItemContext, {
            //     jQuery: false,
            // });
        } // end was owner

        // init info helper
        uiUtilities.initInfoTooltips(rootElement);
    }

    _getInitiativeContextMenuOptions() {
        return [
            {
                name: 'Roll Initiative',
                icon: '<i class="actor-sheet fas fa-dice"></i>',
                condition: true, //this.actor.isOwner,
                callback: async (element) => {
                    console.log('combatItemContext callback', { element });
                    // const itemId = element[0].dataset.id;
                    // const itemUuid = element[0].dataset.uuid;
                    const itemId = element.dataset.id;
                    const itemUuid = element.dataset.uuid;

                    let item = this.actor.items.get(itemId);
                    if (!item && itemUuid) item = await fromUuid(itemUuid);
                    if (this.actor.initiative !== undefined && !game.user.isGM) {
                        ui.notifications.notify('You have already rolled initiative for this round.');
                    } else if (!this.actor.getCombatant()) {
                        if (game.user.isGM && this.actor.type === 'npc' && item && item.type === 'weapon') {
                            const initFormula = CONFIG.Combat.initiative.formula;
                            const token = this.actor.getToken();
                            if (token) {
                                token.setFlag('world', 'lastInitiativeFormula', `${initFormula} + ${item.speed ?? 0}`);
                                token.setFlag('world', 'init.actionText', `Attacking with ${item.name}`);
                                ui.notifications.notify('Set default attack for combat rounds.');
                            }
                        } else {
                            ui.notifications.notify('You are not in combat.');
                        }
                    } else {
                        await utilitiesManager.rollInitiativeWithSpeed(this.actor, item, true);
                    }
                },
            },
        ];
    }

    /**
     * Processes an item chat roll by delegating to SheetEvents handler
     * Serves as a wrapper to provide consistent access to the item chat roll functionality
     *
     * @param {Event} event - The triggering event
     * @param {string|undefined} parentAppId - Optional ID of a parent application
     * @returns {Promise|void} - The result of the SheetEvents.itemChatRoll call
     */
    _itemChatRoll(event, parentAppId = undefined) {
        SheetEvents.itemChatRoll(this, event, parentAppId);
    }

    /**
     * Initialize all collapsible containers in the sheet
     * @param {HTMLElement|JQuery} element - The sheet's root element
     */
    initializeCollapseables(rootElement) {
        // initialize containers
        const listContainers = rootElement.querySelectorAll('.container-collapse');

        listContainers.forEach((item) => {
            const containerId = item.dataset.containerId;
            const containerKey = containerId;
            this.toggleInventoryCollapseable(rootElement, containerKey, true);
        });
    }

    /**
     * Toggle inventory container collapse state and store in localStorage
     * @param {HTMLElement} rootElement - The root element containing the inventory
     * @param {string} containerId - The container identifier
     * @param {boolean} [skipPersistence=false] - Whether to skip updating localStorage
     * @returns {void}
     */
    toggleInventoryCollapseable(rootElement, containerId, skipPersistence = false) {
        const id = this.actor.id;
        const saveKey = `${id}-${containerId}`;

        // Use modern querySelector instead of jQuery find
        const expandElement = rootElement.querySelector(`#inventory-container-expand-${containerId}`);
        const iconElement = rootElement.querySelector(`#inventory-container-icon-${containerId}`);

        // container with nothing in it
        if (!iconElement) return;

        const localStorageData = localStorage.getItem(saveKey);
        // Use nullish coalescing for cleaner default handling
        const isCollapsed = localStorageData === 'true' || localStorageData === null;

        // Update localStorage unless instructed to skip
        if (!skipPersistence) {
            localStorage.setItem(saveKey, !isCollapsed);
        }

        const currentCollapsed = skipPersistence ? isCollapsed : !isCollapsed;

        if (currentCollapsed) {
            // Use toggle for cleaner class manipulation
            iconElement.classList.remove('fa-caret-down');
            iconElement.classList.add('fa-caret-right');
            expandElement.style.display = 'none';
        } else {
            iconElement.classList.remove('fa-caret-right');
            iconElement.classList.add('fa-caret-down');
            expandElement.style.display = 'block';
        }
    }

    /**
     * Check if the current user can drag items from this sheet
     * @param {DragEvent} event - The drag event
     * @param {HTMLElement} target - The drag target
     * @returns {boolean} Whether the user can drag from this sheet
     * @private
     */
    _canDragStart(selector) {
        // console.log('ARSActorSheetV2 _canDragStart', { selector });
        let canDrag = this.actor.isOwner;
        if (!game.user.isGM && ['npc', 'lootable'].includes(this.actor.type)) {
            canDrag = false; // Prevent dragging from lootable actors for players
        }
        return canDrag;
    }

    /**
     * Check if the current user can drop items onto this sheet
     * @param {DragEvent} event - The drop event
     * @param {HTMLElement} target - The drop target
     * @returns {boolean} Whether the user can drop onto this sheet
     * @private
     */
    _canDragDrop(selector) {
        // console.log('ARSActorSheetV2 _canDragDrop', { selector });
        let canDrop = this.actor.isOwner;
        if (game.user.isGM) {
            canDrop = true;
        } else if (this.actor.type === 'lootable' && this.actor.isOwner) {
            canDrop = true;
        } else {
            canDrop = false;
        }
        return canDrop;
    }

    async _onDragStart(event) {
        // console.log('ARSActorSheetV2 _onDragStart', { event });
        SheetEvents.onDragItemStart(this, event);
    }
    /**
     * Handle dropping of an item onto the actor sheet
     * @param {DragEvent} event - The drop event
     * @private
     */
    async _onDrop(event) {
        // console.log('ARSActorSheetV2 _onDrop', { event });

        if (await onDropAction.bind(this.actor)(event, true)) {
            return true; // If the drop was handled by an action, exit early
        }

        return super._onDrop(event);
    }

    /** @override **/
    async _onDropDocument(event, document) {
        switch (document.documentName) {
            case 'ActiveEffect':
                return this._onDropActiveEffect(event, /** @type ActiveEffect */ document);
            case 'Actor':
                return this._onDropActor(event, /** @type Actor */ document);
            case 'Item':
                return this._handleItemDrop(event, document);
            // return this._onDropItem(event, /** @type Item */ document);
            case 'Folder':
                return this._onDropFolder(event, /** @type Folder */ document);
        }
    }

    /**
     * Handles the dropping of items onto the character sheet
     * This method processes item drag and drop operations, managing inventory organization
     * including container interactions.
     *
     * @param {DragEvent} event - The original drag and drop event
     * @param {Object} data - The item data extracted from the drag event
     * @param {Item} dropSource - The source item being dragged, if available
     * @returns {Promise<Boolean>} - True if the operation was successful, false otherwise
     * @private
     */
    async _handleItemDrop(event, document) {
        console.log('ARSActorSheetV2', '_handleItemDrop', { document });

        // Determine drop target information
        let targetContainer = null;

        // Process sibling items and drop target

        // Filter out the source item from siblings list if it's being moved
        const siblings = document ? this.actor.items.filter((i) => i.id !== document.id) : [];

        // Find the DOM element that received the drop
        const dropTarget = event.target.closest('[data-item-id]');
        // const inventoryList = event.target.closest('.item-list.inventory');
        // const isDropOutsideItems = inventoryList && !dropTarget;

        // Extract the target item ID from the DOM element
        const targetId = dropTarget?.dataset.itemId || null;

        // Find the corresponding item object in the actor's inventory
        const target = targetId ? siblings.find((s) => s.id === targetId) : null;

        if (target?.type == 'container') targetContainer = this.actor.items.get(target.id);

        // Determine if we're moving an item within the same actor or from elsewhere
        const isSameActor = this.actor.uuid === document.parent?.uuid;
        // Handle internal inventory management
        if (isSameActor) {
            // Internal inventory reorganization
            if (targetContainer) {
                // Move an existing item into a container
                if (document) {
                    return this._moveItemToContainer(document, targetContainer);
                }
            } else if (target && document.containedIn == target.containedIn) {
                // move a item within a container
                return this.actor.updateEmbeddedDocuments('Item', [
                    {
                        _id: document.id,
                        sort: target.sort - 1,
                    },
                ]);
            } else if (document && document.containedIn) {
                // Move an item from a container to the main inventory
                // const sourceItem = this.actor.items.get(data.id);
                return this._moveItemFromContainer(document);
            }
        } else if (document) {
            // If we have a document item but no target container, create a new item in the inventory
            return this._onDropItem(event, document);
        }
    }

    /**
     * Handle a dropped Item on the Actor Sheet.
     * @param {DragEvent} event     The initiating drop event
     * @param {Item} item           The dropped Item document
     * @returns {Promise<Item|null|undefined>} A Promise resolving to the dropped Item (if sorting), a newly created Item,
     *                                         or a nullish value in case of failure or no action being taken
     * @protected
     */
    async _onDropItem(event, item) {
        if (!this.actor.isOwner) return null;
        if (this.actor.uuid === item.parent?.uuid) {
            const result = await this._onSortItem(event, item);
            return result?.length ? item : null;
        }

        const itemData = item.toObject();

        // Manage giving lootable actors items and cleanup related
        let lootableCleanup = false;
        let count = 0;
        if (!game.user.isGM && item?.parent?.uuid && item.parent.uuid !== this.actor && this.actor.type === 'lootable') {
            lootableCleanup = true;
            count = await dialogManager.getQuantity(
                0,
                item.system.quantity,
                1,
                `Give how many ${item.name} (max: ${item.system.quantity}) ?`,
                `Giving Item`,
                `Give Item`,
                'Cancel'
            );
            if (count > 1) {
                itemData.system.quantity = count;
            }
        }

        const keepId = !this.actor.items.has(item.id);
        const results = await this.actor.createEmbeddedDocuments('Item', [itemData], { parent: this.actor, keepId });
        const result = results[0];

        if (lootableCleanup) {
            await LootableHelpers.reduceQuantity(item, count, true);
        }
        return result ?? null;
    }

    /**
     * Move an item to a container
     * @param {Item} item - The item to move
     * @param {Item} container - The target container
     * @returns {Promise<Item>} The updated item
     * @private
     */
    async _moveItemToContainer(item, container) {
        console.log('ARSActorSheetV2', '_moveItemToContainer', { item, container });
        // Check if the container can hold this item
        const canHold = this._containerCanHoldItem(container, item);
        if (!canHold) {
            ui.notifications.warn(`${item.name} will not fit into ${container.name}.`);
            return false;
        }

        if (item.type == 'container' && this.isCircularReference(item, container)) {
            ui.notifications.error(`Placing ${item.name} into ${container.name} would create a circular reference.`);
            return false;
        }

        if (item.containedIn) {
            await this._moveItemFromContainer(item);
        }

        // When trying to add an item to a container:
        const checkResult = this.isItemInOtherContainer(item, container, this.actor);

        if (checkResult.isDuplicate) {
            ui.notifications.error(`${item.name} is in another item already ${checkResult.message}...`);
            return false; // Prevent the action
        } else {
            // Proceed with adding the item to the container
            const bundle = foundry.utils.deepClone(container.system.itemList) || [];
            bundle.push(utilitiesManager.makeItemListRecord(item));
            // change the equipped state since it's going into a container
            await item.update({
                'system.location.state': item.isEquipped ? 'carried' : item.system.location.state,
            });
            await container.update({ 'system.itemList': bundle });
        }
    }

    /**
     * Move an item from a container to inventory
     * @param {Item} item - The item to move
     * @returns {Promise<boolean>} Whether the operation was successful
     * @private
     */
    async _moveItemFromContainer(item) {
        console.log('ARSActorSheetV2', '_moveItemFromContainer', { item });
        // Get the current container ID (check both possible storage locations)
        const containerId = item.containedIn?.id;
        if (!containerId) return false;

        const container = this.actor.items.get(containerId);
        if (!container) {
            // Container not found, just update the item
            return item.update({
                'system.location.state': 'carried',
            });
        }

        // Update container's itemList to remove this item
        const bundle = foundry.utils.deepClone(container.system.itemList) || [];
        const updatedBundle = bundle.filter((i) => i.id !== item.id);

        // Execute updates as a batch operation
        await container.update({ 'system.itemList': updatedBundle });
        await item.update({
            'system.location.state': 'carried',
        });
        // Handle containedIn property outside Promise.all if needed
        if (item.containedIn) {
            item.containedIn = null;
        }

        return true;
    }

    /**
     * Checks if placing sourceContainer into targetContainer would create a circular reference
     * @param {Item} sourceContainer - The container being placed
     * @param {Item} targetContainer - The container receiving the item
     * @returns {boolean} - True if placing would create a circular reference
     */
    isCircularReference(sourceContainer, targetContainer) {
        // Don't allow placing a container into itself
        if (sourceContainer.id === targetContainer.id) return true;

        // Check if the target container is already inside the source container at any level
        let currentContainer = targetContainer.containedIn;
        const visitedContainers = new Set();

        while (currentContainer) {
            // Prevent infinite loops in case data is already corrupted
            if (visitedContainers.has(currentContainer.id)) break;
            visitedContainers.add(currentContainer.id);

            // Check if we've found the source container in the hierarchy
            if (currentContainer.id === sourceContainer.id) return true;

            // Move up the container chain
            currentContainer = currentContainer.containedIn;
        }

        return false;
    }

    /**
     * Tests if adding an item to a container would result in it being in multiple
     * containers simultaneously on the same actor.
     *
     * @param {Item} newItem - The item being added to a container
     * @param {Item} targetContainer - The container receiving the item
     * @param {Actor} actor - The actor that owns both items
     * @returns {Object} - { isDuplicate: boolean, existingContainer: Item|null, message: string }
     */
    isItemInOtherContainer(newItem, targetContainer, actor) {
        // Basic validation
        if (!newItem || !targetContainer || !actor) {
            return {
                isDuplicate: false,
                existingContainer: null,
                message: 'Invalid parameters provided',
            };
        }

        // Find all containers on this actor (excluding the target container)
        const containers = actor.items.filter((item) => item.type === 'container' && item.id !== targetContainer.id);

        // Exit early if there are no other containers
        if (!containers.length) {
            return {
                isDuplicate: false,
                existingContainer: null,
                message: '',
            };
        }

        // Check each container's itemList for the item
        for (const container of containers) {
            // Make sure itemList exists and is an array
            const itemList = container.system?.itemList || [];

            // Check if the item is in this container's itemList
            const isDuplicate = itemList.some((listItem) => listItem.id === newItem.id);

            if (isDuplicate) {
                return {
                    isDuplicate: true,
                    existingContainer: container,
                    message: `Cannot add ${newItem.name} to ${targetContainer.name} because it's already in ${container.name}`,
                };
            }
        }

        // Item is not in any other container
        return {
            isDuplicate: false,
            existingContainer: null,
            message: '',
        };
    }

    /**
     * Create a new item directly in a container
     * @param {Item} item - The item to create
     * @param {Item} container - The target container
     * @returns {Promise<Item>} The created item
     * @private
     */
    async _createItemInContainer(item, container) {
        console.log('ARSActorSheetV2', '_createItemInContainer', { item, container });
        // Check if the container can hold this item
        const canHold = this._containerCanHoldItem(container, item);
        if (!canHold) {
            ui.notifications.warn(`${item.name} will not fit into ${container.name}.`);
            return false;
        }

        // Create the item with the container ID set
        const itemData = item.toObject();
        itemData.system.location.state = 'container';

        // Create the item first so we have its ID
        const createdItems = await this.actor.createEmbeddedDocuments('Item', [itemData]);
        if (!createdItems.length) return false;

        const createdItem = createdItems[0];

        // Update container's itemList to include the new item
        const bundle = foundry.utils.deepClone(container.system.itemList) || [];
        bundle.push(utilitiesManager.makeItemListRecord(createdItem));

        // Update the container with the new item list
        await container.update({ 'system.itemList': bundle });
        if (createdItem.containedIn != container) {
            createdItem.containedIn = container;
        }

        return createdItem;
    }

    /**
     * Check if a container can hold a specific item
     * @param {Item} container - The container to check
     * @param {Item} item - The item to check
     * @returns {boolean} Whether the container can hold the item
     * @private
     */
    _containerCanHoldItem(container, item) {
        if (!container || container.type !== 'container') return false;

        // Check container capacity
        const currentWeight = parseInt(container.capacity?.value) || 0;
        const itemWeight = item.system.weight * (item.system.quantity || 1);
        const maxWeight = container.system.capacity?.max || 0;

        if (container.capacity.overloaded || (maxWeight > 0 && currentWeight + itemWeight > maxWeight)) return false;

        return true;
    }

    /**
     * Create a new item in the inventory (not in a container)
     * @param {Item} item - The item to create
     * @returns {Promise<Item>} The created item
     * @private
     */
    async _createItemInInventory(item) {
        console.log('ARSActorSheetV2', '_createItemInInventory', { item });
        const itemData = item.toObject();
        itemData.system.location.state = 'carried';
        return this.actor.createEmbeddedDocuments('Item', [itemData]);
    }

    /**
     * Handle dropping spell memorization data
     * @param {Object} data - The drop data
     * @private
     */
    async _handleMemorizationDrop(data) {
        debug.log('ARSActorSheetV2', '_handleMemorizationDrop', { data });

        // Implement memorization drop handling
        // This could be expanded with actual implementation
        return true;
    }

    /**
     * Handle dropping active effects
     * @param {Object} data - The drop data
     * @private
     */ async _handleEffectDrop(data) {
        debug.log('ARSActorSheetV2', '_handleEffectDrop', { data });

        return this.actor.createEmbeddedDocuments('ActiveEffect', [data.data]);
    }

    /**
     * Check if an item can be added to this character
     * @param {Item} item - The item to check
     * @returns {boolean} Whether the item can be added
     */
    canAddItem(item) {
        // Add any character-specific item validation logic here
        // For example, check if the character meets requirements for the item
        return true;
    }

    /**
     * Add a level to the actor for a given class.
     * @param {*} sourceClass
     */
    _addLevel(sourceClass) {
        return ActorHelperUtils.updateForLevelChange(this.actor, sourceClass, true);
    }

    /**
     * Remove a level from the actor for a given class.
     * @param {*} sourceClass
     */
    _removeLevel(sourceClass) {
        return ActorHelperUtils.updateForLevelChange(this.actor, sourceClass, false);
    }

    /**
     * Update the actor for a level change.
     * @param {*} sourceClass
     * @param {*} levelup
     * @param {*} processingDrop
     */
    async _updateForLevelChange(sourceClass, levelup, processingDrop = false) {
        return ActorHelperUtils.updateForLevelChange(this.actor, sourceClass, levelup, processingDrop);
    }

    /**
     * Update features/attributes for class/level change.
     * @param {*} level
     * @param {*} levelIndex
     * @param {*} sourceClass
     */
    async _updateFromClasses(level, levelIndex, sourceClass) {
        return ActorHelperUtils.updateFromClasses(this.actor, level, levelIndex, sourceClass);
    }

    /**
     * Configure health for level change.
     * @param {*} sourceClass
     * @param {*} advancementBundle
     * @param {*} advancement
     * @param {*} levelup
     * @param {*} processingDrop
     */
    async _configureHealth(sourceClass, advancementBundle, advancement, levelup, processingDrop) {
        return ActorHelperUtils.configureHealth(
            this.actor,
            sourceClass,
            advancementBundle,
            advancement,
            levelup,
            processingDrop
        );
    }

    /**
     * Reconfigure saves for class add/level changes.
     * @param {*} levelIndex
     * @param {*} sourceClass
     */
    async _reconfigureSaves(levelIndex, sourceClass) {
        return ActorHelperUtils.reconfigureSaves(this.actor, levelIndex, sourceClass);
    }

    /**
     * Add/remove abilities/skills (class.system.itemList items) on this class for this level.
     * @param {*} sourceClass
     * @param {*} dataBundle
     * @param {Boolean} showitems
     */
    async _reconfigureAcademics(source, level, showitems = true) {
        return ActorHelperUtils.reconfigureAcademics(this.actor, source, level, showitems);
    }

    /**
     * Update abilities/skills for race and background items.
     * @param {*} level
     */
    async _reconfigureRacialsAndBackground(level) {
        return ActorHelperUtils.reconfigureRacialsAndBackground(this.actor, level);
    }

    /**
     * Reconfigure attributes for class/level change.
     */
    async _reconfigureAttributes() {
        return ActorHelperUtils.reconfigureAttributes(this.actor);
    }

    /**
     * Recalculate all spell slots and cast level.
     */
    async _reconfigureSpellInfo() {
        return ActorHelperUtils.reconfigureSpellInfo(this.actor);
    }

    /**
     * Reconfigure psionics for class/level change.
     */
    async _reconfigurePsionics() {
        return ActorHelperUtils.reconfigurePsionics(this.actor);
    }
}
