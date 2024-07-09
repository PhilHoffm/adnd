import { ARS } from '../config.js';
import * as utilitiesManager from '../utilities.js';
import * as dialogManager from '../dialog.js';
import * as debug from '../debug.js';
import * as initLibrary from '../library.js';

export class ARSItemBrowserManager {
    static addItemBrowserButton(app, html) {
        // console.log('item-browser.js addBrowserButton', { app, html });
        if (app.id == 'compendium' || app.id == 'items' || app.id == 'items-popout' || app.id == 'compendium-popout') {
            const browserButton = $(
                `<button class='item-browser' data-tooltip='Browse Items'> ` +
                    `<i class='fas fa-shopping-basket'></i>` +
                    `Item Browser` +
                    `</button>`
            );

            browserButton.click(function (env) {
                console.log('item-browser.js browserButton', { env });
                if (!game.ars.ui.itembrowser) {
                    ui.notifications.warn(`Item browser is loading data...please wait.`);
                    // return;
                    game.ars.ui = {
                        itembrowser: new ARSItemBrowser(),
                    };
                }
                if (game.ars.ui?.itembrowser._getTargetOfItem()) {
                    game.ars.ui.itembrowser.render(true);
                } else {
                    if (!game.user.isGM)
                        ui.notifications.error(`Must control an actor or select token to aquire items.`);
                    else game.ars.ui.itembrowser.render(true);
                }
            });

            // html.find(".directory-header").append(browserButton);
            html.find('.header-search').before(browserButton);
        }
    }
}

export class ARSItemBrowser extends Application {
    constructor(app) {
        super(app);
        this.items = [];

        // Initialize filters object with default values and optional listOptions for future implementation
        this.initFilters();
    }

    /**
     * Initialize filters object
     * - The idea behind listOptions (not used right now) is that we might add a dropdown instead of free form text
     * - Each time a filter is run, it would build the dropdown based on that field's options
     * - But, free form gives the option to use regex so... not sure, will see
     */
    initFilters() {
        this.filters = {
            type: 'item', // Filter by item type
            source: 'all', // Filter by source, default is 'All'
            general: {
                name: '', // Filter by name
                description: '', // Filter by description
            },
            spell: {
                type: {
                    value: '', // Filter by spell type
                },
                level: {
                    value: '1', // Filter by spell level, default is '1'
                    listOptions: [], // Optional listOptions for future implementation
                },
                sphere: {
                    value: '', // Filter by spell sphere
                    listOptions: [], // Optional listOptions for future implementation
                },
                school: {
                    value: '', // Filter by spell school
                    listOptions: [], // Optional listOptions for future implementation
                },
            },
            weapon: {
                'attack.type': {
                    value: '', // Filter by weapon attack type
                    listOptions: [], // Optional listOptions for future implementation
                },
                'damage.normal': {
                    value: '', // Filter by weapon normal damage
                    listOptions: [], // Optional listOptions for future implementation
                },
                'damage.type': {
                    value: '', // Filter by weapon damage type
                    listOptions: [], // Optional listOptions for future implementation
                },
            },
            armor: {
                'protection.type': {
                    value: '', // Filter by armor protection type
                    listOptions: [], // Optional listOptions for future implementation
                },
                'protection.ac': {
                    value: '', // Filter by armor protection AC value
                    listOptions: [], // Optional listOptions for future implementation
                },
            },
            skill: {
                groups: {
                    value: '', // Filter by skill group
                    listOptions: [], // Optional listOptions for future implementation
                },
                'features.cost': {
                    value: '', // Filter by skill feature cost
                    listOptions: [], // Optional listOptions for future implementation
                },
                'features.ability': {
                    value: '', // Filter by skill feature ability
                    listOptions: [], // Optional listOptions for future implementation
                },
                'features.modifiers.formula': {
                    value: '', // Filter by skill feature modifiers formula
                    listOptions: [], // Optional listOptions for future implementation
                },
            },
            item: {
                'attributes.type': {
                    value: '', // Filter by item attribute type
                    listOptions: [], // Optional listOptions for future implementation
                },
                'attributes.subtype': {
                    value: '', // Filter by item attribute subtype
                    listOptions: [], // Optional listOptions for future implementation
                },
                'attributes.rarity': {
                    value: '', // Filter by item attribute rarity
                    listOptions: [], // Optional listOptions for future implementation
                },
            },
        };
    }

