import * as utilitiesManager from '../utilities.js';
import * as dialogManager from '../dialog.js';
import { ARSActorSheetV2 } from './actor-sheetv2.mjs';

export class ARSMerchantSheetV2 extends ARSActorSheetV2 {
    constructor(options = {}) {
        super(options);
        this.customer = {
            actor: undefined,
            user: undefined,
        };
    }

    static DEFAULT_OPTIONS = {
        ...super.DEFAULT_OPTIONS,
        classes: ['merchant-sheetv2'],
        window: {
            title: 'ARS.sheet.actor.merchant',
            resizable: true,
            minimizable: true,
            contentClasses: ['merchant-sheetv2-content'],
        },
        position: {
            width: 600,
            height: 'auto',
        },
        actions: {
            // Add merchant-specific actions here
        },
    };

    static PARTS = {
        ...super.PARTS,
        // Stub PARTS, replace with actual templates as needed
        header: { template: 'systems/ars/templates/actor/merchant-header-sheetv2.hbs' },
        buy: { template: 'systems/ars/templates/actor/tabs/merchant-buytab-sheetv2.hbs' },
        sell: { template: 'systems/ars/templates/actor/tabs/merchant-selltab-sheetv2.hbs', scrollable: ['.scrollable'] },
        details: {
            template: 'systems/ars/templates/actor/tabs/merchant-detailstab-sheetv2.hbs',
            scrollable: ['.scrollable'],
        },

        footer: { template: 'systems/ars/templates/actor/actor-footer.hbs' },
    };

    static TABS = {
        ...super.TABS,
        primary: {
            tabs: [
                {
                    id: 'buy',
                    icon: 'fas fa-store',
                    label: 'ARS.tabs.buy',
                    tooltip: 'ARS.tabs.buy',
                },
                {
                    id: 'sell',
                    icon: 'fas fa-treasure-chest',
                    label: 'ARS.tabs.sell',
                    tooltip: 'ARS.tabs.sell',
                },
                {
                    id: 'details',
                    icon: 'fas fa-gear',
                    label: 'ARS.sheet.actor.details',
                    tooltip: 'ARS.sheet.actor.tooltip.details',
                },
            ],
            initial: 'buy',
        },
    };

    _prepareTabs(group) {
        const tabs = super._prepareTabs(group);
        if (!game.user.isGM) {
            // Remove the sell tab for non-GM users
            delete tabs.details;
        }
        return tabs;
    }

    /** @inheritdoc */
    _configureRenderParts(options) {
        const parts = super._configureRenderParts(options);
        if (!game.user.isGM) {
            delete parts.details;
        }
        return parts;
    }

    async close(options) {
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

    /**
     * Prepare context for rendering the merchant sheet.
     * Only add merchant-specific context entries not already provided by ARSActorSheetV2 or sheet-context.mjs.
     */
    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        // Only add merchant-specific context
        context.customer = this.customer.actor;
        // Calculate selling and player items
        this.sellingList = this.calculateItemCosts(
            'sell',
            this.actor.system.market.canSell,
            this.actor.items,
            this.actor.system.markup.sell,
            this.actor.system.market.sellTypes
        );
        context.items = this.sellingList;
        this.playerItems = this.calculateItemCosts(
            'buy',
            this.actor.system.market.canBuy,
            this.customer.actor?.inventoryCarried ?? [],
            this.actor.system.markup.buy,
            this.actor.system.market.buyTypes
        );
        context.playerItems = this.playerItems;
        // Item types for selector (if not already present)
        if (!context.itemTypes) {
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
            context.itemTypes = Object.fromEntries(Object.entries(context.itemTypes).sort(([a], [b]) => a.localeCompare(b)));
        }
        if (!Array.isArray(context.actor.system.market.buyTypes)) {
            context.actor.system.market.buyTypes = [];
        }
        return context;
    }

    calculateItemCosts(costType = 'sell', canMarket, items, markup, typeFilter = undefined) {
        function sortByItemName(arr) {
            return arr.sort((a, b) => a.item.name.localeCompare(b.item.name));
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

    /**
     * SheetV2: Bind merchant-specific event listeners after render.
     * This replaces activateListeners(html) in SheetV2.
     */
    async _onRender(context, options) {
        await super._onRender(context, options);
        // const html = this.element instanceof HTMLElement ? this.element : this.element[0];
        // if (!html) return;
        const rootElement = this.element;

        // Modern DOM event listeners
        rootElement
            .querySelectorAll('.item-buy')
            .forEach((el) => el.addEventListener('click', (event) => this._onBuyItemButtonClick(event)));
        rootElement
            .querySelectorAll('.item-take')
            .forEach((el) => el.addEventListener('click', (event) => this._onTakeItemButtonClick(event)));
        rootElement
            .querySelectorAll('.item-remove')
            .forEach((el) => el.addEventListener('click', (event) => this._onItemRemoveClick(event)));
        rootElement
            .querySelectorAll('.item-sell')
            .forEach((el) => el.addEventListener('click', (event) => this._onSellItemButtonClick(event)));
        rootElement
            .querySelectorAll('.merchant-items .item-sellable')
            .forEach((el) => el.addEventListener('click', (event) => this._onViewItem(event, 'merchant')));
        rootElement
            .querySelectorAll('.player-items .item-sellable')
            .forEach((el) => el.addEventListener('click', (event) => this._onViewItem(event, 'customer')));
        rootElement
            .querySelectorAll('.item-quantity-control')
            .forEach((el) => el.addEventListener('click', this.#setItemQuantity.bind(this)));
        // Setup dynamic add/remove for a market type list (buy or sell)
        const setupMarketTypeControls = (type) => {
            const select = rootElement.querySelector(`.item-type-select-${type}`);
            const addBtn = rootElement.querySelector(`.add-${type}-type`);
            if (addBtn && select) {
                addBtn.addEventListener('click', async () => {
                    const selected = select.value;
                    const current = this.actor.system.market[`${type}Types`] || [];
                    if (selected && !current.includes(selected)) {
                        const updated = [...current, selected];
                        await this.actor.update({ [`system.market.${type}Types`]: updated });
                        this.render();
                    }
                });
            }
            rootElement.querySelectorAll(`.remove-${type}-type`).forEach((btn) => {
                btn.addEventListener('click', async (ev) => {
                    const key = btn.closest('[data-key]')?.dataset.key;
                    const current = this.actor.system.market[`${type}Types`] || [];
                    const updated = current.filter((k) => k !== key);
                    await this.actor.update({ [`system.market.${type}Types`]: updated });
                    this.render();
                });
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
                    sourceFunction: 'actor-sheet-merchantv2.mjs #reduceQuantity',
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
                    sourceFunction: 'actor-sheet-merchantv2.mjs #reduceQuantity',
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
