import { ARS } from '../config.js';
import * as utilitiesManager from '../utilities.js';
import { ARSDice } from '../dice/dice.js';
import { isControlActive, isAltActive, isShiftActive } from '../utilities.js';
import * as dialogManager from '../dialog.js';
import * as debug from '../debug.js';

import { ARSActorSheetV2 } from './actor-sheetv2.mjs';

export class ARSCharacterSheetV2 extends ARSActorSheetV2 {
    static DEFAULT_OPTIONS = {
        classes: ['ars', 'sheetv2', 'actorv2', 'characterv2', 'character-sheetv2'],
        window: {
            title: 'ARS.sheet.actor.character',
            icon: 'fas fa-hero',
            resizable: true,
            width: 625,
            height: 790,
            contentClasses: ['character-sheetv2-content'],
        },
        actions: {},
    };

    static PARTS = {
        header: { template: 'systems/ars/templates/actor/character-header-sheetv2.hbs' },
        navbar: { template: 'systems/ars/templates/actor/actor-navbar-sheetv2.hbs' },
        combatheader: { template: 'systems/ars/templates/actor/actor-combat-sheetv2.hbs' },

        main: { template: 'systems/ars/templates/actor/tabs/actor-maintab-sheetv2.hbs', scrollable: ['scrollable'] },
        combat: { template: 'systems/ars/templates/actor/tabs/actor-combattab-sheetv2.hbs', scrollable: ['scrollable'] },
        spells: { template: 'systems/ars/templates/actor/tabs/actor-spellstab-sheetv2.hbs', scrollable: ['scrollable'] },
        psionics: { template: 'systems/ars/templates/actor/tabs/actor-psionicstab-sheetv2.hbs', scrollable: ['scrollable'] },
        effects: { template: 'systems/ars/templates/actor/tabs/actor-effectstab-sheetv2.hbs', scrollable: ['scrollable'] },
        items: { template: 'systems/ars/templates/actor/tabs/actor-itemstab-sheetv2.hbs', scrollable: ['scrollable'] },
        proficiencies: {
            template: 'systems/ars/templates/actor/tabs/actor-proficienciestab-sheetv2.hbs',
            scrollable: ['scrollable'],
        },
        details: { template: 'systems/ars/templates/actor/tabs/actor-detailstab-sheetv2.hbs', scrollable: ['scrollable'] },
        description: {
            template: 'systems/ars/templates/actor/tabs/actor-descriptiontab-sheetv2.hbs',
            scrollable: ['scrollable'],
        },

        footer: { template: 'systems/ars/templates/actor/actor-footer.hbs' },
    };

    static TABS = {
        primary: {
            tabs: [
                {
                    id: 'main',
                    icon: 'fas fa-dice-d20',
                    label: 'ARS.sheet.actor.character',
                    tooltip: 'ARS.sheet.actor.tooltip.character',
                },
                {
                    id: 'combat',
                    icon: 'fas fa-swords',
                    label: 'ARS.sheet.actor.combat',
                    tooltip: 'ARS.sheet.actor.tooltip.combat',
                },
                {
                    id: 'spells',
                    icon: 'fas fa-book-reader',
                    label: 'ARS.sheet.actor.spells',
                    tooltip: 'ARS.sheet.actor.tooltip.spells',
                },
                {
                    id: 'psionics',
                    icon: 'fas fa-file-alt',
                    label: 'ARS.sheet.actor.psionics',
                    tooltip: 'ARS.sheet.actor.tooltip.psionics',
                },
                {
                    id: 'effects',
                    icon: 'fas fa-bolt',
                    label: 'ARS.sheet.actor.effects',
                    tooltip: 'ARS.sheet.actor.tooltip.effects',
                },
                {
                    id: 'items',
                    icon: 'fas fa-treasure-chest',
                    label: 'ARS.sheet.actor.items',
                    tooltip: 'ARS.sheet.actor.tooltip.items',
                },
                {
                    id: 'proficiencies',
                    icon: 'fas fa-fist-raised',
                    label: 'ARS.sheet.actor.proficiencies',
                    tooltip: 'ARS.sheet.actor.tooltip.proficiencies',
                },
                {
                    id: 'details',
                    icon: 'fas fa-cog',
                    label: 'ARS.sheet.actor.details',
                    tooltip: 'ARS.sheet.actor.tooltip.details',
                },
                {
                    id: 'description',
                    icon: 'fas fa-feather',
                    label: 'ARS.sheet.actor.description',
                    tooltip: 'ARS.sheet.actor.tooltip.description',
                },
            ],
            initial: 'main',
        },
    };

    async _prepareContext(options) {
        console.log('ARSCharacterSheetV2 _prepareContext', { options });
        const context = await super._prepareContext(options);
        // Add any additional context properties here if needed
        return context;
    }

    async _onRender(context, options) {
        console.log('ARSCharacterSheetV2 _onRender', { context, options });
        await super._onRender(context, options);
        // Add any additional listeners or logic here if needed

        // Drag and Drop
        new foundry.applications.ux.DragDrop.implementation({
            dragSelector: '.item.item-entry',
            dropSelector: '.character-sheetv2-content',
            permissions: {
                dragstart: (event, target) => this._canDragStart(event, target),
                drop: (event, target) => this._canDrop(event, target),
            },
            callbacks: {
                drop: this._onDrop.bind(this),
                dragstart: this._onDragStart.bind(this),
            },
        }).bind(this.element);
    }

    _canDrop() {
        return this.isOwner;
    }
    _canDragStart() {
        return this.isOwner;
    }

    _onDrop(event, target) {
        console.log('ARSCharacterSheetV2 _onDrop', { event, target });
        const data = event.dataTransfer.getData('text/plain');
        const itemId = data.split('|')[1];
        const item = this.actor.items.get(itemId);
        // if (item) {
        //     this.actor.deleteEmbeddedDocuments('Item', [itemId]);
        //     this.actor.createEmbeddedDocuments('Item', [item.toObject()]);
        // }
    }

    _onDragStart(event, target) {
        console.log('ARSCharacterSheetV2 _onDragStart', { event, target });
        const itemId = event.currentTarget.dataset.itemId;
        const item = this.actor.items.get(itemId);
        if (item) {
            event.dataTransfer.setData('text/plain', `item|${itemId}`);
        }
    }
}
