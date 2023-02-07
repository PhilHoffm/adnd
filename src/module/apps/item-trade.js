import { OSRIC } from '../config.js';
import { DiceManager } from "../dice/dice.js";
import * as utilitiesManager from "../utilities.js";
import * as dialogManager from "../dialog.js";
import * as debug from "../debug.js"

export function addTradeButton(app, html) {
    console.log("item-trade.js addTradeButton", { app, html })
    const tradeButton = $(`<button class='item-trade' title='Trade Items'> ` +
        `<i class='	fas fa-retweet'></i>` +
        `Trade with other Player` +
        `</button>`);

    tradeButton.click(function (env) {
        console.log("item-trade.js tradeButton", { env })
        if (!game.osric.ui.itemtrade) {
            ui.notifications.warn(`Player trading offline...`);
            return;
        }
        if (game.osric.ui.itemtrade._getSourceOfTrade()) {
            game.osric.ui.itemtrade.render(true);
        } else {
            ui.notifications.error(`Must control an actor or select token to trade items.`);
        }

    });

    html.find("ol#player-list").append(tradeButton);
}
export class OSRICItemTrade extends Application {
    constructor(app) {
        super(app)
        this.merchant = {
            actor: null,
            offer: new Map(),
            accepted: false,
        };
        this.customer = {
            actor: null,
            offer: new Map(),
            accepted: false,
        };
    }

    static get defaultOptions() {
        return mergeObject(super.defaultOptions, {
            resizable: true,
            minimizable: true,
            id: "item-trade-sheet",
            classes: ["osric", "item-trade"],
            title: "Trade",
            template: "systems/osric/templates/apps/item-trade.hbs",
            width: 700,
            height: 830,
            scrollY: [".list"],
        });
    }

    /** @override */
    async getData() {
        this.merchant.actor = this._getSourceOfTrade();
        this.customer.actor = null;

        const data = await super.getData();
        data.this = this;
        data.game = game;
        data.config = OSRIC;
        data.merchant = {
            actor: this.merchant.actor,
            offer: this.merchant.offer,
            offer: Array.from(this.merchant.offer, ([key, value]) => (value)).sort(function (a, b) { return a.name.localeCompare(b.name); }),
            inventory: this._filterTradeableInventoryTypes(this.merchant.actor.items, this.merchant.offer),
            accepted: this.merchant.accepted,
        };
        data.customer = {
            actor: this.customer.actor,
            // inventory: this._filterTradeableInventoryTypes(this.customer.actor.items, this.customer.offer),
            offer: Array.from(this.customer.offer, ([key, value]) => (value)).sort(function (a, b) { return a.name.localeCompare(b.name); }),
            accepted: this.customer.accepted,
        };

        // console.log("item-trade.js getData", { data })
        return data;
    }

    /** @override */
    activateListeners(html) {
        super.activateListeners(html);

        html.find('.trade-panel #merchant-inventory .merchant-inventory-item').click((event) => this._selectInventory(event, 'merchant'));
        html.find('.trade-panel #customer-inventory .customer-inventory-item').click((event) => this._selectInventory(event, 'customer'));

        html.find('.trade-panel #merchant-trade .merchant-trade-item').click((event) => this._selectInventory(event, 'merchant'));
        html.find('.trade-panel #customer-trade .customer-trade-item').click((event) => this._selectInventory(event, 'customer'));
    }

    //** get actor to place item on */
    _getSourceOfTrade() {
        const token = canvas.tokens.controlled?.[0];
        let actor = game.user.character;
        // console.log("item-trade.js _getTargetOfItem", { token, actor })
        if (token && token.isOwner) {
            actor = token.actor;
        }
        return actor;
    }

    /**
     * 
     * get list of items that are tradeable
     * 
     * @param {*} inventory 
     * @returns 
     */
    _filterTradeableInventoryTypes(inventory, offer) {
        return inventory
            .filter(function (item) {
                return !offer?.has(item.uuid) && OSRIC.inventoryTypes.includes(item.type);
            })
            .sort(function (a, b) {
                return a.name.localeCompare(b.name);
            });
    }


    /**
     * toggles the item in trade offer
     * 
     * @param {*} event 
     * @param {*} type 
     */
    async _selectInventory(event, type) {
        event.preventDefault();
        const element = event.currentTarget;
        const dataset = element.dataset;
        const itemUuid = dataset.uuid;

        // console.log("item-trade.js _selectInventory", { event, type, element, dataset, itemUuid });

        function toggleTradeItem(item, map) {
            if (map.has(item.uuid)) {
                map.delete(item.uuid);
            } else {
                map.set(item.uuid, item);
            }
        }

        const tradeItem = await fromUuid(itemUuid);

        toggleTradeItem(tradeItem, this[type].offer);
        this.render();
    }
}