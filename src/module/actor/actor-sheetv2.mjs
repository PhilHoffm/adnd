import { ARS } from '../config.js';
import * as ARSPartyInventory from '../desktop/party-tracker.mjs';
// import * as ARSRequests from '../desktop/party-tracker-requests.mjs';
import * as utilitiesManager from '../utilities.js';
import * as dialogManager from '../dialog.js';
import { ARSDice } from '../dice/dice.js';
import { onManageActiveEffect, prepareActiveEffectCategories } from '../effect/effects.js';
import { isControlActive, isAltActive, isShiftActive } from '../utilities.js';
import * as debug from '../debug.js';
import { ViewState } from '../viewstate.js';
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
import { prepareContext } from './sheet/sheet-context.mjs';
import { InventoryHelpers } from './sheet/sheet-inventory.mjs';
import { SpellHelpers } from './sheet/sheet-spells.mjs';
import { PsionicsHelpers } from './sheet/sheet-psionics.mjs';
import { SheetUtils } from './sheet/sheet-utils.mjs';
import * as SheetEvents from './sheet/sheet-events.mjs';

const { HandlebarsApplicationMixin, DocumentSheetV2 } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

export class ARSActorSheetV2 extends HandlebarsApplicationMixin(foundry.applications.sheets.ActorSheetV2) {
    static DEFAULT_OPTIONS = {
        ...super.DEFAULT_OPTIONS,
        classes: ['ars', 'sheet', 'actor', 'actor-sheet'],
        window: {
            icon: 'fas fa-user',
            title: 'ARS.actor.sheet.title',
            width: 550,
            height: 900,
            resizable: true,
            minimizable: true,
        },
    };

    static PARTS = {};

    async _onFirstRender(context, options) {
        console.log('ARSActorSheetV2 _onFirstRender', { context, options });
        await super._onFirstRender(context, options);

        const html = $(this.element);
        this.initializeCollapseables(html);
    }

    async _prepareContext(options) {
        // Provide a hook for super._prepareContext since we can't call it from the helper
        this._superPrepareContext = super._prepareContext.bind(this);
        return prepareContext(this, options);
    }

