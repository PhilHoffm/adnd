import { ARS } from '../config.js';
import { ARSDice } from '../dice/dice.js';
import { onManageActiveEffect, prepareActiveEffectCategories } from '../effect/effects.js';
import * as utilitiesManager from '../utilities.js';
import { isControlActive, isAltActive, isShiftActive } from '../utilities.js';
import * as dialogManager from '../dialog.js';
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

/**
 * Extend the basic ActorSheet with some very simple modifications
 * @extends {ActorSheet}
 */
export class ARSActorSheet extends foundry.appv1.sheets.ActorSheet {
    // foundry.applications.api.HandlebarsApplicationMixin(foundry.applications.sheets.ActorSheetV2) {
    // foundry.applications.api.HandlebarsApplicationMixin(
    // foundry.applications.sheets.ActorSheetV2
    // )

    // constructor(...args) {
    //   super(...args);
    //   // for use later
    // }

    /** @override */
    static get defaultOptions() {
        return foundry.utils.mergeObject(super.defaultOptions, {
            classes: ['ars', 'sheet', 'actor', 'actor-sheet'],
            template: 'systems/ars/templates/actor/character-sheet.hbs',
            actor: this.actor, // for actor access in character-sheet.hbs
            width: 550,
            height: 900,
            // height: "auto",
            tabs: [
                {
                    navSelector: '.sheet-tabs',
                    contentSelector: '.sheet-body',
                    initial: 'main',
                },
            ],
            // dragDrop: [{ dragSelector: null, dropSelector: '.tab .items' }],
            // dragDrop: [{ dropSelector: 'action-block' }],
            dragDrop: [
                {
                    dragSelector: '.action-move-control',
                    dropSelector: '.action-move-control',
                },
                {
                    dragSelector: '.actionGroup-move-control',
                    dropSelector: '.actionGroup-move-control',
                },
                {
                    // dropSelector: '.inventory',
                },
                // ,
                // {
                //     dragSelector: '.action-groupname',
                //     dropSelector: null,
                // },
            ],
        });
    }

    /**
     * @override
     * getData function is an asynchronous function that prepares and returns data for the actor sheet
     */
    async getData() {
        const variant = game.ars.config.settings.systemVariant;
        // get/set viewstate for lifespan of app
        ViewState.initViewState(this.actor);

        const sheetData = super.getData();

        console.log('actor-sheet.js getData', { sheetData }, this);

        // Data bundle object contains all the necessary data for the actor sheet
        const dataBundle = {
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

            // Check if the actor has any actions or action inventory
            hasActions:
                this.actor.system?.actions?.length > 0 ||
                this.actor.actionInventory?.some((item) => item.system?.actions?.length > 0),

            attackMatrixIds: ARS.matrixIds[variant],
        };

        if (this.actor.isOwner) {
            // Prepare ability and save labels, weapon proficiency indicators, and matrix
            this._prepareAbilityAndSaveLabels(dataBundle);
            this._prepareWeaponProficiencyIndicator(dataBundle);
            this._hitTable(dataBundle);
        }
        // prepare memorization data (range/aoe/vsm/etc)
        // await this.actor._prepareMemorization(this.actor.system);

        return dataBundle;
    }

    async _onDragStart(event) {
        return await onDragActionStart.bind(this.actor)(event);
    }

    _canDragStart(event) {
        // console.log('actor-sheet.js _canDragStart', { event });
        return this.actor.isOwner;
    }
    _canDragDrop(event) {
        // console.log('actor-sheet.js _canDragDrop', { event });
        return this.actor.isOwner;
    }

    /** @override so we can drop coins */
    async _onDrop(event) {
        console.log('actor-sheet.js _onDrop', { event });
        // check if we had action drop
        if (!(await onDropAction.bind(this.actor)(event))) {
            const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
            const actor = this.actor;

            console.log('actor-sheet.js _onDrop', { event, data });

            /**
             * A hook event that fires when some useful data is dropped onto an ActorSheet.
             * @function dropActorSheetData
             * @memberof hookEvents
             * @param {Actor} actor      The Actor
             * @param {ActorSheet} sheet The ActorSheet application
             * @param {object} data      The data that has been dropped onto the sheet
             */
            const allowed = Hooks.call('dropActorSheetData', actor, this, data);
            if (allowed === false) return;

            return this._handleOnDrop(event, data);
        }
        return false;
    }

    // handle the ondrop w/data
    _handleOnDrop(event, data) {
        // Handle different data types
        console.log('actor-sheet.js _handleOnDrop', { event, data });

        // ! bulk selection support
        // todo: what I'd really like is for it to always be an array of items, even when a single item ... later
        const type = data.type || data.items[0].type;

        switch (type) {
            case 'ActiveEffect':
                return this._onDropActiveEffect(event, data);
            case 'Actor':
                return this._onDropActor(event, data);
            case 'Item':
                return this._onDropItem(event, data);
            case 'Folder':
                return this._onDropFolder(event, data);
            // case "Coin":
            //   return this._onDropCoin(event, data);
        }
    }

    /**
     * _onDropActor
     *
     * @param {*} event
     * @param {*} data
     * @returns
     */
    async _onDropActor(event, data) {
        if (data.type === 'Actor') {
            const actor = game.actors.get(data.id);
            if (actor.type === 'lootable') {
                await this.handleDroppedLootable(actor);
            }
        }

        return await super._onDropActor(event, data);
    }

    async _onDropItem(event, data) {
        console.log('actor-sheet.js _onDropItem', { event, data });

        // Define constants for item types
        const ITEM_TYPE = {
            GENERIC: 'Item',
            BUNDLE: 'bundle',
            CURRENCY: 'currency',
        };

        // Error messages or fallback values
        const UNKNOWN_SOURCE = 'Unknown-SourceActor-OnDrop';

        async function getItemFromUuid(uuid) {
            try {
                return await fromUuid(uuid);
            } catch (error) {
                ui.notifications.error('Failed to fetch item by UUID:', error);
                console.error('Failed to fetch item by UUID:', error);
                return null;
            }
        }

        async function getSourceActor(uuid) {
            try {
                return await fromUuid(uuid);
            } catch (error) {
                ui.notifications.error('Failed to fetch source actor by UUID:', error);
                console.error('Failed to fetch source actor by UUID:', error);
                return null;
            }
        }

        async function handleLootItem(event, context, sourceActor, item) {
            // const item = await getItemFromUuid(context.uuid);
            if (!item) return null;

            const count = item.system?.quantity || 1;
            const lootCount =
                count === 1
                    ? 1
                    : await dialogManager.getQuantity(
                          0,
                          count,
                          count,
                          game.user.isGM ? `Give how many (0-${count})?` : `Loot how many (0-${count})?`,
                          game.user.isGM ? `Transfering ${item.name}` : `Looting ${item.name}`,
                          game.user.isGM ? 'Give' : 'Aquire'
                      );

            if (!lootCount) return;

            context.data = item.toObject();
            context.data.system.quantity = lootCount;
            context.data.system.sourceUuid = data.uuid;

            // const sourceActor = await getSourceActor(data.actorUuid);
            // await handleSourceActor.call(this, sourceActor, item, lootCount);
            const itemName =
                game.user.isGM || item.system?.attributes?.identified
                    ? item.name
                    : `${game.i18n.localize('ARS.unknown')} ${ITEM_TYPE.GENERIC}`;

            utilitiesManager.chatMessage(
                ChatMessage.getSpeaker({ actor: this.actor }),
                `Acquired Item`,
                `${this.actor.name} received ${lootCount} ${itemName} from ${sourceActor?.name ?? UNKNOWN_SOURCE}.`,
                context.data.img,
                {
                    flags: {
                        world: {
                            item: {
                                item,
                            },
                            sourceActor: {
                                sourceActor,
                            },
                        },
                    },
                    rollMode: game.user.isGM ? 'selfroll' : undefined,
                }
            );

            return { item, data, count: lootCount };
        }

        async function handleSourceActor(sourceActor, item, lootCount) {
            if (!sourceActor || sourceActor === this.actor) return;

            const remainingQuantity = parseInt(item.system.quantity) - lootCount;
            const operation = remainingQuantity <= 0 ? 'deleteEmbeddedDocuments' : 'itemUpdate';
            const update = remainingQuantity <= 0 ? {} : { 'system.quantity': remainingQuantity };

            if (sourceActor.isOwner) {
                if (operation == 'deleteEmbeddedDocuments') {
                    await sourceActor.deleteEmbeddedDocuments('Item', [item.id]);
                } else {
                    await item.update(update);
                }
                sourceActor.sheet.render(true);
            } else {
                await utilitiesManager.runAsGM({
                    sourceFunction: 'actor-sheet.js handleSourceActor',
                    operation,
                    user: game.user.id,
                    targetTokenId: sourceActor.getToken()?.id,
                    targetActorId: sourceActor.id,
                    targetActorUuid: sourceActor.uuid,
                    targetItemId: item.id,
                    update,
                });
                sourceActor.sheet.render(true);
            }
        }

        /**
         * Main section of _onDropItem()
         *
         */

        // ! bulk selection support
        // todo: Simplify the collection to always be an array by the time it gets here
        //       Additionally - all processing above/below should be loops, even when single, no split logic for different data structure
        let itemsToProcess = [];
        if (data.items) {
            itemsToProcess = data.items;
        } else {
            itemsToProcess = [data];
        }

        // for each item in the collection ... do your drop
        // is bulk drag
        const bBulk = itemsToProcess.length > 1;
        for (const itemData of itemsToProcess) {
            const sourceActor = await getSourceActor(itemData.actorUuid);
            const droppedItem = await getItemFromUuid(itemData.uuid);

            // item drop from one actor to another
            if (
                itemData.type === ITEM_TYPE.GENERIC &&
                this.actor.isOwner &&
                sourceActor != this.actor &&
                droppedItem.type !== 'bundle'
            ) {
                // dropped item logic
                if (droppedItem) {
                    // if bulk selection
                    if (bBulk) {
                        itemsToProcess.forEach(async (_itemData) => {
                            const arsItem = await getItemFromUuid(_itemData.uuid);
                            const loot = await handleLootItem.call(this, event, _itemData, sourceActor, arsItem);
                            await super._onDropItem(event, _itemData);
                            delete _itemData.uuid;
                            await handleSourceActor.call(this, sourceActor, loot.item, loot.count);
                        });
                    }
                    // single item
                    else {
                        const loot = await handleLootItem.call(this, event, itemData, sourceActor, droppedItem);
                        delete itemData.uuid;
                        await super._onDropItem(event, itemData);
                        await handleSourceActor.call(this, sourceActor, loot.item, loot.count);
                    }
                }
                return;
            }

            // todo: the following block could be combined with the above, easily - lets do this later
            // looting
            else if (itemData.type === ITEM_TYPE.GENERIC && itemData.loot && sourceActor != this.actor) {
                this.actor.isLooting = true;
                if (droppedItem) {
                    // if bulk selection
                    if (bBulk) {
                        itemsToProcess.forEach(async (_itemData) => {
                            const arsItem = await getItemFromUuid(_itemData.uuid);
                            const loot = await handleLootItem.call(this, event, _itemData, sourceActor, arsItem);
                            await super._onDropItem(event, _itemData);
                            delete _itemData.uuid;
                            await handleSourceActor.call(this, sourceActor, loot.item, loot.count);
                        });
                    }
                    // single item
                    else {
                        const loot = await handleLootItem.call(this, event, itemData, sourceActor, droppedItem);
                        delete loot.data.uuid;
                        await super._onDropItem(event, loot.data);
                        await handleSourceActor.call(this, sourceActor, loot.item, loot.count);
                    }
                }
                this.actor.isLooting = false;
                return;
            }

            // bundle or currency drop
            else if (itemData.type === ITEM_TYPE.GENERIC && sourceActor != this.actor) {
                // bundle drop
                // const item = await getItemFromUuid(data.uuid);
                if (droppedItem.type === ITEM_TYPE.BUNDLE) {
                    await this.handleDroppedBundle(droppedItem);
                    return null;
                }

                // currency drop
                else if (droppedItem && droppedItem.type === ITEM_TYPE.CURRENCY && sourceActor != this.actor) {
                    // Handle currency combining...
                    // allow combining same currency by dropping it on other
                    // Get the drop target
                    const dropTarget = event.target.closest('[data-item-id]');
                    const targetId = dropTarget ? dropTarget.dataset.itemId : null;
                    // get everything but the thing we're dropping
                    const siblings = this.actor.items.filter((i) => {
                        return i._id !== droppedItem._id;
                    });
                    const target = siblings.find((s) => s._id === targetId);
                    if (
                        target &&
                        target.type === 'currency' &&
                        target.system.cost.currency === droppedItem.system.cost.currency
                    ) {
                        target.update({
                            'system.quantity': target.system.quantity + droppedItem.system.quantity,
                        });
                        this.actor.deleteEmbeddedDocuments('Item', [droppedItem.id]);
                        return null;
                    }
                }
            }

            // todo: huh ?
            if (itemData.hasOwnProperty('data') && itemData.hasOwnProperty('uuid')) {
                delete itemData.data;
            }

            // standard drag/drop
            await super._onDropItem(event, itemData);
        }

        window.bulkItemSelection = [];
    }

