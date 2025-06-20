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

const { HandlebarsApplicationMixin, DocumentSheetV2 } = foundry.applications.api;

export class ARSItemSheetV2 extends HandlebarsApplicationMixin(foundry.applications.sheets.ItemSheetV2) {
    constructor(...args) {
        super(...args);
        switch (this.document.type) {
            case 'class':
                // dont save on change, do it on close only
                this.options.form.submitOnChange = false;
                break;
            case 'encounter':
            case 'bundle':
            case 'proficiency':
                break;
        }
        console.log('item-sheetv2.mjs ARSItemSheetV2', this);
    }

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
        navbar: { template: 'systems/ars/templates/item/tab/tab-navigation.hbs' },
        header: { template: 'systems/ars/templates/item/parts/item-header-sheetv2.hbs' },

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
        },
    };

    _prepareTabs(group) {
        const tabs = super._prepareTabs(group);
        const itemType = this.document.type;

        // primary: {
        //     tabs: [
        //         {
        //             id: 'main',
        //             icon: 'fas fa-helmet-battle',
        //             label: 'ARS.sheet.actor.character',
        //             tooltip: 'ARS.sheet.actor.tooltip.character',
        //         },
        switch (itemType) {
            case 'weapon':
                tabs.weapon = {
                    id: 'weapon',
                    icon: 'fas fa-swords',
                    label: 'ARS.sheet.actor.weapon',
                    tooltip: 'ARS.sheet.actor.tooltip.weapon',
                };
                tabs.weaponmacro = {
                    id: 'weaponmacro',
                    icon: 'fas fa-code',
                    label: 'ARS.sheet.actor.weaponmacro',
                    tooltip: 'ARS.sheet.actor.tooltip.weaponmacro',
                };
                break;

            case 'spell':
                tabs.spell = {
                    id: 'spell',
                    icon: 'fas fa-book-reader',
                    label: 'ARS.sheet.actor.spell',
                    tooltip: 'ARS.sheet.actor.tooltip.spell',
                };
                break;

            case 'skill':
                tabs.skill = {
                    id: 'skill',
                    icon: 'fas fa-fist-raised',
                    label: 'ARS.sheet.actor.skill',
                    tooltip: 'ARS.sheet.actor.tooltip.skill',
                };
                delete tabs.attributes;
                delete tabs.actions;
                delete tabs.contents;
                delete tabs.effects;
                break;

            case 'race':
                tabs.races = {
                    id: 'races',
                    icon: 'fas fa-user',
                    label: 'ARS.sheet.actor.races',
                    tooltip: 'ARS.sheet.actor.tooltip.races',
                };
                break;

            case 'proficiency':
                tabs.proficiency = {
                    id: 'proficiency',
                    icon: 'fas fa-fist-raised',
                    label: 'ARS.sheet.actor.proficiency',
                    tooltip: 'ARS.sheet.actor.tooltip.proficiency',
                };
                tabs.conditionals = {
                    id: 'conditionals',
                    icon: 'fas fa-question-circle',
                    label: 'ARS.sheet.actor.conditionals',
                    tooltip: 'ARS.sheet.actor.tooltip.conditionals',
                };
                delete tabs.effects;
                break;

            case 'power':
                tabs.power = {
                    id: 'power',
                    icon: 'fas fa-brain',
                    label: 'ARS.sheet.actor.power',
                    tooltip: 'ARS.sheet.actor.tooltip.power',
                };
                break;

            // case 'potion':
            //     parts.potionmaintab = {
            //         template: 'systems/ars/templates/item/tabs/potion-maintab-sheetv2.hbs',
            //         scrollable: ['.scrollable'],
            //     };
            //     break;

            case 'encounter':
                tabs.encounter = {
                    id: 'encounter',
                    icon: 'fas fa-dice-d20',
                    label: 'ARS.sheet.actor.encounter',
                    tooltip: 'ARS.sheet.actor.tooltip.encounter',
                };
                delete tabs.attributes;
                delete tabs.actions;
                delete tabs.effects;
                break;

            // case 'currency':
            //     parts.currencymaintab = {
            //         template: 'systems/ars/templates/item/tabs/currency-maintab-sheetv2.hbs',
            //         scrollable: ['.scrollable'],
            //     };
            //     break;

            // case 'container':
            //     parts.container = {
            //         template: 'systems/ars/templates/item/tabs/container-maintab-sheetv2.hbs',
            //         scrollable: ['.scrollable'],
            //     };
            //     break;

            case 'class':
                tabs.class = {
                    id: 'class',
                    icon: 'fas fa-hat-wizard',
                    label: 'ARS.sheet.actor.class',
                    tooltip: 'ARS.sheet.actor.tooltip.class',
                };
                tabs.advancement = {
                    id: 'advancement',
                    icon: 'fas fa-level-up-alt',
                    label: 'ARS.sheet.actor.advancement',
                    tooltip: 'ARS.sheet.actor.tooltip.advancement',
                };
                break;

            case 'bundle':
                tabs.bundle = {
                    id: 'bundle',
                    icon: 'fas fa-box-open',
                    label: 'ARS.sheet.actor.bundle',
                    tooltip: 'ARS.sheet.actor.tooltip.bundle',
                };
                delete tabs.attributes;
                delete tabs.actions;
                delete tabs.contents;
                delete tabs.effects;
                break;

            case 'background':
                tabs.background = {
                    id: 'background',
                    icon: 'fas fa-user',
                    label: 'ARS.sheet.actor.background',
                    tooltip: 'ARS.sheet.actor.tooltip.background',
                };
                break;

            case 'armor':
                tabs.armor = {
                    id: 'armor',
                    icon: 'fas fa-helmet-battle',
                    label: 'ARS.sheet.actor.armor',
                    tooltip: 'ARS.sheet.actor.tooltip.armor',
                };
                break;

            // case 'ability':
            //     parts.abilitymaintab = {
            //         template: 'systems/ars/templates/item/tabs/ability-maintab-sheetv2.hbs',
            //         scrollable: ['.scrollable'],
            //     };
            //     break;

            default:
                break;
        }

        return tabs;
    }

    /** @inheritdoc */
    _configureRenderParts(options) {
        const parts = super._configureRenderParts(options);
        const itemType = this.document.type;

        switch (itemType) {
            case 'weapon':
                parts.weapon = {
                    template: 'systems/ars/templates/item/tabs/weapon-maintab-sheetv2.hbs',
                    scrollable: ['.scrollable'],
                };
                parts.weaponmacro = {
                    template: 'systems/ars/templates/item/tabs/weapon-macrostab-sheetv2.hbs',
                    scrollable: ['.scrollable'],
                };
                break;
            case 'spell':
                parts.spell = {
                    template: 'systems/ars/templates/item/tabs/spell-maintab-sheetv2.hbs',
                    scrollable: ['.scrollable'],
                };
                break;
            case 'skill':
                parts.skill = {
                    template: 'systems/ars/templates/item/tabs/skill-maintab-sheetv2.hbs',
                    scrollable: ['.scrollable'],
                };
                delete parts.attributes;
                delete parts.actions;
                delete parts.contents;
                delete parts.effects;
                break;

            case 'race':
                parts.race = {
                    template: 'systems/ars/templates/item/tabs/race-maintab-sheetv2.hbs',
                    scrollable: ['.scrollable'],
                };
                break;

            case 'proficiency':
                parts.proficiency = {
                    template: 'systems/ars/templates/item/tabs/proficiency-maintab-sheetv2.hbs',
                    scrollable: ['.scrollable'],
                };
                parts.conditionals = {
                    template: 'systems/ars/templates/item/tabs/proficiency-conditionaltab-sheetv2.hbs',
                    scrollable: ['.scrollable'],
                };
                delete parts.effects;
                break;

            case 'power':
                parts.power = {
                    template: 'systems/ars/templates/item/tabs/power-maintab-sheetv2.hbs',
                    scrollable: ['.scrollable'],
                };
                break;

            // case 'potion':
            //     parts.potionmaintab = {
            //         template: 'systems/ars/templates/item/tabs/potion-maintab-sheetv2.hbs',
            //         scrollable: ['.scrollable'],
            //     };
            //     break;

            case 'encounter':
                parts.encounter = {
                    template: 'systems/ars/templates/item/tabs/encounter-maintab-sheetv2.hbs',
                    scrollable: ['.scrollable'],
                };
                delete parts.attributes;
                delete parts.actions;
                delete parts.effects;
                break;

            // case 'currency':
            //     parts.currencymaintab = {
            //         template: 'systems/ars/templates/item/tabs/currency-maintab-sheetv2.hbs',
            //         scrollable: ['.scrollable'],
            //     };
            //     break;

            // case 'container':
            //     parts.container = {
            //         template: 'systems/ars/templates/item/tabs/container-maintab-sheetv2.hbs',
            //         scrollable: ['.scrollable'],
            //     };
            //     break;

            case 'class':
                parts.class = {
                    template: 'systems/ars/templates/item/tabs/class-maintab-sheetv2.hbs',
                    scrollable: ['.scrollable'],
                };
                parts.advancement = {
                    template: 'systems/ars/templates/item/tabs/class-advancementtab-sheetv2.hbs',
                    scrollable: ['.scrollable'],
                };
                break;

            case 'bundle':
                parts.bundle = {
                    template: 'systems/ars/templates/item/tabs/bundle-maintab-sheetv2.hbs',
                    scrollable: ['.scrollable'],
                };
                delete parts.attributes;
                delete parts.actions;
                delete parts.contents;
                delete parts.effects;
                break;

            case 'background':
                parts.background = {
                    template: 'systems/ars/templates/item/tabs/background-maintab-sheetv2.hbs',
                    scrollable: ['.scrollable'],
                };
                break;

            case 'armor':
                parts.armor = {
                    template: 'systems/ars/templates/item/tabs/armor-maintab-sheetv2.hbs',
                    scrollable: ['.scrollable'],
                };
                break;

            // case 'ability':
            //     parts.abilitymaintab = {
            //         template: 'systems/ars/templates/item/tabs/ability-maintab-sheetv2.hbs',
            //         scrollable: ['.scrollable'],
            //     };
            //     break;

            default:
                break;
        }

        return parts;
    }

    /**
     * Get the template path for the item sheet
     * @override
     */
    get template() {
        const path = 'systems/ars/templates/item';
        return `${path}/${this.document.type}-sheet.hbs`;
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
        const formData = new FormDataExtended(event.target).object;

        // Convert formData to an object structure
        const data = foundry.utils.expandObject(formData);

        // Check if rank.levels.max is being updated
        if (data.system?.rank?.levels?.max !== undefined) {
            const newValue = data.system.rank.levels.max;
            // Ensure arcane and divine match the new max value
            data.system.rank.levels.arcane = newValue;
            data.system.rank.levels.divine = newValue;
        }

        // check if type changed, if so refresh actionGroup to deal with scroll type changes
        if (data.system?.attributes?.type !== undefined) {
            // update the "derived" fields for actions
            await game.ars.ARSActionGroup.saveAll(this.document);
            // refresh parent sheet if opened since actions need to redraw
            if (this.document.parent?.sheet?.rendered) {
                this.document.parent.sheet.render();
            }
        }

        // Save the modified data
        return this.document.update(foundry.utils.flattenObject(data));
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
            enrichedDMOnly: await foundry.applications.ux.TextEditor.enrichHTML(this.document.system.dmonlytext, {
                async: true,
                secrets: this.document?.actor?.isOwner,
                relativeTo: this.document?.actor,
            }),
            enrichedBiography: await foundry.applications.ux.TextEditor.enrichHTML(this.document.system.description, {
                async: true,
                secrets: this.document?.actor?.isOwner,
                relativeTo: this.document?.actor,
            }),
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
            sheetData.item.wvaDetails = atmMods;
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
                const item = this.document.isOwned
                    ? await this.document.actor.getEmbeddedDocument('Item', itemId)
                    : await utilitiesManager.getItem(itemId);
                if (!item) {
                    ui.notifications.error(`Item ${itemId} cannot be found in inventory.`);
                    return;
                }
                item.sheet.render(true);
            });
        });

        // Item takeout
        rootElement.querySelectorAll('.item-takeout').forEach((btn) => {
            btn.addEventListener('click', async (event) => {
                const li = event.currentTarget.closest('.item');
                const itemUuid = li.dataset.uuid;
                const item = fromUuidSync(itemUuid);
                await item.removeFromContainer();
            });
        });

        // NPC controls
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

        // Management controls
        rootElement.querySelectorAll('.rank-controls').forEach((btn) => {
            btn.addEventListener('click', (event) => this.onManage_ClassRanks(event));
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

        rootElement.querySelectorAll('.bundle-subitem-count').forEach((input) => {
            input.addEventListener('change', (event) => this._subItemAdjustment(event));
        });

        rootElement.querySelectorAll('.encounter-npc-count').forEach((input) => {
            input.addEventListener('change', (event) => this._npcListAdjustment(event));
        });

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
        utilitiesManager.initCodeMirror(rootElement);
        utilitiesManager.initInfoTooltips(rootElement);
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
     * manage create/remove of class ranks
     * @param {Event} event
     */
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

                let newRank = undefined;
                if (rankBundle.length) {
                    const previousRank = rankBundle.length - 1;
                    newRank = foundry.utils.deepClone(rankBundle[previousRank]);
                    newRank.level = rankBundle[previousRank].level + 1;
                    newRank.xp = 0;
                    newRank.casterlevel['arcane'] =
                        rankBundle[previousRank].casterlevel['arcane'] > 0
                            ? rankBundle[previousRank].casterlevel['arcane'] + 1
                            : 0;
                    newRank.casterlevel['divine'] =
                        rankBundle[previousRank].casterlevel['divine'] > 0
                            ? rankBundle[previousRank].casterlevel['divine'] + 1
                            : 0;
                    newRank.casterlevel['psionic'] =
                        rankBundle[previousRank].casterlevel['psionic'] > 0
                            ? rankBundle[previousRank].casterlevel['psionic'] + 1
                            : 0;
                    newRank.title = '';
                } else {
                    newRank = foundry.utils.deepClone(game.ars.templates['rank']);
                    if (newRank.templates instanceof Array) {
                        newRank.templates.forEach((t) => {
                            newRank = foundry.utils.mergeObject(newRank, game.ars.templates.templates[t]);
                        });
                    }

                    if (!newRank.id) {
                        newRank.id = foundry.utils.randomID(16);
                    }
                    delete newRank.templates;
                }

                rankBundle.push(newRank);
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

    /**
     * Confirm a click to delete item
     * @param {Event} event
     */
    _confirmItemDelete(event) {
        let d = new Dialog({
            title: game.i18n.localize('ARS.confirm'),
            content: game.i18n.localize('ARS.areyousure'),
            buttons: {
                yes: {
                    icon: '<i class="fas fa-check"></i>',
                    label: game.i18n.localize('ARS.yes'),
                    callback: () => this._onItemDelete(event),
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
     * @param {Event} event
     */
    _onItemDelete(event) {
        const li = event.currentTarget.closest('.item');
        const index = li.dataset.index;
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
}
