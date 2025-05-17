import * as chatManager from '../chat.js';
import * as utilitiesManager from '../utilities.js';

export class ARSCardPopout extends Application {
    // this is for AppV2
    // export class ARSCardPopout extends HandlebarsApplicationMixin(ApplicationV2) {
    constructor(context, options = {}) {
        const _mousePosOffset = 50;
        // console.log('ARSCardPopout constructor', { context, options });
        super(options); // Ensure the parent class is designed to handle the options

        // Validating context object
        if (!context) {
            throw new Error('Context is required');
        }

        // Basic property initialization with validation
        this.item = context.item || null;
        this.context = foundry.utils.deepClone(context);
        this.actor = context.sourceActor || null;
        this.token = context.sourceToken || this.actor.getToken();

        // Additional properties
        let cardDescription = this.item ? this.item.system.description : context?.actionGroup?.description || '';

        if (context.actionV2) {
            this.actionV2 = true;
            this.actionGroup = context.actionGroup || null;
            cardDescription = this.actionGroup.description;
        } else {
            this.actionGroup = context.actionGroup || null;
            this.actionGroup = context.actionGroup || null;
            this.actionGroups = context.actionGroups || null;
            this.actions = context.actions || null;
        }

        // Streamlined conditional assignment for cardType
        let cardType = context.type || this.item?.type;

        // ProperCard setup with checks
        this.properCard = {
            type: cardType,
            id: this.item ? this.item.id : this.actor ? this.actor.id : null,
            name: this.item ? this.item.name : this.actionGroup || '',
            description: cardDescription,
        };

        if (this.token?.object && this.token.object.combatHud) {
            this.combatHud = this.token.object.combatHud;
            this.token.object.popoutCards.push(this);
        }
        // Access the global mouse position
        const mousePosition = canvas.app.renderer.events.pointer.global;

        const mouseX = mousePosition.x; // X-coordinate on the canvas
        const mouseY = mousePosition.y; // Y-coordinate on the canvas
        this.position.left = context?.event?.clientX + _mousePosOffset ?? mouseX;
        this.position.top = context?.event?.clientY + _mousePosOffset ?? mouseY;

        // console.log('ARSCardPopout constructor', this);
    }

    // //appV2 specific
    // static DEFAULT_OPTIONS = {
    //     tag: 'popoutcard',
    //     classes: ['app-ars', 'app-popoutCard'],
    //     window: {
    //         title: 'Card Popout',
    //         resizable: true,
    //         icon: 'fas fa-dragon',
    //         // contentTag: 'contentTagwhatgoesthis',
    //         contentClasses: ['ars', 'popoutCard'],
    //     },
    //     position: {
    //         width: 'auto',
    //         height: 'auto',
    //         // zIndex: number
    //     },
    // }; // end DEFAULT_OPTIONS

    // //appV2 specific
    // static PARTS = {
    //     skill: { template: 'systems/ars/templates/chat/parts/chatCard-skill.hbs' },
    //     weapon: { template: 'systems/ars/templates/chat/parts/chatCard-weapon.hbs' },
    //     spell: { template: 'systems/ars/templates/chat/parts/chatCard-spell.hbs' },

    //     //     header: { template: '' },
    //     //     tabs: { template: '' },
    //     //     description: { template: '' },
    //     //     foo: { template: '' },
    //     //     bar: { template: '' },
    // };

    // //appV2 get template... ish
    // _configureRenderOptions(options) {
    //     super._configureRenderOptions(options);
    //     // set the parts to only the proper card
    //     options.parts = [this.properCard.type];
    // }

