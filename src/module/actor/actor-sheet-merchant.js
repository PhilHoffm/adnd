// import { ARSActorSheet } from './actor/actor-sheet.js';
// import { ARSNPCSheet } from './actor-sheet-npc.js';
import * as utilitiesManager from '../utilities.js';
import * as dialogManager from '../dialog.js';
export class ARSMerchantSheet extends foundry.appv1.sheets.ActorSheet {
    constructor(options = {}) {
        super(options);
        this.customer = {
            actor: undefined,
            user: undefined,
        };
    }
    //TODO: prototype work for merchant

    /**
     * Specify the path to the HTML template.
     */
    static get defaultOptions() {
        return foundry.utils.mergeObject(super.defaultOptions, {
            classes: ['ars', 'sheet', 'actor', 'merchant-sheet', 'merchant'],
            template: 'systems/ars/templates/actor/merchant-sheet.hbs',
            width: 600,
            height: 'auto',
            actor: this.actor,
            secrets: [],
            scrollY: ['.item-list'],
            tabs: [
                {
                    navSelector: '.sheet-tabs',
                    contentSelector: 'section.sheet-body',
                    initial: 'buy',
                },
            ],
            dragDrop: [
                {
                    dragSelector: '.item-sellable',
                },
            ],
        });
    }

    _canDragStart(event) {
        return false;
    }
    _canDragDrop(event) {
        return game.user.isGM;
    }

    /** override to capture close  */
    close(options) {
        // find any apps entries for this and remove it
        const apps = this.customer?.actor?.apps;
        if (apps) {
            for (const [id, app] of Object.entries(apps)) {
                if (app === this) {
                    delete apps[id];
                    // break;
                }
            }
        }

        this.customer.user = undefined;
        this.customer.actor = undefined;

        return super.close(options);
    }

    /** override to set customer.actor  */
    async render(force = false, options = {}) {
        if (!this.customer.actor) {
            this.customer.actor = await dialogManager.selectTradingActor(this);
            if (!this.customer.actor) return false;
            this.customer.actor.apps[this.appId] = this;
        }

        return super.render(force, options);
    }
    /**
     * Get the data for the Merchant Actor Sheet.
     */
    async getData() {
        const context = super.getData();
        context.isGM = game.user.isGM;
        context.isDM = game.user.isDM;
        context.actor = this.actor;
        context.customer = this.customer.actor;
        //
        this.sellingList = this.calculateItemCosts(
            'sell',
            this.actor.system.market.canSell,
            this.actor.items,
            this.actor.system.markup.sell,
            this.actor.system.market.sellTypes
        );
        context.items = this.sellingList;

        // customer items
        this.playerItems = this.calculateItemCosts(
            'buy',
            this.actor.system.market.canBuy,
            this.customer.actor.inventoryCarried,
            this.actor.system.markup.buy,
            this.actor.system.market.buyTypes
        );

        // Add all ARS item types for the buyTypes selector
        context.itemTypes = game.ars.config.itemTypes;
        context.itemTypes = {
            ...context.itemTypes,
            all: 'All',
            armor: 'Armor',
            weapon: 'Weapon',
            potion: 'Potion',
            spell: 'Spell',
            magic: 'Magic',
        };
        // Sort the object by key
        context.itemTypes = Object.fromEntries(Object.entries(context.itemTypes).sort(([a], [b]) => a.localeCompare(b)));

        // Ensure buyTypes is always an array
        if (!Array.isArray(context.actor.system.market.buyTypes)) {
            context.actor.system.market.buyTypes = [];
        }

        context.playerItems = this.playerItems;
        return context;
    }

    // async _updateObject(event, formData) {
    //     console.log('_updateObject', { event, formData });
    //     // Convert buyTypes checkboxes to array
    //     if (Array.isArray(formData['system.market.buyTypes'])) {
    //         // already array
    //     } else if (formData['system.market.buyTypes']) {
    //         formData['system.market.buyTypes'] = [formData['system.market.buyTypes']];
    //     } else {
    //         formData['system.market.buyTypes'] = [];
    //     }
    //     await this.object.update(formData);
    // }