    /**@override */
    /**
     *
     * This handles item move/sorting as well as placing items in containers
     *
     * @param {*} event
     * @param {*} itemData
     * @returns
     */
    async _onSortItem(event, itemData) {
        // Get the drag source and its siblings
        const source = this.actor.items.get(itemData._id);
        const siblings = this.actor.items.filter((i) => {
            return i._id !== source._id;
        });
        // Get the drop target
        const dropTarget = event.target.closest('[data-item-id]');
        const targetId = dropTarget ? dropTarget.dataset.itemId : null;
        const target = siblings.find((s) => s._id === targetId);

        // console.log('actor-sheet.js _onSortItem ', {
        //     dropTarget,
        //     targetId,
        //     target,
        // });

        // Ensure we are only sorting like-types
        // if (target && (source.type !== target.type)) return;

        if (!target) {
            // drag/drop outside of container removes item
            return source.removeFromContainer();
        } else if (target.type === 'container') {
            if (source.containedIn != null && source.containedIn.id == target.id) {
                console.log('tried to drag item to container it was already in');
                ui.notifications.notify('Item already in that container');
                return;
            }

            function containsItem(currentItem, targetItem) {
                if (targetItem == null || currentItem == null) {
                    return false;
                }

                if (targetItem.id === currentItem.id) {
                    return true;
                }

                if (currentItem.contains != null) {
                    return currentItem.contains.some(function (item) {
                        return containsItem(item, targetItem);
                    });
                }
            }

            // Don't allow someone to drop a container inside a container it contains
            if (containsItem(source, target)) {
                console.log('prevented container from being placed in a container it contains');
                ui.notifications.error('Cannot drop a container inside a container it contains');
                return;
            }

            // this._removeItemFromContainer(source);
            source.removeFromContainer();

            const bundle = foundry.utils.deepClone(target.system.itemList) || [];
            bundle.push(utilitiesManager.makeItemListRecord(source));

            // source.containedIn = target;
            // change the equipped state since it's going into a container
            await source.update({
                // had to remove the containedIn piece, if we do that we get "expandedObject errors" because of depth
                // 'containedIn': target,
                'system.location.state': source.isEquipped ? 'carried' : source.system.location.state,
            });
            await target.update({ 'system.itemList': bundle });
        } else if (source.inContainer && target.inContainer != source.inContainer) {
            // dropped on item that isnt in same container as source, remove us from this container
            // this._removeItemFromContainer(source);
            return source.removeFromContainer();
        } else if (
            source.system?.attributes?.identified &&
            target.system?.attributes?.identified &&
            source.type !== 'container'
        ) {
            // is it matching currency or same name?
            if (
                (source.type === target.type &&
                    source.type === 'currency' &&
                    target.type === 'currency' &&
                    source.system.cost.currency == target.system.cost.currency) ||
                source.name.toLowerCase() == target.name.toLowerCase()
            ) {
                if (await dialogManager.confirm(`Combine ${source.name} with ${target.name}?`, 'Combine')) {
                    const additional = parseInt(source.system.quantity) ?? 0;
                    const current = parseInt(target.system.quantity) ?? 0;
                    await target.update({ 'system.quantity': current + additional });
                    // source got combined, nuke it.
                    this.actor.deleteEmbeddedDocuments('Item', [source.id]);
                    return;
                }
            }
        }

        if (target) {
            const sortUpdates = SortingHelpers.performIntegerSort(source, {
                target: target,
                siblings,
            });
            const updateData = sortUpdates.map((u) => {
                const update = u.update;
                update._id = u.target._id;
                return update;
            });
            // Perform the update
            return this.actor.updateEmbeddedDocuments('Item', updateData);
        }
        // end _onSortItem
    }

    //for  lootable sheet
    get canLoot() {
        // add check to see if game.user has permissions?
        return this.actor.isLootable && !this.actor.isOwner;
    }

    get title() {
        if (this.canLoot) {
            const actorName = this.token?.name ?? this.actor.name;
            if (this.actor.isDead) {
                return `${actorName} [DEAD]`; // `;
            } else {
                return actorName;
            }
        }
        return super.title;
    }

    /* -------------------------------------------- */

    /**
     *
     * Populate Ability score and Save labels
     *
     * @param {*} data
     */
    _prepareAbilityAndSaveLabels(data) {
        // console.log("actor-sheet.js _prepareAbilityAndSaveLabels", "data", data)
        // ability labels
        for (let [key, abil] of Object.entries(data.system.abilities)) {
            // added sanity check on off chance someone adds additional ability like oh, ".dexvalue" by mistake/on purpose ;)
            if (CONFIG.ARS.abilitiesShort?.[key]) {
                abil.label = game.i18n.localize(data.config.abilitiesShort[key]);
                abil.labelExtended = game.i18n.localize(data.config.abilities[key]);
            }
        }

        // save labels
        for (let [key, sav] of Object.entries(data.system.saves)) {
            // console.log("_prepareAbilityAndSaveLabels key", key)
            // console.log("_prepareAbilityAndSaveLabels data.config.saves[key]", data.config.saves[key])
            sav.label = game.i18n.localize(data.config.saves[key]);
        }
    }

    /**
     *
     * Create a "matrix" array for display in the actor-sheet
     *
     * @param {*} data
     */
    _hitTable(data) {
        const thaco = parseInt(data.system.attributes.thaco.value);
        // console.log("_hitTable", { data, thaco })
        const hits = [];
        for (let i = 10; i > -11; i--) {
            hits.push({ ac: i, hit: thaco - i });
        }
        data.system.matrix = hits;
        // console.log("_hitTable", { hits })
    }

    /**
     *
     * populate variables used to indicate proficiency
     *
     * @param {*} data
     */
    _prepareWeaponProficiencyIndicator(data) {
        let profWeapons = {};
        for (const profItem of this.actor.proficiencies) {
            for (const weapon of Object.values(profItem.system.appliedto)) {
                profWeapons[weapon.id] = weapon.id;
            }
        } // end profs check
        // for (const weap of data.system.weapons) {
        for (const weap of this.actor.weapons) {
            let prof = false;
            if (profWeapons[weap.id]) {
                weap.system.proficient = true;
            }
            // weap.update({ 'system.proficient': prof });
        }

        // console.log("actor-sheet.js _prepareWeaponProficiencyIndicator", [profWeapons, data])
    }

    /**
     * Used for added edit/delete context menu to items
     *
     */

    combatItemContext = [
        {
            name: 'Roll Initiative',
            icon: '<i class="actor-sheet fas fa-dice"></i>',
            callback: async (element) => {
                // const itemId = element[0].dataset.id;
                // const itemUuid = element[0].dataset.uuid;
                const itemId = element.dataset.id;
                const itemUuid = element.dataset.uuid;

                let item = this.actor.items.get(itemId);
                if (!item && itemUuid) item = await fromUuid(itemUuid);
                if (this.actor.initiative !== undefined && !game.user.isGM) {
                    ui.notifications.notify('You have already rolled initiative for this round.');
                } else if (!this.actor.getCombatant()) {
                    if (game.user.isGM && this.actor.type === 'npc' && item && item.type === 'weapon') {
                        const initFormula = CONFIG.Combat.initiative.formula;
                        const token = this.actor.getToken();
                        if (token) {
                            token.setFlag('world', 'lastInitiativeFormula', `${initFormula} + ${item.speed ?? 0}`);
                            token.setFlag('world', 'init.actionText', `Attacking with ${item.name}`);
                            ui.notifications.notify('Set default attack for combat rounds.');
                        }
                    } else {
                        ui.notifications.notify('You are not in combat.');
                    }
                } else {
                    await utilitiesManager.rollInitiativeWithSpeed(this.actor, item, true);
                }
            },
        },
    ];

