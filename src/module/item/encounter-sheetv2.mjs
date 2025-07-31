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

export class ARSItemEncounterSheetV2 extends ARSItemSheetV2 {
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
            contentClasses: ['encounter-sheetv2-content'],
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
        encounter: {
            template: 'systems/ars/templates/item/tabs/encounter-maintab-sheetv2.hbs',
            scrollable: ['.scrollable'],
        },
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
                    id: 'encounter',
                    icon: 'fas fa-dice-d20',
                    label: 'ARS.sheet.item.encounter',
                    tooltip: 'ARS.sheet.item.tooltip.encounter',
                },
                {
                    id: 'description',
                    icon: 'fas fa-feather',
                    label: 'ARS.sheet.item.description',
                    tooltip: 'ARS.sheet.item.tooltip.description',
                },
            ],
            initial: 'encounter',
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

        const dragDropInfo = [
            {
                dragSelector: null,
                dropSelector: '.npc-item-list',
            },
        ];

        // Drag and Drop
        for (const config of dragDropInfo) {
            new foundry.applications.ux.DragDrop({
                dragSelector: config.dragSelector,
                dropSelector: config.dropSelector,
                permissions: {
                    dragstart: () => game.user?.isGM || this.item.isOwner,
                    drop: () => game.user?.isGM || this.item.isOwner,
                },
                callbacks: {
                    drop: (event) => this._onDropItem(event),
                    // dragover: this._onDragOver.bind(this),
                    // dragstart: onDragActionStart.bind(this.actor),
                },
            }).bind(this.element);
        }

        // NPC controls
        rootElement.querySelectorAll('.encounter-npc-count').forEach((input) => {
            input.addEventListener('change', (event) => this._npcListAdjustment(event));
        });

        rootElement.querySelectorAll('.encounter-item-count').forEach((input) => {
            input.addEventListener('change', (event) => this._npcListItemCountAdjustment(event));
        });

        rootElement.querySelectorAll('.encounter-item-location').forEach((input) => {
            input.addEventListener('change', (event) => this._npcListItemLocationAdjustment(event));
        });

        rootElement.querySelectorAll('.npc-delete').forEach((btn) => {
            btn.addEventListener('click', (event) => {
                const li = event.currentTarget.closest('.npc');
                const index = li.dataset.index;
                const bundle = foundry.utils.deepClone(this.document.system.npcList || []);
                bundle.splice(index, 1);
                this.document.update({ 'system.npcList': bundle });
            });
        });

        rootElement.querySelectorAll('.npc-edit').forEach((btn) => {
            btn.addEventListener('click', async (event) => {
                const li = event.currentTarget.closest('.npc');
                const npcId = li.dataset.id;
                const packName = li.dataset.pack;
                let npc;
                if (packName) {
                    npc = await game.packs.get(packName).getDocument(npcId);
                } else {
                    npc = game.actors.get(npcId);
                }
                if (npc) {
                    npc.sheet.render(true);
                } else {
                    ui.notifications.error(`Unable to find NPC record ${packName ? packName + '.' : ''}${npcId}`);
                }
            });
        });

        // npc-item-list-control item-delete
        rootElement.querySelectorAll('.npc-item-list-control.encounter-item-delete').forEach((control) => {
            control.addEventListener('click', async (event) => {
                event.preventDefault();
                event.stopPropagation();

                const itemElement = event.currentTarget.closest('.npc-item-list');
                if (itemElement) {
                    const itemUuid = itemElement.dataset.itemUuid;
                    const item = await fromUuid(itemUuid);
                    if (!item) {
                        console.warn('ARSItemEncounterSheetV2: Item not found for deletion');
                        return;
                    }
                    const npcIndex = itemElement.closest('.npc-list').dataset.index;
                    const npcItemIndex = itemElement.dataset.index;
                    if (await dialogManager.confirm(`Delete ${item.name}?`)) {
                        this._onDeleteItem(npcIndex, npcItemIndex);
                    }
                }
            });
        });
    }

    _onDeleteItem(npcIndex, npcItemIndex) {
        const npcList = foundry.utils.deepClone(this.document.system.npcList || []);
        const npc = npcList[npcIndex];
        if (!npc) {
            console.warn('ARSItemEncounterSheetV2: NPC not found');
            return;
        }

        if (npcItemIndex !== -1) {
            npc.itemList.splice(npcItemIndex, 1);
            this.item.update({ 'system.npcList': npcList });
        }
    }

    async _onDropItem(event) {
        event.preventDefault();
        event.stopPropagation();

        const data = JSON.parse(event.dataTransfer.getData('text/plain'));
        if (!data || !data.type || data.type !== 'Item') return;

        const item = await ARSItem.fromDropData(data);
        if (!item) return;

        // Add the item to the encounter's NPC list
        const npcList = foundry.utils.deepClone(this.document.system.npcList || []);
        const npcUuid = event.currentTarget.closest('.npc-list').dataset.uuid;
        const npc = npcList.find((n) => n.uuid === npcUuid);
        if (npc) {
            npc.itemList.push({
                uuid: item.uuid,
                name: item.name,
                img: item.img,
                count: '1',
                location: 'carried',
            });
            await this.item.update({ 'system.npcList': npcList });
        } else {
            console.warn('ARSItemEncounterSheetV2: Item not found in NPC list');
        }
    }

    /**
     * Adjust NPC list properties
     * @param {Event} event
     */
    _npcListAdjustment(event) {
        const li = event.currentTarget.closest('li');
        const index = li.dataset.index;
        const type = li.dataset.type;
        const value = event.target.value;
        const bundle = foundry.utils.deepClone(this.document.system.npcList || []);
        bundle[index][type] = value;
        this.document.update({ 'system.npcList': bundle });
    }

    _npcListItemCountAdjustment(event) {
        const value = event.target.value;
        const npcList = foundry.utils.deepClone(this.document.system.npcList || []);
        const npcUuid = event.currentTarget.closest('.npc-list').dataset.uuid;
        const npc = npcList.find((n) => n.uuid === npcUuid);
        if (!npc) {
            console.warn('ARSItemEncounterSheetV2: NPC not found for item count adjustment');
            return;
        }
        const itemIndex = event.currentTarget.closest('.npc-item-list').dataset.index;
        if (itemIndex !== undefined) {
            npc.itemList[itemIndex].count = value;
            this.document.update({ 'system.npcList': npcList });
        }
    }

    _npcListItemLocationAdjustment(event) {
        const value = event.target.value;
        const npcList = foundry.utils.deepClone(this.document.system.npcList || []);
        const npcUuid = event.currentTarget.closest('.npc-list').dataset.uuid;
        const npc = npcList.find((n) => n.uuid === npcUuid);
        if (!npc) {
            console.warn('ARSItemEncounterSheetV2: NPC not found for item location adjustment');
            return;
        }
        const itemIndex = event.currentTarget.closest('.npc-item-list').dataset.index;
        if (itemIndex !== undefined) {
            npc.itemList[itemIndex].location = value;
            this.document.update({ 'system.npcList': npcList });
        }
    }
}
