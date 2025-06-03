import { ARS } from '../config.js';
import * as ARSPartyInventory from '../desktop/party-tracker.mjs';
// import * as ARSRequests from '../desktop/party-tracker-requests.mjs';
import * as utilitiesManager from '../utilities.js';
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
import { ARSItemBrowser } from '../apps/item-browser.js';
import { ActorHelperUtils } from './actor-helper-utils.mjs';
// import { prepareContext } from './sheet/sheet-context.mjs';
import * as HelperContext from './sheet/sheet-context.mjs';
import { InventoryHelpers } from './sheet/sheet-inventory.mjs';
import { SpellHelpers } from './sheet/sheet-spells.mjs';
import { PsionicsHelpers } from './sheet/sheet-psionics.mjs';
import { ProvisionHelpers } from './sheet/sheet-provisions.mjs';
import * as SheetEvents from './sheet/sheet-events.mjs';

const { HandlebarsApplicationMixin, DocumentSheetV2 } = foundry.applications.api;

export class ARSActorSheetV2 extends HandlebarsApplicationMixin(foundry.applications.sheets.ActorSheetV2) {
    static DEFAULT_OPTIONS = {
        ...super.DEFAULT_OPTIONS,
        form: {
            submitOnChange: true,
            closeOnSubmit: false,
        },
        classes: ['ars', 'sheetv2', 'actorv2', 'actor-sheetv2'],
        window: {
            icon: 'fas fa-dragon',
            title: 'ARS.actor.sheet.title',
            resizable: true,
            minimizable: true,
        },
        position: {
            width: 630,
            height: 890,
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

    static PARTS = {
        navbar: { template: 'systems/ars/templates/actor/parts/tab-navigation.hbs' },
        header: { template: 'systems/ars/templates/actor/character-header-sheetv2.hbs' },
        combatheader: { template: 'systems/ars/templates/actor/actor-combat-header-sheetv2.hbs' },

        main: { template: 'systems/ars/templates/actor/tabs/actor-maintab-sheetv2.hbs', scrollable: ['.scrollable'] },
        combat: { template: 'systems/ars/templates/actor/tabs/actor-combattab-sheetv2.hbs', scrollable: ['.scrollable'] },
        spells: { template: 'systems/ars/templates/actor/tabs/actor-spellstab-sheetv2.hbs', scrollable: ['.scrollable'] },
        psionics: { template: 'systems/ars/templates/actor/tabs/actor-psionicstab-sheetv2.hbs', scrollable: ['.scrollable'] },
        effects: { template: 'systems/ars/templates/actor/tabs/actor-effectstab-sheetv2.hbs', scrollable: ['.scrollable'] },
        items: { template: 'systems/ars/templates/actor/tabs/actor-itemstab-sheetv2.hbs', scrollable: ['.scrollable'] },
        proficiencies: {
            template: 'systems/ars/templates/actor/tabs/actor-proficienciestab-sheetv2.hbs',
            scrollable: ['.scrollable'],
        },
        details: { template: 'systems/ars/templates/actor/tabs/actor-detailstab-sheetv2.hbs', scrollable: ['.scrollable'] },
        description: {
            template: 'systems/ars/templates/actor/tabs/actor-descriptiontab-sheetv2.hbs',
            scrollable: ['.scrollable'],
        },

        footer: { template: 'systems/ars/templates/actor/actor-footer.hbs' },
    };

    static TABS = {
        primary: {
            tabs: [
                {
                    id: 'main',
                    icon: 'fas fa-helmet-battle',
                    label: 'ARS.sheet.actor.character',
                    tooltip: 'ARS.sheet.actor.tooltip.character',
                },
                {
                    id: 'combat',
                    icon: 'fas fa-swords',
                    label: 'ARS.sheet.actor.combat',
                    tooltip: 'ARS.sheet.actor.tooltip.combat',
                },
                {
                    id: 'spells',
                    icon: 'fas fa-book-reader',
                    label: 'ARS.sheet.actor.spells',
                    tooltip: 'ARS.sheet.actor.tooltip.spells',
                },
                {
                    id: 'psionics',
                    icon: 'fas fa-file-alt',
                    label: 'ARS.sheet.actor.psionics',
                    tooltip: 'ARS.sheet.actor.tooltip.psionics',
                },
                {
                    id: 'effects',
                    icon: 'fas fa-bolt',
                    label: 'ARS.sheet.actor.effects',
                    tooltip: 'ARS.sheet.actor.tooltip.effects',
                },
                {
                    id: 'items',
                    icon: 'fas fa-treasure-chest',
                    label: 'ARS.sheet.actor.items',
                    tooltip: 'ARS.sheet.actor.tooltip.items',
                },
                {
                    id: 'proficiencies',
                    icon: 'fas fa-fist-raised',
                    label: 'ARS.sheet.actor.proficiencies',
                    tooltip: 'ARS.sheet.actor.tooltip.proficiencies',
                },
                {
                    id: 'details',
                    icon: 'fas fa-cog',
                    label: 'ARS.sheet.actor.details',
                    tooltip: 'ARS.sheet.actor.tooltip.details',
                },
                {
                    id: 'description',
                    icon: 'fas fa-feather',
                    label: 'ARS.sheet.actor.description',
                    tooltip: 'ARS.sheet.actor.tooltip.description',
                },
            ],
            initial: 'main',
        },
    };

    /** @inheritdoc */
    _prepareTabs(group) {
        const tabs = super._prepareTabs(group);

        if (group === 'primary') {
            if (['character', 'npc'].includes(this.document.type)) {
                if (!this.actor.hasSpellSlots) {
                    delete tabs.spells;
                }
                if (!this.actor.hasPsionics) {
                    delete tabs.psionics;
                }
            }
            if (this.document.limited) {
                // tabs.biography.active = true;
                // tabs.biography.cssClass = 'active';
                // return { biography: tabs.biography };
            }

            if (this.document.type !== 'character') {
                // delete tabs.equipment;
                // delete tabs.projects;
            }
        }

        return tabs;
    }

    async _onFirstRender(context, options) {
        await super._onFirstRender(context, options);
        this.bulkItemSelection = [];
    }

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

    static async #deleteItem(event, target) {
        const itemId = target.closest('[data-id]').dataset.id;
        const item = this.actor.items.get(itemId);
        if (!item) return;

        if (await dialogManager.confirm(`Are you sure you want to delete ${item.name}?`, 'Delete Item')) {
            // Delete the item
            return this.actor.deleteEmbeddedDocuments('Item', [item.id]);
        }
    }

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

    static #makeAllItemsSavingsThrow(event, target) {
        this.actor.makeAllItemsSavingsThrow();
    }

