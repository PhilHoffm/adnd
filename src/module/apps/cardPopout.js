import * as chatManager from '../chat.js';
import * as utilitiesManager from '../utilities.js';

export class ARSCardPopout extends Application {
    constructor(context, options = {}) {
        console.log('ARSCardPopout constructor', { context, options });

        super(options);
        this.item = context.item;
        this.context = foundry.utils.deepClone(context);
        this.actor = context.sourceActor;
        this.token = context.sourceToken;

        this.position.left = context.event.clientX;
        this.position.top = context.event.clientY;

        console.log('ARSCardPopout constructor', this);
    }

    /** @override */
    static get defaultOptions() {
        return mergeObject(super.defaultOptions, {
            classes: ['ars'],
            height: '450',
            width: '330',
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
        return `${this.item.type}_${this.item.id}`;
    }
    get title() {
        return `(${this.actor.name}) ${utilitiesManager.capitalize(this.item.type)}: ${this.item.name}`;
    }

    get template() {
        let hbsfile = this.constructor.cardTemplate['action'];
        try {
            hbsfile = this.constructor.cardTemplate[this.item.type] ?? this.constructor.cardTemplate['action'];
        } catch (err) {
            console.error(`cardPopout.js template error: ${err}`);
        }
        return hbsfile;
    }
    async getData() {
        let context = await super.getData();
        this.context.isPopout = true;
        context = mergeObject(context, this.context);

        context.itemDescription = await TextEditor.enrichHTML(this.item.system.description, { async: true });
        context.itemDescriptionTrunc = await TextEditor.enrichHTML(this.item.system.description, { async: true });

        // console.log('cardPopout.js ', { context }, this);
        return context;
    }

    activateListeners(html) {
        super.activateListeners(html);
        html.on('click', '.chatCard-expand-view', chatManager._onToggleCardDescription);
        html.on('click', '.card-buttons button', chatManager.chatAction);
    }
}
