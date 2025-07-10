/**
 * @fileoverview ARS Card Popout V2 - ApplicationV2 Implementation
 *
 * This module provides a modern ApplicationV2-based card popout for the Advanced Roleplay System (ARS)
 * in Foundry VTT v13+. It replaces the legacy Application implementation with a more robust and
 * maintainable solution using HandlebarsApplicationMixin.
 *
 * The ARSCardPopout class provides card popout functionality including:
 * - Dynamic template selection based on card type
 * - Modern positioning relative to mouse cursor
 * - Event handling using modern DOM methods
 * - Integration with chat manager and utilities
 *
 * @version 2.0.0
 * @requires foundry-vtt ^13.0.0
 * @requires advanced-roleplay-system
 */

import * as chatManager from '../chat.js';
import * as utilitiesManager from '../utilities.js';

/**
 * ApplicationV2 version of the ARS Card Popout
 * This class uses the modern ApplicationV2 framework with HandlebarsApplicationMixin
 */
export class ARSCardPopout extends foundry.applications.api.HandlebarsApplicationMixin(foundry.applications.api.ApplicationV2) {
    /**
     * Constructs a new ARSCardPopout instance
     * @param {Object} context - Card context data including item, actor, and type information
     * @param {Object} options - Configuration options for the application
     */
    constructor(context, options = {}) {
        // Calculate initial position based on mouse or event position
        const position = ARSCardPopout._calculateInitialPosition(context);

        // Merge position into options
        const mergedOptions = foundry.utils.mergeObject(options, {
            position,
        });

        super(mergedOptions);

        // Validate context object
        if (!context) {
            throw new Error('Context is required for ARSCardPopout');
        }

        // Initialize core properties
        this.item = context.item || null;
        this.context = foundry.utils.deepClone(context);
        this.actor = context.sourceActor || null;
        this.token = context.sourceToken || this.actor?.getToken();

        // Handle actionV2 context
        if (context.actionV2) {
            this.actionV2 = true;
            this.actionGroup = context.actionGroup || null;
        } else {
            this.actionGroup = context.actionGroup || null;
            this.actionGroups = context.actionGroups || null;
            this.actions = context.actions || null;
        }

        // Build proper card data structure
        const cardDescription = this.item?.system?.description || context?.actionGroup?.description || '';

        const cardType = context.type || this.item?.type;

        this.properCard = {
            type: cardType,
            id: this.item ? this.item.id : this.actor ? this.actor.id : null,
            name: this.item ? this.item.name : this.actionGroup || '',
            description: cardDescription,
        };

        // Register with combat HUD if available
        if (this.token?.object?.combatHud) {
            this.combatHud = this.token.object.combatHud;
            this.token.object.popoutCards.push(this);
        }
    }

    /**
     * Calculate initial position based on mouse or event position
     * @param {Object} context - The context data containing event information
     * @returns {Object} Position object with left and top coordinates
     * @private
     */
    static _calculateInitialPosition(context) {
        const mousePosOffset = 50;
        let left, top;

        // Try to get position from event
        if (context?.event?.clientX && context?.event?.clientY) {
            left = context.event.clientX + mousePosOffset;
            top = context.event.clientY + mousePosOffset;
        } else if (canvas?.app?.renderer?.events?.pointer?.global) {
            // Fallback to canvas mouse position
            const mousePosition = canvas.app.renderer.events.pointer.global;
            left = mousePosition.x + mousePosOffset;
            top = mousePosition.y + mousePosOffset;
        } else {
            // Default fallback position
            left = 100;
            top = 100;
        }

        return { left, top };
    }

    /**
     * ApplicationV2 configuration options
     */
    static DEFAULT_OPTIONS = {
        id: 'ars-card-popout-v2',
        classes: ['ars', 'popoutCard'],
        window: {
            title: 'Card Popout',
            resizable: true,
            icon: 'fas fa-scroll',
        },
        position: {
            width: 330,
            height: 'auto',
        },
        actions: {},
    };

    static PARTS = {
        main: { template: 'systems/ars/templates/chat/parts/cardPopoutMain.hbs', scrollable: ['.card-popout-main'] },
    };

    /**
     * Get the dynamic ID for this application instance
     */
    get id() {
        return `${this.properCard.type}_${this.properCard.id}`;
    }

    /**
     * Get the dynamic title for this application instance
     */
    get title() {
        return `[${this.actor?.name}] ${utilitiesManager.capitalize(this.properCard.type)}: ${this.properCard.name}`;
    }

    /**
     * Prepare context data for template rendering
     * @param {Object} options - Render options
     * @returns {Promise<Object>} Template context data
     */
    async _prepareContext(options) {
        const context = await super._prepareContext(options);

        context.cardType = this.properCard.type;

        // Mark as popout for template logic
        this.context.isPopout = true;

        // Merge with existing context
        foundry.utils.mergeObject(context, this.context);

        // Enrich description content
        const descriptionSource =
            this.item?.system?.description && context.actionGroup ? this.item.system.description : this.properCard.description;

        if (descriptionSource) {
            const enrichedDescription = await foundry.applications.ux.TextEditor.enrichHTML(descriptionSource, {
                async: true,
            });
            context.itemDescription = enrichedDescription;
            if (context.actionGroup) {
                context.actionGroup.description = enrichedDescription;
            }
        }

        // Generate pack and item links if needed
        if (this.item?.pack) {
            this.item.packLink = await foundry.applications.ux.TextEditor.enrichHTML(
                `@Compendium[${this.item.pack}.${this.item.id}]`,
                { async: true }
            );
        }

        if (this.item && !this.item?.isOwned) {
            this.item.itemLink = await foundry.applications.ux.TextEditor.enrichHTML(`@Item[${this.item.id}]`, { async: true });
        }

        return context;
    }

    /**
     * Actions performed after any render of the Application
     * Sets up event listeners using modern DOM methods
     * @param {Object} context - The prepared context data
     * @param {Object} options - Render options
     */
    async _onRender(context, options) {
        await super._onRender(context, options);
        this._attachEventListeners();
    }

    /**
     * Attach event listeners using modern DOM methods
     * @private
     */
    _attachEventListeners() {
        const rootElement = this.element;
        if (!rootElement) return;

        // Expand view toggle listeners
        const expandButtons = rootElement.querySelectorAll('.chatCard-expand-view');
        expandButtons.forEach((button) => {
            button.addEventListener('click', (event) => {
                this._onToggleCardDescription(event);
            });
        });

        // Chat action button listeners
        const actionButtons = rootElement.querySelectorAll('.card-buttons button');
        actionButtons.forEach((button) => {
            button.addEventListener('click', (event) => {
                this._onChatAction(event);
            });
        });
    }

    /**
     * Handle expand/collapse card description
     * @param {Event} event - The click event
     * @private
     */
    _onToggleCardDescription(event) {
        chatManager._onToggleCardDescription.call(chatManager, event);
    }

    /**
     * Handle chat action button clicks
     * @param {Event} event - The click event
     * @private
     */
    _onChatAction(event) {
        chatManager.chatAction.call(chatManager, event);
    }

    /**
     * Close the application and clean up references
     * @param {Object} options - Close options
     * @returns {Promise<ARSCardPopout>} The closed application instance
     */
    async close(options = {}) {
        // Remove from popout cards array if registered
        if (this?.token?.object?.popoutCards) {
            const index = this.token.object.popoutCards.indexOf(this);
            if (index > -1) {
                this.token.object.popoutCards.splice(index, 1);
            }
        }

        return super.close(options);
    }
}
