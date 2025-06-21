/**
 * @file item-sheetV2.mjs
 * @description SheetV2 base implementation for ARS items in Foundry VTT v13+.
 * This class provides advanced rendering, tab, and action handling for all ARS item types.
 */
import { ARS } from '../config.js';
import { onManageActiveEffect, prepareActiveEffectCategories } from '../effect/effects.js';
import * as utilitiesManager from '../utilities.js';
import { manageActionGroups, manageActions, toggleActionView, onDragActionStart, onDropAction } from '../action/action.js';
import * as debug from '../debug.js';
import { ARSItem } from './item.js';
import * as dialogManager from '../dialog.js';
import { ARSItemSheetV2 } from './item-sheetv2.mjs';

export class ARSItemAbilitySheetV2 extends ARSItemSheetV2 {
    /**
     * Default options for the ARS item sheet.
     * @type {object}
     */ static DEFAULT_OPTIONS = {
        ...super.DEFAULT_OPTIONS,
        form: {
            submitOnChange: true,
            closeOnSubmit: false,
        },
        classes: ['ars', 'sheetv2', 'itemv2', 'item-sheetv2'],
        window: {
            icon: 'fas fa-suitcase',
            title: 'ARS.item.sheet.title',
            resizable: true,
            minimizable: true,
            contentClasses: ['ability-sheetv2-content'],
        },
        position: {
            width: 580,
            height: 'auto',
        },
    };

    /**
     * Template parts for the ARS item sheet.
     * @type {object}
     */
    static PARTS = {
        ...super.PARTS,
        description: {
            template: 'systems/ars/templates/item/tabs/item-desctab-sheetv2.hbs',
            scrollable: ['.scrollable'],
        },
        attributes: { template: 'systems/ars/templates/item/tabs/item-attributestab-sheetv2.hbs', scrollable: ['.scrollable'] },
        actions: { template: 'systems/ars/templates/item/tabs/item-actionstab-sheetv2.hbs', scrollable: ['.scrollable'] },

        effects: { template: 'systems/ars/templates/item/tabs/item-effectstab-sheetv2.hbs', scrollable: ['.scrollable'] },
        contents: { template: 'systems/ars/templates/item/tabs/item-contentstab-sheetv2.hbs', scrollable: ['.scrollable'] },

        footer: { template: 'systems/ars/templates/item/item-footer.hbs' },
    };

    /**
     * Tab configuration for the ARS item sheet.
     * @type {object}
     */
    static TABS = {
        ...super.TABS,

        primary: {
            tabs: [
                {
                    id: 'description',
                    icon: 'fas fa-feather',
                    label: 'ARS.sheet.actor.description',
                    tooltip: 'ARS.sheet.actor.tooltip.description',
                },
                {
                    id: 'attributes',
                    icon: 'fas fa-cogs',
                    label: 'ARS.sheet.actor.attributes',
                    tooltip: 'ARS.sheet.actor.tooltip.attributes',
                },

                {
                    id: 'actions',
                    icon: 'fas fa-hand',
                    label: 'ARS.sheet.actor.actions',
                    tooltip: 'ARS.sheet.actor.tooltip.actions',
                },

                {
                    id: 'effects',
                    icon: 'fas fa-bolt',
                    label: 'ARS.sheet.actor.effects',
                    tooltip: 'ARS.sheet.actor.tooltip.effects',
                },
                {
                    id: 'contents',
                    icon: 'fas fa-treasure-chest',
                    label: 'ARS.sheet.actor.contents',
                    tooltip: 'ARS.sheet.actor.tooltip.contents',
                },
            ],
            initial: 'description',
        },
    };

    _prepareTabs(group) {
        const tabs = super._prepareTabs(group);

        return tabs;
    }

    /** @inheritdoc */
    _configureRenderParts(options) {
        const parts = super._configureRenderParts(options);
        return parts;
    }

    /**
     * Called on first render, initializes any necessary setup.
     * @param {object} context
     * @param {object} options
     * @returns {Promise<void>}
     */
    async _onFirstRender(context, options) {
        await super._onFirstRender(context, options);
    }

    /**
     * Prepares context data for rendering the sheet.
     * @param {object} options
     * @returns {Promise<object>}
     */
    async _prepareContext(options) {
        const superContext = await super._prepareContext(options);
        return superContext;
    }
}
