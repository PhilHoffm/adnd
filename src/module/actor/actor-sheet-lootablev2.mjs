/**
 * @file actor-sheet-lootablev2.mjs
 * @description SheetV2 implementation for lootable actors (e.g., chests, bags) in ARS for Foundry VTT v13+.
 * This sheet provides specialized rendering and permissions for lootable actors, supporting limited and full views
 * depending on user role and lootable state. Uses modern DOM and SheetV2 conventions.
 */
import * as utilitiesManager from '../utilities.js';
import * as dialogManager from '../dialog.js';
import { ARSActorSheetV2 } from './actor-sheetv2.mjs';

/**
 * SheetV2 version of the lootable actor sheet (chests, bags, etc.).
 * Handles permission, part selection, and event binding for lootable actors.
 */
export class ARSLootableSheetV2 extends ARSActorSheetV2 {
    /**
     * @param {object} options - Sheet options
     */
    constructor(options = {}) {
        super(options);
    }

    /**
     * Default options for the lootable sheet.
     * @type {object}
     */
    static DEFAULT_OPTIONS = {
        ...super.DEFAULT_OPTIONS,
        classes: ['lootable-sheetv2'],
        window: {
            title: 'ARS.sheet.actor.lootable',
            resizable: true,
            minimizable: true,
            contentClasses: ['lootable-sheetv2-content'],
        },
        position: {
            width: 550,
            height: 'auto',
        },
        actions: {
            // Add lootable-specific actions here if needed
        },
    };

    /**
     * Template parts for the lootable sheet.
     * @type {object}
     */
    static PARTS = {
        ...super.PARTS,
        header: { template: 'systems/ars/templates/actor/lootable-header-sheetv2.hbs' },
        identity: { template: 'systems/ars/templates/actor/npc-identity-sheetv2.hbs' },
        main: { template: 'systems/ars/templates/actor/lootable-main-sheetv2.hbs', scrollable: [''] },
        limited: { template: 'systems/ars/templates/actor/lootable-limited-sheetv2.hbs' },
        footer: { template: 'systems/ars/templates/actor/actor-footer.hbs' },
    };

    /**
     * Determines the permission level for the current user.
     * - GM or non-lootable: use default permission.
     * - Otherwise, minimum permission is 1 (limited view).
     * @returns {number}
     */
    get permission() {
        console.log('ARSLootableSheetV2 permission check', this.actor.name, this.actor.isLootable, super.permission);
        if (game.user.isGM || !this.actor.isLootable) {
            return super.permission;
        }
        return Math.max(super.permission, 1);
    }

    /**
     * Returns the sheet title, appending [LOOT] if the actor is lootable and can be looted.
     * @returns {string}
     */
    get title() {
        const actorName = this.token?.name ?? this.actor.name;
        if (this.canLoot) return `${actorName} [LOOT]`;
        return super.title;
    }

    /**
     * Selects which template parts to render based on user role and lootable state.
     * - Non-GM & canLoot: show header, main, footer.
     * - Non-GM & cannot loot: show limited, footer.
     * - GM: show header, main, footer (no limited view).
     * @param {object} options
     * @returns {object}
     */
    _configureRenderParts(options) {
        const parts = super._configureRenderParts(options);
        if (game.user.isGM) {
            const { header, identity, main, footer } = parts;
            return { header, identity, main, footer };
        }
        if (this.canLoot) {
            const { header, main, footer } = parts;
            return { header, main, footer };
        } else if (this.actor.type == 'lootable' && this.actor.isOwner) {
            const { header, main, footer } = parts;
            return { header, main, footer };
        } else {
            const { limited, footer } = parts;
            return { limited, footer };
        }
        return parts;
    }

    /**
     * Cleans up lock states or other teardown logic when the sheet is closed.
     * @param {object} options
     * @returns {Promise}
     */
    async close(options) {
        if (typeof this.actor.unLockLootable === 'function') {
            this.actor.unLockLootable();
        }
        return super.close(options);
    }

    /**
     * Prepares context data for rendering the sheet.
     * Adds lootable-specific context if needed.
     * @param {object} options
     * @returns {Promise<object>}
     */
    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        context.canLoot = this.canLoot;
        return context;
    }

    /**
     * SheetV2: Bind lootable-specific event listeners after render.
     * This replaces activateListeners(html) in SheetV2.
     * @param {object} context
     * @param {object} options
     * @returns {Promise<void>}
     */
    async _onRender(context, options) {
        await super._onRender(context, options);
        // Add lootable-specific event listeners here if needed
        const rootElement = this.element;
    }
}
