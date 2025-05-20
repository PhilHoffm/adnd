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

const { HandlebarsApplicationMixin, DocumentSheetV2 } = foundry.applications.api;

export class ARSActorSheetV2 extends HandlebarsApplicationMixin(DocumentSheetV2) {
    static DEFAULT_OPTIONS = {
        classes: ['ars', 'sheet', 'actor', 'actor-sheet'],
        window: {
            icon: 'fas fa-user',
            title: 'ARS.actor.sheet.title',
            width: 550,
            height: 900,
            resizable: true,
            minimizable: true,
        },
        // sheetConfig: false,
        // tabs: [
        //     {
        //         navSelector: '.sheet-tabs',
        //         contentSelector: '.sheet-body',
        //         initial: 'main',
        //     },
        // ],
        // dragDrop: [
        //     {
        //         dragSelector: '.action-move-control',
        //         dropSelector: '.action-move-control',
        //     },
        //     {
        //         dragSelector: '.actionGroup-move-control',
        //         dropSelector: '.actionGroup-move-control',
        //     },
        //     {
        //         // dropSelector: '.inventory',
        //     },
        // ],
    };

    static PARTS = {
        // body: { template: 'systems/ars/templates/actor/character-sheet.hbs' },
    };

    /**
     * @override
     * SheetV2 context preparation for Handlebars template
     */
    async _prepareContext(options) {
        const variant = game.ars.config.settings.systemVariant;
        ViewState.initViewState(this.actor);

        const superData = await super._prepareContext(options);

        // Data bundle object contains all the necessary data for the actor sheet
        const context = {
            ...superData,
            isDM: game.user.isDM,
            isGM: game.user.isGM,
            variant,
            isNPC: this.actor.type === 'npc',
            isPC: this.actor.type === 'character',
            cssClass: this.actor.owner ? 'editable' : 'locked',
            owner: this.actor.isOwner,
            editable: this.isEditable,
            config: CONFIG.ARS,
            const: CONST,
            game: game,
            enrichedBiography: await foundry.applications.ux.TextEditor.implementation.enrichHTML(
                this.object.system.details.biography.value,
                { async: true }
            ),
            actor: this.object,
            token: this.token,
            effects: prepareActiveEffectCategories(this.actor.allApplicableEffects()),
            items: this.actor.items,
            system: this.actor.system,
            hasActions:
                this.actor.system?.actions?.length > 0 ||
                this.actor.actionInventory?.some((item) => item.system?.actions?.length > 0),
            attackMatrixIds: ARS.matrixIds[variant],
        };

        if (this.actor.isOwner) {
            this._prepareAbilityAndSaveLabels(context);
            this._prepareWeaponProficiencyIndicator(context);
            this._hitTable(context);
        }

        return context;
    }