    static get defaultOptions() {
        return foundry.utils.mergeObject(super.defaultOptions, {
            resizable: true,
            minimizable: true,
            id: 'item-browser-sheet',
            classes: ['ars', 'item-browser'],
            title: 'Item Browser',
            template: 'systems/ars/templates/apps/item-browser.hbs',
            // width: 700,
            // height: 830,
            scrollY: ['.filter-list', '.item-list'],
            dragDrop: [
                {
                    dragSelector: '.item-entries .filter-name',
                    dropSelector: null,
                },
            ],
        });
    }

    /** @override */
    async getData() {
        const data = await super.getData();

        // data.documentTypes = ['all', ...game.system.documentTypes.Item];
        const docTypes = ['all', ...Object.keys(game.system.documentTypes.Item)];
        // Convert the array to an object with keys and values being the same
        data.documentTypes = docTypes.reduce((acc, type) => {
            acc[type] = utilitiesManager.capitalize(type);
            return acc;
        }, {});

        data.this = this;
        data.filters = this.filters;
        data.game = game;
        data.config = ARS;

        data.items = this.items;

        // filter item list by source
        if (this.filters.source && this.filters.source !== 'all') {
            data.items = data.items.filter((i) => {
                return (this.filters.source === 'world' && !i.pack) || i.pack === this.filters.source;
            });
        }
        // filter item list by name
        data.items = data.items.filter(
            (i) =>
                i.isIdentified &&
                (i.type === this.filters.type || this.filters.type === 'all') &&
                (!this.filters.general.name || i.name?.match(new RegExp(`${this.filters.general.name}`, 'ig')))
        );

        // if this item type has special filters...
        if (this.filters[this.filters.type]) {
            const specialFilters = this.filters[this.filters.type];
            for (const filter of Object.keys(specialFilters)) {
                const value = String(specialFilters[filter].value);
                // console.log("item-browser.js getData", { filter, value })
                if (value) {
                    data.items = data.items.filter((i) => {
                        const dataValue = foundry.utils.getProperty(i.system, filter);
                        return dataValue && String(dataValue)?.match(new RegExp(`${value}`, 'ig'));
                    });
                }
            }
        }
        // end special filters

        // const sourceList = ['All', 'World'];
        // const sources = this.items.filter(i => i.pack).forEach(m => { if (!sourceList.includes(m.pack)) sourceList.push(m.pack) });

        const sourceList = [
            { label: 'All', value: 'all' },
            { label: 'World', value: 'world' },
        ];
        const sources = this.items
            .filter((i) => i.pack)
            .forEach((m) => {
                if (!sourceList.some((obj) => obj.value === m.pack)) {
                    const pack = game.packs.get(m.pack);
                    sourceList.push({
                        label: pack.metadata.label,
                        value: m.pack,
                    });
                }
            });
        // set the source filter to a readable name
        data.filters.sourceName = sourceList.find((entry) => entry.value === this.filters.source).label || 'MISSING';

        data.sourceList = sourceList;
        // console.log("item-browser.js getData", { data })
        return data;
    }

