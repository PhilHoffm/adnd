import { OSRICActorSheet } from "./actor-sheet.js";
import * as diceManager from "../dice/dice.js";
import { onManageActiveEffect, prepareActiveEffectCategories } from "../effect/effects.js";
import * as actionManager from "../apps/action.js";
import * as utilitiesManager from "../utilities.js";
import * as debug from "../debug.js"

/**
 * //TODO make lootable actor/item
 * 
 * This class will be used as chests, bags/etc
 * 
 */
export class OSRICLootableSheet extends OSRICActorSheet {

    /** @override */
    static get defaultOptions() {
        return mergeObject(super.defaultOptions, {
            classes: ["osric", "sheet", "actor", "lootable"],
            template: "systems/osric/templates/actor/npc-loot-sheet.hbs",
            actor: this.actor, // for actor access in character-sheet.hbs
            width: 550,
            height: 500,
            // height: "auto",
            // tabs: [{ navSelector: ".sheet-tabs", contentSelector: ".sheet-body", initial: "main" }]
        });
    }


    /** @override */
    get template() {
        return `systems/osric/templates/parts/actor/npc/npc-loot-sheet.hbs`;
    }
}