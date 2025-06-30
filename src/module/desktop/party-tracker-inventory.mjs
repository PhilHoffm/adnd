import { ARS } from '../config.js';
// import * as effectManager from '../effect/effects.js';
import * as utilitiesManager from '../utilities.js';
import * as uiUtilities from '../utilities/ui.mjs';
import * as dialogManager from '../dialog.js';
import { isControlActive } from '../utilities.js';
const { ApplicationV2, HandlebarsApplicationMixin, TemplateApplication } = foundry.applications.api;

export class ARSPartyInventoryBrowswer extends HandlebarsApplicationMixin(ApplicationV2) {
    constructor(app) {
        super(app);
        this.items = [];
    }

    static DEFAULT_OPTIONS = {
        id: 'party-inv-browser-sheet',
        classes: ['ars', 'party-inv-browser'],
        window: {
            icon: 'fas fa-box-open',
            title: 'ARS.party.partyInventory',
            width: 1200,
            height: 950,
            minimizable: true,
            resizable: true,
        },
        scrollY: ['.filter-list', '.item-list'],
    };

    static PARTS = {
        body: { template: 'systems/ars/templates/apps/party-inventory-browser.hbs' },
        footer: { template: 'templates/generic/form-footer.hbs' },
    };

    async _prepareContext(options) {
        // data.documentTypes = ['all', ...game.system.documentTypes.Item];
        const docTypes = ['all', ...Object.keys(game.system.documentTypes.Item)];
        const documentTypes = docTypes.reduce((acc, type) => {
            acc[type] = utilitiesManager.capitalize(type);
            return acc;
        }, {});

        // Get all actors in the party sheet
        const partyMembers = game.settings.get('ars', 'partyMembers');
        let partyInventory = [];

        for (let _actor of partyMembers) {
            _actor = game.actors.get(_actor.id);
            for (let item of _actor.inventoryItems) {
                let name = item.name;
                let id = item.id;
                let type = item.type;
                let img = item.img;
                let identified = item.system.attributes.identified;
                let magic = item.system.attributes.magic;
                let location = item.system.location.state;
                let quantity = item.system.quantity;
                let weight = item.system.weight || 0;
                let existingItem = partyInventory.find((invItem) => invItem.name === name);

                if (!existingItem) {
                    existingItem = {
                        img: img,
                        ids: [],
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

                existingItem.ids.push(id);
                existingItem.weight += weight;
                existingItem.total += quantity;

                if (!existingItem.owners[_actor.id]) {
                    existingItem.owners[_actor.id] = {
                        actorId: _actor.id,
                        actorName: _actor.name,
                        itemId: id,
                        quantity: 0,
                    };
                }
                existingItem.owners[_actor.id].quantity += item.system.quantity;
            }
        }

        partyInventory.forEach((item) => {
            item.strOwnerTotals = Object.values(item.owners)
                .map(
                    ({ actorId, actorName, itemId, quantity }) =>
                        `<a class="party-inv-actor-item" data-id="${actorId}" data-item-id="${itemId}">${actorName} ${quantity}</a>`
                )
                .join(', ');
        });

        return {
            documentTypes,
            this: this,
            filters: this.filters,
            game: game,
            config: ARS,
            isGM: game.user.isGM,
            items: partyInventory,
        };
    }

    async _onRender(context, options) {
        await super._onRender(context, options);
        const html = $(this.element);

        let selFilter = html.find('.sel_inventory_filter'),
            txtSearch = html.find('#txt_inventory_search_party'),
            btnRefresh = html.find('.refresh-list'),
            btnIdenfifyAll = html.find('.id-all'),
            btnDeleteAll = html.find('.delete-all'),
            buttonsBulkActions = html.find('.btn-bulk-actions'),
            btnQuickNav = html.find('.party-inv-actor-item'),
            itemBulkSelect = html.find('.item-image'),
            btnItemPreview = html.find('.item-preview');

        const strFilter = window.partyInvFilter || 'none';
        const strSearch = window.partyInvSearchQuery || '';

        // filter
        selFilter
            .change(function () {
                const filter = this.value;
                uiUtilities.filterHelper(html, filter);
                window.partyInvFilter = filter;
                txtSearch.keyup();
            })
            .val(strFilter);

        // search
        txtSearch
            .keyup(function () {
                const searchQuery = this.value;
                const filter = selFilter.val();
                window.partyInvSearchQuery = searchQuery;
                uiUtilities.searchHelper(html, searchQuery, filter);
            })
            .val(strSearch);

        // on load - if data from previous session, use it and trigger a filter/search
        uiUtilities.filterHelper(html, strFilter);
        uiUtilities.searchHelper(html, strSearch, strFilter);

        // quick navigate to item
        btnQuickNav.click(function () {
            utilitiesManager.navToItem(this);
        });

        // rebuild party inventory
        btnRefresh.click(() => {
            delete window.partyInvFilter;
            delete window.partyInvSearchQuery;
            this.render(true);
        });

        // bulk select
        window.bulkItemSelection = [];
        itemBulkSelect.click(function (event) {
            if (isControlActive()) {
                event.stopImmediatePropagation();
                const itemRow = $(this).parent();
                if (itemRow.hasClass('lock-selection')) {
                    return;
                }
                const itemIds = itemRow.attr('data-item-ids');
                const highlight = `item-row-selection-highlight`;
                if (window.bulkItemSelection?.includes(itemIds)) {
                    window.bulkItemSelection = window.bulkItemSelection?.filter((id) => id !== itemIds);
                    itemRow.removeClass(highlight);
                } else {
                    window.bulkItemSelection?.push(itemIds);
                    itemRow.addClass(highlight);
                }
                buttonsBulkActions.toggleClass('enabled', window.bulkItemSelection?.length > 0);
            }
        });

        // bulk id
        btnIdenfifyAll.click(async () => {
            for (const itemList of window.bulkItemSelection) {
                const deleteItems = itemList.split(',');
                for (const itemId of deleteItems) {
                    const partyMembers = game.settings.get('ars', 'partyMembers');
                    for (let actor of partyMembers) {
                        actor = game.actors.get(actor.id);
                        const item = await actor.items.get(itemId);
                        if (item) {
                            await item.update({ 'system.attributes.identified': true });
                            console.log(`Item ${item.name} Indentified from actor ${actor.name}.`);
                        }
                    }
                }
            }
            this.render(true);
        });

        // bulk delete
        btnDeleteAll.click(async () => {
            for (const itemList of window.bulkItemSelection) {
                const deleteItems = itemList.split(',');
                for (const itemId of deleteItems) {
                    const partyMembers = game.settings.get('ars', 'partyMembers');
                    for (let actor of partyMembers) {
                        actor = game.actors.get(actor.id);
                        const item = actor.items.get(itemId);
                        if (item) {
                            await actor.deleteEmbeddedDocuments('Item', [itemId]);
                            console.log(`Item ${item.name} deleted from actor ${actor.name}.`);
                        }
                    }
                }
            }
            this.render(true);
        });

        // the following will only work when the row represents a SINGLE ITEM - you cannot edit a collection of items,
        btnItemPreview.click((event) => {
            let element = event.currentTarget,
                li = $(element.closest('li')),
                ids = (li.attr('data-item-ids') || '').split(',');
            if (ids.length === 1) {
                let link = li.find('a.party-inv-actor-item'),
                    actorId = link.attr('data-id'),
                    actor = game.party.members.get(actorId),
                    itemId = link.attr('data-item-id'),
                    item = actor.getEmbeddedDocument('Item', itemId),
                    editable = isControlActive();
                if (!item) {
                    ui.notifications.error(`Item cannot be found in inventory.`);
                    return;
                }
                item.sheet.render(true, {
                    editable: editable,
                });
            } else {
                ui.notifications.error(`Item cannot be previewed. Owned by multiple characters.`);
            }
        });
    }
}
