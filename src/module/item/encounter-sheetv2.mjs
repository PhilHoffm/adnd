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
import { HelperUtils } from '../utilities/helperutils.mjs';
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

    /**
     * Prepares tabs for the encounter sheet.
     * @param {string} group - The tab group identifier
     * @returns {Array} The prepared tabs array
     */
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
                dropSelector: '.npc-list',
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
        rootElement.querySelectorAll('.encounter-npc-count, .encounter-npc-name').forEach((input) => {
            input.addEventListener('change', (event) => this._npcListAdjustment(event));
        });

        // img requires extra bit to edit
        rootElement.querySelectorAll('.encounter-npc-img').forEach((img) => {
            img.addEventListener('click', (event) => {
                event.preventDefault();
                const li = event.currentTarget.closest('li');
                const index = li.dataset.index;

                const fp = new foundry.applications.apps.FilePicker({
                    type: 'image',
                    current: event.target.src,
                    callback: (path) => {
                        const bundle = foundry.utils.deepClone(this.document.system.npcList || []);
                        bundle[index].img = path;
                        this.document.update({ 'system.npcList': bundle });
                    },
                });
                return fp.browse();
            });
        });

        rootElement.querySelectorAll('.encounter-item-count, .encounter-item-location').forEach((input) => {
            input.addEventListener('change', (event) => this._npcListItemAdjustment(event));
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
                const npcIndex = li.dataset.index;
                let npc;
                try {
                    if (packName) {
                        const pack = game.packs.get(packName);
                        npc = pack ? await pack.getDocument(npcId) : null;
                    } else {
                        npc = game.actors.get(npcId);
                    }
                } catch (err) {
                    console.error('ARSItemEncounterSheetV2: Error resolving NPC for edit', err);
                }

                if (!npc) {
                    return ui.notifications.error(`Unable to find NPC record ${packName ? packName + '.' : ''}${npcId}`);
                }

                // Open a temporary NPC sheet and capture a diff on close, mirroring _createTemporaryItem flow
                await this._createTemporaryNPC(npc, npcIndex, li);
            });
        });

        // npc-item-list-control item-delete
        rootElement.querySelectorAll('.npc-item-list-control.encounter-item-delete').forEach((control) => {
            control.addEventListener('click', async (event) => {
                event.preventDefault();
                event.stopPropagation();

                const itemElement = event.currentTarget.closest('.npc-item-list');
                if (itemElement) {
                    const itemUuid = itemElement.dataset.uuid;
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

        rootElement.querySelectorAll('.npc-refresh').forEach((btn) => {
            btn.addEventListener('click', async (event) => {
                const li = event.currentTarget.closest('.npc');
                const npcId = li.dataset.id;
                const index = li.dataset.index;
                let npc = game.actors.get(npcId);
                const bundle = foundry.utils.deepClone(this.document.system.npcList || []);
                bundle[index].xp = parseInt(npc.system.xp.value);
                bundle[index].name = npc.name;
                bundle[index].img = npc.img;
                this.document.update({ 'system.npcList': bundle });
            });
        });
    }

    /**
     * Deletes an item from an NPC's item list in the encounter.
     * @param {number|string} npcIndex - The index of the NPC in the encounter's NPC list
     * @param {number|string} npcItemIndex - The index of the item in the NPC's item list
     */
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

    /**
     * Handles dropping an item onto an NPC in the encounter sheet.
     * Adds the dropped item to the target NPC's item list with default properties.
     * @param {DragEvent} event - The drop event containing the item data
     * @returns {Promise<void>}
     */
    async _onDropItem(event) {
        event.preventDefault();
        event.stopPropagation();

        const data = JSON.parse(event.dataTransfer.getData('text/plain'));
        if (!data || !data.type || data.type !== 'Item') return;

        const item = await ARSItem.fromDropData(data);
        if (!item) return;

        // Add the item to the encounter's NPC list
        const npcList = foundry.utils.deepClone(this.document.system.npcList || []);
        const npcIndex = event.currentTarget.closest('.npc-list').dataset.index;
        npcList[npcIndex].itemList.push({
            uuid: item.uuid,
            name: item.name,
            img: item.img,
            count: '1',
            location: 'carried',
        });
        await this.item.update({ 'system.npcList': npcList });
    }

    /**
     * Adjust NPC list properties
     * @param {Event} event
     */
    _npcListAdjustment(event) {
        console.log('_npcListAdjustment', { event });
        const li = event.currentTarget.closest('li');
        const index = li.dataset.index;
        // const type = li.dataset.type;
        const type = event.target.dataset.type;
        const value = event.target.value;
        const bundle = foundry.utils.deepClone(this.document.system.npcList || []);
        bundle[index][type] = value;
        this.document.update({ 'system.npcList': bundle });
    }

    /**
     * Handles adjustments to NPC item properties (count, location, name) in the encounter.
     * Updates the specific item property based on the input field's data type and value.
     * @param {Event} event - The change event from the input field
     */
    _npcListItemAdjustment(event) {
        const value = event.target.value;
        const type = event.target.dataset.type;
        const npcList = foundry.utils.deepClone(this.document.system.npcList || []);
        const npcIndex = event.currentTarget.closest('.npc-list').dataset.index;
        const npc = npcList[npcIndex];
        if (!npc) {
            console.warn('ARSItemEncounterSheetV2: NPC not found for item count adjustment');
            return;
        }
        const itemIndex = event.currentTarget.closest('.npc-item-list').dataset.index;
        if (type && itemIndex !== undefined) {
            npc.itemList[itemIndex][type] = value;
            this.document.update({ 'system.npcList': npcList });
        }
    }

    /**
     * Create a temporary NPC for editing and hook sheet close to capture a diff
     * @param {Actor} sourceActor - The source NPC actor
     * @param {string|number} npcIndex - Index in system.npcList
     * @param {HTMLElement} li - The list element for the NPC
     */
    // async _createTemporaryNPC(sourceActor, npcIndex, li) {
    //     const npcList = foundry.utils.deepClone(this.document.system.npcList || []);
    //     const npc = npcList[npcIndex];

    //     // Prepare data for a short-lived world actor so its sheet can update safely
    //     const tempActorData = foundry.utils.deepClone(sourceActor.toObject());
    //     delete tempActorData._id; // ensure new ID
    //     tempActorData.flags = tempActorData.flags || {};
    //     tempActorData.flags.ars = tempActorData.flags.ars || {};
    //     tempActorData.flags.ars.tempEncounterEdit = true;

    //     // Apply any existing modifications from the diff
    //     if (Object.keys(npc.npcDiff).length > 0) {
    //         foundry.utils.mergeObject(tempActorData, npc.npcDiff);
    //     }
    //     let tempActor;
    //     try {
    //         tempActor = await Actor.create(tempActorData, { renderSheet: false });
    //     } catch (createErr) {
    //         console.warn('ARSItemEncounterSheetV2: Actor.create failed', createErr);
    //     }

    //     const sheet = tempActor.sheet;
    //     if (!sheet) {
    //         console.warn('ARSItemEncounterSheetV2: Temporary NPC sheet not available');
    //         if (!tempActor.isTemporary) {
    //             try {
    //                 await tempActor.delete();
    //             } catch (e) {
    //                 /* ignore */
    //             }
    //         }
    //         return;
    //     }

    //     // Override the close method to clean up
    //     const originalClose = sheet.close;
    //     sheet.close = async function (options = {}) {
    //         // Capture final state before closing
    //         if (!options.skipDiffCapture) {
    //             await this._captureNPCDiff(tempActor, sourceActor, npcIndex, li);
    //         }
    //         // return await originalClose.call(tempItem.sheet, options);
    //         await originalClose.call(sheet, options);
    //         await tempActor.delete();
    //     }.bind(this);

    //     sheet.render(true);
    // }

    /**
     * Create a temporary synthetic Actor via TokenDocument from the source actor,
     * apply any existing npcDiff to the synthetic actor, open its sheet, then
     * capture a diff on close without touching the original Actor.
     * @param {Actor} sourceActor - The source NPC actor
     * @param {string|number} npcIndex - Index in system.npcList
     * @param {HTMLElement} li - The list element for the NPC
     */
    async _createTemporaryNPC(sourceActor, npcIndex, li) {
        const idx = Number(npcIndex);
        const npcList = foundry.utils.deepClone(this.document.system.npcList || []);
        const npc = npcList[idx];
        if (!npc) {
            console.warn('ARSItemEncounterSheetV2: NPC entry not found for index', idx);
            return;
        }

        // Build temporary, unlinked token data from the actor's prototype token
        const tokenData = foundry.utils.deepClone(sourceActor.prototypeToken?.toObject?.() || {});
        const tokenName = npc.npcDiff.name ? npc.npcDiff.name : sourceActor.name || tokenData.name;
        tokenData.actorId = sourceActor.id;
        tokenData.actorLink = false; // ensure synthetic actor (unlinked)
        tokenData.name = tokenName;
        tokenData.texture = npc.npcDiff.img ? { src: npc.npcDiff.img } : { src: sourceActor.img };
        if (!tokenData.texture.src) tokenData.texture.src = sourceActor.img;
        tokenData.flags = tokenData.flags || {};
        tokenData.flags.ars = tokenData.flags.ars || {};
        tokenData.flags.ars.tempEncounterEdit = true;

        let tokenDoc;
        try {
            const tokenDocs = await canvas.scene.createEmbeddedDocuments('Token', [tokenData]);
            tokenDoc = tokenDocs[0];
            // tokenDoc = new TokenDocumentClass(tokenData, { parent: parentScene });
        } catch (e) {
            console.error('ARSItemEncounterSheetV2: Failed to construct temporary TokenDocument', e);
            ui.notifications?.error('Unable to create temporary NPC editor.');
            return;
        }

        // Synthetic actor from the token (safe to edit without touching world actor)
        const synthetic = tokenDoc.actor;
        if (!synthetic) {
            console.warn('ARSItemEncounterSheetV2: Synthetic actor not available from token');
            return;
        }

        // Apply any existing diff to the synthetic actor prior to opening
        try {
            if (npc.npcDiff && Object.keys(npc.npcDiff).length > 0) {
                await synthetic.update(npc.npcDiff, { render: false });
            }
        } catch (e) {
            console.warn('ARSItemEncounterSheetV2: Failed applying npcDiff to synthetic actor', e);
        }

        const sheet = synthetic.sheet;
        if (!sheet) {
            console.warn('ARSItemEncounterSheetV2: Synthetic actor sheet not available');
            return;
        }

        // Intercept close to capture diff and cleanup
        const originalClose = sheet.close.bind(sheet);
        let closed = false;
        sheet.close = async (options = {}) => {
            if (closed) return;
            closed = true;
            try {
                await this._captureNPCDiff(synthetic, sourceActor, idx, li);
            } catch (e) {
                console.error('ARSItemEncounterSheetV2: Error capturing NPC diff', e);
            }
            // return await originalClose(options);
            // await originalClose.call(sheet, options);
            await originalClose(options);
            await tokenDoc.delete();
        };

        sheet.render(true);
    }

    /**
     * Capture changes made to the temporary NPC as a diff and store on the encounter
     * @param {Actor} tempActor - The modified temporary NPC
     * @param {Actor} sourceActor - The original NPC
     * @param {string|number} npcIndex - Index in system.npcList
     * @param {HTMLElement} li - The list element for the NPC
     */
    async _captureNPCDiff(tempActor, sourceActor, npcIndex, li) {
        // Compute a minimal diff focused on fields we reasonably want to override in an encounter
        const npcDiff = HelperUtils.diffItems(sourceActor, tempActor) ?? {};

        // If nothing changed, clear any existing diff and return
        const npcList = foundry.utils.deepClone(this.document.system.npcList || []);
        const idx = Number(npcIndex);
        if (!npcList[idx]) return;

        if (!npcDiff || Object.keys(npcDiff).length === 0) {
            if (npcList[idx].npcDiff) {
                delete npcList[idx].npcDiff;
                await this.item.update({ 'system.npcList': npcList });
            }
            return;
        }

        // delete npcDiff?.items;  // Remove items (we use Encounter/Synthetic to deal with)
        delete npcDiff?._id; // Remove _id if present
        delete npcDiff?._stats; // Remove _stats if present
        delete npcDiff?.flags?.ars?.tempEncounterEdit;

        npcList[idx].npcDiff = npcDiff;
        await this.item.update({ 'system.npcList': npcList });
    }
}
