/**
 * @file item-sheetv2.mjs
 * @description SheetV2 base implementation for ARS items in Foundry VTT v13+.
 * This class provides advanced rendering, tab, and action handling for all ARS item types.
 */
import { ARS } from '../config.js';
import { onManageActiveEffect, prepareActiveEffectCategories } from '../effect/effects.js';
import * as utilitiesManager from '../utilities.js';
import * as uiUtilities from '../utilities/ui.mjs';
import { manageActionGroups, manageActions, toggleActionView, onDragActionStart, onDropAction } from '../action/action.js';
import * as debug from '../debug.js';
import { ARSItem } from './item.js';
import * as dialogManager from '../dialog.js';
import { HelperUtils } from '../utilities/helperutils.mjs';

const { HandlebarsApplicationMixin, DocumentSheetV2 } = foundry.applications.api;

export class ARSItemSheetV2 extends HandlebarsApplicationMixin(foundry.applications.sheets.ItemSheetV2) {
    constructor(...args) {
        super(...args);
    }

    /**
     * Default options for the ARS item sheet.
     * @type {object}
     */
    static DEFAULT_OPTIONS = {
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
            contentClasses: ['item-sheetv2-content'],
        },
        position: {
            width: 500,
            height: 600,
        },
    };

    /**
     * Template parts for the ARS item sheet.
     * @type {object}
     */
    static PARTS = {
        ...super.PARTS,
        navbar: { template: 'systems/ars/templates/item/tabs/tab-navigation.hbs' },
        header: { template: 'systems/ars/templates/item/parts/item-header-sheetv2.hbs' },

        description: {
            template: 'systems/ars/templates/item/tabs/item-desctab-sheetv2.hbs',
            scrollable: [''],
        },
        attributes: { template: 'systems/ars/templates/item/tabs/item-attributestab-sheetv2.hbs', scrollable: [''] },
        actions: { template: 'systems/ars/templates/item/tabs/item-actionstab-sheetv2.hbs', scrollable: [''] },

        effects: { template: 'systems/ars/templates/item/tabs/item-effectstab-sheetv2.hbs', scrollable: [''] },
        contents: { template: 'systems/ars/templates/item/tabs/item-contentstab-sheetv2.hbs', scrollable: [''] },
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
                    id: 'contents',
                    icon: 'fas fa-treasure-chest',
                    label: 'ARS.sheet.item.contents',
                    tooltip: 'ARS.sheet.item.tooltip.contents',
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
     * Get the window title for the item sheet
     * @override
     */
    get title() {
        return `${utilitiesManager.capitalize(this.document.type)}: ${this.document.name}`;
    }

    /**
     * Check if the item is editable
     * @override
     */
    get isEditable() {
        if (!this.document.isIdentified) return false;
        return super.isEditable;
    }

    /**
     * Handles form submission for the sheet.
     * @param {object} formConfig - The form configuration
     * @param {Event} event - The submit event
     * @returns {Promise<void>}
     */
    async _onSubmitForm(formConfig, event) {
        event.preventDefault();
        try {
            const form = event.currentTarget;
            const formData = new foundry.applications.ux.FormDataExtended(form).object;
            // const formData = new foundry.applications.ux.FormDataExtended(this.form).object;

            // Convert formData to an object structure
            const data = foundry.utils.expandObject(formData);

            // Check if rank.levels.max is being updated
            if (data.system?.rank?.levels?.max !== undefined) {
                const newValue = data.system.rank.levels.max;
                // Ensure arcane and divine match the new max value
                data.system.rank.levels.arcane = newValue;
                data.system.rank.levels.divine = newValue;
            }

            // Check if type actually changed, not just if it's present
            if (
                data.system?.attributes?.type !== undefined &&
                data.system.attributes.type !== this.document.system.attributes?.type
            ) {
                // update the "derived" fields for actions
                await game.ars.ARSActionGroup.saveAll(this.document);
                // refresh parent sheet if opened since actions need to redraw
                if (this.document.parent?.sheet?.rendered) {
                    this.document.parent.sheet.render();
                }
            }

            // Save the modified data
            await this.document.update(foundry.utils.flattenObject(data));
        } catch (error) {
            console.error('Error submitting item form:', error);
            ui.notifications.error(`Error updating item: ${error.message}`);
            return;
        }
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
        const variant = parseInt(game.ars.config.settings.systemVariant) ?? 0;

        let enrichedDescription = '';
        let enrichedDMOnly = '';

        try {
            enrichedDescription = await foundry.applications.ux.TextEditor.enrichHTML(this.document.system.description || '', {
                async: true,
                secrets: this.item?.isOwner,
                relativeTo: this.item?.actor,
            });
        } catch (error) {
            console.error('Error enriching description:', error);
        }
        try {
            enrichedDMOnly = await foundry.applications.ux.TextEditor.enrichHTML(this.document.system.dmonlytext || '', {
                async: true,
                secrets: game.user.isGM,
                relativeTo: this.item?.actor,
            });
        } catch (error) {
            console.error('Error enriching DM-only text:', error);
        }

        const sheetData = {
            ...superContext,
            isItemSheet: true,
            isGM: game.user.isGM,
            isDM: game.user.isDM,
            owner: this.document.isOwner,
            editable: this.isEditable,
            variant,
            item: this.document,
            system: this.document.system,
            config: CONFIG.ARS,
            const: CONST,

            dmonlyHTML: enrichedDMOnly,
            dmonlyField: new foundry.data.fields.HTMLField(),

            descriptionHTML: enrichedDescription,
            descriptionField: new foundry.data.fields.HTMLField(),

            actor: this.document.actor,
            attackMatrixIds: ARS.matrixIds[variant],
            weaponVarmorIds: ARS.weaponVarmorIds[variant == 0 ? 1 : variant],
            sheetv2: true,
        };

        // Set weapon/armor details based on variant
        if (variant === 2 && this.document.type === 'armor' && this.document.system.armorstyle) {
            const atkMods = game.ars.config.weaponVarmor[variant]?.[this.document.system.armorstyle] ?? '';
            sheetData.item.wvaDetails = atkMods;
        } else if ((variant === 0 || variant === 1) && this.document.type === 'weapon' && this.document.system.weaponstyle) {
            let variant = parseInt(game.ars.config.settings.systemVariant);
            if (variant <= 1) variant = 1;
            const atmMods = game.ars.config.weaponVarmor[variant]?.[this.document.system.weaponstyle] ?? '';
            const atmModssecondary = game.ars.config.weaponVarmor[variant]?.[this.document.system.weaponstylesecondary] ?? '';
            sheetData.item.wvaDetails = atmMods;
            sheetData.item.wvaDetailsSecondary = atmModssecondary;
        } else {
            sheetData.item.wvaDetails = undefined;
        }

        // Prepare Active Effects
        sheetData.effects = prepareActiveEffectCategories(this.document.effects);

        await this._prepareSubItems(sheetData);

        return sheetData;
    }

    /**
     * This makes sure various fields of itemList are populated with current data
     * @param {object} data
     */
    async _prepareSubItems(data) {
        if (data.system.itemList) {
            for (const entry of data.system.itemList) {
                if (!data.item.actor && !entry.uuid) {
                    console.log(
                        'item-sheetv2.mjs _prepareSubItems',
                        `Item ${data.item.name} contains ${entry.name} and it does not have actor/owner and is missing uuid.`,
                        { data, entry }
                    );
                    continue;
                }

                let item = data.item.actor ? data.item.actor.items.get(entry.id) : await utilitiesManager.getItem(entry.id);

                // if the item isnt on the player (yet due to class level/etc) we look it up
                if (!item) item = await utilitiesManager.getItem(entry.id);

                // if the above fails to find a item lets try from uuid if no id listed.
                if (!item && !data.item.actor && !entry.id) {
                    item = await fromUuid(entry.uuid);
                    if (!item && !entry.id && entry.uuid) {
                        const id = entry.uuid.split('.').pop();
                        item = await utilitiesManager.getItem(id);
                    }
                }

                if (item) {
                    entry.uuid = item.uuid;
                    if (!entry.type || entry.type !== item.type) {
                        entry.type = item.type;
                    }
                    if (!entry.name || entry.name !== item.name) {
                        entry.name = item.name;
                    }
                    if (!entry.img || entry.img !== item.img) {
                        entry.img = item.img;
                    }
                    if (!entry.id) {
                        entry.id = item.id;
                    }
                    if (entry.type === 'class' && !entry.level) {
                        entry.level = 0;
                    }
                    if (entry.type === 'bundle' && entry.count == undefined) {
                        entry.count = 1;
                    }
                } else {
                    console.log('item-sheetv2.mjs _prepareSubItems===>', { item, entry });
                    const spliceIndex = data.system.itemList.findIndex((itm) => {
                        return itm.id === entry.id;
                    });
                    data.system.itemList.splice(spliceIndex, 1);
                }
            }
        }

        data.system.itemList?.sort(utilitiesManager.sortByLevel);
    }
    /**
     * Disable form fields based on permissions
     * @param {HTMLFormElement} form
     */
    _disableFields(form) {
        const inputs = ['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'];
        for (let i of inputs) {
            for (let el of form.getElementsByTagName(i)) {
                if (!el?.classList.contains('allow-owner-edit')) el.setAttribute('disabled', '');
            }
        }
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

        // Drag link handler for compendium/world items
        const _dragLinkHandler = (event) => {
            event.dataTransfer.setData(
                'text/plain',
                JSON.stringify({
                    type: 'Item',
                    pack: this.document.pack,
                    id: this.document.id,
                    uuid: this.document.uuid,
                })
            );
        };

        const dragDropInfo = [
            {
                dragSelector: '.action-move-control',
                dropSelector: '.action-move-control',
            },
            {
                dragSelector: '.actionGroup-move-control',
                dropSelector: '.actionGroup-move-control',
            },
            {
                dragSelector: '.action-groupname',
                dropSelector: '.actions', // Drop on the container
            },
        ];

        // Drag and Drop
        for (const config of dragDropInfo) {
            new foundry.applications.ux.DragDrop.implementation({
                dragSelector: config.dragSelector,
                dropSelector: config.dropSelector,
                permissions: {
                    dragstart: () => game.user?.isGM || this.item.isOwner,
                    drop: () => game.user?.isGM || this.item.isOwner,
                },
                callbacks: {
                    drop: onDropAction.bind(this.item),
                    dragover: this._onDragOver.bind(this),
                    dragstart: onDragActionStart.bind(this.actor),
                },
            }).bind(this.element);
        }

        // #psionic checkbox handler
        const cbIsPsionic = rootElement.querySelector('#cbIsPsionic');
        if (cbIsPsionic) {
            cbIsPsionic.addEventListener('change', (event) => {
                const isChecked = event.target.checked;
                this.document.update({ 'system.isPsionic': isChecked });
            });
        }

        // Drag link setup
        rootElement.querySelectorAll('#drag-link').forEach((draglink) => {
            draglink.setAttribute('draggable', game.user.isGM);
            draglink.addEventListener('dragstart', _dragLinkHandler, false);
        });

        // Owner-specific controls
        if (this.document.isOwner) {
            rootElement.querySelectorAll('.item-edit-alias').forEach((element) => {
                element.addEventListener('change', (event) => {
                    event.preventDefault();
                    const aliasName = event.currentTarget.value;
                    if (aliasName) this.document.update({ 'system.alias': aliasName });
                });
            });
        }

        // Ability preview
        rootElement.querySelectorAll('.ability-preview').forEach((btn) => {
            btn.addEventListener('click', (event) => {
                const li = event.currentTarget.closest('li');
                const itemUuid = li.dataset.uuid;
                if (!itemUuid) return false;
                const item = fromUuidSync(itemUuid);
                if (!item) {
                    ui.notifications.error(`Item cannot be found in system.`);
                    return;
                }
                item.sheet.render(true, { editable: false });
            });
        });

        // Only add editable controls if sheet is editable
        if (!this.isEditable) return;

        // Action toggle view
        rootElement.querySelectorAll('.action-toggle-view').forEach((btn) => {
            btn.addEventListener('click', (event) => {
                toggleActionView.bind(this)(event);
            });
        });

        // Item save control
        rootElement.querySelectorAll('.item-save-control').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const againstType = await dialogManager.promptItemSaveType();
                if (againstType >= 0) this.document.itemSave(againstType);
            });
        });

        // Item delete
        rootElement.querySelectorAll('.item-delete').forEach((btn) => {
            btn.addEventListener('click', (event) => this._confirmItemDelete(event));
        });

        // Item edit
        rootElement.querySelectorAll('.item-edit').forEach((btn) => {
            btn.addEventListener('click', async (event) => {
                const li = event.currentTarget.closest('.item');
                const itemId = li.dataset.id;
                const itemUuid = li.dataset.uuid;
                const isContained = li.dataset?.contained === 'true';
                const index = li.dataset?.index || undefined;
                let item = this.document.isOwned
                    ? await this.document.actor.getEmbeddedDocument('Item', itemId)
                    : await utilitiesManager.getItem(itemId);
                if (!item && itemUuid) {
                    item = await fromUuid(itemUuid);
                }
                if (!item) {
                    ui.notifications.error(`Item ${itemId} cannot be found in inventory.`);
                    return;
                }
                if (index != undefined && item && isContained && !this.item.isOwned) {
                    //TODO: create temporary item and allow editing
                    // then capture the saved changes as diff
                    // then save the diff into itemList[index].itemDiff
                    const tempItem = await this._createTemporaryItem(item, index, li);
                    if (tempItem) {
                        tempItem.sheet.render(true);
                    }
                } else {
                    item.sheet.render(true);
                }
            });
        });

        // Item takeout
        rootElement.querySelectorAll('.item-takeout').forEach((btn) => {
            btn.addEventListener('click', async (event) => {
                const li = event.currentTarget.closest('.item');
                const itemUuid = li.dataset.uuid;
                const item = await fromUuid(itemUuid);
                await item.removeFromContainer();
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

        // Action controls
        rootElement.querySelectorAll('.action-controlsV2').forEach((btn) => {
            btn.addEventListener('click', (event) => {
                manageActions(event, this.document);
            });
        });

        rootElement.querySelectorAll('.action-group-controlsV2').forEach((btn) => {
            btn.addEventListener('click', (event) => {
                manageActionGroups(event, this.document);
            });
        });

        rootElement.querySelectorAll('.proficiency-controls').forEach((btn) => {
            btn.addEventListener('click', (event) => this.onManage_Proficiency(event));
        });

        rootElement.querySelectorAll('.skill-groups-controls').forEach((btn) => {
            btn.addEventListener('click', (event) => this.onManage_SkillGroups(event));
        });

        rootElement.querySelectorAll('.damage-other-control').forEach((btn) => {
            btn.addEventListener('click', (event) => this._onDamageOtherControl(event));
        });

        // Reveal hidden controls
        rootElement.querySelectorAll('.reveal-hidden').forEach((element) => {
            element.addEventListener('mouseover', (event) => this._onToggleHidden(event));
            element.addEventListener('mouseout', (event) => this._onToggleHidden(event));
        });

        // Effect controls
        rootElement.querySelectorAll('.effect-control').forEach((btn) => {
            btn.addEventListener('click', (event) => {
                onManageActiveEffect(event, this.document);
            });
        });

        // Item create
        rootElement.querySelectorAll('.item-create').forEach((btn) => {
            btn.addEventListener('click', (event) => this._onItemCreate(event));
        });

        // Action card roll
        rootElement.querySelectorAll('.actionCard-roll').forEach((btn) => {
            btn.addEventListener('click', (event) => this._actionChatRoll(event));
        });

        // Property management controls
        rootElement.querySelectorAll('.general-properties-controls').forEach((btn) => {
            btn.addEventListener('click', (event) => this._manageProperties(event));
        });

        rootElement.querySelectorAll('.item-skill-modifier-controls').forEach((btn) => {
            btn.addEventListener('click', (event) => this._manageSkillModifiers(event));
        });

        rootElement.querySelectorAll('.item-conditionals-controls').forEach((btn) => {
            btn.addEventListener('click', (event) => this._manageConditionals(event));
        });

        // Change event handlers for various inputs
        rootElement.querySelectorAll('.class-subitem-level').forEach((input) => {
            input.addEventListener('change', (event) => this._subItemAdjustment(event));
        });

        rootElement.querySelectorAll('.class-subitem-skilltarget').forEach((input) => {
            input.addEventListener('change', (event) => this._subItemAdjustment(event));
        });

        rootElement.querySelectorAll('.class-subitem-cost').forEach((input) => {
            input.addEventListener('change', (event) => this._subItemAdjustment(event));
        });

        // rootElement.querySelectorAll('.bundle-subitem-count').forEach((input) => {
        //     input.addEventListener('change', (event) => this._subItemAdjustment(event));
        // });

        rootElement.querySelectorAll('.item-subitem-quantity').forEach((input) => {
            input.addEventListener('change', (event) => this._subItemAdjustment(event));
        });

        // Matrix select changes
        rootElement.querySelectorAll('.class-attack-matrix .class-attack-matrix-select select').forEach((select) => {
            select.addEventListener('change', (event) => this._updateMatrix(event));
        });

        // File picker
        rootElement.querySelectorAll('.file-picker').forEach((btn) => {
            btn.addEventListener('click', (event) => {
                const fp = new FilePicker({
                    type: 'audio',
                    wildcard: true,
                    current: event.currentTarget.previousElementSibling.value,
                    callback: (path) => {
                        event.currentTarget.previousElementSibling.value = path;
                    },
                });
                return fp.browse();
            });
        });

        // Set up drop handler on the form
        if (this.form) {
            this.form.ondrop = (event) => this._onDrop(event);
        }

        // Initialize utilities
        const html = $(this.element);
        uiUtilities.initCodeMirror(html);
        uiUtilities.initInfoTooltips(html);
    }

    /**
     * Toggle hidden controls on mouseover event.
     * @param {Event} event
     */
    _onToggleHidden(event) {
        const hidden = event.currentTarget.getElementsByClassName('item-control');
        for (let i = 0; i < hidden.length; i++) {
            hidden[i].classList.toggle('hidden');
        }
    }

    // Instance methods that are used by static handlers

    /**
     * Manage proficiency
     * @param {Event} event
     */
    async onManage_Proficiency(event) {
        event.preventDefault();
        const element = event.currentTarget;
        const item = this.document;
        const dataset = element.dataset;
        const li = element.closest('li');
        const actionToPerform = dataset.action;
        const index = li?.dataset?.index;

        switch (actionToPerform) {
            case 'create':
                let appliedBundle = foundry.utils.deepClone(foundry.utils.getProperty(item, 'system.appliedto') || []);
                appliedBundle = Object.values(appliedBundle);
                appliedBundle.push({ id: '' });
                await item.update({ 'system.appliedto': appliedBundle });
                break;

            case 'remove':
                if (index) {
                    let deleteBundle = foundry.utils.deepClone(foundry.utils.getProperty(item, 'system.appliedto') || []);
                    deleteBundle = Object.values(deleteBundle);
                    deleteBundle.splice(index, 1);
                    await item.update({ 'system.appliedto': deleteBundle });
                }
                break;
        }
    }

    /**
     * Manage skill groups array
     * @param {Event} event
     */
    async onManage_SkillGroups(event) {
        event.preventDefault();
        const element = event.currentTarget;
        const item = this.document;
        const dataset = element.dataset;
        const actionToPerform = dataset.action;
        const index = dataset.index;

        switch (actionToPerform) {
            case 'add':
                if (item.system.features.group) {
                    let featureBundle = foundry.utils.getProperty(item, 'system.features');
                    featureBundle.groups.push(featureBundle.group);
                    featureBundle.group = '';
                    await item.update({ 'system.features': featureBundle });
                }
                break;

            case 'remove':
                let deleteBundle = foundry.utils.getProperty(item, 'system.features');
                deleteBundle.groups.splice(index, 1);
                await item.update({ 'system.features': deleteBundle });
                this.render();
                break;

            default:
                break;
        }
    }

    /**
     * Add/remove additional damage formula/types
     * @param {Event} event
     */
    _onDamageOtherControl(event) {
        event.preventDefault();
        const element = event.currentTarget;
        const dataset = element.dataset;

        if (element.classList.contains('add-damage')) {
            let otherdmg = foundry.utils.deepClone(this.document.system.damage.otherdmg);
            otherdmg = Object.values(otherdmg);

            let newDMG = {};
            newDMG.type = 'slashing';
            newDMG.formula = '1d4';
            otherdmg.push(newDMG);

            this.document.update({
                'system.damage.otherdmg': otherdmg,
            });
        }

        if (element.classList.contains('delete-damage')) {
            let index = Number(dataset.index);
            let otherdmg = foundry.utils.deepClone(this.document.system.damage.otherdmg);
            otherdmg = Object.values(otherdmg);
            otherdmg.splice(index, 1);
            this.document.update({
                'system.damage.otherdmg': otherdmg,
            });
        }
    }

    /**
     * Add/remove conditionals on items
     * @param {Event} event
     */
    async _manageConditionals(event) {
        const element = event.currentTarget;
        const dataset = element.dataset;
        const li = element.closest('li');
        const index = li?.dataset?.index || undefined;
        const action = dataset.action;

        const conditionals = this.document.system?.attributes?.conditionals || [];
        const bundle = foundry.utils.deepClone(Object.values(conditionals));

        switch (action) {
            case 'create':
                bundle.push({ name: '', value: '' });
                await this.document.update({
                    'system.attributes.conditionals': bundle,
                });
                break;

            case 'remove':
                if (index) {
                    bundle.splice(index, 1);
                    await this.document.update({
                        'system.attributes.conditionals': bundle,
                    });
                }
                break;
        }
    }

    /**
     * Add/remove skill mods properties on items
     * @param {Event} event
     */
    async _manageSkillModifiers(event) {
        event.preventDefault();
        const element = event.currentTarget;
        const dataset = element.dataset;
        const li = element.closest('li');
        const index = li?.dataset?.index || undefined;
        const action = dataset.action;

        const currentSkillMods = this?.document?.system?.attributes?.skillmods || [];
        const bundle = foundry.utils.deepClone(Object.values(currentSkillMods)) || [];

        switch (action) {
            case 'create':
                bundle.push({ name: '', value: 0 });
                await this.document.update({
                    'system.attributes.skillmods': bundle,
                });
                break;

            case 'remove':
                if (index) {
                    bundle.splice(index, 1);
                    await this.document.update({
                        'system.attributes.skillmods': bundle,
                    });
                }
                break;
        }
    }

    /**
     * Add/remove properties fields
     * @param {Event} event
     */
    async _manageProperties(event) {
        event.preventDefault();
        const element = event.currentTarget;
        const dataset = element.dataset;
        const li = element.closest('li');
        const index = li?.dataset?.index || undefined;
        const action = dataset.action;

        const currentPropertiesMods = this?.document?.system?.attributes?.properties || [];
        const propertiesBundle = foundry.utils.deepClone(Object.values(currentPropertiesMods)) || [];

        switch (action) {
            case 'create':
                propertiesBundle.push('');
                await this.document.update({
                    'system.attributes.properties': propertiesBundle,
                });
                break;

            case 'remove':
                if (index) {
                    propertiesBundle.splice(index, 1);
                    await this.document.update({
                        'system.attributes.properties': propertiesBundle,
                    });
                }
                break;
        }
    }

    /**
     * Update matrix
     * @param {Event} event
     */
    async _updateMatrix(event) {
        event.preventDefault();
        const value = event.currentTarget.value;
        this.document.update({ 'system.matrixTable': value });
    }

    /**
     * Handle creating a new Owned Item for the actor using initial data defined in the HTML dataset
     * @param {Event} event   The originating click event
     * @private
     */
    async _onItemCreate(event) {
        event.preventDefault();
        const header = event.currentTarget;
        const type = header.dataset.type;
        const data = foundry.utils.duplicate(header.dataset);
        const name = `New ${type.capitalize()}`;

        const itemData = {
            name: name,
            type: type,
            data: data,
        };

        const created = await ARSItem.create(itemData);
        const bundle = foundry.utils.deepClone(this.document.system.itemList || []);
        bundle.push({ id: created.id, uuid: created.uuid });
        await this.document.update({ 'system.itemList': bundle });
    }

    /**
     * Adjust the sub-item properties (level, cost, count, etc.)
     * @param {Event} event
     */
    _subItemAdjustment(event) {
        const li = event.currentTarget.closest('li');
        const index = li.dataset.index;
        const type = event.currentTarget.dataset.type;
        const value = event.target.value;
        const bundle = foundry.utils.deepClone(this.document.system.itemList || []);
        bundle[index][type] = value;
        this.document.update({ 'system.itemList': bundle });
    }

    /**
     * Confirm a click to delete item
     * @param {Event} event
     */
    _confirmItemDelete(event) {
        const itemLi = event.currentTarget.closest('.item');
        if (!itemLi) return;

        let d = new Dialog({
            title: game.i18n.localize('ARS.confirm'),
            content: game.i18n.localize('ARS.areyousure'),
            buttons: {
                yes: {
                    icon: '<i class="fas fa-check"></i>',
                    label: game.i18n.localize('ARS.yes'),
                    callback: () => this._onItemDelete(itemLi),
                },
                cancel: {
                    icon: '<i class="fas fa-times"></i>',
                    label: game.i18n.localize('ARS.cancel'),
                },
            },
            default: 'cancel',
        });
        d.render(true);
    }

    /**
     * Handle deleting of item of items
     * @param {HTMLElement} itemLi The list item element to delete
     */
    _onItemDelete(itemLi) {
        const index = itemLi.dataset.index;
        if (index === undefined) return;
        const bundle = foundry.utils.deepClone(this.document.system.itemList || []);
        bundle.splice(index, 1);
        this.document.update({ 'system.itemList': bundle });
    }

    /**
     * When a action group button is clicked on a item
     * @param {Event} event
     */
    async _actionChatRoll(event) {
        const actionGroup = event.currentTarget.closest('li.action-header').dataset.actionGroup;

        if (this.document.isOwned) {
            let data = undefined;
            if (actionGroup) {
                data = {
                    item: this.document,
                    sourceActor: this.document.actor,
                    sourceToken: this.document.actor.token,
                    actions: this.document.system.actions,
                    owner: this.document.actor.id,
                    actionGroup: actionGroup,
                    type: 'action',
                };
            }
            this.document._chatRoll(data);
        } else {
            ui.notifications.error(`Items can only be used when it has an owner.`);
        }
    }

    // Highlight something when over the drop location?
    _onDragOver(event) {
        // console.log('ARSItemSheetV2 _onDragOver', { event });
    }
    async _onDrop(event) {
        if (!(await onDropAction.bind(this.item)(event))) {
            event.preventDefault();
            event.stopPropagation();
            let data;
            try {
                data = JSON.parse(event.dataTransfer.getData('text/plain'));
            } catch (err) {
                console.log(`ARSItemSheetv2 _onDrop error:${err}`);
                console.log(event.dataTransfer.getData('text/plain'));
                console.log(err);
                return false;
            }

            console.log('ARSItemSheetv2 _onDrop ', { data });

            if (data.type === 'Item') {
                if (['skill', 'proficiency', 'potion', 'encounter'].includes(this.type)) {
                    // skills dont have items in items
                } else {
                    if (
                        this.item.id !== data.id &&
                        !this.item.system.itemList.find((entry) => {
                            entry.id === data.id;
                        })
                    ) {
                        const bundle = foundry.utils.deepClone(this.item.system.itemList || []);
                        const id = data?.id ? data.id : data.uuid.split('.').pop();
                        bundle.push({
                            id,
                            uuid: data.uuid,
                            sourceuuid: this.item.uuid,
                        });
                        console.log('ARSitemSheetV2 _onDrop itemList', bundle, data);
                        this.item.update({ 'system.itemList': bundle });
                    } else {
                        console.log('ARSitemSheetV2 _onDrop already there or is self !', { data }, this.item);
                        ui.notifications.error(`Item already there or is self`);
                    }
                }
            } else if (data.type === 'Actor' && this.item.type === 'encounter') {
                const npcBundle = foundry.utils.deepClone(this.item.system.npcList || []);

                let npc = foundry.utils.duplicate(game.ars.templates['npclist']);
                if (npc.templates instanceof Array) {
                    npc.templates.forEach((t) => {
                        npc = foundry.utils.mergeObject(npc, game.ars.templates.templates[t]);
                    });
                }
                let npcRecord = {};
                if (data.pack) {
                    npcRecord = await game.packs.get(data.pack).getDocument(data.id);
                } else {
                    npcRecord = data.id ? game.actors.get(data.id) : await fromUuid(data.uuid);
                }

                npc.name = npcRecord.name;
                npc.id = npcRecord.id;
                npc.uuid = npcRecord.uuid;
                npc.img = npcRecord.img;
                npc.count = 1;
                npc.xp = npcRecord.system.xp.value;
                npc.pack = npcRecord.pack;
                npcBundle.push(npc);

                this.item.update({ 'system.npcList': npcBundle });
            } else {
                // console.log("ARSitemSheetV2 _onDrop", data.type)
            }
        }

        return false;
    }

    async _onDragStart(event) {
        console.log('ARSItemSheetV2 _onDragStart', { event, item: this.item });
        return await onDragActionStart.bind(this.actor)(event);
    }
    _canDragStart(event) {
        console.log('ARSItemSheetV2 _canDragStart', { event, item: this.item });
        return this.item.isOwner;
    }
    _canDragDrop(event) {
        console.log('ARSItemSheetV2 _canDragDrop', { event, item: this.item });
        return this.item.isOwner;
    }

    /**
     * Create a temporary item for editing contained items
     * @param {ARSItem} sourceItem - The source item to copy
     * @param {string} itemIndex - The index in the itemList array
     * @param {HTMLElement} li - The list item element containing the item
     * @returns {Promise<ARSItem|null>} The temporary item or null if creation failed
     */
    async _createTemporaryItem(sourceItem, itemIndex, li) {
        try {
            // Get existing diff data if any
            const itemListEntry = this.document.system.itemList?.[itemIndex];
            let existingDiff = itemListEntry?.itemDiff || {};

            // Logic to cope with encounters as well as containers/bundles using same code
            const isEncounter = li.dataset.encounterlist == 'true';
            // encounter-npc-index
            if (isEncounter) {
                const npcIndex = li.dataset.encounterNpcIndex;
                // const itemIndex = li.dataset.index;
                const npcList = foundry.utils.deepClone(this.document.system.npcList || []);
                const npc = npcList[npcIndex];
                existingDiff = npc.itemList[itemIndex]['itemDiff'];
            }

            // Create a deep clone of the source item data
            const tempItemData = foundry.utils.deepClone(sourceItem.toObject());

            // Apply any existing modifications from the diff
            if (Object.keys(existingDiff).length > 0) {
                foundry.utils.mergeObject(tempItemData, existingDiff);
            }

            // delete tempItemData._id;
            tempItemData._id = foundry.utils.randomID();
            tempItemData.system.quantity = 0; // this is set by the subItem.quantity

            // Create the temporary item (not persisted to world)
            const tempItem = await Item.create(tempItemData, { parent: null, pack: null });

            // Mark as temporary and store reference info
            tempItem.system._isTemporary = true;
            tempItem.system._parentItemId = this.document.id;
            tempItem.system._itemListIndex = itemIndex;
            tempItem.system._sourceItemId = sourceItem.id;
            tempItem.system._sourceItemUuid = sourceItem.uuid;

            // Override the sheet's _onSubmitForm to capture changes
            const originalOnSubmitForm = tempItem.sheet._onSubmitForm;
            tempItem.sheet._onSubmitForm = async function (formConfig, event) {
                const result = await originalOnSubmitForm.call(tempItem.sheet, formConfig, event);

                // Capture the changes as a diff
                if (result !== false) {
                    await this._captureItemDiff(tempItem, sourceItem, itemIndex, li);
                }

                return result;
            }.bind(this);

            // Override the close method to clean up
            const originalClose = tempItem.sheet.close;
            tempItem.sheet.close = async function (options = {}) {
                // Capture final state before closing
                if (!options.skipDiffCapture) {
                    await this._captureItemDiff(tempItem, sourceItem, itemIndex, li);
                }
                // return await originalClose.call(tempItem.sheet, options);
                await originalClose.call(tempItem.sheet, options);
                tempItem.delete();
            }.bind(this);

            return tempItem;
        } catch (error) {
            console.error('Error creating temporary item:', error);
            ui.notifications.error('Failed to create temporary item for editing');
            return null;
        }
    }

    /**
     * Capture changes made to a temporary item as a diff
     * @param {ARSItem} tempItem - The modified temporary item
     * @param {ARSItem} sourceItem - The original source item
     * @param {string} itemIndex - The index in the itemList array
     * @param {HTMLElement} li - The list item element containing the item
     * @returns {Promise<void>}
     */
    async _captureItemDiff(tempItem, sourceItem, itemIndex, li) {
        try {
            // Calculate the diff between original and modified
            const diff = HelperUtils.diffItems(sourceItem, tempItem);
            // this._calculateItemDiff(sourceData, tempData);

            // Update the itemList entry with the diff
            if (Object.keys(diff).length > 0) {
                // Remove temporary flags before comparison
                delete diff?.system?._isTemporary;
                delete diff?.system?._parentItemId;
                delete diff?.system?._itemListIndex;
                delete diff?.system?._sourceItemId;
                delete diff?.system?._sourceItemUuid;
                delete diff?._id; // Remove _id if present
                delete diff?._stats; // Remove _stats if present

                // Logic to cope with encounters as well as containers/bundles using same
                const isEncounter = li.dataset.encounterlist == 'true';
                if (isEncounter) {
                    const npcIndex = li.dataset.encounterNpcIndex;
                    // const itemIndex = event.target.closest('.npc-item-list').dataset.index;
                    const npcList = foundry.utils.deepClone(this.document.system.npcList || []);
                    const npc = npcList[npcIndex];
                    if (itemIndex !== undefined) {
                        npc.itemList[itemIndex]['itemDiff'] = diff;
                        this.document.update({ 'system.npcList': npcList });
                    }
                } else {
                    const itemList = foundry.utils.deepClone(this.document.system.itemList);
                    itemList[itemIndex].itemDiff = diff;

                    await this.document.update({ 'system.itemList': itemList });
                }

                ui.notifications.info('Item modifications saved');
            }
        } catch (error) {
            console.error('Error capturing item diff:', error);
            ui.notifications.error('Failed to save item modifications');
        }
    }
}