    /**
     * Calculate the costs of each item using markup and sort them.
     *
     * @param {string} costType - The type of cost calculation ('sell' or 'buy').
     * @param {boolean} canMarket - Indicates whether the market can process the items (e.g., market.canSell or market.canBuy).
     * @param {Array} items - The list of items to process.
     * @param {number} markup - The percentage markup to apply to item costs.
     * @param {Array} [typeFilter] - Optional. Restricts the calculation to specific types or subtypes (e.g., buyTypes or sellTypes).
     * @returns {Array} A sorted list of items with calculated costs and their sellability.
     */
    calculateItemCosts(costType = 'sell', canMarket, items, markup, typeFilter = undefined) {
        function sortByItemName(arr) {
            return arr.sort((a, b) => {
                const nameA = a.item.name.toUpperCase();
                const nameB = b.item.name.toUpperCase();
                if (nameA < nameB) return -1;
                if (nameA > nameB) return 1;
                return 0;
            });
        }
        function calculateMarkupPrice(cost, markupPercent) {
            const markupDecimal = markupPercent / 100;
            const markupAmount = cost * markupDecimal;
            return cost + markupAmount;
        }

        // If typeFilter not provided, try to get from actor (prefer sellTypes if markup is sell, buyTypes otherwise)
        if (!typeFilter) {
            ui.notifications.error('No typeFilter provided, using default');
            return items;
        }
        // Ensure typeFilter is an array
        if (!Array.isArray(typeFilter)) typeFilter = [];

        const sellingList = [];
        for (const item of items) {
            // Check type/subtype against typeFilter
            const type = item.system?.attributes?.type;
            const subtype = item.system?.attributes?.subtype;
            let allowed = false;
            let hidden = false;
            if (typeFilter.includes('all')) allowed = true;
            else if (type && typeFilter.includes(type)) allowed = true;
            else if (subtype && typeFilter.includes(subtype)) allowed = true;
            else if (!type && !subtype && typeFilter.includes('other')) allowed = true;
            else if (typeFilter.includes(item.type)) allowed = true;
            else if (typeFilter.includes('magic') && item.isMagic && item.isIdentified) allowed = true;

            // temporary value for hidden items so can * them for GM to know they are hidden normally (he can see them)
            if (!allowed && game.user.isGM) {
                hidden = true;
                allowed = true;
            }

            // Only GM can see everything in sell
            if (costType == 'sell' && game.user.isGM) allowed = true;
            else if (item.type === 'currency') allowed = false;

            if (!allowed) continue;

            const cost = Math.round(calculateMarkupPrice(item.system.cost.value, markup));
            // let GM always sell/buy but others abide by settings
            const marketable = canMarket ? (item.system.quantity > 0 && cost > 0) || game.user.isGM : game.user.isGM;
            sellingList.push({ item, cost, marketable, hidden });
        }
        return sortByItemName(sellingList);
    }

