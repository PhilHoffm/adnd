import { ARS } from '../config.js';
import * as ARSPartyInventory from '../desktop/party-tracker.mjs';
// import * as ARSRequests from '../desktop/party-tracker-requests.mjs';
import * as utilitiesManager from '../utilities.js';
import * as dialogManager from '../dialog.js';
import { ARSDice } from '../dice/dice.js';
import { onManageActiveEffect, prepareActiveEffectCategories } from '../effect/effects.js';
import { isControlActive, isAltActive, isShiftActive } from '../utilities.js';
import * as debug from '../debug.js';
import { ViewState } from '../viewstate.js';
import { CombatManager } from '../combat/combat.js';
import { ARSPsionics } from '../psionics/psionics.js';
import { ARSItem } from '../item/item.js';
import {
    manageActionGroups,
    manageActions,
    toggleActionView,
    onDragActionStart,
    onDropAction,
    ARSActionGroup,
} from '../action/action.js';
import { ARSItemBrowser } from '../apps/item-browser.js';
import { prepareContext } from './sheet/sheet-context.mjs';
import { InventoryHelpers } from './sheet/sheet-inventory.mjs';
import { SpellHelpers } from './sheet/sheet-spells.mjs';
import { PsionicsHelpers } from './sheet/sheet-psionics.mjs';
import { SheetUtils } from './sheet/sheet-utils.mjs';
import * as SheetEvents from './sheet/sheet-events.mjs';

const { HandlebarsApplicationMixin, DocumentSheetV2 } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

export class ARSActorSheetV2 extends HandlebarsApplicationMixin(foundry.applications.sheets.ActorSheetV2) {
    static DEFAULT_OPTIONS = {
        ...super.DEFAULT_OPTIONS,
        classes: ['ars', 'sheet', 'actor', 'actor-sheet'],
        window: {
            icon: 'fas fa-user',
            title: 'ARS.actor.sheet.title',
            width: 550,
            height: 900,
            resizable: true,
            minimizable: true,
        },
    };

    static PARTS = {};

    async _onFirstRender(context, options) {
        console.log('ARSActorSheetV2 _onFirstRender', { context, options });
        await super._onFirstRender(context, options);

        const html = $(this.element);
        this.initializeCollapseables(html);
    }

    async _prepareContext(options) {
        // Provide a hook for super._prepareContext since we can't call it from the helper
        this._superPrepareContext = super._prepareContext.bind(this);
        return prepareContext(this, options);
    }

