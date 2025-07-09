/**
 * @fileoverview ARS Item Browser V2 - ApplicationV2 Implementation
 *
 * This module provides a modern ApplicationV2-based item browser for the Advanced Roleplay System (ARS)
 * in Foundry VTT v13+. It replaces the legacy Application implementation with a more robust and
 * maintainable solution using HandlebarsApplicationMixin.
 *
 * The ARSItemBrowserV2 class provides comprehensive item browsing functionality including:
 * - Multi-category item filtering (weapons, armor, spells, consumables, etc.)
 * - Advanced search and filtering capabilities with real-time updates
 * - Item acquisition with automatic actor inventory management
 * - Drag-and-drop support for seamless item transfer
 * - Responsive UI with modern DOM manipulation (no jQuery dependency)
 * - Comprehensive error handling and user feedback
 *
 * Key Features:
 * - Filter items by type, subtype, rarity, cost, and custom criteria
 * - Search functionality across item names and descriptions
 * - Batch item operations and selection management
 * - Integration with ARS actor sheets and inventory systems
 * - Extensible architecture for future enhancements
 *
 * @version 2.0.0
 * @requires foundry-vtt ^13.0.0
 * @requires advanced-roleplay-system
 */

import { ARS } from '../config.js';
import * as utilitiesManager from '../utilities.js';
import * as uiUtilities from '../utilities/ui.mjs';
import * as dialogManager from '../dialog.js';
import * as debug from '../debug.js';
import * as initLibrary from '../library.js';
import * as LootableHelpers from '../actor/sheet/sheet-helper-lootables.mjs';

/**
 * ApplicationV2 version of the ARS Item Browser
 * This class uses the modern ApplicationV2 framework with HandlebarsApplicationMixin
 */
