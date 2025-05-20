import { ARS } from '../config.js';
import * as utilitiesManager from '../utilities.js';
import * as dialogManager from '../dialog.js';
import { ARSDice } from '../dice/dice.js';
import { isControlActive, isAltActive, isShiftActive } from '../utilities.js';
import * as debug from '../debug.js';
import { ARSNPCSheetV2 } from './actor-sheet-npcv2.mjs';

export class ARSMerchantSheetV2 extends ARSNPCSheetV2 {
    constructor(options = {}) {
        super(options);
        this.customer = {
            actor: undefined,
            user: undefined,
        };
    }

    static DEFAULT_OPTIONS = {
        classes: ['ars', 'sheet', 'actor', 'merchant-sheet', 'merchant'],
        window: {
            icon: 'fas fa-shopping-cart',
            title: 'ARS Merchant Sheet',
            resizable: true,
            width: 600,
            height: 'auto',
        },
        scrollY: ['.item-list'],
        // tabs: [
        //     {
        //         navSelector: '.sheet-tabs',
        //         contentSelector: 'section.sheet-body',
        //         initial: 'buy',
        //     },
        // ],
        // dragDrop: [
        //     {
        //         dragSelector: '.item-sellable',
        //     },
        // ],
    };

    static PARTS = {
        body: { template: 'systems/ars/templates/actor/merchant-sheet.hbs' },
    };

    _canDragStart(event) {
        return false;
    }
    _canDragDrop(event) {
        return game.user.isGM;
    }

    async close(options) {
        // find any apps entries for this and remove it
        const apps = this.customer?.actor?.apps;
        if (apps) {
            for (const [id, app] of Object.entries(apps)) {
                if (app === this) {
                    delete apps[id];
                }
            }
        }
        this.customer.user = undefined;
        this.customer.actor = undefined;
        return super.close(options);
    }

    async render(force = false, options = {}) {
        if (!this.customer.actor) {
            this.customer.actor = await dialogManager.selectTradingActor(this);
            if (!this.customer.actor) return false;
            this.customer.actor.apps[this.appId] = this;
        }
        return super.render(force, options);
    }

    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        context.isGM = game.user.isGM;
        context.isDM = game.user.isDM;
        context.actor = this.actor;
        context.customer = this.customer.actor;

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

    /**
     * Calculate the costs of each item using markup and sort them.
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

        if (!typeFilter) {
            ui.notifications.error('No typeFilter provided, using default');
            return items;
        }
        if (!Array.isArray(typeFilter)) typeFilter = [];

        const sellingList = [];
        for (const item of items) {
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

            if (!allowed && game.user.isGM) {
                hidden = true;
                allowed = true;
            }
            if (costType == 'sell' && game.user.isGM) allowed = true;
            else if (item.type === 'currency') allowed = false;

            if (!allowed) continue;

            const cost = Math.round(calculateMarkupPrice(item.system.cost.value, markup));
            const marketable = canMarket ? (item.system.quantity > 0 && cost > 0) || game.user.isGM : game.user.isGM;
            sellingList.push({ item, cost, marketable, hidden });
        }
        return sortByItemName(sellingList);
    }

    #getTargetActor() {
        const token = canvas.tokens.controlled?.[0];
        let actor = game.user.character;
        if (token && token.isOwner) {
            actor = token.actor;
        }
        return actor;
    }

    async _onRender(context, options) {
        await super._onRender(context, options);
        const html = $(this.element);

        html.find('.item-buy').click((event) => this._onBuyItemButtonClick(event));
        html.find('.item-take').click((event) => this._onTakeItemButtonClick(event));
        html.find('.item-remove').click((event) => this._onItemRemoveClick(event));
        html.find('.item-sell').click((event) => this._onSellItemButtonClick(event));
        html.find('.merchant-items .item-sellable').click((event) => this._onViewItem(event, 'merchant'));
        html.find('.player-items .item-sellable').click((event) => this._onViewItem(event, 'customer'));
        html.find('.item-quantity-control').click(this.#setItemQuantity.bind(this));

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
    }

    async _onBuyItemButtonClick(event) {
        event.preventDefault();
        const element = event.currentTarget;
        const li = element.closest('li');
        const itemId = li.dataset.itemId;
        const entry = this.sellingList.find((ent) => ent.item.id == itemId);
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
        if (item.system.quantity != -1) {
            let newTotal = item.system.quantity - count;
            if (newTotal > 0 || (newTotal <= 0 && !deleteEmpty)) {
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
        event.preventDefault();
        const element = event.currentTarget;
        const li = element.closest('li');
        const itemId = li.dataset.itemId;
        const entry = this.sellingList.find((ent) => ent.item.id == itemId);
        if (entry) {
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

    async _onSellItemButtonClick(event) {
        event.preventDefault();
        const element = event.currentTarget;
        const li = element.closest('li');
        const itemId = li.dataset.itemId;
        const entry = this.playerItems.find((ent) => ent.item.id == itemId);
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