    /** @override */
    async _onRender(context, options) {
        await super._onRender(context, options);
        const html = $(this.element);
        this.html = html;
        // Store native DOM element for modern API usage
        const rootElement = this.element;

        SheetUtils.disableOverriddenFields(html, this.actor);
        InventoryHelpers.attachDragHandlers(this, html);
        SheetEvents.registerSheetEvents(this, html);

        // #region controls

        let actor = this.actor,
            // Get elements with both jQuery (for existing handlers) and native DOM (for new handlers)
            btnRandomSpellListPopulation = rootElement.querySelectorAll('.memslot-random-populate-control'),
            btnInit = rootElement.querySelectorAll('.roll-initiative'),
            btnApplyExp = rootElement.querySelectorAll('button.apply-experience'),
            revealHidden = rootElement.querySelectorAll('.reveal-hidden'),
            btnItemEdit = rootElement.querySelectorAll('.item-edit'),
            btnProfMissing = rootElement.querySelectorAll('.click-prof-missing'),
            btnProvisionsEdit = rootElement.querySelectorAll('.item-provisions-edit'),
            btnProvisionsDelete = rootElement.querySelectorAll('.item-provisions-delete'),
            btnProvisionsSelect = rootElement.querySelectorAll('.item-provisions-select'),
            btnItemPreview = rootElement.querySelectorAll('.item-preview'),
            btnItemView = rootElement.querySelectorAll('.item-view'),
            btnItemDelete = rootElement.querySelectorAll('.item-delete'),
            btnAbilityCheck = rootElement.querySelectorAll('.ability-check'),
            btnAbilitySkillCheck = rootElement.querySelectorAll('.ability-skill-check'),
            btnSaveCheck = rootElement.querySelectorAll('.save-check'),
            btnSpellCardRoll = rootElement.querySelectorAll('.spellCard-roll'),
            btnChatCardRoll = rootElement.querySelectorAll('.chatCard-roll'),
            btnActionCardRoll = rootElement.querySelectorAll('.actionCard-roll-V2'),
            btnEffectControl = rootElement.querySelectorAll('.effect-control'),
            btnMemorizationControls = rootElement.querySelectorAll('.memorization-controls'),
            btnMemspellSelect = rootElement.querySelectorAll('.memspell-select'),
            btnActionControlsV2 = rootElement.querySelectorAll('.action-controlsV2'),
            btnActionGroupControlsV2 = rootElement.querySelectorAll('.action-group-controlsV2'),
            btnActionToggleView = rootElement.querySelectorAll('.action-toggle-view'),
            btnClassControl = rootElement.querySelectorAll('.class-control'),
            btnWeaponMetalControls = rootElement.querySelectorAll('.weapon-metal-controls'),
            btnItemImage = rootElement.querySelectorAll('.item-image'),
            btnCloneCovertActor = rootElement.querySelectorAll('.clone-covert-actor'),
            btnGeneralPropertiesControls = rootElement.querySelectorAll('.general-properties-controls'),
            searchControls = rootElement.querySelectorAll('.pnl_search_controls'),
            selFilter = rootElement.querySelectorAll('.sel_inventory_filter'),
            txtSearch = rootElement.querySelectorAll('.txt_inventory_search'),
            btnToggleSearchControls = rootElement.querySelectorAll('.btn_toggle_search'),
            btnSort = rootElement.querySelectorAll('.btn_sort'),
            btnCollapsible = rootElement.querySelectorAll('.ars_clps'),
            btnSyncOwnedSpells = rootElement.querySelectorAll('.sync-owned-spells'),
            btnSyncOwnedPowers = rootElement.querySelectorAll('.sync-owned-powers'),
            btnToggleItemMagic = rootElement.querySelectorAll('.item-show-magic'),
            btnToggleItemIdentified = rootElement.querySelectorAll('.item-show-identified'),
            btnItemQuantity = rootElement.querySelectorAll('.item-quantity-control'),
            btnCharacterBrowserDirector = rootElement.querySelectorAll('.character-browser-director'),
            btnCreateItem = rootElement.querySelectorAll('.item-create'),
            btnLearnMagic = rootElement.querySelectorAll('.btn-learn-magic'),
            itemBulkSelect = rootElement.querySelectorAll('.item-image'),
            btnSelectAll = rootElement.querySelectorAll('.btn_select_all'),
            btnToggleExpand = rootElement.querySelectorAll('.btn_expand_all'),
            btnCreateSpellLists = rootElement.querySelectorAll('.create-spell-lists'),
            btnCreateActionLists = rootElement.querySelectorAll('.create-action-lists'),
            btnMemorizedSpellbook = rootElement.querySelectorAll('.memorized-spellbook'),
            btnGenerateRandomName = rootElement.querySelectorAll('.generate-random-name');

        btnRandomSpellListPopulation.forEach((btn) => {
            btn.addEventListener('click', (event) => SpellHelpers.randomSpellListPopulation(event, this.actor));
        });

        // Everything below here is only needed if the sheet is editable
        if (!this.options.editable && !this.actor.isLootable) return;

        // Modify owned items context menu
        rootElement.querySelectorAll('.item-context-controls').forEach((control) => {
            control.addEventListener('click', (event) => {
                const li = event.currentTarget.closest('.item');
                const item = this.actor.items.get(li.dataset.itemId);
                InventoryHelpers.openItemModifyContextMenu(this, event, item);
            });
        });

        // Item location controls
        rootElement.querySelectorAll('.item-location-controls').forEach((control) => {
            control.addEventListener('click', (event) => {
                const li = event.currentTarget.closest('.item');
                const item = this.actor.items.get(li.dataset.itemId);
                InventoryHelpers.openItemLocationContextMenu(this, event, item);
            });
        });

        // Character item save control
        rootElement.querySelectorAll('.character-item-save-control').forEach((control) => {
            control.addEventListener('click', async () => {
                this.actor.makeAllItemsSavingsThrow();
            });
        });

        // collapsible containers
        btnCollapsible.forEach((header) => {
            header.addEventListener('click', function () {
                let container = header.nextElementSibling;
                let open = container.style.display === 'block';
                let control = header.getAttribute('data-vs-control'); // pull the correct property from the attribute on the node, should be object (parse with json.parse) to support multiple types of state!

                // collapsed toggle
                if (open) header.classList.add('ars_clps_on');
                else header.classList.remove('ars_clps_on');

                // update viewState data
                ViewState.updateViewState(actor, 'collapsed', control, open);

                // dont bubble
                return false;
            });
        });

        // #region bulk selection

        this.bulkItemSelection = [];
        itemBulkSelect.forEach((element) => {
            element.addEventListener('click', (event) => {
                if (isControlActive()) {
                    // dont bubble to collapse
                    event.stopImmediatePropagation();

                    const itemRow = element.parentElement;

                    if (itemRow.classList.contains('lock-selection')) {
                        ui.notifications.warn(
                            'You cannot select individual items within a selected container. Deselect the container first.'
                        );
                        return;
                    }

                    const itemId = itemRow.getAttribute('data-item-id') || itemRow.getAttribute('data-id');
                    if (!itemId) {
                        ui.notifications.error('Could not determine item ID for selection');
                        return;
                    }

                    const highlight = `item-row-selection-highlight`;
                    const isContainer = itemRow.hasAttribute('data-type') && itemRow.getAttribute('data-type') === 'container';
                    const containerElement = itemRow.nextElementSibling?.hasAttribute('data-container-id')
                        ? itemRow.nextElementSibling
                        : null;
                    const allChildrenInContainer = containerElement
                        ? Array.from(containerElement.querySelectorAll('.item-entry'))
                        : [];
                    const toggleOn = !itemRow.classList.contains(highlight);

                    // container - selecting a container make sure you unselect all direct children and prevent them from being selected!
                    if (isContainer && toggleOn) {
                        if (allChildrenInContainer.length) {
                            allChildrenInContainer.forEach((child) => {
                                child.classList.add('lock-selection');
                                child.classList.remove(highlight);
                                const childItemId = child.getAttribute('data-item-id') || child.getAttribute('data-id');
                                if (childItemId) {
                                    this.bulkItemSelection = this.bulkItemSelection.filter((id) => id !== childItemId);
                                }
                            });
                        }
                    }
                    // container - if unselecting a container, you can now unlock all direct children of the container for selection
                    else if (isContainer && !toggleOn) {
                        if (allChildrenInContainer.length) {
                            allChildrenInContainer.forEach((child) => {
                                child.classList.remove('lock-selection');
                            });
                        }
                    }

                    // finally, push/pop out the id to/from the bulk selection array []
                    if (this.bulkItemSelection.includes(itemId)) {
                        this.bulkItemSelection = this.bulkItemSelection.filter((id) => id !== itemId);
                        itemRow.classList.remove(highlight);
                    } else {
                        this.bulkItemSelection.push(itemId);
                        itemRow.classList.add(highlight);
                    }
                }
            });
        });

        // toggle select all
        btnSelectAll.forEach((button) => {
            button.addEventListener('click', (event) => {
                const items = Array.from(html[0].querySelectorAll('.item-list.inventory .item.item-entry'));
                const unselect = items[0]?.classList.contains('item-row-selection-highlight');
                this.bulkItemSelection = [];
                if (unselect) items.forEach((item) => item.classList.remove('item-row-selection-highlight'));
                else {
                    items.forEach((item) => {
                        item.classList.add('item-row-selection-highlight');
                        const itemId = item.getAttribute('data-item-id') || item.getAttribute('data-id');
                        this.bulkItemSelection.push(itemId);
                    });
                }
                event.stopPropagation();
            });
        });

        // toggle all containers
        btnToggleExpand.forEach((button) => {
            button.addEventListener('click', (event) => {
                const containers = Array.from(html[0].querySelectorAll('.item-list.inventory .container-collapse'));
                const open = containers[0]?.style.display === 'none';
                containers.forEach((container) => {
                    container.style.display = open ? 'block' : 'none';
                });
                event.stopPropagation();
            });
        });

        // #endregion

        // owner specific listeners
        if (this.actor.isOwner) {
            const longrestButtons = Array.from(rootElement.querySelectorAll('.actor-longrest'));
            longrestButtons.forEach((btn) => {
                btn.addEventListener('click', async (event) => {
                    if (await dialogManager.confirm('Perform long rest?', 'Rest')) {
                        this.actor.longRest(await dialogManager.confirm('Consume provisions for this rest?', 'Consume Daily'));
                    }
                });
            });

            btnInit.forEach((btn) => {
                btn.addEventListener('click', (event) => SheetEvents.initiativeRoll(this, event));
            });

            // html.find(".item .item-name").click((event) => this._onItemSummary(event));
            btnApplyExp.forEach((btn) => {
                btn.addEventListener('click', (event) => SheetEvents.applyExperience(this, event));
            });

            // mouseover/out
            revealHidden.forEach((element) => {
                element.addEventListener('mouseover', (event) => SheetEvents.onToggleHidden(this, event));
                element.addEventListener('mouseout', (event) => SheetEvents.onToggleHidden(this, event));
            });

            // Add Inventory Item
            btnCreateItem.forEach((button) => {
                button.addEventListener('click', (event) => SheetEvents.onItemCreate(this, event));
            });

            // click add for missing weapon prof in action tab
            btnProfMissing.click((event) => SheetEvents.onMissingProficiency(this, event));

            // Update Inventory Item
            btnItemEdit.forEach((btn) => {
                btn.addEventListener('click', (ev) => {
                    const li = ev.currentTarget.closest('.item');
                    const item = this.actor.getEmbeddedDocument('Item', li.dataset.id);
                    if (!item) {
                        ui.notifications.error(`Item cannot be found in inventory.`);
                        return;
                    }
                    item.sheet.render(true);
                });
            });

            // provision edit
            btnProvisionsEdit.click((event) => {
                const element = event.currentTarget;
                const li = element.closest('li');
                const item = this.actor.getEmbeddedDocument('Item', li.dataset.id);
                if (!item) {
                    ui.notifications.error(`Item cannot be found in inventory.`);
                    return;
                }
                item.sheet.render(true);
            });

            // provision delete
            btnProvisionsDelete.click(async (event) => {
                const element = event.currentTarget;
                const li = element.closest('li');
                const type = li.dataset.type;

                if (type) {
                    if (await dialogManager.confirm(`Remove daily ${type} item`, 'Confirm')) {
                        await this.actor.update({
                            [`system.details.provisions.${type}`]: null,
                        });
                        console.log('');
                    }
                }
            });

            // provision selection
            btnProvisionsSelect.click(async (event) => {
                const element = event.currentTarget;
                const type = element.dataset.type;

                if (type) {
                    const itemId = await dialogManager.getInventoryItem(this.actor, `Select ${type}`, `${type} Item`, {
                        inventory: this.actor.provisions,
                    });
                    const item = this.actor.getEmbeddedDocument('Item', itemId);
                    if (item) {
                        this.actor.update({
                            [`system.details.provisions.${type}`]: item.id,
                        });
                    } else {
                        ui.notifications.error(`'${type}' was not selected`);
                    }
                }
            });

            // preview an item
            btnItemPreview.click((event) => {
                const element = event.currentTarget;
                const li = element.closest('li');
                const item = this.actor.getEmbeddedDocument('Item', li.dataset.id);
                const editable = isControlActive();

                console.log('actor-sheet.js item-view', { element, editable });

                if (!item) {
                    ui.notifications.error(`Item cannot be found in inventory.`);
                    return;
                }
                item.sheet.render(true, {
                    editable: editable,
                });
            });

            // item-view, used for pack items in memorization-slots
            btnItemView.click(async (ev) => {
                const li = $(ev.currentTarget).parents('.item');
                const item = await utilitiesManager.getItem(li.data('id'));
                if (!item) {
                    ui.notifications.error(`Item cannot be found in world inventory.`);
                    return;
                }
                item.sheet.render(true);
            });

            // delete item button
            btnItemDelete.click((event) => SheetEvents.onItemDelete(this, event));

            // Rollable abilities.
            btnAbilityCheck.click((event) => {
                event.preventDefault();
                const element = event.currentTarget;
                const abilityType = event.target.getAttribute('data-ability-type')?.toLowerCase() || 'str';
                const rollAbilityCheckOnAttack = new ARSDice(this.actor, undefined, {
                    event: event,
                }).makeAbilityCheckRoll(abilityType, 'd20', false, true);
            });

            // rollable ability based skill checks
            btnAbilitySkillCheck.click((event) => {
                // todo: open doors has two seperate rolls
                const element = event.currentTarget;
                const field = element.getAttribute('data-field');
                const systemVariant = parseInt(game.ars.config.settings.systemVariant);
                let targetValue = element.getAttribute('data-value');
                let rollFormula = 'd100';
                let rollType = 'descending';
                let name = '';
                let icon = '';
                switch (field) {
                    case 'bendbars':
                        name = 'Bend Bars';
                        icon = `icons/environment/settlement/city-gate.webp`;
                        break;
                    case 'open':
                        name = 'Open Doors';
                        icon = `icons/environment/wilderness/tomb-entrance.webp`;
                        const strengthValue = this.actor.computedStrengthValue;
                        const strengthData = ARS.strengthTable[systemVariant][strengthValue];
                        const openDoorData = strengthData[4];

                        // osric and variant 1
                        if (systemVariant !== 2) {
                            rollFormula = openDoorData[0];
                            targetValue = openDoorData[1];
                        }
                        // variant 2
                        else {
                            rollFormula = 'd20';
                            targetValue = openDoorData[0];
                        }

                        break;
                    case 'survival':
                        name = 'Resurrection Survival';
                        icon = `icons/magic/holy/angel-winged-humanoid-blue.webp`;
                        break;
                    case 'shock':
                        name = 'System Shock';
                        icon = `icons/skills/wounds/injury-pain-body-orange.webp`;
                        break;
                    case 'chance':
                        name = 'Learn Spell';
                        icon = `icons/skills/trades/academics-book-study-purple.webp`;
                        break;
                }

                if (isNaN(targetValue)) return;

                // Prepare the temp skill item
                const itemData = {
                    name: name,
                    type: 'skill',
                    img: icon,
                    system: {
                        features: {
                            type: rollType,
                            target: targetValue,
                            ability: 'none',
                            formula: rollFormula,
                        },
                    },
                };

                const tempItem = new ARSItem(itemData, { temporary: true });

                new ARSDice(this.actor, tempItem, {
                    event: event,
                }).makeSkillRoll();
            });

            // learn magic automation
            btnLearnMagic.forEach((button) => {
                button.addEventListener('click', async function (event) {
                    event.stopImmediatePropagation();

                    const element = event.currentTarget;
                    const li = element.closest('li');
                    const itemId = li.dataset.id;
                    const rollFormula = 'd100';
                    const rollType = 'descending';
                    const targetValue = actor.system.abilities.int.chance;
                    const item = await actor.getEmbeddedDocument('Item', itemId);
                    const spellName = item.name;
                    const name = `Learn Magic ( ${spellName} )`;

                    // Prepare the temp skill item
                    const itemData = {
                        name: name,
                        type: 'skill',
                        img: 'icons/skills/trades/academics-book-study-purple.webp',
                        system: {
                            features: {
                                type: rollType,
                                target: targetValue,
                                ability: 'none',
                                formula: rollFormula,
                            },
                        },
                    };

                    const tempItem = new ARSItem(itemData, { temporary: true });
                    const skillCheck = await new ARSDice(actor, tempItem, {
                        event: event,
                    }).makeSkillRoll();

                    if (skillCheck.success) {
                        item.update({
                            'system.learned': true,
                        });
                    }
                });
            });

            btnSaveCheck.click((event) => {
                event.preventDefault();
                const element = event.currentTarget;
                const saveType = event.target.getAttribute('data-save-type') || 'spell';
                const rollSaveCheck = new ARSDice(this.actor, undefined, {
                    event: event,
                }).makeSaveRoll(false, saveType, true);
            });
            // html.find('.skill-check').click(this._rollSkillCheck.bind(this));

            // Roll handlers, click handlers, etc. would go here.
            btnSpellCardRoll.click((event) => SheetEvents.itemChatRoll(this, event));
            btnChatCardRoll.click((event) => SheetEvents.itemChatRoll(this, event));
            btnActionCardRoll.click((event) => SheetEvents.actionChatRoll(this, event));

            // Active Effect management
            btnEffectControl.click((ev) => onManageActiveEffect(ev, this.document));

            // memorization controls
            btnMemorizationControls.click((event) => SheetEvents.memorizationControl(this, event));
            btnMemspellSelect.forEach((select) => {
                select.addEventListener('change', (event) => SheetEvents.onSelectedSpell(this, event));
            });
            // this is no longer used in favor of combo box selection
            // html.find('.memorization-slot-empty').on("drop", this._onDropSpell.bind(this));

            // management links for action data
            // btnActionControls.click(this._onManage_action.bind(this));
            btnActionControlsV2.click((event) => manageActions(event, this.actor));
            btnActionGroupControlsV2.click((event) => manageActionGroups(event, this.actor));
            btnActionToggleView.click(toggleActionView.bind(this));

            // management of class options
            btnClassControl.click((event) => SheetEvents.classControl(this, event));
            btnWeaponMetalControls.click((event) => SheetEvents.manageWeaponMetals(this, event));
            // btnItemLocationControls.click(this._itemLocationControls.bind(this));
            btnItemImage.click((event) => SheetEvents.onItemImageClicked(this, event, html));
            btnCloneCovertActor.click(async (event) => {
                const newType = this.actor.type === 'character' ? 'npc' : 'character';
                if (
                    await dialogManager.confirm(
                        `Are you sure you want to create a ${newType} clone of ${this.actor.name}?`,
                        'Clone Conversion'
                    )
                ) {
                    const actorData = this.actor.toObject();
                    actorData.type = newType;
                    actorData.name = this.actor.name + ` (${newType})`;
                    actorData.folder = undefined;
                    const newActor = Actor.create(
                        { ...actorData },
                        {
                            renderSheet: true,
                        }
                    );
                }
            });
            btnGeneralPropertiesControls.click((event) => SheetEvents.manageProperties(this, event));

            btnCreateSpellLists.forEach((button) => {
                button.addEventListener('click', (event) => SpellHelpers.createNPCSpellList(this, event));
            });
            btnCreateActionLists.forEach((button) => {
                button.addEventListener('click', (event) => SpellHelpers.createNPCActionList(this, event));
            });

            btnMemorizedSpellbook.forEach((button) => {
                button.addEventListener('click', (event) => SpellHelpers.buildSpellbookFromActor(this, event));
            });

            btnGenerateRandomName.forEach((button) => {
                button.addEventListener('click', (event) => {
                    const element = event.currentTarget;
                    const tokenId = element.getAttribute('data-token-uuid');
                    utilitiesManager.generateRandomName(this.actor, tokenId);
                });
            });

            // #region search, filter and sort

            // toggle panel
            btnToggleSearchControls.forEach((btn) => {
                btn.addEventListener('click', function () {
                    searchControls.forEach((control) => {
                        control.classList.toggle('open');
                    });
                });
            });

            // btnToggleItemMagic = html.find('.item-show-magic'),
            btnToggleItemMagic.forEach((button) => {
                button.addEventListener('click', (event) => SheetEvents.toggleItemMagic(this, event));
            });
            // btnToggleItemIdentified = html.find('.item-show-identified'),
            btnToggleItemIdentified.forEach((button) => {
                button.addEventListener('click', (event) => SheetEvents.toggleItemIdentification(this, event));
            });
            // btnItemQuantity = html.find('.item-quantity-control'),
            btnItemQuantity.forEach((button) => {
                button.addEventListener('click', (event) => SheetEvents.setItemQuantity(this, event));
            });

            // filter
            selFilter.forEach((select) => {
                select.addEventListener('change', function () {
                    const filter = this.value;
                    utilitiesManager.filterHelper(rootElement, filter);
                    // Simulate keyup by calling the search function directly
                    const searchEvent = new Event('keyup');
                    txtSearch.forEach((input) => input.dispatchEvent(searchEvent));
                });
            });

            // search
            txtSearch.forEach((input) => {
                input.addEventListener('keyup', function () {
                    const searchQuery = this.value;
                    // Assuming there's only one selFilter, get its value
                    const filter = selFilter.length > 0 ? selFilter[0].value : '';
                    utilitiesManager.searchHelper(html, searchQuery, filter);
                });
            });

            // sort
            btnSort.forEach((btn) => {
                btn.addEventListener('click', function (event) {
                    utilitiesManager.sortActorItems(actor);
                    event.stopPropagation();
                });
            });

            // #endregion

            // open item browser with filter set to specific item type
            btnCharacterBrowserDirector.forEach((button) => {
                button.addEventListener('click', (event) => SheetEvents.characterBrowserDirector(this, event));
            });

            /**
             * This is a context menu for weapons and mem-slots to roll initiative with them
             *
             */
            // new ContextMenu(html, '.weapon-combat', this.combatItemContext);
            new foundry.applications.ux.ContextMenu.implementation(rootElement, '.weapon-combat', this.combatItemContext, {
                jQuery: false,
            });

            new foundry.applications.ux.ContextMenu.implementation(rootElement, '.memorization-slot', this.combatItemContext, {
                jQuery: false,
            });

            // new ContextMenu(html, '.memorization-slot', this.combatItemContext);
        } // end was owner

        btnSyncOwnedSpells.forEach((button) => {
            button.addEventListener('click', (event) => SpellHelpers.onSyncSpells(event, this.actor));
        });
        btnSyncOwnedPowers.forEach((button) => {
            button.addEventListener('click', (event) => SpellHelpers.onSyncPowers(event, this.actor));
        });

        // init info helper
        utilitiesManager.initInfoTooltips(rootElement);
    }

