import { OSRIC } from '../config.js';
import { DiceManager } from "../dice/dice.js";
import * as utilitiesManager from "../utilities.js";
import * as dialogManager from "../dialog.js";
import * as debug from "../debug.js"


function _getTradeCustomer() {
    const token = canvas.tokens.controlled?.[0];
    return token?.actor;
}
//** get actor to place item on */
function _getSourceOfTrade() {
    // const token = canvas.tokens.controlled?.[0];
    let actor = game.user.character;
    // console.log("item-trade.js _getTargetOfItem", { token, actor })
    // if (token && token.isOwner) {
    //     actor = token.actor;
    // }
    return actor;
}

export function addTradeButton(app, html) {
    console.log("item-trade.js addTradeButton", { app, html })
    const tradeButton = $(`<button class='item-trade' title='Trade Items'> ` +
        `<i class='	fas fa-retweet'></i>` +
        `Trade with other Player` +
        `</button>`);

    tradeButton.click(function (env) {
        console.log("item-trade.js tradeButton", { env })
        const trader = _getSourceOfTrade();
        const customer = _getTradeCustomer();
        if (!trader) {
            ui.notifications.error(`Must control an actor to trade items.`);
        }
        if (!customer) {
            ui.notifications.error(`Must select a token to trade with.`);
        }
        const itemtrade = new OSRICItemTrade({ trader: trader, customer: customer })
        if (itemtrade) {
            itemtrade.render(true);
            game.osric.ui.itemtrade = itemtrade;
        } else {
            ui.notifications.error(`Cannot create Trade widow...`);
        }

        // if (!game.osric.ui.itemtrade) {
        //     ui.notifications.warn(`Player trading offline...`);
        //     return;
        // }
        // if (game.osric.ui.itemtrade._getSourceOfTrade()) {
        //     game.osric.ui.itemtrade.render(true);
        // } else {
        //     ui.notifications.error(`Must control an actor or select token to trade items.`);
        // }

    });

    html.find("ol#player-list").append(tradeButton);
}
export class OSRICItemTrade extends Application {
    constructor(params) {
        super(params)
        console.log("item-trade.js OSRICItemTrade constructor", { params });
        this.trader = {
            actor: params.trader,
            userId: game.user.id,
        };

        const userIds = game.users.filter(u => u.character?.id == params.customer.id);
        this.customer = {
            actor: params.customer,
            userId: userIds[0],
        };

        this.trader.actor.system.tradeInfo = {
            offer: [],
            accepted: false,
        }

        console.log("item-trade.js OSRICItemTrade this", this);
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
        console.log("item-trade.js getData this", this);

        const data = await super.getData();
        data.this = this;
        data.game = game;
        data.config = OSRIC;
        data.trader = {
            actor: this.trader.actor,
            offer: await this._buildOffers(this.trader.actor.system.tradeInfo.offer),
            inventory: this._filterTradeableInventoryTypes(this.trader.actor.items, this.trader.actor.system.tradeInfo.offer),
            accepted: this.trader.actor.system.tradeInfo.accepted,
        };
        data.customer = {
            offer: await this._buildOffers(this.customer.actor.system.tradeInfo?.offer),
            accepted: this.customer.actor.system.tradeInfo?.accepted,
        };

        // console.log("item-trade.js getData", { data })
        return data;
    }

    /** @override */
    activateListeners(html) {
        super.activateListeners(html);

        html.find('.trade-panel #trader-inventory .trader-inventory-item').click((event) => this._selectInventory(event, 'trader'));
        html.find('.trade-panel #customer-inventory .customer-inventory-item').click((event) => this._selectInventory(event, 'customer'));

        html.find('.trade-panel .trader-accept-button').click((event) => this._toggleAccepted(event, 'trader'));
        html.find('.trade-panel .customer-accept-button').click((event) => this._toggleAccepted(event, 'customer'));

        html.find('.trade-panel #trader-trade .trader-trade-item').click((event) => this._selectInventory(event, 'trader'));
        html.find('.trade-panel #customer-trade .customer-trade-item').click((event) => this._selectInventory(event, 'customer'));

        html.find('.trade-panel .trade-cancel-button').click((event) => this._cancelTrade(event));
    }

    _filterTradeableInventoryTypes(inventory, offer) {
        return inventory
            .filter(function (item) {
                return !offer.includes(item.uuid) && OSRIC.inventoryTypes.includes(item.type);
            })
            .sort(function (a, b) {
                return a.name.localeCompare(b.name);
            });
    }


    async _toggleAccepted(event, type) {
        event.preventDefault();
        // const element = event.currentTarget;
        // console.log("item-trade.js _toggleAccepted", { event, type });
        // this[type].actor.tradeInfo.accepted = !this[type].actor.tradeInfo.accepted;
        await this[type].actor.update({ 'system.tradeInfo.accepted': !this[type].actor.system.tradeInfo.accepted })
        // console.log("item-trade.js _toggleAccepted this[type].accepted", this[type].accepted);
        this.render();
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

        console.log("item-trade.js _selectInventory", { event, type, element, dataset, itemUuid });

        function toggleTradeItem(item, array) {
            const index = array.findIndex(i => i === item.uuid);
            if (index !== -1) {
                array.splice(index, 1);
            } else {
                array.push(item.uuid);
            }
        }

        const tradeItem = await fromUuid(itemUuid);
        const offerBundle = Object.values(this[type].actor.system.tradeInfo.offer)
        toggleTradeItem(tradeItem, offerBundle);
        await this[type].actor.update({
            'system.tradeInfo.offer': offerBundle,
            'system.tradeInfo.accepted': false,
        });

        // await this['customer'].actor.update({ 'tradeInfo.accepted': false })

        //TODO: update DB entry that both sides see???
        this._notifyTradeUpdate({});

        this.render();
    }


    /**
     * 
     * Clicked cancel trade button
     * 
     * @param {*} event 
     */
    async _cancelTrade(event) {
        event.preventDefault();
        if (await dialogManager.dialogConfirm(`Are you sure you want to cancel your trade?`)) {
            this._tradeCancelled();
        }
    }

    /**
     * Take array of uuids and create array of actual items
     * 
     * 
     * @param {*} itemsArray 
     * @returns 
     */
    async _buildOffers(itemsArray) {
        const items = [];
        if (!itemsArray)
            return items;

        for (const itemUuid of itemsArray) {
            const item = await fromUuid(itemUuid);
            items.push(item);
        }
        return items.sort((a, b) => { return a.name.localeCompare(b.name) });
    }

    //TODO: notify over sockets that the accept trade was changed and force reload
    async _notifyTradeUpdate(data) {
        console.log("item-trade.js _notifyTradeUpdate", { data });
        const dataPacket = {
            requestId: randomID(16),
            type: 'tradeAcceptUpdated',
            fromUser: game.user.id,
            targetUser: this.customer.userId,
            ...data
        }
        // Emit a socket event
        await game.socket.emit('system.osric', dataPacket);
    }

    //TODO: trade cancelled by someone
    _tradeCancelled() {
        ui.notifications.error(`Trade cancelled by trade partner.`);
        this.close();
    }

    //TODO: trade the items now
    async initiateTrade() {

        ui.notifications.notify(`Trade completed.`);
        this.close();
    }

}