    /** @override */
    activateListeners(html) {
        super.activateListeners(html);

        let searchEvents = html.find('.filter-item-type, .filter-name, .filter-source'),
            searchSubmit = html.find('.filter-search'),
            itemTake = html.find('.item-take'),
            itemBuy = html.find('.item-buy'),
            itemEdit = html.find('.item-edit'),
            refreshCompendiums = html.find('.refresh-compendiums');

        searchEvents.change((event) => this._searchGeneral(event));
        searchSubmit.click((event) => this._performSearch(event));
        itemTake.click((event) => this._itemTake(event));
        itemBuy.click((event) => this._itemBuy(event));
        refreshCompendiums.click(async (event) => {
            initLibrary.buildPackItemList().then(() => {
                game.ars.ui.itembrowser.render(true);
            });
        });

        // html.find('.filter-item-type').change((event) => this._searchGeneral(event));
        // html.find('.filter-name').change((event) => this._searchGeneral(event));
        // html.find('.filter-source').change((event) => this._searchGeneral(event));
        // html.find('.filter-search').click((event) => this._performSearch(event));
        // html.find('.item-take').click((event) => this._itemTake(event));
        // html.find('.item-buy').click((event) => this._itemBuy(event));
        // html.find('.item-edit').click(async (ev) => {
        itemEdit.click(async (ev) => {
            const li = $(ev.currentTarget).parents('.item');
            const itemId = li.data('id');
            const itemPack = li.data('pack');
            let item;
            if (itemPack && itemId) {
                item = await game.packs.get(itemPack).getDocument(itemId);
            } else {
                item = game.items.get(itemId);
            }
            if (!item) {
                ui.notifications.error(`Item ${itemId} cannot be found in inventory.`);
                return;
            }
            item.sheet.render(true);
        });

        // add listeners for the specific fields
        for (const tag of Object.keys(game.system.documentTypes.Item)) {
            if (this.filters[tag]) {
                const specialFilters = this.filters[tag];
                for (const filter of Object.keys(specialFilters)) {
                    const nodotsFilter = filter.replace(/\./g, '_');
                    html.find(`.filter-field-${nodotsFilter}`).change((event) => this._performSearch(event));
                }
            }
        }
    } // end activeListeners

    /** @override to add item population */
    async _render(force = false, options = {}) {
        let worldItems = [];
        if (!game?.ars?.library?.packs?.items) {
            ui.notifications.warn(`Item browser is loading pack data...please wait.`);
            return;
        }
        const packItems = game.ars.library.packs.items;
        // console.log("item-browser.js _render", { packItems });

        if (game.user.isGM) {
            worldItems = game.items.contents;
        } else {
            worldItems = game.items.contents.filter((i) => i.permission > 1);
        }
        this.items = worldItems.concat(packItems);
        this.items.sort(utilitiesManager.sortByRecordName);
        await super._render(force, options);
    }

    _searchGeneral(event) {
        // console.log("item-browser.js _searchGeneral", { event }, this)
        event.preventDefault();
        const element = event.currentTarget;
        const filterFields = element.closest('.filter-fields');

        const itemFilter = filterFields.querySelector('select[name="item-type"]')?.value;
        const sourceFilter = filterFields.querySelector('select[name="filter-source"]')?.value;
        const nameFilter = filterFields.querySelector('input[name="filter-name"]')?.value;

        if (itemFilter) {
            this.filters.type = itemFilter;
            this.filters.source = sourceFilter;
            this.filters.general.name = nameFilter;
            this.render();
        }
    }

    /**
     *
     * Apply current filters to item list
     *
     * @param {*} event
     */
    _performSearch(event) {
        console.log('item-browser.js _performSearch', { event }, this);
        event.preventDefault();
        const element = event.currentTarget;
        const filterFields = element.closest('.filter-fields');

        //special filters
        if (this.filters[this.filters.type]) {
            for (const filter of Object.keys(this.filters[this.filters.type])) {
                const nodotsFilter = filter.replace(/\./g, '_');
                const value = filterFields.querySelector(`input[name="filter-field-${nodotsFilter}"]`)?.value;
                this.filters[this.filters.type][filter].value = value;
            }
            // console.log("item-browser.js _performSearch ==>", this.filters[this.filters.type])
        }
        //

        this.render();
    }