export class ARSItemBrowserV2 extends foundry.applications.api.HandlebarsApplicationMixin(
    foundry.applications.api.ApplicationV2
) {
    /**
     * Constructs a new ARSItemBrowserV2 instance
     * Initializes the browser with empty items array and default filter configuration
     * @param {Object} options - Configuration options for the application
     */
    constructor(options = {}) {
        super(options);
        this.items = [];
        this.initFilters();
    }

    /**
     * ApplicationV2 configuration options
     */
    static DEFAULT_OPTIONS = {
        id: 'item-browser-sheet-v2',
        tag: 'form',
        classes: ['ars', 'item-browser'],
        template: 'systems/ars/templates/apps/item-browser.hbs',
        window: {
            title: 'Item Browser',
            resizable: true,
            minimizable: true,
            icon: 'fas fa-shopping-basket',
        },
        position: {
            width: 'auto',
            height: 'auto',
        },
        actions: {},
        form: {
            handler: this._onSubmitForm,
            closeOnSubmit: false,
        },
    };

    static PARTS = {
        main: { template: 'systems/ars/templates/apps/item-browser.hbs' },
        footer: { template: 'templates/generic/form-footer.hbs' },
    };

    /**
     * Initialize filters object with default values
     * Maintains the same structure as the original implementation
     * Sets up comprehensive filtering system for different item types including spells, weapons, armor, skills, and general items
     */
    initFilters() {
        this.filters = {
            type: 'item', // Filter by item type
            source: 'all', // Filter by source, default is 'All'
            general: {
                name: '', // Filter by name
                description: '', // Filter by description
            },
            spell: {
                type: {
                    value: '', // Filter by spell type
                },
                level: {
                    value: '', // Filter by spell level, default is ''
                    listOptions: [],
                },
                sphere: {
                    value: '', // Filter by spell sphere
                    listOptions: [],
                },
                school: {
                    value: '', // Filter by spell school
                    listOptions: [],
                },
            },
            weapon: {
                'attack.type': {
                    value: '', // Filter by weapon attack type
                    listOptions: [],
                },
                'damage.normal': {
                    value: '', // Filter by weapon normal damage
                    listOptions: [],
                },
                'damage.type': {
                    value: '', // Filter by weapon damage type
                    listOptions: [],
                },
            },
            armor: {
                'protection.type': {
                    value: '', // Filter by armor protection type
                    listOptions: [],
                },
                'protection.ac': {
                    value: '', // Filter by armor protection AC value
                    listOptions: [],
                },
            },
            skill: {
                groups: {
                    value: '', // Filter by skill group
                    listOptions: [],
                },
                'features.cost': {
                    value: '', // Filter by skill feature cost
                    listOptions: [],
                },
                'features.ability': {
                    value: '', // Filter by skill feature ability
                    listOptions: [],
                },
                'features.modifiers.formula': {
                    value: '', // Filter by skill feature modifiers formula
                    listOptions: [],
                },
            },
            item: {
                'attributes.type': {
                    value: '', // Filter by item attribute type
                    listOptions: [],
                },
                'attributes.subtype': {
                    value: '', // Filter by item attribute subtype
                    listOptions: [],
                },
                'attributes.rarity': {
                    value: '', // Filter by item attribute rarity
                    listOptions: [],
                },
            },
        };
    }

    /**
     * Prepare context data for rendering
     * Replaces the original getData() method
     * Builds document types, applies filters, and prepares item lists for display
     * @param {Object} options - Rendering options passed from ApplicationV2
     * @returns {Promise<Object>} Context object containing all data needed for template rendering
     */
    async _prepareContext(options) {
        await this._loadItems();

        const context = await super._prepareContext(options);

        // Build document types
        const docTypes = ['all', ...Object.keys(game.system.documentTypes.Item)];
        context.documentTypes = docTypes.reduce((acc, type) => {
            acc[type] = utilitiesManager.capitalize(type);
            return acc;
        }, {});

        context.this = this;
        context.filters = this.filters;
        context.game = game;
        context.config = ARS;
        context.items = this.items;

        // Filter item list by source
        if (this.filters.source && this.filters.source !== 'all') {
            context.items = context.items.filter((i) => {
                return (this.filters.source === 'world' && !i.pack) || i.pack === this.filters.source;
            });
        }

        // Filter item list by name and type
        context.items = context.items.filter(
            (i) =>
                i.isIdentified &&
                (i.type === this.filters.type || this.filters.type === 'all') &&
                (!this.filters.general.name || i.name?.match(new RegExp(`${this.filters.general.name}`, 'ig')))
        );

        // Apply special filters for specific item types
        if (this.filters[this.filters.type]) {
            const specialFilters = this.filters[this.filters.type];
            for (const filter of Object.keys(specialFilters)) {
                const value = String(specialFilters[filter].value);
                if (value) {
                    context.items = context.items.filter((i) => {
                        const dataValue = foundry.utils.getProperty(i.system, filter);
                        return dataValue && String(dataValue)?.match(new RegExp(`${value}`, 'ig'));
                    });
                }
            }
        }

        // Build source list
        const sourceList = [
            { label: 'All', value: 'all' },
            { label: 'World', value: 'world' },
        ];

        // Add pack sources to the sourceList
        this.items
            .filter((i) => i.pack)
            .forEach((m) => {
                if (!sourceList.some((obj) => obj.value === m.pack)) {
                    const pack = game.packs.get(m.pack);
                    sourceList.push({
                        label: pack.metadata.label,
                        value: m.pack,
                    });
                }
            });

        // Set the source filter to a readable name
        context.filters.sourceName = sourceList.find((entry) => entry.value === this.filters.source)?.label || 'MISSING';
        context.sourceList = sourceList;

        return context;
    }

    /**
     * Actions performed before the first render
     * Ensures items are loaded before the initial display
     * @param {Object} context - The prepared context data
     * @param {Object} options - Rendering options
     */
    async _preFirstRender(context, options) {
        await super._preFirstRender(context, options);
        await this._loadItems();
    }

    /**
     * Actions performed before any render
     * Checks if items need to be reloaded and loads them if necessary
     * @param {Object} context - The prepared context data
     * @param {Object} options - Rendering options
     */
    async _preRender(context, options) {
        await super._preRender(context, options);
    }

    /**
     * Load items from world and packs
     * Replaces the logic from the original _render method
     * Combines world items and pack items into a single sorted collection
     * Applies permission filtering for non-GM users
     */
    async _loadItems() {
        let worldItems = [];

        if (!game?.ars?.library?.packs?.items) {
            ui.notifications.warn(`Item browser is loading pack data...please wait.`);
            return;
        }

        const packItems = game.ars.library.packs.items;

        if (game.user.isGM) {
            worldItems = game.items.contents;
        } else {
            worldItems = game.items.contents.filter((i) => i.permission > 1);
        }

        this.items = worldItems.concat(packItems);
        this.items.sort(utilitiesManager.sortByRecordName);
    }

    /**
     * Actions performed after first render
     * Attaches event listeners and initializes tooltips for the first time
     * @param {Object} context - The prepared context data
     * @param {Object} options - Rendering options
     */
    async _onFirstRender(context, options) {
        await super._onFirstRender(context, options);
        uiUtilities.initInfoTooltips(this.element);
    }

    /**
     * Actions performed after any render
     * Re-attaches event listeners and reinitializes tooltips after subsequent renders
     * Sets up drag and drop functionality for item entries
     * @param {Object} context - The prepared context data
     * @param {Object} options - Rendering options
     */
    async _onRender(context, options) {
        await super._onRender(context, options);

        uiUtilities.initInfoTooltips(this.element);

        const dragDropInfo = [
            {
                dragSelector: '.item-entries .filter-name',
                dropSelector: null,
            },
        ];
        for (const config of dragDropInfo) {
            new foundry.applications.ux.DragDrop({
                dragSelector: config.dragSelector,
                dropSelector: config.dropSelector,
                permissions: {
                    dragstart: () => game.user?.isGM,
                    drop: () => false,
                },
                callbacks: {
                    drop: undefined,
                    dragstart: this._onDragStart.bind(this),
                },
            }).bind(this.element);
        }

        this._attachEventListeners();
    }

    /**
     * Attach event listeners using modern DOM methods
     * Replaces the original activateListeners method
     * Sets up all interactive elements including filters, buttons, and special field handlers
     */
    _attachEventListeners() {
        const rootElement = this.element;

        // General search events
        rootElement.querySelectorAll('.filter-item-type, .filter-name, .filter-source').forEach((el) => {
            el.addEventListener('change', (event) => this._searchGeneral(event));
        });

        // Search submit button
        rootElement.querySelector('.filter-search').addEventListener('click', (event) => this._performSearch(event));

        // Item action buttons
        rootElement.querySelectorAll('.item-take').forEach((btn) => {
            btn.addEventListener('click', (event) => this._itemTake(event));
        });

        rootElement.querySelectorAll('.item-buy').forEach((btn) => {
            btn.addEventListener('click', (event) => this._itemBuy(event));
        });

        rootElement.querySelectorAll('.item-edit').forEach((btn) => {
            btn.addEventListener('click', (event) => this._itemEdit(event));
        });

        // Refresh compendiums button
        rootElement.querySelector('.refresh-compendiums').addEventListener('click', (event) => this._refreshCompendiums(event));

        // Add listeners for special filter fields
        for (const tag of Object.keys(game.system.documentTypes.Item)) {
            if (this.filters[tag]) {
                const specialFilters = this.filters[tag];
                for (const filter of Object.keys(specialFilters)) {
                    const nodotsFilter = filter.replace(/\./g, '_');
                    const filterField = rootElement.querySelector(`.filter-field-${nodotsFilter}`);
                    if (filterField) {
                        filterField.addEventListener('change', (event) => this._performSearch(event));
                    }
                }
            }
        }
    }

    /**
     * Handle general search filter changes
     * Processes changes to item type, source, and name filters
     * Updates the filter state and triggers a re-render
     * @param {Event} event - The change event from the filter element
     */
    _searchGeneral(event) {
        event.preventDefault();
        const filterFields = event.currentTarget.closest('.filter-fields');

        const itemFilter = filterFields.querySelector('select[name="item-type"]')?.value;
        const sourceFilter = filterFields.querySelector('select[name="filter-source"]')?.value;
        const nameFilter = filterFields.querySelector('input[name="filter-name"]')?.value;

        if (itemFilter) {
            this.filters.type = itemFilter;
            this.filters.source = sourceFilter;
            this.filters.general.name = nameFilter;
            this.render();
        }
    }

    /**
     * Handle search filter submission
     * Processes advanced filter fields specific to the selected item type
     * Updates special filters and triggers a re-render to show filtered results
     * @param {Event} event - The submit event from the search form
     */
    _performSearch(event) {
        console.log('item-browser.mjs _performSearch', { event });
        event.preventDefault();
        const filterFields = event.currentTarget.closest('.filter-fields');

        // Apply special filters
        if (this.filters[this.filters.type]) {
            for (const filter of Object.keys(this.filters[this.filters.type])) {
                const nodotsFilter = filter.replace(/\./g, '_');
                const value = filterFields.querySelector(`input[name="filter-field-${nodotsFilter}"]`)?.value;
                this.filters[this.filters.type][filter].value = value;
            }
        }

        this.render();
    }

    /**
     * Handle item take action
     * Initiates the item acquisition process without cost (free taking)
     * @param {Event} event - The click event from the take button
     */
    _itemTake(event) {
        this._itemAquire(false, event);
    }

    /**
     * Handle item buy action
     * Initiates the item acquisition process with cost (purchasing)
     * @param {Event} event - The click event from the buy button
     */
    _itemBuy(event) {
        this._itemAquire(true, event);
    }

    /**
     * Handle item edit action
     * Opens the item sheet for editing the selected item
     * Handles both world items and pack items appropriately
     * @param {Event} event - The click event from the edit button
     */
    async _itemEdit(event) {
        event.preventDefault();
        const itemElement = event.currentTarget.closest('.item');
        const itemId = itemElement.dataset.id;
        const itemPack = itemElement.dataset.pack;

        let item;
        if (itemPack && itemId) {
            item = await game.packs.get(itemPack).getDocument(itemId);
        } else {
            item = game.items.get(itemId);
        }

        if (!item) {
            ui.notifications.error(`Item ${itemId} cannot be found in inventory.`);
            return;
        }

        item.sheet.render(true);
    }

    /**
     * Handle refresh compendiums action
     * Rebuilds the pack item list and refreshes the browser display
     * Useful when compendium content has been updated
     * @param {Event} event - The click event from the refresh button
     */
    async _refreshCompendiums(event) {
        await initLibrary.buildPackItemList();
        this.render(true);
    }

    /**
     * Handle item acquisition (take or buy)
     * Core method that processes item acquisition from browser to actor inventory
     * Handles both free taking and purchasing with cost deduction
     * @param {boolean} buy - Whether this is a purchase (true) or free taking (false)
     * @param {Event} event - The click event that triggered the acquisition
     */
    async _itemAquire(buy, event) {
        event.preventDefault();
        const itemId = event.currentTarget.closest('.item').dataset.id;
        const pack = event.currentTarget.closest('.item').dataset.pack;
        console.log('item-browser.mjs _itemAquire', { pack, itemId });

        let item;
        if (pack) {
            console.log('item-browser.mjs _itemAquire 1', { pack, itemId });
            // Force reload for remote users
            item = await game.packs.get(pack).getDocument(itemId);
        } else {
            console.log('item-browser.mjs _itemAquire 2', { pack, itemId });
            item = game.items.get(itemId);
        }

        console.log('item-browser.mjs _itemAquire 3', { item, buy });
        if (item) {
            const actor = LootableHelpers._getTargetOfItem();
            utilitiesManager.purchaseItem(actor, item, buy, item.retail);
        } else {
            ui.notifications.error(`Unable to find item ${pack ? pack : ''} ${itemId}`);
        }
    }

    /**
     * Get the target actor for item placement
     * Determines which actor should receive items from the browser
     * Prioritizes controlled tokens over user's assigned character
     * @returns {Actor|null} The target actor or null if none available
     */
    _getTargetOfItem() {
        const token = canvas.tokens.controlled?.[0];
        let actor = game.user.character;

        if (token && token.isOwner) {
            actor = token.actor;
        }
        return actor;
    }

    /**
     * Handle form submission
     * Prevents default form submission behavior to maintain ApplicationV2 control
     * @param {Event} event - The form submission event
     * @param {HTMLFormElement} form - The form element
     * @param {FormData} formData - The form data object
     * @returns {Promise<boolean>} Always returns false to prevent submission
     */
    static async _onSubmitForm(event, form, formData) {
        // Prevent default form submission behavior
        event.preventDefault();
        return false;
    }

    /**
     * Handle drag start events
     * Initiates drag operation for item entries, setting up drag data with item information
     * @param {DragEvent} event - The drag start event
     */
    _onDragStart(event) {
        const li = event.currentTarget.closest('li');
        if (!li) return;

        const itemUuid = li.getAttribute('data-uuid');
        const itemId = li.getAttribute('data-id');
        const dragData = {
            type: 'Item',
            id: itemId,
            uuid: itemUuid,
        };

        console.log('item-browser.mjs _onDragStart', { itemUuid, itemId });
        event.dataTransfer.setData('text/plain', JSON.stringify(dragData));
    }

    /**
     * Handle drag drop events
     * Currently disabled - returns false to prevent drop operations
     * @param {DragEvent} event - The drag drop event
     * @returns {boolean} Always returns false
     */
    _onDragDrop(event) {
        return false;
    }

    /**
     * Determine if drag start is allowed
     * Only allows GMs to initiate drag operations
     * @param {DragEvent} event - The drag event to check
     * @returns {boolean} True if user is GM, false otherwise
     */
    _canDragStart(event) {
        return game.user.isGM;
    }

    /**
     * Determine if drag drop is allowed
     * Currently disabled - always returns false to prevent drop operations
     * @param {DragEvent} event - The drag event to check
     * @returns {boolean} Always returns false
     */
    _canDragDrop(event) {
        return false;
    }
}

