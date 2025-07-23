/**
 * @fileoverview ARS Actor Browser V2 - ApplicationV2 Implementation
 *
 * This module provides a modern ApplicationV2-based actor browser for the Advanced Roleplay System (ARS)
 * in Foundry VTT v13+. It replaces the legacy Application implementation with a more robust and
 * maintainable solution using HandlebarsApplicationMixin.
 *
 * The ARSActorBrowserV2 class provides comprehensive actor browsing functionality including:
 * - Multi-category actor filtering (NPCs, characters, etc.)
 * - Advanced search and filtering capabilities with real-time updates
 * - Drag-and-drop support for seamless actor transfer
 * - Responsive UI with modern DOM manipulation (no jQuery dependency)
 * - Comprehensive error handling and user feedback
 *
 * Key Features:
 * - Filter actors by type, alignment, climate, frequency, and custom criteria
 * - Search functionality across actor names and descriptions
 * - Integration with ARS actor sheets and world/compendium management
 * - Extensible architecture for future enhancements
 *
 * @version 2.0.0
 * @requires foundry-vtt ^13.0.0
 * @requires advanced-roleplay-system
 */

import { ARS } from '../config.js';
import * as utilitiesManager from '../utilities.js';
import * as dialogManager from '../dialog.js';
import * as debug from '../debug.js';
import * as initLibrary from '../library.js';

/**
 * ApplicationV2 version of the ARS Actor Browser
 * This class uses the modern ApplicationV2 framework with HandlebarsApplicationMixin
 */
