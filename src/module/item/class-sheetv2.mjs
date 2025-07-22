/**
 * @file item-sheetv2.mjs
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
import { ARSClassRank } from '../data-models/items/class.js';

export class ARSItemClassSheetV2 extends ARSItemSheetV2 {
    /**
     * Default options for the ARS item sheet.
     * @type {object}
     */ static DEFAULT_OPTIONS = {
        ...super.DEFAULT_OPTIONS,
        classes: ['ars', 'sheetv2', 'itemv2', 'item-sheetv2'],
        window: {
            icon: 'fas fa-suitcase',
            title: 'ARS.item.sheet.title',
            resizable: true,
            minimizable: true,
            contentClasses: ['class-sheetv2-content'],
        },
        position: {
            width: 850,
            height: 'auto',
        },
    };

    /**
     * Template parts for the ARS item sheet.
     * @type {object}
     */
    static PARTS = {
        ...super.PARTS,
        class: {
            template: 'systems/ars/templates/item/tabs/class-maintab-sheetv2.hbs',
            scrollable: ['.scrollable'],
        },
        advancement: {
            template: 'systems/ars/templates/item/tabs/class-advancetab-sheetv2.hbs',
            scrollable: ['.scrollable'],
        },
        abilities: { template: 'systems/ars/templates/item/parts/subitem-ability-block.hbs', scrollable: ['.scrollable'] },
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
                    id: 'class',
                    icon: 'fas fa-hat-wizard',
                    label: 'ARS.sheet.item.class',
                    tooltip: 'ARS.sheet.item.tooltip.class',
                },
                {
                    id: 'advancement',
                    icon: 'fas fa-level-up-alt',
                    label: 'ARS.sheet.item.advancement',
                    tooltip: 'ARS.sheet.item.tooltip.advancement',
                },
                {
                    id: 'description',
                    icon: 'fas fa-feather',
                    label: 'ARS.sheet.item.description',
                    tooltip: 'ARS.sheet.item.tooltip.description',
                },
                {
                    id: 'attributes',
                    icon: 'fas fa-cogs',
                    label: 'ARS.sheet.item.attributes',
                    tooltip: 'ARS.sheet.item.tooltip.attributes',
                },

                {
                    id: 'actions',
                    icon: 'fas fa-hand',
                    label: 'ARS.sheet.item.actions',
                    tooltip: 'ARS.sheet.item.tooltip.actions',
                },

                {
                    id: 'effects',
                    icon: 'fas fa-bolt',
                    label: 'ARS.sheet.item.effects',
                    tooltip: 'ARS.sheet.item.tooltip.effects',
                },
                {
                    id: 'abilities',
                    icon: 'fas fa-star',
                    label: 'ARS.sheet.item.abilities',
                    tooltip: 'ARS.sheet.item.tooltip.abilities',
                },
                {
                    id: 'contents',
                    icon: 'fas fa-treasure-chest',
                    label: 'ARS.sheet.item.contents',
                    tooltip: 'ARS.sheet.item.tooltip.contents',
                },
            ],
            initial: 'class',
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

    /**
     * Handles post-render logic and event binding for the item sheet.
     * @param {object} context
     * @param {object} options
     * @returns {Promise<void>}
     */
    async _onRender(context, options) {
        await super._onRender(context, options);

        // Use native DOM element directly instead of jQuery
        const rootElement = this.element;

        // Management controls
        rootElement.querySelectorAll('.rank-controls').forEach((btn) => {
            btn.addEventListener('click', (event) => this.onManage_ClassRanks(event));
        });
    }

    /**
     * manage create/remove of class ranks
     * @param {Event} event
     */
    // async onManage_ClassRanks(event) {
    //     event.preventDefault();
    //     const element = event.currentTarget;
    //     const item = this.document;
    //     const dataset = element.dataset;
    //     const li = element.closest('li');
    //     const actionToPerform = dataset.action;
    //     const index = li?.dataset?.index || null;

    //     switch (actionToPerform) {
    //         case 'create':
    //             await this._onSubmitForm({}, event);
    //             let rankBundle = foundry.utils.deepClone(foundry.utils.getProperty(item, 'system.ranks') || []);
    //             rankBundle = Object.values(rankBundle);

    //             let newRank = undefined;
    //             if (rankBundle.length) {
    //                 const previousRank = rankBundle.length - 1;
    //                 newRank = foundry.utils.deepClone(rankBundle[previousRank]);
    //                 newRank.level = rankBundle[previousRank].level + 1;
    //                 newRank.xp = 0;
    //                 newRank.casterlevel['arcane'] =
    //                     rankBundle[previousRank].casterlevel['arcane'] > 0
    //                         ? rankBundle[previousRank].casterlevel['arcane'] + 1
    //                         : 0;
    //                 newRank.casterlevel['divine'] =
    //                     rankBundle[previousRank].casterlevel['divine'] > 0
    //                         ? rankBundle[previousRank].casterlevel['divine'] + 1
    //                         : 0;
    //                 newRank.casterlevel['psionic'] =
    //                     rankBundle[previousRank].casterlevel['psionic'] > 0
    //                         ? rankBundle[previousRank].casterlevel['psionic'] + 1
    //                         : 0;
    //                 newRank.title = '';
    //             } else {
    //                 newRank = foundry.utils.deepClone(game.ars.templates['rank']);
    //                 if (newRank.templates instanceof Array) {
    //                     newRank.templates.forEach((t) => {
    //                         newRank = foundry.utils.mergeObject(newRank, game.ars.templates.templates[t]);
    //                     });
    //                 }

    //                 if (!newRank.id) {
    //                     newRank.id = foundry.utils.randomID(16);
    //                 }
    //                 delete newRank.templates;
    //             }

    //             rankBundle.push(newRank);
    //             await item.update({ 'system.ranks': rankBundle });
    //             break;

    //         case 'remove':
    //             let deleteBundle = foundry.utils.deepClone(foundry.utils.getProperty(item, 'system.ranks') || []);
    //             deleteBundle = Object.values(deleteBundle);
    //             deleteBundle.splice(index, 1);
    //             await item.update({ 'system.ranks': deleteBundle });
    //             break;

    //         default:
    //             break;
    //     }
    // }

    async onManage_ClassRanks(event) {
        event.preventDefault();
        const element = event.currentTarget;
        const item = this.document;
        const dataset = element.dataset;
        const li = element.closest('li');
        const actionToPerform = dataset.action;
        const index = li?.dataset?.index || null;

        switch (actionToPerform) {
            case 'create':
                await this._onSubmitForm({}, event);
                let rankBundle = foundry.utils.deepClone(foundry.utils.getProperty(item, 'system.ranks') || []);
                rankBundle = Object.values(rankBundle);

                let newRankData;
                if (rankBundle.length) {
                    // Create from previous rank
                    const previousRank = rankBundle.length - 1;
                    const previousRankData = rankBundle[previousRank];
                    newRankData = foundry.utils.mergeObject(
                        new ARSClassRank().toObject(),
                        foundry.utils.deepClone(previousRankData)
                    );
                    newRankData.level = previousRankData.level + 1;
                    newRankData.xp = 0;
                    newRankData.casterlevel.arcane =
                        previousRankData.casterlevel.arcane > 0 ? previousRankData.casterlevel.arcane + 1 : 0;
                    newRankData.casterlevel.divine =
                        previousRankData.casterlevel.divine > 0 ? previousRankData.casterlevel.divine + 1 : 0;
                    newRankData.casterlevel.psionic =
                        previousRankData.casterlevel.psionic > 0 ? previousRankData.casterlevel.psionic + 1 : 0;
                    newRankData.title = '';
                    // newRankData = foundry.utils.deepClone(previousRankData);
                    // newRankData.level = previousRankData.level + 1;
                    // newRankData.xp = 0;
                    // newRankData.casterlevel.arcane =
                    //     previousRankData.casterlevel.arcane > 0 ? previousRankData.casterlevel.arcane + 1 : 0;
                    // newRankData.casterlevel.divine =
                    //     previousRankData.casterlevel.divine > 0 ? previousRankData.casterlevel.divine + 1 : 0;
                    // newRankData.casterlevel.psionic =
                    //     previousRankData.casterlevel.psionic > 0 ? previousRankData.casterlevel.psionic + 1 : 0;
                    // newRankData.title = '';
                } else {
                    // Create new rank from data model defaults
                    const newRank = new ARSClassRank();
                    newRankData = newRank.toObject();
                }

                rankBundle.push(newRankData);
                await item.update({ 'system.ranks': rankBundle });
                break;

            case 'remove':
                let deleteBundle = foundry.utils.deepClone(foundry.utils.getProperty(item, 'system.ranks') || []);
                deleteBundle = Object.values(deleteBundle);
                deleteBundle.splice(index, 1);
                await item.update({ 'system.ranks': deleteBundle });
                break;

            default:
                break;
        }
    }
}