/**
 * Manager class for the ApplicationV2 Item Browser
 * Maintains compatibility with existing code that uses ARSItemBrowserManager
 */
export class ARSItemBrowserManagerV2 {
    /**
     * Add item browser button to compatible application windows
     * Integrates the item browser button into Foundry's compendium and items directories
     * Creates and configures the button with proper styling and event handling
     * @param {Application} app - The application instance to add the button to
     * @param {jQuery|HTMLElement} html - The HTML element containing the application's content
     */
    static addItemBrowserButton(app, html) {
        const validIds = ['compendium', 'items', 'items-popout', 'compendium-popout'];
        if (!validIds.includes(app.id)) return;

        // Find the <search> element using modern DOM
        const searchElement = html.querySelector ? html.querySelector('search') : html.find('search')[0];
        if (!searchElement) {
            console.warn('ItemBrowserButton: <search> element not found.');
            return;
        }

        // Create button container
        const buttonContainer = document.createElement('div');
        buttonContainer.className = 'item-browser-container flexrow';
        buttonContainer.style.cssText = 'margin: 0.25rem 0 0.5rem 0; gap: 0.5rem; padding: 0 0.5rem;';

        // Create browser button
        const browserButton = document.createElement('button');
        browserButton.className = 'item-browser create-entry';
        browserButton.setAttribute('data-tooltip', 'Browse Items');
        browserButton.style.flex = '1';
        browserButton.innerHTML = '<i class="fas fa-shopping-basket"></i> Item Browser';

        browserButton.addEventListener('click', () => {
            console.log('item-browser.mjs browserButton clicked');

            if (!game.ars.ui.itembrowser) {
                ui.notifications.warn(`Item browser is loading data...please wait.`);
                game.ars.ui.itembrowser = new ARSItemBrowserV2();
            }

            const canOpen = game.ars.ui.itembrowser._getTargetOfItem?.();
            if (canOpen) {
                game.ars.ui.itembrowser.render(true);
            } else {
                if (!game.user.isGM) {
                    ui.notifications.error(`Must control an actor or select a token to acquire items.`);
                } else {
                    game.ars.ui.itembrowser.render(true);
                }
            }
        });

        // Assemble and insert
        buttonContainer.appendChild(browserButton);
        searchElement.parentNode.insertBefore(buttonContainer, searchElement);
    }
}
