/**
 * @file actor-sheet-characterv2.mjs
 * @description SheetV2 implementation for character actors in ARS for Foundry VTT v13+.
 * This class provides advanced rendering, tab, and part selection for player characters, including support for
 * character-specific context, event handling, and item browser integration.
 */

import { ARS } from '../config.js';
import * as utilitiesManager from '../utilities.js';
import { ARSDice } from '../dice/dice.js';
import { isControlActive, isAltActive, isShiftActive } from '../utilities.js';
import * as dialogManager from '../dialog.js';
import * as debug from '../debug.js';
import { ARSItemBrowserV2 } from '../apps/item-browserv2.mjs';

import { ARSActorSheetV2 } from './actor-sheetv2.mjs';

export class ARSCharacterSheetV2 extends ARSActorSheetV2 {
    /**
     * Default options for the character sheet.
     * @type {object}
     */
    static DEFAULT_OPTIONS = {
        ...super.DEFAULT_OPTIONS,
        classes: ['character-sheetv2'],
        window: {
            title: 'ARS.sheet.actor.character',
            icon: 'fa fa-user',
            resizable: true,
            contentClasses: ['character-sheetv2-content'],
        },
        position: {
            // width: 700,
            // height: 900,
            // width: 'auto',
            width: 710,
            height: 'auto',
        },
        actions: {
            findClassChoice: ARSCharacterSheetV2.#characterBrowserDirector,
            findBackgroundChoice: ARSCharacterSheetV2.#characterBrowserDirector,
            findRaceChoice: ARSCharacterSheetV2.#characterBrowserDirector,
        },
    };

    /**
     * Template parts for the character sheet.
     * @type {object}
     */
    static PARTS = {
        ...super.PARTS,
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

    /**
     * Tab configuration for the character sheet.
     * @type {object}
     */
    static TABS = {
        ...super.TABS,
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
                    label: 'ARS.sheet.actor.skills',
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

    /**
     * Prepares context data for rendering the sheet.
     * Adds character-specific context if needed.
     * @param {object} options
     * @returns {Promise<object>}
     */
    async _prepareContext(options) {
        // Use debug module for logging instead of console.log
        debug.log('ARSCharacterSheetV2', '_prepareContext', { options });
        const context = await super._prepareContext(options);
        // Add any character-specific context properties here
        return context;
    }

    /**
     * Handles post-render logic and event binding for the character sheet.
     * @param {object} context
     * @param {object} options
     * @returns {Promise<void>}
     */
    async _onRender(context, options) {
        debug.log('ARSCharacterSheetV2', '_onRender', { context, options });
        await super._onRender(context, options);

        // Add character-specific event handlers and logic here
    }

    /**
     * Opens the item browser for class, race, or background selection.
     * @private
     * @static
     * @param {Event} event
     * @param {HTMLElement} target
     */
    static #characterBrowserDirector(event, target) {
        debug.log('ARSCharacterSheetV2', '_characterBrowserDirector', { event, target });
        event.preventDefault();
        const type = target.dataset.action;
        let filterString = '';
        switch (type) {
            case 'findClassChoice':
                if (this.actor.classes.length < 1) filterString = 'class';
                break;
            case 'findRaceChoice':
                if (this.actor.races.length < 1) filterString = 'race';
                break;
            case 'findBackgroundChoice':
                if (this.actor.backgrounds.length < 1) filterString = 'background';
                break;
            default:
                ui.notifications.warn(`Unknown data-type for _characterBrowserDirector (${type})`);
                break;
        }
        if (filterString) {
            if (!game.ars.ui.itembrowser) game.ars.ui.itembrowser = new ARSItemBrowserV2();
            game.ars.ui.itembrowser.filters.type = filterString;
            game.ars.ui.itembrowser.render(true);
        }
    }
    _canDragStart(selector) {
        // Allow dragging only if the actor is owned by the user
        return this.actor.isOwner;
    }
    _canDragDrop(selector) {
        // Allow dropping only if the actor is owned by the user
        return this.actor.isOwner;
    }
}