export class ARSActorBrowserV2 extends foundry.applications.api.HandlebarsApplicationMixin(
    foundry.applications.api.ApplicationV2
) {
    /**
     * Constructs a new ARSActorBrowserV2 instance
     * Initializes the browser with empty actors array and default filter configuration
     * @param {Object} options - Configuration options for the application
     */
    constructor(options = {}) {
        super(options);
        this.actors = [];
        this.initFilters();
    }

    /**
     * ApplicationV2 configuration options
     */
    static DEFAULT_OPTIONS = {
        id: 'actor-browser-sheet-v2',
        tag: 'form',
        classes: ['ars', 'actor-browser'],
        window: {
            title: 'Actor Browser',
            resizable: true,
            minimizable: true,
            icon: 'fas fa-users',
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
        main: { template: 'systems/ars/templates/apps/actor-browser.hbs' },
        footer: { template: 'templates/generic/form-footer.hbs' },
    };

    /**
     * Initialize filters object with default values
     * Maintains the same structure as the original implementation
     * Sets up comprehensive filtering system for different actor types including NPCs and characters
     */
    initFilters() {
        const variant = game.ars.config.settings.systemVariant;

        this.filters = {
            type: 'npc', // Filter by npc type
            source: 'world', // Filter by source, default is 'All'
            general: {
                name: '', // Filter by name
                description: '', // Filter by description
            },
            npc: {
                'details.type': {
                    value: '',
                },
                'details.alignment': {
                    value: '',
                },
                climate: {
                    value: '',
                },
                frequency: {
                    value: '',
                },
                hitdice: {
                    value: '',
                },
                intelligence: {
                    value: '',
                },
            },
        };

        if (variant == '2') {
            this.filters = foundry.utils.mergeObject(this.filters, {
                npc: {
                    organization: {
                        value: '',
                    },
                    diet: {
                        value: '',
                    },
                    activity: {
                        value: '',
                    },
                },
            });
        }
    }

    /**
     * Prepare context data for template rendering
     * Processes actors, applies filters, and prepares data for the template
     * @param {Object} options - Render options
     * @returns {Promise<Object>} Template context data
     */
    async _prepareContext(options) {
        await this._loadActors();

        const context = await super._prepareContext(options);

        // Prepare document types
        const docTypes = ['all', ...Object.keys(game.system.documentTypes.Actor)];
        context.documentTypes = docTypes.reduce((acc, type) => {
            acc[type] = utilitiesManager.capitalize(type);
            return acc;
        }, {});

        context.filters = this.filters;
        context.game = game;
        context.config = ARS;

        // Get actors from world and packs
        let filteredActors = [...this.actors];

        // Filter by source
        if (this.filters.source && this.filters.source !== 'all') {
            filteredActors = filteredActors.filter((actor) => {
                return (this.filters.source === 'world' && !actor.pack) || actor.pack === this.filters.source;
            });
        }

        // Filter by type and name
        filteredActors = filteredActors.filter(
            (actor) =>
                (actor.type === this.filters.type || this.filters.type === 'all') &&
                (!this.filters.general.name || actor.name?.match(new RegExp(`${this.filters.general.name}`, 'ig')))
        );

        // Apply special filters if they exist for the current type
        if (this.filters[this.filters.type]) {
            const specialFilters = this.filters[this.filters.type];
            for (const filter of Object.keys(specialFilters)) {
                const value = String(specialFilters[filter].value);
                if (value) {
                    filteredActors = filteredActors.filter((actor) => {
                        const dataValue = foundry.utils.getProperty(actor.system, filter);
                        let matchRegEx = false;
                        try {
                            matchRegEx = String(dataValue)?.match(new RegExp(`${value}`, 'ig'));
                        } catch (err) {
                            ui.notifications.error(`Error (${err}): Invalid filter value for ${filter}: ${value}`);
                        }
                        return dataValue && matchRegEx;
                    });
                }
            }
        }

        context.actors = filteredActors;

        // Prepare source list
        let sourceList = [];

        this.actors
            .filter((actor) => actor.pack)
            .forEach((actor) => {
                if (!sourceList.some((obj) => obj.value === actor.pack)) {
                    const pack = game.packs.get(actor.pack);
                    if (pack) {
                        sourceList.push({
                            label: pack.metadata.label,
                            value: actor.pack,
                        });
                    }
                }
            });

        sourceList.sort(utilitiesManager.sortByLabel);
        //Place These first
        sourceList = [{ label: 'All', value: 'all' }, { label: 'World', value: 'world' }, ...sourceList];
        context.sourceList = sourceList;
        context.filters.sourceName = sourceList.find((entry) => entry.value === this.filters.source)?.label || 'MISSING';

        return context;
    }

    /**
     * Actions performed after the first render of the Application
     * Sets up event listeners and initializes the actor list
     * @param {Object} context - The prepared context data
     * @param {Object} options - Render options
     */
    async _onFirstRender(context, options) {
        await super._onFirstRender(context, options);
    }

    /**
     * Actions performed after any render of the Application
     * Updates the actor list and refreshes event listeners
     * @param {Object} context - The prepared context data
     * @param {Object} options - Render options
     */
    async _onRender(context, options) {
        await super._onRender(context, options);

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
     * Load actors from world and compendium packs
     * Combines world actors with pack actors based on user permissions
     */
    async _loadActors() {
        let worldActors = [];
        const packActors = game.ars.library.packs.actors || [];

        if (game.user.isGM) {
            worldActors = game.actors.contents;
        } else {
            worldActors = game.actors.contents.filter((actor) => actor.permission > 1);
        }

        this.actors = worldActors.concat(packActors);
        this.actors.sort(utilitiesManager.sortByRecordName);
    }

    /**
     * Attach event listeners to the rendered application
     * Sets up modern DOM event listeners without jQuery dependency
     */
    _attachEventListeners() {
        const rootElement = this.element;
        if (!rootElement) return;

        // Filter event listeners
        rootElement.querySelectorAll('.filter-item-type, .filter-name, .filter-source').forEach((el) => {
            el.addEventListener('change', (event) => this._onSearchGeneral(event));
        });

        // Search button listener

        rootElement.querySelector('.filter-search').addEventListener('click', (event) => this._onPerformSearch(event));

        // Refresh compendiums listener

        rootElement
            .querySelector('.refresh-compendiums')
            .addEventListener('click', (event) => this._onRefreshCompendiums(event));

        // Item edit listeners
        rootElement.querySelectorAll('.item-edit').forEach((button) => {
            button.addEventListener('click', (event) => this._onItemEdit(event));
        });

        // Special field listeners
        for (const tag of Object.keys(game.system.documentTypes.Actor)) {
            if (this.filters[tag]) {
                const specialFilters = this.filters[tag];
                for (const filter of Object.keys(specialFilters)) {
                    const nodotsFilter = filter.replace(/\./g, '_');
                    const filterElement = rootElement.querySelector(`.filter-field-${nodotsFilter}`);
                    if (filterElement) {
                        filterElement.addEventListener('change', (event) => this._onPerformSearch(event));
                    }
                }
            }
        }
    }

    /**
     * Handle drag start events for actor items
     * @param {DragEvent} event - The drag start event
     */
    _onDragStart(event) {
        const li = event.currentTarget.closest('li');
        if (!li) return;

        const actorUuid = li.getAttribute('data-uuid');
        const actorId = li.getAttribute('data-id');

        const dragData = {
            type: 'Actor',
            id: actorId,
            uuid: actorUuid,
        };

        event.dataTransfer.setData('text/plain', JSON.stringify(dragData));
    }

    /**
     * Handle general search filter changes
     * @param {Event} event - The change event
     */
    _onSearchGeneral(event) {
        event.preventDefault();
        const element = event.currentTarget;
        const filterFields = element.closest('.filter-fields');
        if (!filterFields) return;

        const itemFilter = filterFields.querySelector('select[name="item-type"]')?.value;
        const sourceFilter = filterFields.querySelector('select[name="filter-source"]')?.value;
        const nameFilter = filterFields.querySelector('input[name="filter-name"]')?.value;

        if (itemFilter !== undefined) {
            this.filters.type = itemFilter;
        }
        if (sourceFilter !== undefined) {
            this.filters.source = sourceFilter;
        }
        if (nameFilter !== undefined) {
            this.filters.general.name = nameFilter;
        }

        this.render();
    }

    /**
     * Handle detailed search filter application
     * @param {Event} event - The search event
     */
    _onPerformSearch(event) {
        event.preventDefault();
        const element = event.currentTarget;
        const filterFields = element.closest('.filter-fields');
        if (!filterFields) return;

        // Apply special filters
        if (this.filters[this.filters.type]) {
            for (const filter of Object.keys(this.filters[this.filters.type])) {
                const nodotsFilter = filter.replace(/\./g, '_');
                const filterElement = filterFields.querySelector(`input[name="filter-field-${nodotsFilter}"]`);
                if (filterElement) {
                    this.filters[this.filters.type][filter].value = filterElement.value;
                }
            }
        }

        this.render();
    }

    /**
     * Handle refresh compendiums action
     * @param {Event} event - The click event
     */
    async _onRefreshCompendiums(event) {
        event.preventDefault();
        await initLibrary.buildPackActorList();
        await this._loadActors();
        this.render();
    }

    /**
     * Handle item edit action
     * @param {Event} event - The click event
     */
    async _onItemEdit(event) {
        event.preventDefault();
        const li = event.currentTarget.closest('.item');
        if (!li) return;

        const actorId = li.getAttribute('data-id');
        const actorPack = li.getAttribute('data-pack');

        let actor;
        if (actorPack && actorId) {
            actor = await game.packs.get(actorPack).getDocument(actorId);
        } else {
            actor = game.actors.get(actorId);
        }

        if (!actor) {
            ui.notifications.error(`Actor ${actorId} cannot be found.`);
            return;
        }

        actor.sheet.render(true);
    }

    /**
     * Handle form submission
     * @param {Event} event - The submit event
     * @param {HTMLFormElement} form - The form element
     * @param {FormData} formData - The form data
     */
    async _onSubmitForm(event, form, formData) {
        // Handle form submission if needed
        event.preventDefault();
    }

    /**
     * Can the user start a drag operation?
     * @param {Event} event - The drag event
     * @returns {boolean} Whether dragging is allowed
     */
    _canDragStart(event) {
        return game.user.isGM;
    }

    /**
     * Can the user perform a drop operation?
     * @param {Event} event - The drop event
     * @returns {boolean} Whether dropping is allowed
     */
    _canDragDrop(event) {
        return false;
    }
}

/**
 * Manager class for adding actor browser buttons to various applications
 */
export class ARSActorBrowserManagerV2 {
    /**
     * Add actor browser button to compatible applications
     * @param {Application} app - The application to add the button to
     * @param {HTMLElement} html - The HTML element of the application
     */
    static addActorBrowserButton(app, html) {
        const validIds = ['compendium', 'actors', 'actors-popout', 'compendium-popout'];
        if (!game.user.isGM || !validIds.includes(app.id)) return;

        // Find the <search> element to place button row before
        const searchElement = html.querySelector('search');
        if (!searchElement) {
            console.warn('ActorBrowserButton: <search> element not found');
            return;
        }

        // Reuse or create the shared button container below header
        let buttonContainer = html.querySelector('.npc-import-buttons');
        if (!buttonContainer) {
            buttonContainer = document.createElement('div');
            buttonContainer.className = 'header-actions action-buttons flexrow npc-import-buttons';
            buttonContainer.style.cssText = 'margin: 0.25rem 0 0.5rem 0; gap: 0.5rem;';
            searchElement.parentNode.insertBefore(buttonContainer, searchElement);
        }

        // Create the Actor Browser button with flex layout
        const browserButton = document.createElement('button');
        browserButton.className = 'actor-browser create-entry';
        browserButton.setAttribute('data-tooltip', 'Browse Actors');
        browserButton.style.flex = '1';
        browserButton.innerHTML = '<i class="fas fa-users"></i> Actor Browser';

        browserButton.addEventListener('click', async () => {
            if (game.ars.library?.loadingActors) {
                ui.notifications.warn('Actor browser is still loading pack data...');
                return;
            }

            if (!game?.ars?.library?.packs?.actors) {
                ui.notifications.warn('Actor browser is loading pack data...this could take some time, please wait.');
                await initLibrary.buildPackActorList();
            }

            if (!game.ars.ui.actorbrowser) {
                game.ars.ui = {
                    ...game.ars.ui,
                    actorbrowserv2: new ARSActorBrowserV2(),
                };
            }

            game.ars.ui.actorbrowser.render(true);
        });

        // Append button to container
        buttonContainer.appendChild(browserButton);
    }
}