    //** take a item */
    _itemTake(event) {
        // console.log("item-browser.js _itemTake", { event }, this)
        this._itemAquire(false, event);
    }
    //** buy a item */
    _itemBuy(event) {
        // console.log("item-browser.js _itemBuy", { event }, this)
        this._itemAquire(true, event);
    }
    async _itemAquire(buy, event) {
        event.preventDefault();
        const itemId = event.currentTarget.closest('.item').dataset.id;
        const pack = event.currentTarget.closest('.item').dataset.pack;
        console.log('item-browser.js _itemAquire', { pack, itemId });
        let item;
        if (pack) {
            console.log('item-browser.js _itemAquire 1', { pack, itemId });
            // item = await game.packs.get(pack).get(itemId);
            // after some period of time the "loaded" packs for remote users don't show any longer, this forces it.
            item = await game.packs.get(pack).getDocument(itemId);
        } else {
            console.log('item-browser.js _itemAquire 2', { pack, itemId });
            item = game.items.get(itemId);
        }

        console.log('item-browser.js _itemAquire 3', { item, buy });
        if (item) {
            const actor = this._getTargetOfItem();
            // this._aquireItem(actor, item, buy);
            utilitiesManager.purchaseItem(actor, item, buy, item.retail);
        } else {
            ui.notifications.error(`Unable to find item ${pack ? pack : ''} ${itemId}`);
        }
    }

    //** get actor to place item on */
    _getTargetOfItem() {
        const token = canvas.tokens.controlled?.[0];
        let actor = game.user.character;
        // console.log("item-browser.js _getTargetOfItem", { token, actor })
        if (token && token.isOwner) {
            actor = token.actor;
        }
        return actor;
    }
    /**
     *
     * Take or purchase a item
     *
     * @param {*} item
     * @param {Boolean} purchase
     * @returns
   async _aquireItem(actor, item, buy) {
        console.log('item-browser.js _aquireItem', { actor, item, buy });
        if (item) {
            if (actor) {
                const count = ['item', 'container', 'potion', 'weapon'].includes(item.type)
                    ? await dialogManager.getQuantity(
                          0,
                          10000,
                          1,
                          `${buy ? 'Buy' : 'Take'} how many ${item.name}?`,
                          `Aquire Item`,
                          `${buy ? 'Buy' : 'Take'}`,
                          'Cancel'
                      )
                    : 1;
                if (count && count > 0) {
                    let purchaseDetails = '';
                    let changeDetails = '';
                    if (buy) {
                        const price = item.retail * count;
                        const currency = item.system.cost.currency;
                        const purchase = utilitiesManager.calculateCopperBase(actor.currency, price, currency);
                        if (!purchase.canBuy) {
                            // if (!purchase) {
                            ui.notifications.error(
                                `${actor.name} cannot afford ${price} ${currency} for ${count} ${item.name}`
                            );
                            return;
                        } else {
                            const buyIt = await utilitiesManager.payCopperBase(actor, purchase.costBase, currency);

                            purchaseDetails = Object.entries(buyIt.spent)
                                .filter(([, value]) => value > 0)
                                .map(([currency, value]) => `${value} ${currency.toUpperCase()}`)
                                .join(', ');

                            changeDetails = Object.entries(buyIt.change)
                                .filter(([, value]) => value > 0)
                                .map(([currency, value]) => `${value} ${currency.toUpperCase()}`)
                                .join(', ');

                            ui.notifications.notify(
                                `${actor.name} purchased ${count} ${item.name} and spent ${purchaseDetails}` +
                                    (changeDetails ? ` and received ${changeDetails} in change` : '')
                            );
                            console.log(
                                'item-browser.js _aquireItem',
                                `${actor.name} purchased ${count} ${item.name} and ${purchaseDetails}` +
                                    (changeDetails ? ` and received ${changeDetails} in change` : '')
                            );
                        }
                    }
                    const itemData = item.toObject();
                    itemData.system.quantity = count;
                    const itemAquired = await actor.createEmbeddedDocuments('Item', [itemData]);
                    console.log('item-browser.js _aquireItem', { itemAquired });
                    const msg = utilitiesManager.chatMessage(
                        ChatMessage.getSpeaker({ actor: actor }),
                        `Aquired Item`,
                        `${buy ? 'Bought' : 'Took'} ${count} ${itemData.name}` +
                            (purchaseDetails ? ` and spent ${purchaseDetails}` : ``) +
                            (changeDetails ? ` and received ${changeDetails} in change` : '') +
                            '.',
                        itemData.img,
                        {
                            flags: {
                                world: {
                                    item: {
                                        itemAquired,
                                    },
                                    details: {
                                        purchased: buy,
                                        spent: purchaseDetails,
                                        change: changeDetails,
                                    },
                                },
                            },
                            rollMode: game.user.isGM ? 'selfroll' : '',
                        }
                    );
                    console.log('ITEM-BROWSER', `${actor.name} aquired ${count} ${itemData.name}.`);
                }
            } else {
                ui.notifications.error(`ERROR: Must control an actor (GM: or select token) to aquire items.`);
            }
        }
    }
     */
    /**
     * Create drag data to drop
     *
     * @param {*} event
     * @returns
     */
    _onDragStart(event) {
        const li = event.currentTarget.closest('li');
        if (!li) return;
        const itemUuid = li.getAttribute('data-uuid');
        const itemId = li.getAttribute('data-id');
        const dragData = {
            type: 'Item',
            id: itemId,
            uuid: itemUuid,
        };
        // console.log('item-browser.js _onDragStart', { itemUuid, itemId });
        event.dataTransfer.setData('text/plain', JSON.stringify(dragData));
    }

