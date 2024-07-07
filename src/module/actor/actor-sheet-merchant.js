export class ARSMerchantSheet extends ARSActorSheet {
    //TODO: prototype work for merchant

    /**
     * Specify the path to the HTML template.
     */
    static get defaultOptions() {
        return mergeObject(super.defaultOptions, {
            classes: ['ars', 'sheet', 'actor', 'merchant'],
            template: 'modules/templates/actor-sheet-merchant.hbs',
            width: 600,
            height: 400,
            tabs: [{ navSelector: '.sheet-tabs', contentSelector: '.sheet-body', initial: 'description' }],
        });
    }

    /**
     * Get the data for the Merchant Actor Sheet.
     */
    getData() {
        const context = super.getData();
        context.items = this.actor.items.toObject();
        context.markup = this.actor.system.markup;
        context.playerItems = []; // populate this based on the context
        return context;
    }

    /**
     * Activate event listeners for the Merchant Actor Sheet.
     */
    activateListeners(html) {
        super.activateListeners(html);
        // Add additional listeners for Merchant specific actions
        html.find('.buy-item-button').click(this._onBuyItemButtonClick.bind(this));
        html.find('.sell-item-button').click(this._onSellItemButtonClick.bind(this));
        html.find('.set-buy-markup').change(this._onSetBuyMarkup.bind(this));
        html.find('.set-sell-markup').change(this._onSetSellMarkup.bind(this));
    }

    /**
     * Handle buy item button clicks.
     */
    _onBuyItemButtonClick(event) {
        event.preventDefault();
        // Handle the buy item button click
        const element = event.currentTarget;
        const itemId = element.dataset.itemId;
        // get item details from actor selling
        // const item = fromUuid(itemUuid);
        if (item) {
            const result = this.actor.buyItem(item);
            if (result) {
                console.log(`Bought item: ${result.item.name} for ${result.cost}`);
            }
        }
    }

    /**
     * Handle sell item button clicks.
     */
    _onSellItemButtonClick(event) {
        event.preventDefault();
        // Handle the sell item button click
        const element = event.currentTarget;
        const itemId = element.dataset.itemId;
        const item = this.actor.getOwnedItem(itemId);
        const price = this.actor.sellItem(item);
        console.log(`Sold item: ${item.name} for ${price}`);
    }

    /**
     * Handle setting buy markup.
     */
    _onSetBuyMarkup(event) {
        const value = parseFloat(event.currentTarget.value);
        this.actor.setBuyMarkup(value);
    }

    /**
     * Handle setting sell markup.
     */
    _onSetSellMarkup(event) {
        const value = parseFloat(event.currentTarget.value);
        this.actor.setSellMarkup(value);
    }
}
