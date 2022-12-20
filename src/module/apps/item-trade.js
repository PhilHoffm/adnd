import { OSRIC } from '../config.js';
import * as diceManager from "../dice/dice.js";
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
            template: "systems/osric/templates/apps/time-trade.hbs",
            width: 700,
            height: 830,
            scrollY: [".filter-list", ".item-list"],
        });
    }

    /** @override */
    async getData() {
        const data = await super.getData();

        data.this = this;
        data.filters = this.filters;
        data.game = game;
        data.config = OSRIC;

        // console.log("item-trade.js getData", { data })
        return data;
    }

    /** @override */
    activateListeners(html) {
        super.activateListeners(html);
    }

    /** @override to add item population */
    async _render(force = false, options = {}) {
        return super._render(force, options);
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

}