    /**
     * Initialize all collapsible containers in the sheet
     * @param {HTMLElement|JQuery} element - The sheet's root element
     */
    initializeCollapseables(element) {
        // Convert from jQuery to DOM element if needed
        const rootElement = element instanceof jQuery ? element[0] : element;

        // initialize containers
        const listContainers = rootElement.querySelectorAll('.container-collapse');

        listContainers.forEach((item) => {
            const containerId = item.dataset.containerId;
            const containerKey = containerId;
            this.toggleInventoryCollapseable(rootElement, containerKey, true);
        });
    }

    /**
     * Toggle inventory container collapse state and store in localStorage
     * @param {HTMLElement} rootElement - The root element containing the inventory
     * @param {string} containerId - The container identifier
     * @param {boolean} [skipPersistence=false] - Whether to skip updating localStorage
     * @returns {void}
     */
    toggleInventoryCollapseable(rootElement, containerId, skipPersistence = false) {
        const id = this.actor.id;
        const saveKey = `${id}-${containerId}`;

        // Use modern querySelector instead of jQuery find
        const expandElement = rootElement.querySelector(`#inventory-container-expand-${containerId}`);
        const iconElement = rootElement.querySelector(`#inventory-container-icon-${containerId}`);

        // container with nothing in it
        if (!iconElement) return;

        const localStorageData = localStorage.getItem(saveKey);
        // Use nullish coalescing for cleaner default handling
        const isCollapsed = localStorageData === 'true' || localStorageData === null;

        // Update localStorage unless instructed to skip
        if (!skipPersistence) {
            localStorage.setItem(saveKey, !isCollapsed);
        }

        const currentCollapsed = skipPersistence ? isCollapsed : !isCollapsed;

        if (currentCollapsed) {
            // Use toggle for cleaner class manipulation
            iconElement.classList.remove('fa-caret-down');
            iconElement.classList.add('fa-caret-right');
            expandElement.style.display = 'none';
        } else {
            iconElement.classList.remove('fa-caret-right');
            iconElement.classList.add('fa-caret-down');
            expandElement.style.display = 'block';
        }
    }
}