    _onDragDrop(event) {
        // console.log('item-browser.js _onDragDrop', { event });
    }
    _canDragStart(event) {
        return game.user.isGM;
    }
    _canDragDrop(event) {
        return false;
    }
}

/**
 * @summary: Defines the application for the party inventory overview modal. 
 *           This modal exposes a consolidated list of all party inventry, and provides various other workflow related information/task support.
 *           todo: bulk actions such as deleting groups, identify, move or edit
 *           todo: navigate to item by player/owner via hyperlink click on character name            
 */
export class ARSPartyInventoryBrowswer extends Application {
    constructor(app) {
        super(app);
        this.items = [];        
    }

    static get defaultOptions() {
        return foundry.utils.mergeObject(super.defaultOptions, {
            resizable: true,
            minimizable: true,
            id: 'party-inv-browser-sheet',
            classes: ['ars', 'party-inv-browser'],
            title: 'Party Inventory Browser',
            template: 'systems/ars/templates/apps/party-inventory-browser.hbs',
            width: 650,
            height: 500,
            scrollY: ['.filter-list', '.item-list']             
        });
    }

    /** @override */
    async getData() {
        const data = await super.getData();

        // data.documentTypes = ['all', ...game.system.documentTypes.Item];
        const docTypes = ['all', ...Object.keys(game.system.documentTypes.Item)];
        // Convert the array to an object with keys and values being the same
        data.documentTypes = docTypes.reduce((acc, type) => {
            acc[type] = utilitiesManager.capitalize(type);
            return acc;
        }, {});

        data.this = this;
        data.filters = this.filters;
        data.game = game;
        data.config = ARS;
        data.isGM = game.user.isGM;

        // Get all actors in the party sheet
        const partyMembers = game.settings.get('ars', 'partyMembers');

        // Initialize the inventory dictionary
        let partyInventory = [];

        // Iterate through each actor's items
        for (let _actor of partyMembers) {
            _actor = game.actors.get(_actor.id);

            for (let item of _actor.inventoryItems) {
                let name = item.name;
                let type = item.type;
                let img = item.img;
                let identified = item.system.attributes.identified;
                let magic = item.system.attributes.magic;
                let location = item.system.location.state;
                let quantity = item.system.quantity;
                let weight = item.system.weight || 0;
                let existingItem = partyInventory.find((invItem) => invItem.name === name);

                if (!existingItem) {
                    // If not, create a new entry for the item
                    existingItem = {
                        img: img,
                        name: name,
                        type: type,
                        identified: identified,
                        magic: magic,
                        location: location,
                        weight: 0,
                        total: 0,
                        owners: {},
                    };
                    partyInventory.push(existingItem);
                }

                // Accumulate weight/quantity
                existingItem.weight += weight;                
                existingItem.total += quantity;

                // Add or update the item count for the current actor
                if (!existingItem.owners[_actor.name]) {
                    existingItem.owners[_actor.name] = 0;
                }
                existingItem.owners[_actor.name] += item.system.quantity;
            }
        }

        partyInventory.forEach((item) => {
            item.strOwnerTotals = Object.entries(item.owners)
                .map(([owner, quantity]) => `${owner} ${quantity}`)
                .join(', ');
        });

        // Log the consolidated inventory to the console (or return it if needed)
        data.items = partyInventory;

        // console.log("item-browser.js getData", { data })
        return data;
    }