    /** @override */
    async _onRender(context, options) {
        await super._onRender(context, options);
        const html = $(this.element);
        this.html = html;
        this.initializeCollapseables(html);

        // #region controls

        let actor = this.actor,
            dragLinks = html.find('#drag-link'),
            btnRandomSpellListPopulation = html.find('.memslot-random-populate-control'),
            invItems = html.find('li.item'),
            invLootCoins = html.find('li.coin-loot'),
            btnLongrest = html.find('.actor-longrest'),
            btnInit = html.find('.roll-initiative'),
            btnApplyExp = html.find('button.apply-experience'),
            revealHidden = html.find('.reveal-hidden'),
            btnItemEdit = html.find('.item-edit'),
            btnProfMissing = html.find('.click-prof-missing'),
            btnProvisionsEdit = html.find('.item-provisions-edit'),
            btnProvisionsDelete = html.find('.item-provisions-delete'),
            btnProvisionsSelect = html.find('.item-provisions-select'),
            btnItemPreview = html.find('.item-preview'),
            btnItemView = html.find('.item-view'),
            btnItemDelete = html.find('.item-delete'),
            btnAbilityCheck = html.find('.ability-check'),
            btnAbilitySkillCheck = html.find('.ability-skill-check'),
            btnSaveCheck = html.find('.save-check'),
            btnSpellCardRoll = html.find('.spellCard-roll'),
            btnChatCardRoll = html.find('.chatCard-roll'),
            btnActionCardRoll = html.find('.actionCard-roll-V2'),
            btnEffectControl = html.find('.effect-control'),
            btnMemorizationControls = html.find('.memorization-controls'),
            btnMemspellSelect = html.find('.memspell-select'),
            btnActionControlsV2 = html.find('.action-controlsV2'),
            btnActionGroupControlsV2 = html.find('.action-group-controlsV2'),
            btnActionToggleView = html.find('.action-toggle-view'),
            btnClassControl = html.find('.class-control'),
            btnWeaponMetalControls = html.find('.weapon-metal-controls'),
            btnItemImage = html.find('.item-image'),
            btnCloneCovertActor = html.find('.clone-covert-actor'),
            btnGeneralPropertiesControls = html.find('.general-properties-controls'),
            searchControls = html.find('.pnl_search_controls'),
            selFilter = html.find('.sel_inventory_filter'),
            txtSearch = html.find('.txt_inventory_search'),
            btnToggleSearchControls = html.find('.btn_toggle_search'),
            btnSort = html.find('.btn_sort'),
            btnCollapsible = html.find('.ars_clps'),
            btnSyncOwnedSpells = html.find('.sync-owned-spells'),
            btnSyncOwnedPowers = html.find('.sync-owned-powers'),
            btnToggleItemMagic = html.find('.item-show-magic'),
            btnToggleItemIdentified = html.find('.item-show-identified'),
            btnItemQuantity = html.find('.item-quantity-control'),
            btnCharacterBrowserDirector = html.find('.character-browser-director'),
            btnCreateItem = html.find('.item-create'),
            btnLearnMagic = html.find('.btn-learn-magic'),
            itemBulkSelect = html.find('.item-image'),
            btnSelectAll = html.find('.btn_select_all'),
            btnToggleExpand = html.find('.btn_expand_all'),
            psiInputs = html.find('.psi-inputs, .psp-points-value'),
            btnResetClosedMind = html.find('.reset-closed-mind');

        // #psionic
        psiInputs.on('blur keypress', async (event) => {
            const element = event.currentTarget;
            const value = parseFloat(element.value);
            const path = element.name;
            const propDisplayName = $(element).attr('data-prop-display');
            const originalValue = foundry.utils.getProperty(actor, path);

            // Check if the event is keypress and if the key pressed is not Enter, return early
            if (event.type === 'keypress' && event.key !== 'Enter') return;

            if (originalValue === value) return;

            const finalMessage = `${propDisplayName} changed from ${originalValue} to ${value}`;
            utilitiesManager.chatMessage(ChatMessage.getSpeaker({ actor: actor }), 'Psionic Adjustment', finalMessage);

            // #psionics 1e - re-callibrate / record base psp for all psionic combatants
            ARSPsionics.initPsionicCombatTracking(actor);
        });

        if (!game.user.isGM) psiInputs.attr('readonly', true);

        // reset the mind!
        btnResetClosedMind.click((event) => {
            ui.notifications.info('Closed Mind State is now reset');
            this.actor.update({ 'system.psionics.closedMind': 3 });
        });

        // #endregion

        super.activateListeners(html);

        // allow drag/drop of token from npc-sheet to link
        let _dragLinkHandler = (event) => {
            console.log('actor-sheet.js _dragLinkHandler', { event }, this);
            event.dataTransfer.setData(
                'text/plain',
                JSON.stringify({
                    type: 'Actor',
                    pack: this.actor.pack,
                    id: this.actor.id,
                    // data: this.actor.toObject(),
                    uuid: this.actor.uuid,
                })
            );
            // const preview = DragDrop.createDragImage(this.actor.img, 10, 10);
            // event.dataTransfer.setDragImage(preview, 10, 10);
        };

        if (dragLinks.length) {
            dragLinks[0].setAttribute('draggable', true);
            dragLinks[0].addEventListener('dragstart', _dragLinkHandler, false);
        }

        // Everything below here is only needed if the sheet is editable
        if (!this.options.editable && !this.actor.isLootable) return;

        //modify owned items context menu
        html.find('.item-context-controls').click((event) => {
            const li = $(event.currentTarget).closest('.item');
            const item = this.actor.items.get(li.data('itemId'));
            this._openItemModifyContextMenu(event, item);
        });

        html.find('.item-location-controls').click((event) => {
            const li = $(event.currentTarget).closest('.item');
            const item = this.actor.items.get(li.data('itemId'));
            this._openItemLocationContextMenu(event, item);
        });

        // character-item-save-control
        html.find('.character-item-save-control').click(async () => {
            this.actor.makeAllItemsSavingsThrow();
        });

        // Item Dragging
        let _dragHandler = (ev) => this._onDragItemStart(ev);
        invItems.each(function () {
            // console.log("actor-sheet.js _dragHandler", [li])
            this.setAttribute('draggable', true);
            this.addEventListener('dragstart', _dragHandler, false);
        });
        invLootCoins.each(function () {
            // console.log("actor-sheet.js _dragHandler", [li])
            this.setAttribute('draggable', true);
            this.addEventListener('dragstart', _dragHandler, false);
        });

        // collapsible containers
        btnCollapsible.click(function () {
            let header = $(this),
                container = header.next('.ars_clps_container'),
                open = container.is(':visible'),
                control = header.attr('data-vs-control'); // pull the correct property from the attribute on the node, should be object (parse with json.parse) to support multiple types of state!

            // collapsed toggle
            if (open) header.addClass('ars_clps_on');
            else header.removeClass('ars_clps_on');

            // update viewState data
            ViewState.updateViewState(actor, 'collapsed', control, open);

            // dont bubble
            return false;
        });

        // #region bulk selection

        window.bulkItemSelection = [];
        itemBulkSelect.click(function (event) {
            if (isControlActive()) {
                // dont bubble to collapse
                event.stopImmediatePropagation();

                const itemRow = $(this).parent();

                if (itemRow.hasClass('lock-selection')) {
                    //
                    // todo: throw a notice here - you cannot select individual child elements of a container, when you have the container itself selected! Selecting a container means youre selecting all the children of that container
                    //       if you want individual selections . . . you select individuals
                    return;
                }

                const itemId = itemRow.attr('data-item-id') || itemRow.attr('data-id');
                const highlight = `item-row-selection-highlight`;
                const isContainer = itemRow.is('[data-type="container"]');
                const allChildrenInContainer = itemRow.next('[data-container-id]').find('.item-entry');
                const toggleOn = !itemRow.hasClass(highlight);

                // container - selecting a container make sure you unselect all direct children and prevent them from being selected!
                if (isContainer && toggleOn) {
                    allChildrenInContainer.addClass('lock-selection').removeClass(highlight);
                    allChildrenInContainer.each(function () {
                        const item = $(this);
                        const itemId = item.attr('data-item-id') || item.attr('data-id');
                        window.bulkItemSelection = window.bulkItemSelection.filter((id) => id !== itemId);
                    });
                }
                // container - if unselecting a container, you can no unlock all direct children of the container for selection
                else if (isContainer && !toggleOn) {
                    allChildrenInContainer.removeClass('lock-selection');
                }

                // finally, push/pop out the id to/from the bulk selection array []
                if (window.bulkItemSelection.includes(itemId)) {
                    window.bulkItemSelection = window.bulkItemSelection.filter((id) => id !== itemId);
                    itemRow.removeClass(highlight);
                } else {
                    window.bulkItemSelection.push(itemId);
                    itemRow.addClass(highlight);
                }
            }
        });

        // toggle select all
        btnSelectAll.click((event) => {
            const items = html.find('.item-list.inventory .item.item-entry');
            const unselect = items.eq(0).hasClass('item-row-selection-highlight');
            window.bulkItemSelection = [];
            if (unselect) items.removeClass('item-row-selection-highlight');
            else {
                items.addClass('item-row-selection-highlight');
                items.each(function () {
                    const item = $(this);
                    const itemId = item.attr('data-item-id') || item.attr('data-id');
                    window.bulkItemSelection.push(itemId);
                });
            }
            event.stopPropagation();
        });

        // toggle all containers
        btnToggleExpand.click((event) => {
            const containers = html.find('.item-list.inventory .container-collapse');
            const open = containers.eq(0).css('display') === 'none';
            if (open) containers.show();
            else containers.hide();
            event.stopPropagation();
        });

        // #endregion

        // owner specific listeners
        if (this.actor.isOwner) {
            btnLongrest.click(async (event) => {
                if (await dialogManager.confirm('Perform long rest?', 'Rest')) {
                    this.actor.longRest(await dialogManager.confirm('Consume provisions for this rest?', 'Consume Daily'));
                }
            });

            btnInit.click((event) => this._initiativeRoll(event));

            // html.find(".item .item-name").click((event) => this._onItemSummary(event));
            btnApplyExp.on('click', this._applyExperience.bind(this));

            // mouseover/out
            revealHidden.on('mouseover mouseout', this._onToggleHidden.bind(this));

            // Add Inventory Item
            btnCreateItem.click(this._onItemCreate.bind(this));

            // Sync spells
            btnSyncOwnedSpells.click(this._onSyncSpells.bind(this));

            // sync powers
            btnSyncOwnedPowers.click(this._onSyncPowers.bind(this));

            // click add for missing weapon prof in action tab
            btnProfMissing.click(this._onMissingProficiency.bind(this));

            // Update Inventory Item
            btnItemEdit.click((ev) => {
                const li = $(ev.currentTarget).parents('.item');
                // const item = this.actor.items.get(li.data("id"));
                const item = this.actor.getEmbeddedDocument('Item', li.data('id'));
                if (!item) {
                    ui.notifications.error(`Item cannot be found in inventory.`);
                    return;
                }
                item.sheet.render(true);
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
            btnItemDelete.click((event) => this._confirmItemDelete(event));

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
            btnLearnMagic.click(async function (event) {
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
            btnSpellCardRoll.click(this._itemChatRoll.bind(this));
            btnChatCardRoll.click(this._itemChatRoll.bind(this));
            // btnActionCardRoll.click(
            //     // direct action roll
            //     this._actionChatRoll.bind(this)
            // );
            btnActionCardRoll.click(
                // direct action roll
                this._actionChatRoll.bind(this)
            );

            // Active Effect management
            btnEffectControl.click((ev) => onManageActiveEffect(ev, this.document));

            // memorization controls
            btnMemorizationControls.click(this.memorizationControl.bind(this));
            btnMemspellSelect.change(this._onSelectedSpell.bind(this));
            // this is no longer used in favor of combo box selection
            // html.find('.memorization-slot-empty').on("drop", this._onDropSpell.bind(this));

            // management links for action data
            // btnActionControls.click(this._onManage_action.bind(this));
            btnActionControlsV2.click((event) => manageActions(event, this.actor));
            btnActionGroupControlsV2.click((event) => manageActionGroups(event, this.actor));
            btnActionToggleView.click(toggleActionView.bind(this));

            // management of class options
            btnClassControl.click(this._classControl.bind(this));
            btnWeaponMetalControls.click(this._manageWeaponMetals.bind(this));
            // btnItemLocationControls.click(this._itemLocationControls.bind(this));
            btnItemImage.click((event) => this.onItemImageClicked(event, html));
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
            btnGeneralPropertiesControls.click(this._manageProperties.bind(this));

            btnCreateSpellLists.click(this._createNPCSpellList.bind(this));
            btnCreateActionLists.click(this._createNPCActionList.bind(this));
            btnRandomSpellListPopulation.click(this._randomSpellListPopulation.bind(this));

            btnMemorizedSpellbook.click(async (event) => {
                utilitiesManager.buildSpellbookFromActorMemorizations(this.actor);
            });
            btnGenerateRandomName.click(async (event) => {
                const element = event.currentTarget;
                const tokenId = element.getAttribute('data-token-uuid');
                utilitiesManager.generateRandomName(this.actor, tokenId);
            });

            // #region search, filter and sort

            // toggle panel
            btnToggleSearchControls.click(function () {
                searchControls.toggleClass('open');
                return false;
            });

            // btnToggleItemMagic = html.find('.item-show-magic'),
            btnToggleItemMagic.click(this._toggleItemMagic.bind(this));
            // btnToggleItemIdentified = html.find('.item-show-identified'),
            btnToggleItemIdentified.click(this._toggleItemIdentification.bind(this));
            // btnItemQuantity = html.find('.item-quantity-control'),
            btnItemQuantity.click(this._setItemQuantity.bind(this));

            // filter
            selFilter.change(function () {
                const filter = this.value;

                utilitiesManager.filterHelper(html, filter);

                // always trigger a keyup on search
                txtSearch.keyup();
            });

            // search
            txtSearch.keyup(function () {
                // search string
                const searchQuery = this.value;
                const filter = selFilter.val();
                utilitiesManager.searchHelper(html, searchQuery, filter);
            });

            // sort
            btnSort.click(function (event) {
                utilitiesManager.sortActorItems(actor);
                event.stopPropagation();
            });

            // #endregion

            // open item browser with filter set to specific item type
            btnCharacterBrowserDirector.click(this._characterBrowserDirector.bind(this));

            /**
             * This is a context menu for weapons and mem-slots to roll initiative with them
             *
             */
            // new ContextMenu(html, '.weapon-combat', this.combatItemContext);
            new foundry.applications.ux.ContextMenu.implementation(html[0], '.weapon-combat', this.combatItemContext, {
                jQuery: false,
            });

            new foundry.applications.ux.ContextMenu.implementation(html[0], '.memorization-slot', this.combatItemContext, {
                jQuery: false,
            });

            // new ContextMenu(html, '.memorization-slot', this.combatItemContext);
        } // end was owner

        // init info helper
        utilitiesManager.initInfoTooltips(html);

        this._disableOverriddenFields(html);
    }

    /**
     *  toggle item magic state
     * @param {*} event
     * @returns
     */
    async _toggleItemMagic(event) {
        if (!game.user.isGM) return;
        const li = $(event.currentTarget).closest('.item');
        const item = this.actor.items.get(li.data('itemId'));
        const oldValue = item.system.attributes.magic;
        if (await dialogManager.confirm(`Toggle magic state for ${item.name}?`, 'Toggle Magic'))
            item.update({ 'system.attributes.magic': !oldValue });
    }

    /**
     * toggle item identified state
     * @param {*} event
     * @returns
     */
    async _toggleItemIdentification(event) {
        if (!game.user.isGM) return;
        const li = $(event.currentTarget).closest('.item');
        const item = this.actor.items.get(li.data('itemId'));
        const oldValue = item.system.attributes.identified;
        if (await dialogManager.confirm(`Toggle identified state for ${item.name}?`, 'Toggle Magic'))
            item.update({ 'system.attributes.identified': !oldValue });
    }

    /**
     * set item quantity value
     * @param {*} event
     * @returns
     */
    async _setItemQuantity(event) {
        const li = $(event.currentTarget).closest('.item');
        const item = this.actor.items.get(li.data('itemId'));
        const oldValue = item.system.quantity;
        const newValue = await dialogManager.getQuantity(
            0,
            Infinity,
            oldValue,
            `New Quantity`,
            `Quantity for ${item.name}`,
            'Update',
            'Cancel'
        );
        if (newValue == undefined) return;
        item.update({ 'system.quantity': newValue });
        console.warn(
            `${game.user.name} changed quantity of ${item.name} from ${oldValue} to ${newValue} on ${item.actor.name}`,
            {
                item,
            }
        );
    }

    /**
     * Open item browser for data-type as filter
     * @param {*} event
     */
    _characterBrowserDirector(event) {
        const type = $(event.currentTarget).data('type');
        let filterString = '';
        switch (type) {
            case 'class':
                if (this.actor.classes.length < 1) filterString = 'class';
                break;
            case 'race':
                if (this.actor.races.length < 1) filterString = 'race';
                break;
            case 'background':
                if (this.actor.backgrounds.length < 1) filterString = 'background';
                break;
            default:
                ui.notifications.warn(`Unknown data-type for #characterBrowserDirector (${type})`);
                break;
        }
        if (filterString) {
            if (!game.ars.ui.itembrowser) game.ars.ui.itembrowser = new ARSItemBrowser();
            game.ars.ui.itembrowser.filters.type = filterString;
            game.ars.ui.itembrowser.render(true);
        }
    }
}
