import * as utilitiesManager from '../utilities.js';

export class ARSCardPopout extends Application {
    constructor(context, options = {}) {
        super(options);
        this.item = context.item;
        this.context = context;
    }

    /** @override */
    static get defaultOptions() {
        return mergeObject(super.defaultOptions, {
            classes: ['ars'],
            height: '600',
            width: '300',
            id: 'cardpopoutid',
            resizable: true,
            template: 'systems/ars/templates/chat/parts/chatCard-spell.hbs',
            title: 'Card Popout',
        });
    }

    static cardTemplate = {
        skill: 'systems/ars/templates/chat/parts/chatCard-skill.hbs',
        weapon: 'systems/ars/templates/chat/parts/chatCard-weapon.hbs',
        spell: 'systems/ars/templates/chat/parts/chatCard-spell.hbs',
        action: 'systems/ars/templates/chat/parts/chatCard-action.hbs',
        potion: 'systems/ars/templates/chat/parts/chatCard-action.hbs',
    };

    get id() {
        return `${this.item.type}_${this.item.uuid}`;
    }
    get title() {
        return `${utilitiesManager.capitalize(this.item.type)} Popout`;
    }

    get template() {
        return this.constructor.cardTemplate[this.item.type];
    }
    async getData() {
        let context = await super.getData();
        context = mergeObject(context, this.context);

        return context;
    }
}