    /** @override */ async _onRender(context, options) {
        await super._onRender(context, options);
        const html = $(this.element);
        this.html = html;
        // Store native DOM element for modern API usage
        const rootElement = this.element;

        SheetUtils.disableOverriddenFields(html, this.actor);
        InventoryHelpers.attachDragHandlers(this, html);

        // Register all standard event handlers via SheetEvents module
        // This handles most of the common event registrations        SheetEvents.registerSheetEvents(this, html);

        // #region controls - only add event handlers that are not covered by SheetEvents.registerSheetEvents

        let actor = this.actor; // These are specialized handlers that aren't in SheetEvents
        rootElement.querySelectorAll('.btn_expand_all').forEach((button) => {
            button.addEventListener('click', (event) => {
                const containers = Array.from(html[0].querySelectorAll('.item-list.inventory .container-collapse'));
                const open = containers[0]?.style.display === 'none';
                containers.forEach((container) => {
                    container.style.display = open ? 'block' : 'none';
                });
                event.stopPropagation();
            });
        });
        rootElement.querySelectorAll('.btn_select_all').forEach((button) => {
            button.addEventListener('click', (event) => {
                const items = Array.from(html[0].querySelectorAll('.item-list.inventory .item.item-entry'));
                const unselect = items[0]?.classList.contains('item-row-selection-highlight');
                this.bulkItemSelection = [];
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
        rootElement.querySelectorAll('.character-item-save-control').forEach((control) => {
            control.addEventListener('click', async () => {
                this.actor.makeAllItemsSavingsThrow();
            });
        }); // Specialized handlers that need to remain in actor-sheetV2.mjs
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
        rootElement.querySelectorAll('.create-action-lists').forEach((button) => {
            button.addEventListener('click', (event) => SpellHelpers.createNPCActionList(this, event));
        });
        rootElement.querySelectorAll('.create-spell-lists').forEach((button) => {
            button.addEventListener('click', (event) => SpellHelpers.createNPCSpellList(this, event));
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
        rootElement.querySelectorAll('.item-edit').forEach((btn) => {
            btn.addEventListener('click', (ev) => {
                const li = ev.currentTarget.closest('.item');
                const item = this.actor.getEmbeddedDocument('Item', li.dataset.id);
                if (!item) {
                    ui.notifications.error(`Item cannot be found in inventory.`);
                    return;
                }
                item.sheet.render(true);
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
                    SheetEvents.onItemImageClicked(this, event, html);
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

                console.log('actor-sheet.js item-view', { element, editable });

                if (!item) {
                    ui.notifications.error(`Item cannot be found in inventory.`);
                    return;
                }
                item.sheet.render(true, {
                    editable: editable,
                });
            });
        });
        rootElement.querySelectorAll('.item-provisions-delete').forEach((btn) => {
            btn.addEventListener('click', async (event) => {
                const element = event.currentTarget;
                const li = element.closest('li');
                const type = li.dataset.type;

                if (type) {
                    if (await dialogManager.confirm(`Remove daily ${type} item`, 'Confirm')) {
                        await this.actor.update({
                            [`system.details.provisions.${type}`]: null,
                        });
                        console.log('');
                    }
                }
            });
        });
        rootElement.querySelectorAll('.item-provisions-edit').forEach((btn) => {
            btn.addEventListener('click', (event) => {
                const element = event.currentTarget;
                const li = element.closest('li');
                const item = this.actor.getEmbeddedDocument('Item', li.dataset.id);
                if (!item) {
                    ui.notifications.error(`Item cannot be found in inventory.`);
                    return;
                }
                item.sheet.render(true);
            });
        });
        rootElement.querySelectorAll('.item-provisions-select').forEach((btn) => {
            btn.addEventListener('click', async (event) => {
                const element = event.currentTarget;
                const type = element.dataset.type;

                if (type) {
                    const itemId = await dialogManager.getInventoryItem(this.actor, `Select ${type}`, `${type} Item`, {
                        inventory: this.actor.provisions,
                    });
                    const item = this.actor.getEmbeddedDocument('Item', itemId);
                    if (item) {
                        this.actor.update({
                            [`system.details.provisions.${type}`]: item.id,
                        });
                    } else {
                        ui.notifications.error(`'${type}' was not selected`);
                    }
                }
            });
        });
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
        });

        rootElement.querySelectorAll('.memorized-spellbook').forEach((button) => {
            button.addEventListener('click', (event) => SpellHelpers.buildSpellbookFromActor(this, event));
        });

        rootElement.querySelectorAll('.memslot-random-populate-control').forEach((btn) => {
            btn.addEventListener('click', (event) => SpellHelpers.randomSpellListPopulation(event, this.actor));
        });

        rootElement.querySelectorAll('.sel_inventory_filter').forEach((select) => {
            select.addEventListener('change', function () {
                const filter = this.value;
                utilitiesManager.filterHelper(rootElement, filter);
                // Simulate keyup by calling the search function directly
                const searchEvent = new Event('keyup');
                rootElement.querySelectorAll('.txt_inventory_search').forEach((input) => input.dispatchEvent(searchEvent));
            });
        });

        rootElement.querySelectorAll('.txt_inventory_search').forEach((input) => {
            input.addEventListener('keyup', function () {
                const searchQuery = this.value;
                // Assuming there's only one selFilter, get its value
                const filterElements = rootElement.querySelectorAll('.sel_inventory_filter');
                const filter = filterElements.length > 0 ? filterElements[0].value : '';
                utilitiesManager.searchHelper(html, searchQuery, filter);
            });
        });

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
     * Initialize all collapsible containers in the sheet
     * @param {HTMLElement|JQuery} element - The sheet's root element
     */
    initializeCollapseables(element) {
        // Convert from jQuery to DOM element if needed
        const rootElement = element instanceof jQuery ? element[0] : element;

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
}