    //** get actor to place item on */
    #getTargetActor() {
        const token = canvas.tokens.controlled?.[0];
        let actor = game.user.character;
        if (token && token.isOwner) {
            actor = token.actor;
        }
        return actor;
    }

    /**
     * Activate event listeners for the Merchant Actor Sheet.
     */
    activateListeners(html) {
        super.activateListeners(html);
        // Add additional listeners for Merchant specific actions
        html.find('.item-buy').click((event) => this._onBuyItemButtonClick.bind(this)(event));
        html.find('.item-take').click((event) => this._onTakeItemButtonClick.bind(this)(event));
        html.find('.item-remove').click((event) => this._onItemRemoveClick.bind(this)(event));

        html.find('.item-sell').click((event) => this._onSellItemButtonClick.bind(this)(event));

        // html.find('.set-buy-markup').change((event) => this._onSetBuyMarkup.bind(this)(event));
        // html.find('.set-sell-markup').change((event) => this._onSetSellMarkup.bind(this)(event));

        // item-view, used for pack items in memorization-slots
        html.find('.merchant-items .item-sellable').click((event) => this._onViewItem(event, 'merchant'));

        html.find('.player-items .item-sellable').click((event) => this._onViewItem(event, 'customer'));

        html.find('.item-quantity-control').click(this.#setItemQuantity.bind(this));

        // Setup dynamic add/remove for a market type list (buy or sell)
        const setupMarketTypeControls = (type) => {
            const select = html.find(`.item-type-select-${type}`);
            const addBtn = html.find(`.add-${type}-type`);

            addBtn.on('click', async () => {
                const selected = select.val();
                const current = this.actor.system.market[`${type}Types`] || [];

                if (selected && !current.includes(selected)) {
                    const updated = [...current, selected];
                    await this.actor.update({ [`system.market.${type}Types`]: updated });
                    this.render();
                }
            });

            html.on('click', `.remove-${type}-type`, async (ev) => {
                const key = $(ev.currentTarget).closest('[data-key]').data('key');
                const current = this.actor.system.market[`${type}Types`] || [];
                const updated = current.filter((k) => k !== key);
                await this.actor.update({ [`system.market.${type}Types`]: updated });
                this.render();
            });
        };

        setupMarketTypeControls('sell');
        setupMarketTypeControls('buy');
    }

    async _onViewItem(event, type) {
        // if (game.user.isGM) {
        const element = event.currentTarget;
        const li = element.closest('li');
        const itemId = li.dataset.itemId;
        let actor = this.actor;
        let entry = this.sellingList.find((ent) => ent.item.id == itemId);
        if (type == 'customer') {
            entry = this.playerItems.find((ent) => ent.item.id == itemId);
            actor = this.customer.actor;
        }

        if (!entry?.item) {
            ui.notifications.error(`Item cannot be found in ${actor.name} inventory.`);
            return;
        }
        entry.item.sheet.render(true);
        // }
    }
    /**
     * Handle buy item button clicks.
     */
    async _onBuyItemButtonClick(event) {
        event.preventDefault();
        // Handle the buy item button click
        const element = event.currentTarget;
        const li = element.closest('li');
        const itemId = li.dataset.itemId;
        const entry = this.sellingList.find((ent) => ent.item.id == itemId);
        // const item = this.actor.getEmbeddedDocument('Item', itemId);
        if (entry) {
            if (this.customer.actor != this.actor) {
                const count = await utilitiesManager.purchaseItem(
                    this.customer.actor,
                    entry.item,
                    true,
                    entry.cost,
                    entry.item.system.quantity,
                    undefined,
                    this.actor
                );
                if (count) {
                    this.#reduceQuantity(entry.item, count, false);
                }
            } else {
                ui.notifications.error('Cannot trade with self');
            }
        }
    }

    async #reduceQuantity(item, count, deleteEmpty = false) {
        console.trace('#reduceQuantity', { item, count, deleteEmpty });
        if (item.system.quantity != -1) {
            let newTotal = item.system.quantity - count;
            if (newTotal > 0 || (newTotal <= 0 && !deleteEmpty)) {
                // item.update({ 'system.quantity': newTotal });
                const update = { 'system.quantity': newTotal };

                await utilitiesManager.runAsGM({
                    sourceFunction: 'actor-sheet-merchant.js #reduceQuantity',
                    operation: 'itemUpdate',
                    user: game.user.id,
                    targetTokenId: item.actor.getToken()?.id,
                    targetActorId: item.actor.id,
                    targetActorUuid: item.actor.uuid,
                    targetItemId: item.id,
                    update,
                });
            } else if (deleteEmpty) {
                await utilitiesManager.runAsGM({
                    sourceFunction: 'actor-sheet-merchant.js #reduceQuantity',
                    operation: 'deleteEmbeddedDocuments',
                    user: game.user.id,
                    targetTokenId: item.actor.getToken()?.id,
                    targetActorId: item.actor.id,
                    targetActorUuid: item.actor.uuid,
                    targetItemId: item.id,
                });
            }
        }
    }

    async _onTakeItemButtonClick(event) {
        console.log('_onTakeItemButtonClick', { event });
        event.preventDefault();
        // Handle the take item button click
        const element = event.currentTarget;
        const li = element.closest('li');
        const itemId = li.dataset.itemId;
        const entry = this.sellingList.find((ent) => ent.item.id == itemId);
        if (entry) {
            // const actor = this.#getTargetActor();
            if (this.customer.actor != this.actor) {
                const count = await utilitiesManager.purchaseItem(
                    this.customer.actor,
                    entry.item,
                    false,
                    entry.cost,
                    entry.item.system.quantity
                );
                if (count) {
                    this.#reduceQuantity(entry.item, count, false);
                }
            } else {
                ui.notifications.error('Cannot trade with self');
            }
        }
    }
    /**
     * Handle sell item button clicks.
     */
    async _onSellItemButtonClick(event) {
        console.log('_onSellItemButtonClick', { event });
        event.preventDefault();
        // Handle the sell item button click
        const element = event.currentTarget;
        const li = element.closest('li');
        // const itemUuid = li.dataset.itemUuid;
        const itemId = li.dataset.itemId;
        // get item details from actor selling
        const entry = this.playerItems.find((ent) => ent.item.id == itemId);
        // const item = this.actor.getEmbeddedDocument('Item', itemId);
        if (entry) {
            if (this.customer.actor != this.actor) {
                const count = await dialogManager.getQuantity(
                    0,
                    entry.item.system.quantity,
                    1,
                    `Sell how many ${entry.item.name} (max: ${entry.item.system.quantity}) ?`,
                    `Selling Item`,
                    `Sell`,
                    'Cancel'
                );
                if (count > 0) {
                    const numberTaken = await utilitiesManager.purchaseItem(
                        this.actor,
                        entry.item,
                        true,
                        entry.cost,
                        -1,
                        count,
                        this.customer.actor
                    );
                    const currentCount = entry.item.system.quantity;
                    const newCount = currentCount - numberTaken;
                    if (newCount <= 0) {
                        this.customer.actor.deleteEmbeddedDocuments('Item', [entry.item.id]);
                    } else {
                        entry.item.update({ 'system.quantity': newCount });
                    }
                }
            } else {
                ui.notifications.error('Cannot trade with self');
            }
        }
    }

    /**
     * Remove a item from merchant so its no longer for sale
     *
     * @param {*} event
     */
    async _onItemRemoveClick(event) {
        const element = event.currentTarget;
        const li = element.closest('li');
        const itemId = li.dataset.itemId;
        const entry = this.sellingList.find((ent) => ent.item.id == itemId);
        if (entry.item) {
            if (await dialogManager.confirm(`Remove ${entry.item.name} from merchant?`, 'Remove Sale Item')) {
                this.actor.deleteEmbeddedDocuments('Item', [entry.item.id]);
            }
        }
    }

    /**
     * Edit quantity directly from list
     *
     * @param {*} event
     * @returns
     */
    async #setItemQuantity(event) {
        const element = event.currentTarget;
        const li = element.closest('li');
        const itemId = li.dataset.itemId;
        const entry = this.sellingList.find((ent) => ent.item.id == itemId);
        if (entry) {
            const item = entry.item;
            const oldValue = item.system.quantity;
            const newValue = await dialogManager.getQuantity(
                -1,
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
                { item }
            );
        }
    }
}
