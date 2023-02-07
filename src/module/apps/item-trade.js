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
            scrollY: [".filter-list", ".item-list"],
        });
    }

    /** @override */
    async getData() {
        this.actor = this._getSourceOfTrade();
        this.customer = null;

        const data = await super.getData();
        data.this = this;
        data.actor = this.actor;
        data.customer = this.customer;
        data.game = game;
        data.config = OSRIC;
        // data.tradeable = this.tradeable;
        data.tradeable = {
            merchant: this._filterTradeableInventoryTypes(this.actor.items),
            // customer: this._filterTradeableInventoryTypes(this.customer.items),
        };
        data.offer = {
            merchant: [],
            customer: [],
        }

        // console.log("item-trade.js getData", { data })
        return data;
    }

    /** @override */
    activateListeners(html) {
        super.activateListeners(html);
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
    _filterTradeableInventoryTypes(inventory) {
        return inventory.filter(function (item) {
            return OSRIC.inventoryTypes.includes(item.type);
        });
    }

}