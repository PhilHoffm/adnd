import { ARS } from '../config.js';
import * as utilitiesManager from '../utilities.js';
import { ARSDice } from '../dice/dice.js';
import { isControlActive, isAltActive, isShiftActive } from '../utilities.js';
import * as dialogManager from '../dialog.js';
import * as debug from '../debug.js';

import { ARSActorSheetV2 } from './actor-sheetv2.mjs';


export class ARSCharacterSheetV2 extends ARSActorSheetV2 {

    /** @override */
    static get defaultOptions() {
        return foundry.utils.mergeObject(super.defaultOptions, {
            classes: ['ars', 'sheet', 'actor', 'character', 'character-sheet'],
            template: 'systems/ars/templates/actor/character-sheet.hbs',
            // template: "systems/ars/templates/actor/character-sheet.hbs",
            actor: this.actor, // for actor access in character-sheet.hbs
            width: 625,
            height: 789,
            // height: "auto",
            tabs: [{ navSelector: '.sheet-tabs', contentSelector: '.sheet-body', initial: 'main' }],
        });
    }

}