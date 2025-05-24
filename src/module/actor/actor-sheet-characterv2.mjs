import { ARS } from '../config.js';
import * as utilitiesManager from '../utilities.js';
import { ARSDice } from '../dice/dice.js';
import { isControlActive, isAltActive, isShiftActive } from '../utilities.js';
import * as dialogManager from '../dialog.js';
import * as debug from '../debug.js';

import { ARSActorSheetV2 } from './actor-sheetv2.mjs';

export class ARSCharacterSheetV2 extends ARSActorSheetV2 {
    static DEFAULT_OPTIONS = {
        ...super.DEFAULT_OPTIONS,
        classes: ['ars', 'sheetv2', 'actorv2', 'characterv2', 'character-sheetv2'],
        window: {
            title: 'ARS.sheet.actor.character',
            icon: 'fa fa-user',
            resizable: true,
            width: 625,
            height: 790,
            contentClasses: ['character-sheetv2-content'],
        },
        actions: {
            findClassChoice: ARSCharacterSheetV2.#characterBrowserDirector,
            findBackgroundChoice: ARSCharacterSheetV2.#characterBrowserDirector,
            findRaceChoice: ARSCharacterSheetV2.#characterBrowserDirector,
        },
    };

    /** @override */
    // leave this, it will be used in the future
    static PARTS = {
        ...super.PARTS,
    };

    /** @override */
    // leave this, it will be used in the future
    static TABS = {
        ...super.TABS,
    };

    /** @inheritdoc */
    // leave this, it will be used in the future
    _configureRenderParts(options) {
        const parts = super._configureRenderParts(options);

        if (this.document.limited) {
            // const { header, tabs, biography } = parts;
            // return { header, tabs, biography };
        }

        return parts;
    }

    /** @inheritdoc */
    // leave this, it will be used in the future
    _prepareTabs(group) {
        const tabs = super._prepareTabs(group);

        if (group === 'primary') {
        }

        return tabs;
    }

    /** @override */
    async _prepareContext(options) {
        // Use debug module for logging instead of console.log
        debug.log('ARSCharacterSheetV2', '_prepareContext', { options });
        const context = await super._prepareContext(options);
        // Add any character-specific context properties here
        return context;
    } /** @override */
    async _onRender(context, options) {
        debug.log('ARSCharacterSheetV2', '_onRender', { context, options });
        await super._onRender(context, options);

        // Add character-specific event handlers and logic here
    }
    /**
     * Open item browser for data-type as filter
     * @param {*} event
     * @param {*} target
     */
    static #characterBrowserDirector(event, target) {
        debug.log('ARSCharacterSheetV2', '_characterBrowserDirector', { event, target });
        event.preventDefault();
        const type = target.dataset.action;
        let filterString = '';
        switch (type) {
            case 'findClassChoice':
                if (this.actor.classes.length < 1) filterString = 'class';
                break;
            case 'findRaceChoice':
                if (this.actor.races.length < 1) filterString = 'race';
                break;
            case 'findBackgroundChoice':
                if (this.actor.backgrounds.length < 1) filterString = 'background';
                break;
            default:
                ui.notifications.warn(`Unknown data-type for _characterBrowserDirector (${type})`);
                break;
        }
        if (filterString) {
            if (!game.ars.ui.itembrowser) game.ars.ui.itembrowser = new ARSItemBrowser();
            game.ars.ui.itembrowser.filters.type = filterString;
            game.ars.ui.itembrowser.render(true);
        }
    }
}
