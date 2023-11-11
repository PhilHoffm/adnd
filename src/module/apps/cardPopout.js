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

        this.actionGroup = context.actionGroup;
        this.actionGroupData = context.actionGroupData;
        this.actionGroups = context.actionGroups;
        this.actions = context.actions;

        let cardType = this.item?.type;
        if (context.type) cardType = context.type;

        this.properCard = {
            type: cardType,
            id: this?.item ? this.item.id : this.actor.id,
            name: this.item ? this.item.name : this?.actionGroup,
            description: this.item ? this.item.system.description : context?.actionGroupData?.description,
        };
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
        return `${this.properCard.type}_${this.properCard.id}`;
    }
    get title() {
        return `[${this.actor.name}] ${utilitiesManager.capitalize(this.properCard.type)}: ${this.properCard.name}`;
    }

    get template() {
        let hbsfile = this.constructor.cardTemplate['action'];
        try {
            hbsfile = this.constructor.cardTemplate[this.properCard.type] ?? this.constructor.cardTemplate['action'];
        } catch (err) {
            console.error(`cardPopout.js template error: ${err}`);
        }
        return hbsfile;
    }
    async getData() {
        let context = await super.getData();
        this.context.isPopout = true;
        context = mergeObject(context, this.context);

        // if there is a source item we want to override the description and use that.
        if (this.item?.system?.description && context.actionGroupData) {
            context.itemDescription = await TextEditor.enrichHTML(this.item.system.description, { async: true });
            context.actionGroupData.description = await TextEditor.enrichHTML(this.properCard.description, { async: true });
        } else if (context?.actionGroupData?.description)
            context.actionGroupData.description = await TextEditor.enrichHTML(this.properCard.description, { async: true });
        else context.itemDescription = await TextEditor.enrichHTML(this.properCard.description, { async: true });

        // context.itemDescriptionTrunc = await TextEditor.enrichHTML(this.item.system.description, { async: true });

        // console.log('cardPopout.js ', { context }, this);
        return context;
    }

    activateListeners(html) {
        super.activateListeners(html);
        html.on('click', '.chatCard-expand-view', chatManager._onToggleCardDescription);
        html.on('click', '.card-buttons button', chatManager.chatAction);
    }
}