    /** @override */
    async _onRender(context, options) {
        await super._onRender(context, options);
        // Use native DOM element directly instead of jQuery
        const rootElement = this.element;

        ActorHelperUtils.disableOverriddenFields(rootElement, this.actor);
        InventoryHelpers.attachDragHandlers(this, rootElement);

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

        rootElement.querySelectorAll('.btn_expand_all').forEach((button) => {
            button.addEventListener('click', (event) => {
                const containers = Array.from(rootElement.querySelectorAll('.item-list.inventory .container-collapse'));
                const open = containers[0]?.style.display === 'none';
                containers.forEach((container) => {
                    container.style.display = open ? 'block' : 'none';
                });
                event.stopPropagation();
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
                utilitiesManager.sortActorItems(actor);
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
        // Specialized handlers that need to remain in actor-sheetV2.mjs
        rootElement.querySelectorAll('.clone-covert-actor').forEach((btn) => {
            btn.addEventListener('click', async (event) => {
                const newType = this.actor.type === 'character' ? 'npc' : 'character';
                if (
                    await dialogManager.confirm(
                        `Are you sure you want to create a ${newType} clone of ${this.actor.name}?`,
                        'Clone Conversion'
                    )
                ) {
                    const actorData = this.actor.toObject();
                    actorData.type = newType;
                    actorData.name = this.actor.name + ` (${newType})`;
                    actorData.folder = undefined;
                    const newActor = Actor.create(
                        { ...actorData },
                        {
                            renderSheet: true,
                        }
                    );
                }
            });
        });

        rootElement.querySelectorAll('.generate-random-name').forEach((button) => {
            button.addEventListener('click', (event) => {
                const element = event.currentTarget;
                const tokenId = element.getAttribute('data-token-uuid');
                utilitiesManager.generateRandomName(this.actor, tokenId);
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
                utilitiesManager.filterHelper(rootElement, filter);
                utilitiesManager.searchHelper(rootElement, searchQuery, filter);
            };

            rootElement.querySelectorAll('.sel_inventory_filter').forEach((select) => {
                select.addEventListener('change', updateSearch);
            });

            rootElement.querySelectorAll('.txt_inventory_search').forEach((input) => {
                input.addEventListener('keyup', updateSearch);
            });
        };

        setupSearchAndFilter();

        // #endregion        // owner specific listeners - only register context menus here as SheetEvents handles the rest
        if (this.actor.isOwner) {
            /**
             * This is a context menu for weapons and mem-slots to roll initiative with them
             */
            new foundry.applications.ux.ContextMenu.implementation(rootElement, '.weapon-combat', this.combatItemContext, {
                jQuery: false,
            });

            new foundry.applications.ux.ContextMenu.implementation(rootElement, '.memorization-slot', this.combatItemContext, {
                jQuery: false,
            });
        } // end was owner

        // init info helper
        utilitiesManager.initInfoTooltips(rootElement);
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
    _canDragStart(event, target) {
        return this.actor.isOwner;
    }

    /**
     * Check if the current user can drop items onto this sheet
     * @param {DragEvent} event - The drop event
     * @param {HTMLElement} target - The drop target
     * @returns {boolean} Whether the user can drop onto this sheet
     * @private
     */
    _canDrop(event, target) {
        return this.actor.isOwner;
    }

    /**
     * Handles the beginning of a drag operation on items
     * @param {DragEvent} event - The drag event
     * @param {HTMLElement} target - The target element being dragged
     * @private
     */
    _onDragStart(event, target) {
        debug.log('ARSActorSheetV2', '_onDragStart', { event, target });

        // Get item information from the target
        const itemId = target.dataset.itemId;
        const item = this.actor.items.get(itemId);

        if (!item) return;

        // Create a structured data format for the drag operation
        const dragData = {
            type: 'Item',
            uuid: item.uuid,
            id: item.id,
            actorId: this.actor.id,
            actorUuid: this.actor.uuid,
            tokenId: this.actor?.token?.id || null,
            sceneId: this.actor?.token?.parent?.id || null,
            data: item.toObject(),
        };

        // Set data transfer with proper format
        event.dataTransfer.setData('text/plain', JSON.stringify(dragData));

        // Create a drag preview for better UX
        const dragImage = new Image();
        dragImage.src = item.img;
        dragImage.width = 32;
        event.dataTransfer.setDragImage(dragImage, 16, 16);
    }
    /**
     * Handle dropping of an item onto the actor sheet
     * @param {DragEvent} event - The drop event
     * @private
     */

    async _onDrop(event) {
        console.log('ARSActorSheetV2', '_onDrop', { event });

        if (await onDropAction.bind(this.actor)(event, true)) {
            return true; // If the drop was handled by an action, exit early
        }

        try {
            // Get the dropped data
            const data = JSON.parse(event.dataTransfer.getData('text/plain'));
            let dropSource = undefined;
            if (data.uuid) {
                dropSource = await fromUuid(data.uuid);
            }
            // Handle different drop types
            switch (data.type) {
                case 'Item':
                    return this._handleItemDrop(event, data, dropSource);
                case 'Memorization':
                    return this._handleMemorizationDrop(event, data, dropSource);
                case 'ActiveEffect':
                    return this._handleEffectDrop(event, data, dropSource);
                default:
                    return super._onDrop(event); // Fallback to default handling for other types
            }
        } catch (err) {
            console.error('Error handling drop event:', err);
            return super._onDrop(event);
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
    async _handleItemDrop(event, data, dropSource) {
        console.log('ARSActorSheetV2', '_handleItemDrop', { data });

        // Get the item from the data
        const item = await Item.fromDropData(data);
        if (!item) {
            ui.notifications.error('No valid item in drop data');
            return false;
        }

        // Determine drop target information
        let targetContainer = null;

        // Process sibling items and drop target

        // Filter out the source item from siblings list if it's being moved
        const siblings = dropSource ? this.actor.items.filter((i) => i.id !== dropSource.id) : [];

        // Find the DOM element that received the drop
        // Find the DOM element that received the drop
        const dropTarget = event.target.closest('[data-item-id]');
        const inventoryList = event.target.closest('.item-list.inventory');
        const isDropOutsideItems = inventoryList && !dropTarget;

        // Extract the target item ID from the DOM element
        const targetId = dropTarget?.dataset.itemId || null;

        // Find the corresponding item object in the actor's inventory
        const target = targetId ? siblings.find((s) => s.id === targetId) : null;

        if (target?.type == 'container') targetContainer = this.actor.items.get(target.id);

        // Determine if we're moving an item within the same actor or from elsewhere
        const isSameActor = data.actorId === this.actor.id;

        const sourceId = data?.uuid ? data.uuid : data?.id;
        const sourceItem = sourceId ? await fromUuid(sourceId) : undefined;
        // Handle internal inventory management
        if (isSameActor) {
            // Internal inventory reorganization
            if (targetContainer) {
                // Move an existing item into a container
                if (sourceItem) {
                    return this._moveItemToContainer(sourceItem, targetContainer);
                }
            } else if (isDropOutsideItems) {
                // Handle drop outside any specific item but within inventory area
                if (sourceItem) {
                    // Determine if it should go to top or bottom based on drop position
                    const inventoryRect = inventoryList.getBoundingClientRect();
                    const dropY = event.clientY;
                    const midPoint = inventoryRect.top + inventoryRect.height / 2;

                    // Get all sortable items
                    const sortableItems = this.actor.items.filter((i) => !i.containedIn);

                    if (dropY < midPoint) {
                        // Drop in top half - place at the beginning
                        return this.actor.updateEmbeddedDocuments('Item', [
                            {
                                _id: sourceItem.id,
                                sort: Math.min(...sortableItems.map((i) => i.sort)) - 10,
                            },
                        ]);
                    } else {
                        // Drop in bottom half - place at the end
                        return this.actor.updateEmbeddedDocuments('Item', [
                            {
                                _id: sourceItem.id,
                                sort: Math.max(...sortableItems.map((i) => i.sort)) + 10,
                            },
                        ]);
                    }
                }
            } else {
                // Move an item from a container to the main inventory
                const sourceItem = this.actor.items.get(data.id);
                if (sourceItem && sourceItem.containedIn) {
                    return this._moveItemFromContainer(sourceItem);
                } else if (target && sourceItem.id !== target.id) {
                    // Reorder items within the inventory (place sourceItem before target)
                    return this.actor.updateEmbeddedDocuments('Item', [
                        {
                            _id: sourceItem.id,
                            sort: target.sort - 1, // Position just before the target
                        },
                    ]);
                }
            }
        } else if (sourceItem) {
            // If we have a source item but no target container, create a new item in the inventory
            return this._createItemInInventory(sourceItem);
        }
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
            ui.notifications.warn(`${container.name} cannot hold this item.`);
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
            ui.notifications.warn(`${container.name} cannot hold this item.`);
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
        const currentWeight = container.system.capacity?.currentWeight || 0;
        const itemWeight = item.system.weight * (item.system.quantity || 1);
        const maxWeight = container.system.capacity?.maxWeight || 0;

        if (maxWeight > 0 && currentWeight + itemWeight > maxWeight) return false;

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

    _addLevel(sourceClass) {
        // console.log("actor-sheet.js _addLevel", sourceClass);
        return ActorHelperUtils.updateForLevelChange(this.actor, sourceClass, true);
    }

    _removeLevel(sourceClass) {
        // console.log("actor-sheet.js _removeLevel", sourceClass);
        return ActorHelperUtils.updateForLevelChange(this.actor, sourceClass, false);
    }

    async _updateForLevelChange(sourceClass, levelup, processingDrop = false) {
        return ActorHelperUtils.updateForLevelChange(this.actor, sourceClass, levelup, processingDrop);
    }

    /**
     *
     * Update various features/attributes for class/level change
     *
     * @param {*} level
     * @param {*} levelIndex
     * @param {*} sourceClass
     */
    async _updateFromClasses(level, levelIndex, sourceClass) {
        return ActorHelperUtils.updateFromClasses(this.actor, level, levelIndex, sourceClass);
    }

    /**
     *
     * Configure health for level change
     *
     * @param {*} sourceClass
     * @param {*} advancementBundle
     * @param {*} advancement
     * @param {*} levelup
     * @returns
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
     *
     * Reconfigure saves for class add/level changes
     *
     * @param {*} levelIndex the index of the level to configure for (level-1)
     * @returns
     */
    async _reconfigureSaves(levelIndex, sourceClass) {
        return ActorHelperUtils.reconfigureSaves(this.actor, levelIndex, sourceClass);
    }

    /**
     *
     * Add/remove abilities/skills (class.system.itemList items) on this class for this level
     *
     * Supports adding and removing if the levels change.
     *
     * @param {*} sourceClass
     * @param {*} dataBundle
     * @param {Boolean} showitems show dialog with items created
     * @returns
     */
    async _reconfigureAcademics(source, level, showitems = true) {
        return ActorHelperUtils.reconfigureAcademics(this.actor, source, level, showitems);
    }

    /**
     *
     * Update abilities/skills for race and background items
     *
     * @param {*} level
     */
    async _reconfigureRacialsAndBackground(level) {
        return ActorHelperUtils.reconfigureRacialsAndBackground(this.actor, level);
    }

    /**
     *
     * Reconfigure attributes for class/level change
     *
     * @param {*} dataBundle
     * @param {*} levelIndex
     * @returns
     */
    async _reconfigureAttributes() {
        return ActorHelperUtils.reconfigureAttributes(this.actor);
    }

    /**
     * Recalculate all spell slots and cast level
     *
     */
    async _reconfigureSpellInfo() {
        return ActorHelperUtils.reconfigureSpellInfo(this.actor);
    }

    /**
     *
     * Reconfigure attributes for class/level change
     *
     * @param {*} dataBundle
     * @param {*} levelIndex
     * @returns
     */
    async _reconfigurePsionics() {
        return ActorHelperUtils.reconfigurePsionics(this.actor);
    }
}