    /** @override */
    activateListeners(html) {
        super.activateListeners(html);

        let searchControls = html.find('.pnl_search_controls'),
            selFilter = html.find('.sel_inventory_filter'),
            txtSearch = html.find('.txt_inventory_search'),
            btnToggleSearchControls = html.find('.btn_toggle_search');

        // toggle panel
        btnToggleSearchControls.click(function () {
            searchControls.toggle();
            return false;
        });

        // filter
        selFilter.change(function () {
            const filter = this.value;
            const items = html.find('.item-list.inventory .item-entry');

            // reset
            if (filter === 'none') {
                items.css('display', '');
            } else {
                // hide all
                items.hide();

                // foreach item search match
                items.each(function () {
                    let row = $(this),
                        type = (row.attr('data-type') || '').trim().toLowerCase(),
                        isMagic = (row.attr('data-magic') || '').trim().toLowerCase() === 'true',
                        location = (row.attr('data-location') || '').trim().toLowerCase(),
                        identified = (row.attr('data-identified') || '').trim().toLowerCase() === 'true';

                    // filter
                    switch (filter) {
                        case 'weapon':
                        case 'armor':
                        case 'gear':
                        case 'container': {
                            if (type === filter) {
                                row.parents('.in-container').css('display', '');
                                row.css('display', '');
                            }
                            break;
                        }
                        case 'magic': {
                            if (isMagic) {
                                row.parents('.in-container').css('display', '');
                                row.css('display', '');
                            }
                            break;
                        }
                        case 'indentified':
                        case 'unidentified': {
                            if (filter === 'indentified' && identified) {
                                row.parents('.in-container').css('display', '');
                                row.css('display', '');
                            } else if (filter === 'unidentified' && !identified) {
                                row.parents('.in-container').css('display', '');
                                row.css('display', '');
                            }
                            break;
                        }
                        case 'unidentified': {
                            if (!identified) {
                                row.parents('.in-container').css('display', '');
                                row.css('display', '');
                            }
                            break;
                        }
                        case 'equipped':
                        case 'carried': {
                            if (filter === 'equipped' && location === 'equipped') {
                                row.parents('.in-container').css('display', '');
                                row.css('display', '');
                            } else if (filter === 'carried' && location === 'carried') {
                                row.parents('.in-container').css('display', '');
                                row.css('display', '');
                            }
                            break;
                        }
                    }
                });
            }

            // always trigger a keyup on search
            txtSearch.keyup();
        });

        // search
        txtSearch.keyup(function () {
            // search string
            const searchQuery = this.value;
            const filter = selFilter.val();

            // get all items - if filter is on, filter list items by type!
            let items = html.find('.item-list.inventory .item-entry');
            if (filter !== 'none') {
                items = items.filter(`[data-type="${filter}"]`);
            }

            // reset
            if (searchQuery === '') {
                items.css('display', '');
            }

            // search query
            else {
                // hide all
                items.hide();

                // foreach item - search match
                items.each(function () {
                    const row = $(this);
                    const name = (row.attr('data-name') || '').trim().toLowerCase();

                    // name includes query, expose item
                    if (name.includes(searchQuery)) {
                        row.parents('.in-container').css('display', '');
                        row.css('display', '');
                    }
                });
            }
        });
    } // end activeListeners

    /** @override to add item population */
    async _render(force = false, options = {}) {
        await super._render(force, options);
    }
}