    /** @override */
    static get defaultOptions() {
        return foundry.utils.mergeObject(super.defaultOptions, {
            classes: ['ars', 'popoutCard'],
            height: 'auto',
            // weight: 'auto',
            // height: '250',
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
        power: 'systems/ars/templates/chat/parts/chatCard-power.hbs', // #psionic
        action: 'systems/ars/templates/chat/parts/chatCard-actionV2.hbs',
        potion: 'systems/ars/templates/chat/parts/chatCard-actionV2.hbs',
    };

    get id() {
        return `${this.properCard.type}_${this.properCard.id}`;
    }
    get title() {
        return `[${this.actor.name}] ${utilitiesManager.capitalize(this.properCard.type)}: ${this.properCard.name}`;
    }

    get template() {
        let hbsfile = this.constructor.cardTemplate[`action`];
        const cardType = this.properCard.type;
        try {
            hbsfile = this.constructor.cardTemplate[cardType] ?? this.constructor.cardTemplate['action'];
        } catch (err) {
            console.error(`cardPopout.js template error: ${err}`);
        }
        return hbsfile;
    }
    async getData() {
        let context = await super.getData();
        this.context.isPopout = true;
        context = foundry.utils.mergeObject(context, this.context);

        const descriptionSource =
            this.item?.system?.description && context.actionGroup ? this.item.system.description : this.properCard.description;

        if (descriptionSource) {
            const enrichedDescription = await foundry.applications.ux.TextEditor.implementation.enrichHTML(descriptionSource, {
                async: true,
            });
            context.itemDescription = enrichedDescription;
            if (context.actionGroup) context.actionGroup.description = enrichedDescription;
        }

        if (this.item && this.item?.pack)
            this.item.packLink = await foundry.applications.ux.TextEditor.implementation.enrichHTML(
                `@Compendium[${this.item.pack}.${this.item.id}]`,
                { async: true }
            );

        if (this.item && !this.item?.isOwned)
            this.item.itemLink = await foundry.applications.ux.TextEditor.implementation.enrichHTML(`@Item[${this.item.id}]`, {
                async: true,
            });

        return context;
    }

    //appV2 "getData()"
    // async _prepareContext(options) {
    //     let context = {
    //         isPopout: true,
    //         ...this.context,
    //     };

    //     const descriptionSource =
    //         this.item?.system?.description && context.actionGroup
    //             ? this.item.system.description
    //             : this.properCard.description;

    //     if (descriptionSource) {
    //         const enrichedDescription = await foundry.applications.ux.TextEditor.implementation.enrichHTML(descriptionSource, { async: true });

    //         if (this.item?.system?.description && context.actionGroup) {
    //             context.itemDescription = enrichedDescription;
    //             context.actionGroup.description = enrichedDescription;
    //         } else {
    //             context.itemDescription = enrichedDescription;
    //         }
    //     }

    //     if (this.item && this.item?.pack)
    //         this.item.packLink = await foundry.applications.ux.TextEditor.implementation.enrichHTML(`@Compendium[${this.item.pack}.${this.item.id}]`, { async: true });

    //     if (this.item && !this.item?.isOwned)
    //         this.item.itemLink = await foundry.applications.ux.TextEditor.implementation.enrichHTML(`@Item[${this.item.id}]`, { async: true });

    //     return context;
    // }

    activateListeners(html) {
        super.activateListeners(html);

        html.find('.chatCard-expand-view').on('click', (event) =>
            chatManager._onToggleCardDescription.call(chatManager, event)
        );
        html.find('.card-buttons button').on('click', (event) => chatManager.chatAction.call(chatManager, event));
    }

    async close() {
        // this will close any popoutCards that were opened by this popout.
        if (this?.token?.object?.popoutCards) this.token.object.popoutCards.pop(this);
        return super.close();
    }
}

/**
 * ApplicationV2 of the above, untested
 */
// const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

// import * as chatManager from '../chat.js';
// import * as utilitiesManager from '../utilities.js';

// export class ARSCardPopout extends HandlebarsApplicationMixin(ApplicationV2) {
//     static DEFAULT_OPTIONS = {
//         id: 'ars-card-popout',
//         position: {
//             width: 330,
//             height: 'auto',
//         },
//         window: {
//             resizable: true,
//             title: 'Card Popout',
//             contentClasses: ['ars', 'popoutCard'],
//         },
//     };

//     static PARTS = {
//         body: { template: 'systems/ars/templates/chat/parts/chatCard-spell.hbs' }, // default; dynamic override handled in get template
//     };

//     constructor(context, options = {}) {
//         const _mousePosOffset = 50;
//         super(options);

//         if (!context) throw new Error('Context is required');

//         this.item = context.item || null;
//         this.context = foundry.utils.deepClone(context);
//         this.actor = context.sourceActor || null;
//         this.token = context.sourceToken || this.actor?.getToken();

//         let cardDescription = this.item?.system?.description || context?.actionGroup?.description || '';

//         if (context.actionV2) {
//             this.actionV2 = true;
//             this.actionGroup = context.actionGroup || null;
//             cardDescription = this.actionGroup?.description;
//         } else {
//             this.actionGroup = context.actionGroup || null;
//             this.actionGroups = context.actionGroups || null;
//             this.actions = context.actions || null;
//         }

//         const cardType = context.type || this.item?.type;

//         this.properCard = {
//             type: cardType,
//             id: this.item?.id || this.actor?.id || null,
//             name: this.item?.name || this.actionGroup || '',
//             description: cardDescription,
//         };

//         if (this.token?.object?.combatHud) {
//             this.combatHud = this.token.object.combatHud;
//             this.token.object.popoutCards.push(this);
//         }

//         const mousePosition = canvas.app.renderer.events.pointer.global;
//         this.position.left = context?.event?.clientX + _mousePosOffset ?? mousePosition.x;
//         this.position.top = context?.event?.clientY + _mousePosOffset ?? mousePosition.y;
//     }

//     static cardTemplate = {
//         skill: 'systems/ars/templates/chat/parts/chatCard-skill.hbs',
//         weapon: 'systems/ars/templates/chat/parts/chatCard-weapon.hbs',
//         spell: 'systems/ars/templates/chat/parts/chatCard-spell.hbs',
//         power: 'systems/ars/templates/chat/parts/chatCard-power.hbs',
//         action: 'systems/ars/templates/chat/parts/chatCard-actionV2.hbs',
//         potion: 'systems/ars/templates/chat/parts/chatCard-actionV2.hbs',
//     };

//     get id() {
//         return `${this.properCard.type}_${this.properCard.id}`;
//     }

//     get template() {
//         const type = this.properCard?.type ?? 'action';
//         return ARSCardPopout.cardTemplate[type] ?? ARSCardPopout.cardTemplate['action'];
//     }

//     get title() {
//         const actorName = this.actor?.name ?? 'Unknown';
//         const typeLabel = utilitiesManager.capitalize(this.properCard?.type ?? 'action');
//         const name = this.properCard?.name ?? 'Unnamed';
//         return `[${actorName}] ${typeLabel}: ${name}`;
//     }

//     async _prepareContext(options) {
//         const context = foundry.utils.mergeObject({}, this.context);
//         context.isPopout = true;

//         const descriptionSource = this.item?.system?.description && context.actionGroup
//             ? this.item.system.description
//             : this.properCard.description;

//         if (descriptionSource) {
//             const enrichedDescription = await foundry.applications.ux.TextEditor.implementation.enrichHTML(descriptionSource, { async: true });
//             context.itemDescription = enrichedDescription;
//             if (context.actionGroup) context.actionGroup.description = enrichedDescription;
//         }

//         if (this.item?.pack) {
//             context.item.packLink = await foundry.applications.ux.TextEditor.implementation.enrichHTML(
//                 `@Compendium[${this.item.pack}.${this.item.id}]`, { async: true });
//         }

//         if (this.item && !this.item?.isOwned) {
//             context.item.itemLink = await foundry.applications.ux.TextEditor.implementation.enrichHTML(
//                 `@Item[${this.item.id}]`, { async: true });
//         }

//         return context;
//     }

//    async _onRender(context, options) {
//         const html = $(this.element);
//         html.find('.chatCard-expand-view').on('click', (event) =>
//             chatManager._onToggleCardDescription.call(chatManager, event)
//         );
//         html.find('.card-buttons button').on('click', (event) =>
//             chatManager.chatAction.call(chatManager, event)
//         );
//     }

//     async close() {
//         if (this?.token?.object?.popoutCards) {
//             const index = this.token.object.popoutCards.indexOf(this);
//             if (index >= 0) this.token.object.popoutCards.splice(index, 1);
//         }
//         return super.close();
//     }
// }