    /** @override */
    activateListeners(html) {
        this.html = html;
        this.initializeCollapseables(html);

        // #region controls

        let actor = this.actor,
            dragLinks = html.find('#drag-link'),
            btnCreateSpellLists = html.find('.createspelllist-button'),
            btnCreateActionLists = html.find('.createactions-button'),
            btnMemorizedSpellbook = html.find('.build-spellbook-from-memorized'),
            btnGenerateRandomName = html.find('.generate-random-name'),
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
            btnAbilitySkillCheck = html.find('.ability-skill-check'), // todo: comma seperated different keys for different variants,
            btnSaveCheck = html.find('.save-check'),
            btnSpellCardRoll = html.find('.spellCard-roll'),
            btnChatCardRoll = html.find('.chatCard-roll'),
            // btnActionCardRoll = html.find('.actionCard-roll'),
            btnActionCardRoll = html.find('.actionCard-roll-V2'),
            btnEffectControl = html.find('.effect-control'),
            btnMemorizationControls = html.find('.memorization-controls'),
            btnMemspellSelect = html.find('.memspell-select'),
            // actionSheetBlock = html.find('.action-sheet-block'),
            // btnActionControls = html.find('.action-controls'),
            btnActionControlsV2 = html.find('.action-controlsV2'),
            btnActionGroupControlsV2 = html.find('.action-group-controlsV2'),
            btnActionToggleView = html.find('.action-toggle-view'),
            btnClassControl = html.find('.class-control'),
            btnWeaponMetalControls = html.find('.weapon-metal-controls'),
            // btnItemLocationControls = html.find('.item-location-controls'),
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
            btnToggleItemMagic.click(this.#toggleItemMagic.bind(this));
            // btnToggleItemIdentified = html.find('.item-show-identified'),
            btnToggleItemIdentified.click(this.#toggleItemIdentification.bind(this));
            // btnItemQuantity = html.find('.item-quantity-control'),
            btnItemQuantity.click(this.#setItemQuantity.bind(this));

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
            btnCharacterBrowserDirector.click(this.#characterBrowserDirector.bind(this));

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
     * Open item browser for data-type as filter
     * @param {*} event
     */
    #characterBrowserDirector(event) {
        const type = $(event.currentTarget).data('type');
        // game.ars.ui.itembrowser.filters.type = 'skill'
        // game.ars.ui.itembrowser.filters.general.name='move'
        // game.ars.ui.itembrowser.filters.skill.groups.value = 'rogue|general'
        // game.ars.ui.itembrowser.render(true)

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
    /**
     *  toggle item magic state
     * @param {*} event
     * @returns
     */
    async #toggleItemMagic(event) {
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
    async #toggleItemIdentification(event) {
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
    async #setItemQuantity(event) {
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
     *
     * Context menu to modify items owned by actor
     *
     * @param {*} event
     * @param {*} item
     */
    _openItemModifyContextMenu(event, item) {
        if (!item) return;
        // Generate the HTML for the context menu using divs
        let menuHtml = `
            <div class="modify-context-menu">
                <div class="action" data-action="edit"><i class="fas fa-edit"></i> Edit</div>
                <div class="action" data-action="delete"><i class="fas fa-trash"></i> Delete</div>
                <div class="action" data-action="duplicate"><i class="fas fa-copy"></i> Duplicate</div>
                ${
                    item.system.quantity > 1
                        ? '<div class="action" data-action="split"><i class="fa-solid fa-arrows-left-right"></i> Split</div>'
                        : ''
                }
                <div class="action" data-action="cancel"><i class='fa-solid fa-circle-xmark'></i></i> Cancel</div>                
            </div>
        `;

        let menu = $(menuHtml).appendTo(document.body);

        // Position the menu at the event's pageX and pageY slightly adjusted to make sure
        // mouse is inside the context menu
        menu.css({
            top: `${event.clientY - 15}px`,
            left: `${event.clientX - 15}px`,
        });

        // Handle clicks on the menu options
        menu.on('click', 'div[data-action]', async (e) => {
            const action = $(e.target).closest('div[data-action]').data('action');
            switch (action) {
                case 'edit':
                    item.sheet.render(true);
                    break;
                case 'delete':
                    if (
                        await dialogManager.confirm(
                            `<b>Delete ${item?.name} ${
                                item?.system?.itemList?.length ? ' (and its contents)' : ''
                            }</b><p/>Are you sure?`,
                            'Confirm Delete'
                        )
                    ) {
                        // ! bulk selection support
                        if (window.bulkItemSelection?.length) {
                            for (const itemId of window.bulkItemSelection) {
                                try {
                                    await this.actor.deleteEmbeddedDocuments('Item', [itemId]);
                                } catch (e) {}
                            }
                        } else {
                            this.actor.deleteEmbeddedDocuments('Item', [item.id]);
                        }
                    }

                    break;
                case 'duplicate':
                    if (item.contains.length) {
                        ui.notifications.error(`${item.name} contains items and cannot be duplicated.`);
                    } else if (
                        await dialogManager.confirm(
                            `<b>Duplicate ${item?.name} ${
                                item?.system?.itemList?.length ? ' (and its contents)' : ''
                            }</b><p/>Are you sure?`,
                            'Confirm Duplication'
                        )
                    ) {
                        item.clone({}, { save: true }).then((duplicated) =>
                            console.log(`${this.actor.name} duplicated item ${duplicated.name}`)
                        );
                    }
                    break;
                case 'split':
                    {
                        // dialog to get amount to split
                        const count = await dialogManager.getQuantity(
                            0,
                            item.system.quantity,
                            1,
                            `Split ${item.name} by how much?`,
                            'Split Item',
                            'Split',
                            'Cancel'
                        );
                        if (count > 0) {
                            if (count >= item.system.quantity) {
                                ui.notifications.error(`There are only ${item.system.quantity}`);
                            } else {
                                const itemData = item.toObject();
                                const leftOver = item.system.quantity - count;
                                itemData.system.quantity = count;
                                if (leftOver > 0) {
                                    item.update({
                                        'system.quantity': item.system.quantity - count,
                                    });
                                } else {
                                    this.actor.deleteEmbeddedDocuments('Item', [item.id]);
                                }
                                this.actor.createEmbeddedDocuments('Item', [itemData]);
                            }
                        }
                    }
                    break;
                case 'cancel':
                    menu.remove();
                    break;
            }
            menu.remove(); // Remove the menu after an action is selected
        });

        // Use 'mouseleave' event to remove the menu when the mouse leaves the menu area
        menu.on('mouseleave', () => {
            menu.remove();
        });
    }
    /**
     *
     * Context menu to select specific item location, nocarried, carried, equipped
     *
     * @param {*} event
     * @param {*} item
     * @returns
     */
    _openItemLocationContextMenu(event, item) {
        if (!item) return;

        /**
         * helper function to make sure if the item is a container to set
         * all sub-items in the same carried state
         * @param {*} item that has moved
         * @param {*} location - where the new item location is
         */
        async function helper_container(item, location = 'carried') {
            if (item.contains.length) {
                // move all items in container to the location provided
                for (const subItem of item.contains) {
                    await subItem.update({ 'system.location.state': location });
                }
            }
        }
        // Generate the HTML for the context menu using divs
        let menuHtml = `
            <div class="modify-context-menu">
                <div class="action" data-action="notcarried"><i class="fas fa-exclamation-circle"></i> Not-Carried</div>
                <div class="action" data-action="carried"><i class="fas fa-box"></i> Carried</div>
                <div class="action" data-action="equipped"><i class="fas fa-shield-halved"></i> Equipped</div>
                <div class="action" data-action="cancel"><i class='fa-solid fa-circle-xmark'></i></i> Cancel</div>                
            </div>
        `;

        let menu = $(menuHtml).appendTo(document.body);

        // Position the menu at the event's pageX and pageY slightly adjusted to make sure
        // mouse is inside the context menu
        menu.css({
            top: `${event.clientY + 5}px`,
            left: `${event.clientX + 10}px`,
        });

        // Handle clicks on the menu options
        menu.on('click', 'div[data-action]', async (e) => {
            const action = $(e.target).closest('div[data-action]').data('action');
            const currentLocationState = item.system.location.state;
            switch (action) {
                case 'notcarried':
                    if (currentLocationState !== 'nocarried') await item.update({ 'system.location.state': 'nocarried' });
                    helper_container(item, 'nocarried');
                    break;
                case 'carried':
                    if (currentLocationState !== 'carried') await item.update({ 'system.location.state': 'carried' });
                    helper_container(item);
                    break;
                case 'equipped':
                    if (currentLocationState !== 'equipped') await item.update({ 'system.location.state': 'equipped' });
                    helper_container(item);
                    break;
                case 'cancel':
                    menu.remove();
                    break;
            }
            menu.remove(); // Remove the menu after an action is selected
        });

        // Use 'mouseleave' event to remove the menu when the mouse leaves the menu area
        menu.on('mouseleave', () => {
            menu.remove();
        });
    }

    /**
     * Initialize collapsables
     */
    initializeCollapseables(html) {
        // initialize containers
        const listContainers = html[0].querySelectorAll('.container-collapse');
        listContainers.forEach((item) => {
            const containerId = item.getAttribute('data-container-id');
            const containerKey = containerId;
            this.toggleInventoryCollapseable(html, containerKey, true);
        });
    }

    /**
     *
     * toggle collapsing containers and store state in localStorage
     *
     * @param {*} html
     * @param {*} localKey
     * @param {*} skipSet
     * @returns
     */
    toggleInventoryCollapseable(html, localKey, skipSet = false) {
        const id = this.actor.id;
        const saveKey = `${id}-${localKey}}`;

        const expandElem = html.find(`#inventory-container-expand-${localKey}`)[0];

        const iconElem = html.find(`#inventory-container-icon-${localKey}`)[0];

        // container with nothing in it
        if (!iconElem) return;

        const localStorageData = localStorage.getItem(saveKey);
        let isCollapsed = localStorageData === 'true' || localStorageData === undefined || localStorageData === null;

        if (!skipSet) localStorage.setItem(saveKey, !isCollapsed);
        const currentCollapsed = skipSet ? isCollapsed : !isCollapsed;
        if (currentCollapsed) {
            iconElem.classList?.remove('fa-caret-down');
            iconElem.classList.add('fa-caret-right');
            expandElem.style.display = 'none';
        } else {
            iconElem.classList?.remove('fa-caret-right');
            iconElem.classList.add('fa-caret-down');
            expandElem.style.display = 'block';
        }
    }
    /* -------------------------------------------- */

    /**
     *
     * Triggers on build tools recycle on memorize spells click
     * Control-LEFTCLICK will force all spell slots reset
     *
     * @param {*} event
     */
    _randomSpellListPopulation(event) {
        event.preventDefault();
        // const element = event.currentTarget;
        // const spellType = event.target.getAttribute('data-type') || 'arcane';
        // const resetAllSlots = event?.target?.getAttribute('data-reset') || false;
        const spellList = this._randomlyChooseSpellList();
        const controlSelected = isControlActive();
        if (spellList.length) this._memorizeSpells(spellList, isControlActive());
        ui.notifications.notify(`Random Memorization choices made for ${controlSelected ? 'all' : 'open'} slots.`);
    }
    /**
     *
     * Will randomly populate an array of spell objects from the world/compendiums for each spell slot
     *
     * @returns {Array} spellList
     */
    _randomlyChooseSpellList() {
        const MAX_SPELL_LEVELS = { arcane: 9, divine: 7 };

        const getAllSpellsForLevel = (spellType, level) => {
            const allSpells = game.ars.library.packs.items.filter((item) => item.type == 'spell');
            return allSpells.filter((item) => item.system?.type.toLowerCase() == spellType && item.system?.level == level);
        };

        const getRandomizedSpells = (spells, maxSlots) => {
            return spells.sort(() => 0.5 - Math.random()).slice(0, maxSlots);
        };

        const spellList = ['arcane', 'divine']
            .flatMap((spellType) => {
                const maxLevel = MAX_SPELL_LEVELS[spellType];
                return Array.from({ length: maxLevel + 1 }, (_, level) => {
                    const maxSlots = this.actor.system?.spellInfo?.slots?.[spellType]?.value?.[level] ?? 0;
                    if (!maxSlots) return []; // Skip if no slots are available

                    const spellsAvailable = getAllSpellsForLevel(spellType, level);
                    return getRandomizedSpells(spellsAvailable, maxSlots);
                });
            })
            .flat();

        return spellList;
    }

    /**
     * Attempt to memorize spells in list to empty slots
     *
     * @param {Array} array of spells to memorize
     * @param {Boolean} replace all spell slots with spellList
     */
    _memorizeSpells(spellList, replaceAll = false) {
        if (!spellList) {
            ui.notifications.error('actor.js:_memorizeSpell() No spells in list.');
        } else {
            function clearMemorization(bundle, spellType, max = 9) {
                for (let i = 0; i <= max; i++) {
                    // Check if the property exists before attempting to modify it
                    if (bundle.memorization[spellType].hasOwnProperty(i)) {
                        for (let ii = 0; ii <= max; ii++) {
                            if (bundle.memorization[spellType][i].hasOwnProperty(ii)) {
                                bundle.memorization[spellType][i][ii] = { name: null, id: null, uuid: null };
                            }
                        }
                    }
                }
            }
            const spellInfoBundle = foundry.utils.duplicate(this.actor.system.spellInfo);
            if (replaceAll) {
                clearMemorization(spellInfoBundle, 'arcane', 9);
                clearMemorization(spellInfoBundle, 'divine', 7);
            }
            spellList.forEach((spell) => {
                const spellLevel = parseInt(spell.system.level);
                const spellType = spell.system.type.toLowerCase();
                // Ensure the memorization structure for this type and level exists
                if (!spellInfoBundle.memorization[spellType][spellLevel]) {
                    spellInfoBundle.memorization[spellType][spellLevel] = {};
                }

                // Attempt to find an empty memorization slot
                let emptySlotFound = false;
                for (const [index, slot] of Object.entries(spellInfoBundle.memorization[spellType][spellLevel])) {
                    if (slot.name === null || slot.id === null) {
                        // Fill the empty slot with the current spell
                        spellInfoBundle.memorization[spellType][spellLevel][index] = {
                            name: spell.name,
                            img: spell.img,
                            id: spell.id,
                            uuid: spell.uuid,
                            cast: false,
                            level: spell.system.level,
                            owned: spell.isOwned,
                            spellItem: spell.toObject(),
                        };
                        emptySlotFound = true;
                        break; // Exit the loop once an empty slot is filled
                    }
                }

                // // If no empty slot is found, add a new one
                // if (!emptySlotFound) {
                //     const newSlotIndex = Object.keys(spellInfoBundle.memorization[spellType][spellLevel]).length;
                //     spellInfoBundle.memorization[spellType][spellLevel][`${newSlotIndex}`] = {
                //         name: spell.name,
                //         img: spell.img,
                //         id: spell.id,
                //         uuid: spell.uuid,
                //         cast: false,
                //         level: spell.system.level,
                //         owned: spell.isOwned,
                //         spellItem: spell.toObject(),
                //     };
                //     // Ensure the slots for this spell level exist and increment the slot count
                //     if (!spellInfoBundle.slots[spellType].value[spellLevel]) {
                //         spellInfoBundle.slots[spellType].value[spellLevel] = 1;
                //     } else {
                //         spellInfoBundle.slots[spellType].value[spellLevel]++;
                //     }
                // }
            });
            this.actor.update({ 'system.spellInfo': spellInfoBundle });
        }
    }
    /**
     * take the arcane/divine spell list, look for them and
     * then set them as memorized and make sure the actor has spell slots for them.
     *
     * Populate spell slots/memorization with spells from list of spells
     * @param {*} event
     */
    _createNPCSpellList(event) {
        {
            /**
             *  Helper function to return list of spell items found for spellType
             *
             * @param {*} spellNameList comma,separated,list,of,spells
             * @param {*} spellType  arcane or divine
             * @returns
             */
            function helperFindSpells(spellNameList, spellType = 'arcane') {
                const spellList = spellNameList.split(/,|;/).map((text) => text.toLowerCase().trim());
                const foundSpells = [];
                const missingSpells = [];
                if (spellList) {
                    /**
                     * helper function
                     *
                     * Process spell names to expand duplicates.
                     * If a spell name contains (#) or (x#), it removes the (#)/(x#) part
                     * and adds additional entries for each of those numbers minus one.
                     *
                     * @param {string[]} spellNames - The array of spell names to process.
                     * @returns {string[]} The expanded and processed array of spell names.
                     */
                    function expandSpellNames(spellNames) {
                        const expandedSpells = [];

                        const regex = /(?:\((?:x)?(\d+)\)|x(\d+))$/;

                        for (const spell of spellNames) {
                            const match = spell.match(regex);

                            if (match) {
                                const number = parseInt(match[1] || match[2], 10); // Extract the number from group 1 or group 2.
                                const baseName = spell.replace(regex, '').trim(); // Remove the (#), (x#), or x# part.

                                // Add the base spell name to the list.
                                expandedSpells.push(baseName);

                                // Add additional entries based on the number.
                                for (let i = 1; i < number; i++) {
                                    expandedSpells.push(baseName);
                                }
                            } else {
                                // If no match, just add the original spell name.
                                expandedSpells.push(spell);
                            }
                        }

                        return expandedSpells;
                    }

                    // adjust list for (x#) or x#
                    const expandedSpellList = expandSpellNames(spellList);

                    for (const spellName of expandedSpellList) {
                        //manually search so we can test spell items and spellType
                        let found = game.items.find(
                            (entry) =>
                                entry.type === 'spell' &&
                                entry.name.toLowerCase() === spellName.toLowerCase() &&
                                entry.system.type.toLowerCase() === spellType
                        );
                        if (!found) {
                            found = game.ars.library.packs.items.find(
                                (entry) =>
                                    entry.type === 'spell' &&
                                    entry.name.toLowerCase() === spellName.toLowerCase() &&
                                    entry.system.type.toLowerCase() === spellType
                            );
                        }
                        if (found) foundSpells.push(found);
                        else missingSpells.push(spellName);
                    }
                }
                return [foundSpells, missingSpells];
            }
            event.preventDefault();
            const inputFields = event.currentTarget.parentElement.closest('.createspelllist-control');
            const spellNames = {
                arcane: inputFields.querySelector('.arcaneSpellList')?.value,
                divine: inputFields.querySelector('.divineSpellList')?.value,
            };

            // get spellInfo on this actor to modify.
            const spellInfo = foundry.utils.duplicate(this.actor.system.spellInfo);
            // Iterating over the spellNames object to call helperFindSpells for each spell type
            Object.entries(spellNames).forEach(([spellType, spellNameList]) => {
                if (!spellNameList) return;

                const [foundList, missingList] = helperFindSpells(spellNameList, spellType);
                if (missingList.length) {
                    ui.notifications.error(`Could not find ${spellType} spells ${missingList.join(',')}`);
                }
                if (foundList.length) {
                    foundList.forEach((spell) => {
                        const spellLevel = parseInt(spell.system.level);
                        // Ensure the memorization structure for this type and level exists
                        if (!spellInfo.memorization[spellType][spellLevel]) {
                            spellInfo.memorization[spellType][spellLevel] = {};
                        }

                        // Attempt to find an empty memorization slot
                        let emptySlotFound = false;
                        for (const [index, slot] of Object.entries(spellInfo.memorization[spellType][spellLevel])) {
                            if (slot.name === null || slot.id === null) {
                                // Fill the empty slot with the current spell
                                spellInfo.memorization[spellType][spellLevel][index] = {
                                    name: spell.name,
                                    img: spell.img,
                                    id: spell.id,
                                    uuid: spell.uuid,
                                    cast: false,
                                    level: spell.system.level,
                                    owned: spell.isOwned,
                                    spellItem: spell.toObject(),
                                };
                                emptySlotFound = true;
                                break; // Exit the loop once an empty slot is filled
                            }
                        }

                        // If no empty slot is found, add a new one
                        if (!emptySlotFound) {
                            const newSlotIndex = Object.keys(spellInfo.memorization[spellType][spellLevel]).length;
                            spellInfo.memorization[spellType][spellLevel][`${newSlotIndex}`] = {
                                name: spell.name,
                                img: spell.img,
                                id: spell.id,
                                uuid: spell.uuid,
                                cast: false,
                                level: spell.system.level,
                                owned: spell.isOwned,
                                spellItem: spell.toObject(),
                            };
                            // Ensure the slots for this spell level exist and increment the slot count
                            if (!spellInfo.slots[spellType].value[spellLevel]) {
                                spellInfo.slots[spellType].value[spellLevel] = 1;
                            } else {
                                spellInfo.slots[spellType].value[spellLevel]++;
                            }
                        }
                    });
                }
            });
            // apply changes to user
            this.actor.update({ 'system.spellInfo': spellInfo });
        }
    }

    /**
     *
     * Replicate "List,of,spells" as actions to actior,
     *
     * @param {*} event
     */
    async _createNPCActionList(event) {
        {
            /**
             *  Helper function to return list of spell items found for spellType
             *
             * @param {*} spellNameList comma,separated,list,of,spells
             * @param {*} spellType  arcane or divine
             * @returns
             */
            console.log('_createNPCActionList======>', { event });
            function helperFindSpells(spellNameList, spellType = 'arcane') {
                const spellList = spellNameList.split(/,|;/).map((text) => text.toLowerCase().trim());
                const foundSpells = [];
                const missingSpells = [];
                if (spellList) {
                    for (const spellName of spellList) {
                        //manually search so we can test spell items and spellType
                        let found = game.items.find(
                            (entry) =>
                                entry.type === 'spell' &&
                                entry.name.toLowerCase() === spellName &&
                                entry.system.type.toLowerCase() === spellType
                        );
                        if (!found) {
                            found = game.ars.library.packs.items.find(
                                (entry) =>
                                    entry.type === 'spell' &&
                                    entry.name.toLowerCase() === spellName &&
                                    entry.system.type.toLowerCase() === spellType
                            );
                        }
                        if (found) foundSpells.push(found);
                        else missingSpells.push(spellName);
                    }
                }
                return [foundSpells, missingSpells];
            }
            event.preventDefault();
            const inputFields = event.currentTarget.parentElement.closest('.createactionlist-control');
            const spellType = inputFields.querySelector('.customSpellType')?.value;
            const spellNameList = inputFields.querySelector('.customSpellList')?.value;
            // Iterating over the spellNames object to call helperFindSpells for each spell type
            if (spellNameList) {
                const [foundList, missingList] = helperFindSpells(spellNameList, spellType.toLowerCase());
                if (missingList.length) {
                    ui.notifications.error(`Could not find ${spellType} spell ${missingList.join(',')}`);
                }

                if (foundList.length) {
                    for (const spell of foundList) {
                        console.log(`Adding ${spell.name} as action to ${this.actor.name}`, { spell });
                        // copy all actionGroups on this item.
                        for (const actionGroup of spell.actionGroups.values()) {
                            ARSActionGroup.copyActionGroup(actionGroup, this.actor);
                        }
                        await ARSActionGroup.saveAll(this.actor);
                    }
                }
            }
        }
    }
    /**
     *
     * Add/remove properties fields
     *
     * @param {*} event
     */
    async _manageProperties(event) {
        event.preventDefault();
        event.stopImmediatePropagation();
        const element = event.currentTarget;
        const dataset = element.dataset;
        const li = element.closest('li');
        const index = li?.dataset?.index || undefined;
        const action = dataset.action;

        const propertiesBundle = foundry.utils.deepClone(Object.values(this.object.system.properties || []));
        switch (action) {
            case 'create':
                propertiesBundle.push('');
                await this.object.update({
                    'system.properties': propertiesBundle,
                });
                break;

            case 'remove':
                if (index) {
                    propertiesBundle.splice(index, 1);
                    await this.object.update({
                        'system.properties': propertiesBundle,
                    });
                }
                break;
        }
    }

    /**
     * When an item is dragged we populate data for the transfer
     *
     * @param {*} event
     */
    async _onDragItemStart(event) {
        console.log('actor-sheet.js _onDragItemStart', [event]);

        const rootAttr = event.currentTarget.getAttribute('root');
        const element = event.currentTarget;
        const li = element.closest('li');
        const itemId = li.dataset.id;
        const itemUuid = li.dataset.uuid;
        const type = li.dataset.type;
        // const currencyType = li.dataset.currency;
        // const currencyCount = li.dataset.count;
        const owned = li.dataset?.owned === 'true' || false;
        const loot = li.dataset?.loot === 'true' || false;

        // specific to memslots
        const controlType = li.dataset.controlType;
        const index = li.dataset.index;
        const level = li.dataset.level;

        console.log('actor-sheet.js _onDragItemStart', {
            itemId,
            itemUuid,
            type,
            owned,
        });

        // ! bulk selection support
        // Check if multiple items are selected
        let selectedItems = window.bulkItemSelection;
        if (selectedItems.length) {
            const actor = this.actor;
            const itemsData = await Promise.all(
                selectedItems.map(async (selectedItemId) => {
                    const itemSource = this.actor.getEmbeddedDocument('Item', selectedItemId);

                    return {
                        type: 'Item',
                        id: itemSource.id,
                        uuid: itemSource.uuid,
                        loot: loot,
                        actorId: itemSource.parent?.id,
                        actorUuid: itemSource.parent?.uuid,
                        tokenId: actor?.token?.id,
                        sceneId: actor?.token?.parent.documentName === 'Scene' ? actor.token.parent.id : '',
                        root: rootAttr,
                    };
                })
            );
            event.dataTransfer.setData('text/plain', JSON.stringify({ items: itemsData }));
        } else if (controlType === 'memorization') {
            const itemSource = owned
                ? await this.actor.getEmbeddedDocument('Item', itemId)
                : await utilitiesManager.getItem(itemId);
            const item = itemSource.toObject();

            event.dataTransfer.setData(
                'text/plain',
                JSON.stringify({
                    type: 'Memorization',
                    actorId: this.actor.id,
                    actorUuid: this.actor.uuid,
                    id: itemId,
                    uuid: itemUuid,
                    macroData: {
                        type: type,
                        index: index,
                        level: level,
                        img: item.img,
                        name: item.name,
                    },
                    root: rootAttr,
                })
            );
            // const preview = DragDrop.createDragImage(itemSource.img, 10, 10);
            // event.dataTransfer.setDragImage(preview, 10, 10);
        } else {
            console.log('actor-sheet.js _onDragItemStart', { itemId });
            if (itemId) {
                const itemSource = this.actor.getEmbeddedDocument('Item', itemId);
                if (itemSource) {
                    const droppedItem = itemSource.toObject();
                    console.log('actor-sheet.js _onDragItemStart', { itemSource, droppedItem, loot }, this.actor.id);
                    event.dataTransfer.setData(
                        'text/plain',
                        JSON.stringify({
                            type: 'Item',
                            id: itemSource.id,
                            uuid: itemSource.uuid,
                            loot: loot,
                            actorId: itemSource.parent?.id,
                            actorUuid: itemSource.parent?.uuid,
                            tokenId: this.actor?.token?.id,
                            sceneId: this.actor?.token?.parent.documentName === 'Scene' ? this.actor.token.parent.id : '',
                            // data: droppedItem,
                            itemUuid: itemSource.uuid,
                            itemId: itemSource.id,
                            root: rootAttr,
                        })
                    );
                    // const preview = DragDrop.createDragImage(itemSource.img, 10, 10);
                    // event.dataTransfer.setDragImage(preview, 10, 10);
                }
            }
            // else if (currencyType && currencyCount) {
            //     event.dataTransfer.setData(
            //         'text/plain',
            //         JSON.stringify({
            //             type: 'Coin',
            //             loot: loot,
            //             actorId: this.actor.id,
            //             actorUuid: this.actor.uuid,
            //             tokenId: this.actor?.token?.id,
            //             sceneId: this.actor?.token?.parent?.documentName === 'Scene' ? this.actor.token.parent.id : '',
            //             currencyCount: currencyCount,
            //             currencyType: currencyType,
            //         })
            //     );
            // }
        }
    }

    /**
     *
     * Actor applies applyxp to classes
     *
     * @param {*} event
     */
    async _applyExperience(event) {
        console.log('actor-sheet.js _applyExperience', { event });
        const xpToApply = this.actor.system.details.applyxp;
        const xp = this.actor.system.details.xp;
        const classCount = this.actor.getActiveClassCount();
        if (!classCount) ui.notifications.error(`No class to apply experience towards.`);
        if (xpToApply > 0 && classCount > 0) {
            const xpPerClass = Math.round(xpToApply / classCount);
            this.actor.classes.forEach((classEntry) => {
                // const classSource = this.items.get(classEntry.id);
                if (classEntry.system.active) {
                    const xpBonus = classEntry.system.xpbonus;
                    // calculate for bonus/penalty xp for this class
                    const xpModifiedPerClass = xpBonus ? xpPerClass + Math.round(xpPerClass * (xpBonus * 0.01)) : xpPerClass;
                    const newXPTotal = classEntry.system.xp + xpModifiedPerClass;
                    classEntry.update({ 'system.xp': newXPTotal });
                    let chatData = {
                        content: `
                <div><h2>Applied Experience</h2></div>    
                <div>${this.actor.name} applied ${xpModifiedPerClass} experience to ${classEntry.name}</div>
            `,
                        author: game.user.id,
                        speaker: ChatMessage.getSpeaker({ actor: this.actor }),
                        style: game.ars.const.CHAT_MESSAGE_STYLES.OTHER,
                    };
                    ChatMessage.create(chatData);
                }
            });
            // applyxp used, reset to 0
            this.actor.update({ 'system.details.applyxp': 0 });
        }
    }

    /**
     * Event triggered when a memorization spell slot drop down is selected
     *
     * @param {*} event
     */
    async _onSelectedSpell(event) {
        event.preventDefault();
        // console.log("actor-sheet.js _onSelectedSpell", { event });

        const element = event.currentTarget;
        const li = element.closest('li');
        const dataset = li.dataset;
        const actor = this.actor;
        const spellId = element.value;
        // console.log('actor-sheet.js _onSelectedSpell', {
        //     event,
        //     element,
        //     dataset,
        //     spellId,
        // });

        const type = dataset.type;
        const level = dataset.level;
        const index = dataset.index; // use this to replace existing spell
        // console.log("actor-sheet.js", "_onSelectedSpell", { type, level, index });

        // get item id (spell) as item
        let campaignItem = false;
        let item = this.actor.getEmbeddedDocument('Item', spellId);
        // spell isnt local so we check the global list
        if (!item) {
            item = await utilitiesManager.getItem(spellId);
            campaignItem = true;
        }

        if (!item) {
            ui.notifications.error(`Unable to find spell item.`);
            return;
        }
        // console.log("actor-sheet.js _onSelectedSpell", { item });

        let memSlots = foundry.utils.deepClone(actor.system.spellInfo.memorization);
        if (!memSlots[type][level]) memSlots[type][level] = new Array();

        memSlots[type][level][index] = {
            name: item.name,
            level: level,
            img: item.img,
            cast: false,
            id: item.id,
            uuid: item.uuid,
            owned: item.isOwned,
            spellItem: item.toObject(),
        };

        await this.actor.update({ 'system.spellInfo.memorization': memSlots });
    }
    /**
     *
     * Remove, reset events for memorization slots
     *
     * @param {*} event
     */
    async memorizationControl(event) {
        // console.log("actor-sheet.js", "memorizationControl", this);

        event.preventDefault();
        const element = event.currentTarget;
        const dataset = element.dataset;
        const actionToPerform = dataset.action;
        const li = element.closest('li');
        const type = li.dataset.type;
        const index = li.dataset.index;
        const level = li.dataset.level || 0;

        if (actionToPerform) {
            let memSlots = foundry.utils.deepClone(this.actor.system.spellInfo.memorization);
            let confirmed = false;
            confirmed = await dialogManager.confirm(`Are you sure you want to ${actionToPerform} this spell?`);
            switch (actionToPerform) {
                case 'remove':
                    memSlots[type][level][index] = {
                        name: null,
                        img: null,
                        id: null,
                        uuid: null,
                        cast: false,
                        level: level,
                    };
                    break;

                case 'toggle':
                    memSlots[type][level][index].cast = !memSlots[type][level][index].cast;
                    break;
            }

            if (confirmed)
                await this.actor.update({
                    'system.spellInfo.memorization': memSlots,
                });
        }
    }

    /**
     * Handle creating a new Owned Item for the actor using initial data defined in the HTML dataset
     *
     * Used when they click the "new item" from inventory lists.
     *
     * @param {Event} event   The originating click event
     * @private
     */
    async _onItemCreate(event) {
        event.stopImmediatePropagation();
        // console.log("actor-sheet.js _onItemCreate event", event);
        const header = event.currentTarget;
        // Get the type of item to create.
        const type = header.dataset.type;
        // Initialize a default name.
        const name = `New ${type.capitalize()}`;
        //const bNPC = (this.actor.type === 'npc');

        console.log('actor-sheet.js _onItemCreate event', { header, type });

        //const name = game.i18n.format(ARS.NewItem, {itemType: type.capitalize()})
        // Prepare the item object.
        const itemData = {
            name: name,
            type: type,
        };
        // console.log("actor-sheet.js _onItemCreate itemData", itemData);
        const items = await this.actor.createEmbeddedDocuments('Item', [itemData]);
        // open up the item when it's made
        items[0].sheet.render(true);
        // return false;
    }

    /**
     * Sync owned spells click event
     * @param {*} event
     */
    async _onSyncSpells(event) {
        event.stopImmediatePropagation();
        const areYouSure = await dialogManager.confirm(
            'Are you sure you want to synchronize spells with source versions?',
            'Synchronize Spells'
        );
        if (areYouSure) {
            utilitiesManager.updateActorSpellsFromSources(this.actor);
        }
    }

    /**
     * Sync owned spells click event
     * @param {*} event
     */
    async _onSyncPowers(event) {
        event.stopImmediatePropagation();
        const areYouSure = await dialogManager.confirm(
            'Are you sure you want to synchronize powers with source versions?',
            'Synchronize Powers'
        );
        if (areYouSure) {
            utilitiesManager.updateActorPowersFromSources(this.actor);
        }
    }

    /**
     *
     * one click add prof for weapon in actions tab w/o proficiency
     *
     * @param {*} event
     */
    async _onMissingProficiency(event) {
        event.preventDefault();
        const element = event.currentTarget;
        const li = element.closest('li');
        const itemId = li.dataset.id;
        const itemSource = this.actor.getEmbeddedDocument('Item', itemId);
        if (itemSource) {
            if (await dialogManager.confirm(`Create proficiency for ${itemSource.name}?`, 'Auto-Create Weapon Proficiency')) {
                let itemData = {
                    name: itemSource.name,
                    type: 'proficiency',
                    // img: CONFIG.ARS.icons.general.proficiency.weapon,
                    system: {
                        proficiencies: {
                            cost: 1,
                        },
                        appliedto: [{ id: itemSource.id }],
                        description: `Auto-created for ${itemSource.name}`,
                    },
                };
                await this.actor.createEmbeddedDocuments('Item', [itemData], {
                    renderSheet: true,
                });
            }
        }
    }

    /**
     * Confirm a click to delete item
     * @param {Event} event
     */
    async _confirmItemDelete(event) {
        // console.log("actor-sheet.js", "_confirmItemDelete");
        const li = $(event.currentTarget).parents('.item');
        const item = this.actor.getEmbeddedDocument('Item', li.data('id'));
        if (
            await dialogManager.confirm(
                `<b>Delete ${item?.name} ${item?.system?.itemList?.length ? ' (and its contents)' : ''}</b><p/>Are you sure?`,
                'Confirm Delete'
            )
        ) {
            if (window.bulkItemSelection?.length) {
                for (const itemId of window.bulkItemSelection) {
                    try {
                        await this.actor.deleteEmbeddedDocuments('Item', [itemId]);
                    } catch (e) {}
                }
            } else {
                this.actor.deleteEmbeddedDocuments('Item', [li.data('id')]);
            }
        }
    }

    /**
     * Handle deleting of items
     * @param {Event} event
     */
    _onItemDelete(event) {
        const li = $(event.currentTarget).parents('.item');
        // console.log("actor-sheet.js _onItemDelete", { li });
        // console.log("actor-sheet.js _onItemDelete li.data(id)", li.data("id"));
        this.actor.deleteEmbeddedDocuments('Item', [li.data('id')]);
        li.slideUp(200, () => this.render(false));
    }

    async setItemLocationState(item, newState) {
        const locationState = game.ars.library.const.location;

        // If the item is a container, we need to set the state for everything under it too.
        if (item.contains.length) {
            // "Contained" items can't be equipped, so if that's the target state, make them carried instead.
            var containedItemState = newState == locationState.EQUIPPED ? locationState.CARRIED : newState;

            // this does not work.
            // Promise.all(item.contains.map(i => this.setItemLocationState(i, containedItemState)));
            // use this instead
            for (const content of item.contains) {
                await this.setItemLocationState(content, containedItemState);
            }
        }

        await item.update({ 'system.location.state': newState });
    }

    /**
     *
     * This is triggered when clicking the equip/carried/notcarried icon in inventory list
     *
     * @param {*} event
     */
    // async _itemLocationControls(event) {
    //     // console.log("actor-sheet.js _itemLocationControls", { event });
    //     const li = $(event.currentTarget).parents('.item');
    //     const itemId = li.data('id');

    //     const item = this.actor.getEmbeddedDocument('Item', itemId);

    //     // bug: noticed a runtime here - where items 'armor move ceiling item?' had a null location value - added op?.chain for protection for now, suggest always ensure
    //     // value here - pass through model with default fallbacks
    //     const carriedState = item.system.location?.state;
    //     const locationState = game.ars.library.const.location;
    //     let newState = locationState.NOCARRIED;

    //     let containedItems = [];
    //     switch (carriedState) {
    //         case locationState.NOCARRIED:
    //             newState = locationState.CARRIED;
    //             break;

    //         case locationState.CARRIED:
    //             if (item.containedIn) {
    //                 // cannot equip something in a bag
    //                 newState = locationState.NOCARRIED;
    //             } else {
    //                 newState = locationState.EQUIPPED;
    //             }
    //             break;
    //     }

    //     await this.setItemLocationState(item, newState);
    //     Hooks.call('updateItemLocationState', this.actor, item);
    // }

    /**
     *
     * This is triggered when clicking an item image
     *
     * @param {*} event
     */
    async onItemImageClicked(event, html) {
        let parentData = event.currentTarget.parentElement.dataset;
        if (parentData.type == 'container') {
            const rootHtml = $(event.currentTarget).closest('.app');

            // runtime, undefined trying to call getAttribute, use .attr
            const containerId = html.find(`#inventory-container-expand-${parentData.itemId}`).attr('data-container-id');

            if (containerId) this.toggleInventoryCollapseable(rootHtml, containerId);
        }
    }

    /**
     *
     * Add/remove weapon-metals entries on npcs (silver/iron/cold-iron)
     *
     * @param {*} event
     */
    async _manageWeaponMetals(event) {
        event.preventDefault();
        const element = event.currentTarget;
        const dataset = element.dataset;
        const action = dataset.action;

        const metalBundle = foundry.utils.deepClone(Object.values(this.actor.system.resistances.weapon.metals) || []);
        switch (action) {
            case 'create':
                metalBundle.push({
                    type: 'Silver',
                    protection: 'full',
                });
                await this.actor.update({
                    'system.resistances.weapon.metals': metalBundle,
                });
                break;

            case 'remove':
                const li = element.closest('li');
                const index = li.dataset.index;
                metalBundle.splice(index, 1);
                await this.actor.update({
                    'system.resistances.weapon.metals': metalBundle,
                });
                break;
        }
    }

    /**
     *
     * Clicking a use action button from Actions tab to generate chatCard with options
     *
     * @param {*} event
     */
    // async _actionChatRoll(event) {
    //     const li = event.currentTarget.closest('li');
    //     const actionGroup = li.dataset.actionGroup;
    //     const actionGroupId = li.dataset.actionGroupId;
    //     const itemId = li.dataset.sourceitemId;

    //     let item;
    //     if (itemId) {
    //         item = this.actor.getEmbeddedDocument('Item', itemId);
    //     }

    //     const data = {
    //         actionGroup: actionGroup,
    //         type: 'action',
    //         item: item,
    //         event: event,
    //     };

    //     const actionSource = item ? item : this.actor;

    //     this.actor._chatRoll(data, actionSource);
    // }

    async _actionChatRoll(event) {
        console.log('actor-sheet.js _actionChatRoll', { event });
        const li = event.currentTarget.closest('li');
        const actionGroupId = li.dataset.actionGroupId;
        const itemId = li.dataset.sourceitemId;
        // const sourceUuid = li.dataset.sourceUuid;
        const sourceUuid = li.dataset.sourceitemUuid;

        const source = await fromUuid(sourceUuid);
        const actionGroup = source.actionGroups.get(actionGroupId);
        const item = source;

        // let item;
        // if (itemId) {
        //     item = this.actor.getEmbeddedDocument('Item', itemId);
        // }

        const context = {
            actionGroup,
            type: 'action',
            item,
            event,
        };

        // if using initiativeUseSpeed and actor has not rolled initiative, will trigger roll with casttime or speed factor
        if (!(await utilitiesManager.rollInitiativeWithSpeed(this.actor, item, isControlActive(), actionGroup))) {
            // const actionSource = item ? item : this.actor;

            this.actor._chatRoll(context, source);
        }
    }

    /**
     * Handle clickable items (spell slots or weapons) from Actions tab on npc/character sheet
     *
     * @param {Event} event   The originating click event
     * @private
     */
    async _itemChatRoll(event, parentAppId = undefined) {
        console.log('actor-sheet.js _itemChatRoll', event);

        const itemID = event.currentTarget.closest('.item').dataset.id;
        const itemIdPath = event.currentTarget.closest('.item');
        let slotIndex,
            slotType,
            slotLevel,
            slotCast = undefined;

        if (event.currentTarget.closest('.memorization-slot')) {
            slotIndex = event.currentTarget.closest('.memorization-slot').dataset.index || undefined;
            slotType = event.currentTarget.closest('.memorization-slot').dataset.type || undefined;
            slotLevel = event.currentTarget.closest('.memorization-slot').dataset.level || undefined;
            slotCast = true;
        }

        let data = undefined;
        let item = this.actor.items.get(itemID);

        if (slotType) {
            // if spell not in inventory, check global
            if (!item) {
                item = await utilitiesManager.getItem(itemID);
            }

            if (!item) {
                ui.notifications.error(`Spell item is no longer present in this slot.`, { permanent: true });
                return;
            } else {
                data = {
                    event: event,
                    slotIndex: slotIndex,
                    slotType: slotType,
                    slotLevel: slotLevel,
                    slotCast: slotCast,
                    item: item,
                    sourceActor: this.actor,
                    sourceToken: this.token,
                    // actions: item.system.actions,
                };
            }
        } else {
            data = {
                event: event,
                item: item,
                sourceActor: this.actor,
                sourceToken: this.token,
                // actions: this.actor.system.actions,
            };
        }

        // console.log("actor-sheet.js _itemChatRoll", { item });
        // if using initiativeUseSpeed and actor has not rolled initiative, will trigger roll with casttime or speed factor
        const rolledInitiative = await utilitiesManager.rollInitiativeWithSpeed(this.actor, item);
        if (!rolledInitiative) {
            // if we didnt roll init then do weapon/spell bits
            if (item.type === 'weapon') {
                // dialog for weapon use
                this.actor._makeAttackWithItem(event, item);
            } else {
                // chatCard for actions/etc
                // if (game.ars.config.settings.useActionV2)
                item._chatRoll(data);
                // else item._chatRoll(data);
            }
        }
    }

    /**
     * Toggle hidden controls on mouseover event.
     *
     * @param {Event} event
     */
    _onToggleHidden(event) {
        const li = event.currentTarget.closest('li');
        let hidden = event.currentTarget.getElementsByClassName('item-control');
        if (!hidden.length) {
            // we look for li's parent and then from there look for item-control otherwise
            hidden = li.parentNode.getElementsByClassName('item-control');
        }
        $.each(hidden, function (index, value) {
            $(value).toggleClass('hidden');
        });
    }

    /**
     * This manages the events tied to action edit/add/remove/etc
     *
     * @param {*} event
     */
    // async _onManage_action(event) {
    //     // console.log("actor-sheet.js _onManage_action", { event });
    //     event.stopPropagation();
    //     const element = event.currentTarget;
    //     // const item = this.object;
    //     const dataset = element.dataset;
    //     const actionToPerform = dataset.action;
    //     const li = element.closest('li');
    //     let index = 0;
    //     let itemId;
    //     // let actionGroup;
    //     // let actionId;
    //     const actionInfo = {
    //         index: 0,
    //         actionGroup: '',
    //         actionId: '',
    //     };
    //     if (li) {
    //         actionInfo.actionId = li.dataset.actionId;
    //         actionInfo.index = li.dataset.id;
    //         actionInfo.actionGroup = li.dataset.actionGroup || '';
    //         itemId = li.dataset.sourceitemId;
    //     }
    //     let item = itemId ? this.actor.getEmbeddedDocument('Item', itemId) : undefined;
    //     let sourceObject = item ? item : this.actor;
    //     return actionManager.onManage_action(sourceObject, actionToPerform, actionInfo);
    // }

    /**
     *
     * controls to manage class on an actor-sheet
     *
     * @param {*} event
     */
    async _classControl(event) {
        // console.log("actor-sheet.js _classControl", { event }, this)
        event.preventDefault();

        const element = event.currentTarget;
        const dataset = element.dataset;
        const actionToPerform = dataset.action;
        const itemId = element.closest('li')?.dataset.id || undefined;
        const actor = this.actor;

        // const itemId = element.closest("li")?.dataset.id || undefined;
        const sourceClass = this.actor.items.get(itemId);
        // console.log("actor-sheet.js _classControl", { event, element, actionToPerform, itemId, actor, sourceClass });

        if (
            await dialogManager.confirm(`${actionToPerform === 'addlevel' ? 'Add' : 'Remove'} level for ${sourceClass.name} ? `)
        ) {
            // console.log("actor-sheet.js _classControl dialogConfirm", { actionToPerform })
            switch (actionToPerform) {
                case 'addlevel':
                    await this._addLevel(sourceClass);
                    break;

                case 'removelevel':
                    await this._removeLevel(sourceClass);
                    break;

                default:
                    ui.notifications.warn(`actor-sheet.js _classControl INVALID ACTION: ${actionToPerform}`);
                    console.log('actor-sheet.js _classControl INVALID ACTION', {
                        actionToPerform,
                        element,
                        dataset,
                    });
                    break;
            }
        } else {
            console.log('actor-sheet.js _classControl FALSE CONFIRM');
        }
    }

    _addLevel(sourceClass) {
        // console.log("actor-sheet.js _addLevel", sourceClass);
        this._updateForLevelChange(sourceClass, true);
    }

    _removeLevel(sourceClass) {
        // console.log("actor-sheet.js _removeLevel", sourceClass);
        this._updateForLevelChange(sourceClass, false);
    }

    async _updateForLevelChange(sourceClass, levelup, processingDrop = false) {
        // console.trace("actor-sheet.js _updateForLevelChange", { sourceClass, levelup, processingDrop });
        // the advancement records from all level ups
        let advancementBundle = Object.values(foundry.utils.deepClone(sourceClass.system.advancement));
        // console.log("actor-sheet.js _updateForLevelChange 1", { advancementBundle });
        // the record we store on the class item to track what happened in this level
        let advancement = levelup ? {} : advancementBundle[advancementBundle.length - 1];
        // const level = levelup ? advancementBundle.length + 1 : (advancementBundle[advancementBundle.length - 2].level || 1);
        const level = levelup ? advancementBundle.length + 1 : advancementBundle.length - 1 || 1;
        const levelIndex = level - 1;
        advancement.level = level;

        const maxLevel = Object.values(sourceClass.system.ranks).length;
        const currentLevel = advancementBundle.length;

        if (levelup && currentLevel >= maxLevel) {
            ui.notifications.error(`Already highest level in "${sourceClass.name}".`);
        } else if (!levelup && currentLevel <= 1) {
            ui.notifications.error(`Already lowest level in "${sourceClass.name}".`);
        } else {
            // dataBundle, advancementBundle, advancement =
            //   this._reconfigureHealth(sourceClass, dataBundle, advancementBundle, advancement, levelup);
            await this._configureHealth(sourceClass, advancementBundle, advancement, levelup, processingDrop);
            // console.log("actor-sheet.js", "_updateForLevelChange dataBundle=--", foundry.utils.duplicate(dataBundle));

            // pop last entry in advancement records if removing level
            if (!levelup) {
                advancementBundle.pop();
            } else {
                advancementBundle.push(advancement);
            }
            //this needs to be updated before updateFromClasses is run
            // console.log("actor-sheet.js _updateForLevelChange 2", { advancementBundle });
            await sourceClass.update({
                'system.advancement': advancementBundle,
            });

            // update for classes data
            await this._updateFromClasses(level, levelIndex, sourceClass);
        }
    }

    /**
     *
     * Update various features/attributes for class/level change
     *
     * @param {*} level
     * @param {*} levelIndex
     * @param {*} sourceClass
     */
    async _updateFromClasses(level, levelIndex, sourceClass) {
        // console.trace("actor-sheet.js _updateFromClasses", { level, levelIndex, sourceClass });
        await this._reconfigureAcademics(sourceClass, level);
        await this._reconfigureRacialsAndBackground(level);
        await this._reconfigureSaves(levelIndex, sourceClass);
        // this needs to be updated before spells are reconfigured.
        // await this.actor.update({ "data": dataBundle });

        this._reconfigureAttributes();
        this._reconfigureSpellInfo();
        this._reconfigurePsionics(); // #psionic - progression for psp, disciplines, devotions and sciences
    }

    /**
     *
     * Configure health for level change
     *
     * @param {*} sourceClass
     * @param {*} advancementBundle
     * @param {*} advancement
     * @param {*} levelup
     * @returns
     */
    async _configureHealth(sourceClass, advancementBundle, advancement, levelup, processingDrop) {
        const currentRanks = Object.values(sourceClass.system.ranks);
        if (levelup) {
            let activeClassCount = Object.values(this.actor.activeClasses).length;
            const deactiveClassCount = Object.values(this.actor.deactiveClasses).length;

            // console.log("actor-sheet.js _configureHealth", activeClassCount, deactiveClassCount);

            // if we're processing a class add from a new drag/dropped, we add 1 to the list.
            activeClassCount += processingDrop ? 1 : 0;

            const maxInactiveLevel = this.actor.getMaxInactive();
            // const maxActiveLevel = this.actor.getMaxActiveLevel();

            if (advancement.level >= 1 && deactiveClassCount > 0 && maxInactiveLevel >= advancement.level) {
                // this is a dual class character that has not made it past previous class
                // so they do not get HD rolled
                advancement.hp = 0;
            } else {
                const levelIndex = advancement.level - 1;

                const hpFormula = currentRanks[levelIndex].hdformula;
                const roll = await new Roll(String(hpFormula), this.actor.getRollData()).evaluate();
                let speaker = ChatMessage.getSpeaker({ actor: this.actor });
                // we calculate hp based on number classes/etc in _prepareClassData using the advancement[] array
                const addHP = roll.total;
                // console.log("actor-sheet.js", "_configureHealth addHp=--", { addHP });

                const label = `Rolled ${addHP} hitpoints for ${sourceClass.name}`;
                roll.toMessage({ speaker: speaker, flavor: label }, {});

                // calculate hp on character in _prepareClassData
                // update item advancement records
                advancement.hp = addHP;
            }
        } else {
            if (advancementBundle.length) {
                const previousHP = advancementBundle[advancementBundle.length - 1].hp;
                let newMaxHP = (this.actor.system.attributes.hp.max -= previousHP);
                let newValueHP = this.actor.system.attributes.hp.value;
                // dataBundle.attributes.hp.max -= previousHP;
                if (this.actor.system.attributes.hp.value > newMaxHP) {
                    newValueHP = newMaxHP;
                }
                const updates = {
                    'system.attributes.hp.max': newMaxHP,
                    'system.attributes.hp.value': newValueHP,
                };
                await this.actor.update(updates);
            }
        }

        // console.log("actor-sheet.js", "_configureHealth dataBundle=--", foundry.utils.duplicate(dataBundle));
    }

    /**
     *
     * Reconfigure saves for class add/level changes
     *
     * @param {*} levelIndex the index of the level to configure for (level-1)
     * @returns
     */
    async _reconfigureSaves(levelIndex, sourceClass) {
        let saves = {
            paralyzation: {
                value: 20,
            },
            poison: {
                value: 20,
            },
            death: {
                value: 20,
            },
            rod: {
                value: 20,
            },
            staff: {
                value: 20,
            },
            wand: {
                value: 20,
            },
            petrification: {
                value: 20,
            },
            polymorph: {
                value: 20,
            },
            breath: {
                value: 20,
            },
            spell: {
                value: 20,
            },
        };

        // check all active classes for save values for this level
        this.actor.classes.forEach((classEntry) => {
            let currentLevelIndex = levelIndex;
            if (classEntry != sourceClass) {
                currentLevelIndex = this.actor.getClassLevel(classEntry) - 1;
            }
            console.log('actor.js _reconfigureSaves', {
                currentLevelIndex,
                classEntry,
            });
            for (let [key, saveType] of Object.entries(saves)) {
                const currentRanks = Object.values(classEntry.system.ranks);
                // console.log("actor.js _reconfigureSaves", { key, saveType, currentRanks })
                if (currentLevelIndex >= 0 && currentLevelIndex <= currentRanks.length - 1) {
                    const classSaveValue = currentRanks[currentLevelIndex][key];
                    if (saveType.value > classSaveValue) {
                        saves[key].value = classSaveValue;
                    }
                }
            }
        });

        // set new save values on character
        const saveBundle = foundry.utils.deepClone(this.actor.system.saves);
        for (let [key, cSaveType] of Object.entries(saveBundle)) {
            saveBundle[key].value = saves[key].value;
        }
        await this.actor.update({ 'system.saves': saveBundle });
    }

    /**
     *
     * Add/remove abilities/skills (class.system.itemList items) on this class for this level
     *
     * Supports adding and removing if the levels change.
     *
     * @param {*} sourceClass
     * @param {*} dataBundle
     * @param {Boolean} showitems show dialog with items created
     * @returns
     */
    async _reconfigureAcademics(source, level, showitems = true) {
        const actor = this.actor;
        // console.trace("actor-sheet.js _reconfigureAcademics", { source, level, actor })
        // console.log("actor-sheet.js _reconfigureAcademics", { source, level })
        const addAbilities = [];
        const addAbilitiesIds = [];
        const removeAbilityIds = [];
        // check itemList on the class object to see if we have a skill/ability to add/remove at this level
        console.log('actor-sheet.js _reconfigureAcademics source.system.itemList=', source.system.itemList);
        for (const subItem of source.system.itemList) {
            const subItemLevel = parseInt(subItem.level) || 0;
            const subItemSkillTarget = parseInt(subItem.skilltarget) || 0;
            const subItemProfCost = parseInt(subItem.cost) || 0;
            if (!subItem.id && subItem.uuid) subItem.id = subItem.uuid.split('.').pop();
            let abilityItem = this.actor.getEmbeddedDocument('Item', subItem.id);
            // we have ability and yet we're to low for it now
            if (abilityItem && subItemLevel > level) {
                removeAbilityIds.push(subItem.id);
                // dont have ability but we can use it
            } else if (!abilityItem && (!subItemLevel || subItemLevel <= level)) {
                // get the source of the item
                // let newAbility = await fromUuid(subItem.uuid);
                let newAbility = await utilitiesManager.getItem(subItem.id);

                if (newAbility) {
                    const newAbilityData = foundry.utils.deepClone(newAbility.toObject());
                    if (newAbility.type == 'skill' && subItemSkillTarget) {
                        newAbilityData.system.features.target = subItemSkillTarget;
                        if (!isNaN(subItemProfCost)) newAbilityData.system.features.cost = subItemProfCost;
                    }
                    if (subItemProfCost > -1) {
                        switch (newAbility.type) {
                            case 'skill':
                                newAbilityData.system.features.cost = subItemProfCost;
                                break;
                            case 'proficiency':
                                newAbilityData.system.proficiencies.cost = subItemProfCost;
                                break;
                        }
                    }
                    newAbilityData.system.sourceUuid = newAbility.uuid;
                    addAbilities.push(newAbilityData);
                    addAbilitiesIds.push(newAbility.id);
                }
            }
        }

        if (source.type === 'race') {
            const raceSize = source.system.attributes.size;
            await actor.update({ 'system.attributes.size': raceSize });
        }
        // console.trace("actor-sheet.js _reconfigureAcademics", { addAbilities, removeAbilityIds })
        // add any abilities missing
        if (addAbilities.length) {
            await actor.createEmbeddedDocuments('Item', addAbilities, {
                keepId: true,
            });
            if (showitems)
                await dialogManager.showItems(
                    actor,
                    addAbilitiesIds,
                    `Added the following`,
                    `Items Added (Advancement Change)`
                );
        }
        // remove any abilities we dont have
        if (removeAbilityIds.length) {
            await actor.deleteEmbeddedDocuments('Item', removeAbilityIds);
            await dialogManager.showItems(actor, removeAbilityIds, `Removed the following`, `Items Added (Advancement Change)`);
        }
    }

    /**
     *
     * Update abilities/skills for race and background items
     *
     * @param {*} level
     */
    async _reconfigureRacialsAndBackground(level) {
        for (const background of this.actor.backgrounds) {
            await this._reconfigureAcademics(background, level);
        }

        for (const race of this.actor.races) {
            await this._reconfigureAcademics(race, level);
        }
    }

    /**
     *
     * Reconfigure attributes for class/level change
     *
     * @param {*} dataBundle
     * @param {*} levelIndex
     * @returns
     */
    async _reconfigureAttributes() {
        let ac = 10;
        let move = 0;
        let thaco = 20;

        this.actor.classes.forEach((classEntry) => {
            const currentRanks = Object.values(classEntry.system.ranks);
            const maxLevelIndex = classEntry.system.advancement.length - 1;
            const index = maxLevelIndex < 0 ? 0 : maxLevelIndex;
            // console.log("actor.js _reconfigureAttributes", { currentRanks, maxLevelIndex, index })
            // if (currentRanks[index]?.ac && currentRanks[index].ac < ac) ac = currentRanks[index].ac;
            if (currentRanks[index]?.ac !== undefined && currentRanks[index]?.ac !== null && currentRanks[index].ac < ac)
                ac = currentRanks[index].ac;
            if (
                currentRanks[index]?.thaco !== undefined &&
                currentRanks[index]?.thaco !== null &&
                currentRanks[index].thaco < thaco
            )
                thaco = currentRanks[index].thaco;
            if (
                currentRanks[index]?.move !== undefined &&
                currentRanks[index]?.move !== null &&
                currentRanks[index].move > move
            )
                move = currentRanks[index].move;
        });

        // dataBundle.attributes.ac.value = ac;
        // dataBundle.attributes.thaco.value = thaco;
        // dataBundle.attributes.movement.value = move;

        // console.log("actor.js _reconfigureAttributes", { ac, thaco, move })

        const updates = {
            'system.attributes.ac.value': ac,
            'system.attributes.thaco.value': thaco,
            'system.attributes.movement.value': move,
        };

        await this.actor.update(updates);
    }

    /**
     * Recalculate all spell slots and cast level
     *
     */
    async _reconfigureSpellInfo() {
        // console.log("actor-sheet.js _reconfigureSpellInfo", { dataBundle, levelIndex });
        let dataBundle = foundry.utils.deepClone(this.actor.system.spellInfo);

        for (const spellType of ['arcane', 'divine']) {
            // set spell cast level to 0
            dataBundle.level[spellType].value = 0;
            // iterate over each level of spell reset to 0

            Object.values(dataBundle.slots[spellType].value).forEach((value, spellLevel) => {
                dataBundle.slots[spellType].value[spellLevel] = 0;
            });
        }

        // go through each class and add in spell slots for levelIndex
        for (const classEntry of this.actor.classes) {
            const currentRanks = Object.values(classEntry.system.ranks);
            const maxLevelIndex = classEntry.system.advancement.length - 1;
            if (maxLevelIndex >= 0) {
                for (const spellType of ['arcane', 'divine']) {
                    // set "effective cast level"
                    if (dataBundle.level[spellType].value < currentRanks[maxLevelIndex].casterlevel[spellType]) {
                        dataBundle.level[spellType].value = currentRanks[maxLevelIndex].casterlevel[spellType];
                    }

                    // iterate over each level of spell and add slots in total
                    for (
                        let spellLevel = 0;
                        spellLevel < Object.values(dataBundle.slots[spellType].value).length;
                        spellLevel++
                    ) {
                        // // spell slots will change for this
                        // if (dataBundle.slots[spellType].value[spellLevel] &&
                        //   dataBundle.slots[spellType].value[spellLevel] != currentRanks[maxLevelIndex][spellType][spellLevel]) {
                        //   // force the slot to be expanded on character sheet
                        //   this.actor.setFlag("world", `memslotview.${spellType}.${spellLevel}`, true);
                        // }

                        dataBundle.slots[spellType].value[spellLevel] += currentRanks[maxLevelIndex][spellType][spellLevel];
                    }
                }
            }
        }

        await this.actor.update({ 'system.spellInfo': dataBundle });
    }

    /**
     *
     * Reconfigure attributes for class/level change
     *
     * @param {*} dataBundle
     * @param {*} levelIndex
     * @returns
     */
    async _reconfigurePsionics() {
        // #psionic
        let actor = this.actor;
        let curPSP = actor.system.psionics.psp.base || 0;
        let curPSP_Atk = actor.system.psionics.pspattack.base || 0;
        let curPSP_Def = actor.system.psionics.pspdefense.base || 0;
        let newPSP = 0;
        let disciplines = 0;
        let sciences = 0;
        let devotions = 0;
        let defenseModes = 0;
        let isPsionic = false;
        const usePsionicsV1 = game.settings.get('ars', 'usePsionicsV1');

        // Iterate through the actor's classes
        for (const classEntry of actor.classes) {
            const ranks = foundry.utils.deepClone(classEntry.system.ranks);
            const maxLevelIndex = classEntry.system.advancement.length - 1;
            const index = Math.max(0, maxLevelIndex);
            const curRank = ranks[index];
            isPsionic = classEntry.system.isPsionic;

            if (!isPsionic) continue;

            const generateStartingPSP = ranks[0]?.psionic?.psp === 0;
            const resetPSP = curRank?.psionic?.psp !== 0;

            disciplines += Number(curRank?.psionic?.disciplines || 0);
            sciences += Number(curRank?.psionic?.sciences || 0);
            devotions += Number(curRank?.psionic?.devotions || 0);
            defenseModes += Number(curRank?.psionic?.defenseModes || 0);

            if (resetPSP) {
                curPSP = curRank?.psionic?.psp || curPSP;
            } else {
                // 1e
                if (usePsionicsV1) {
                    const psiStrength = generateStartingPSP
                        ? (await ARSPsionics.generatePsionicStrength(actor)).psionicStrength
                        : curPSP_Atk;
                    curPSP_Atk = psiStrength;
                    curPSP_Def = psiStrength;
                }
                // 2e
                else {
                    newPSP = generateStartingPSP
                        ? ARSPsionics.getInherentPotential(actor)
                        : ARSPsionics.gainPSPsOnLevelUp(actor);
                    curPSP += newPSP;
                }
            }

            ranks[index].psionic.psp = usePsionicsV1 ? curPSP_Atk : curPSP;
            await classEntry.update({ 'system.ranks': ranks });
        }

        // Update actor's psionic data
        await actor.update({
            'system.psionics.isPsionic': isPsionic,
            'system.psionics.psp.base': curPSP,
            'system.psionics.psp.value': curPSP,
            'system.psionics.pspattack.base': curPSP_Atk,
            'system.psionics.pspattack.value': curPSP_Atk,
            'system.psionics.pspdefense.base': curPSP_Def,
            'system.psionics.pspdefense.value': curPSP_Def,
            'system.psionics.disciplines': disciplines,
            'system.psionics.sciences': sciences,
            'system.psionics.devotions': devotions,
            'system.psionics.defenseModes': defenseModes,
        });

        // console.log('actor.js _reconfigurePsionics', { disciplines, sciences, devotions, defenseModes });
    }

    async handleDroppedBundle(bundle) {
        console.log('actor-sheet.js handleDroppedBundle', { bundle });
        await this.handleCurrencyCopy(bundle.system.currency);
        let itemList = bundle.system.itemList;
        if (itemList.length) {
            let itemsData = await Promise.all(
                itemList.map(async (i) => {
                    return {
                        item: await utilitiesManager.getItem(i.id),
                        quantity: i.count,
                    };
                })
            );
            itemsData = itemsData.filter((i) => i.item); // remove undefined/null
            await this.handleItemsCopy(itemsData);
        }
    }

    async handleDroppedLootable(lootable) {
        await this.handleCurrencyCopy(lootable.system.currency);
        let itemsData = lootable.inventory.map((i) => {
            return {
                item: i,
                quantity: i.system.quantity,
            };
        });
        await this.handleItemsCopy(itemsData);
    }

    async handleItemsCopy(itemsData) {
        const createSubItems = [];
        if (itemsData.length) {
            itemsData.map((i) => {
                const newItemData = foundry.utils.deepClone(i.item.toObject());
                // set the number of items
                newItemData.system.quantity = parseInt(i.quantity);
                newItemData.system.sourceUuid = i.item.uuid;
                if (newItemData) createSubItems.push(newItemData);
            });

            if (createSubItems.length) {
                await this.actor.createEmbeddedDocuments('Item', createSubItems);
            }
        }
    }

    async handleCurrencyCopy(currency) {
        Object.keys(currency).forEach((coin) => {
            if (currency[coin] > 0) {
                let currentCoin = parseInt(this.actor.system.currency[coin]);
                if (isNaN(currentCoin)) {
                    currentCoin = 0;
                }
                this.actor.update({
                    [`system.currency.${coin}`]: currentCoin + parseInt(currency[coin]),
                });
            }
        });
    }

    /**
     * Disable any fields that are overridden by active effects and display an informative tooltip.
     * @param {jQuery} html  The sheet's rendered HTML.
     * @protected
     */
    _disableOverriddenFields(html) {
        for (const [key, value] of Object.entries(foundry.utils.flattenObject(this.actor.overrides))) {
            // todo: lets find a way to record the original unmodified value - pre-effect
            const negMod = typeof value === 'number' && value < 0;
            const control = html.find(`input[name="${key}"], select[name="${key}"]`);
            control.addClass('glow-box').attr({ disabled: true, 'data-tooltip': 'ARS.ActiveEffectOverrideWarning' });
        }
    }
} // end actor-sheet
