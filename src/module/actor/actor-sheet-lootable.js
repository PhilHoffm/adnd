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
            template: "systems/osric/templates/actor/lootable-sheet.hbs",
            actor: this.actor, // for actor access in character-sheet.hbs
            // width: 550,
            // height: 500,
            height: "auto",
            // tabs: [{ navSelector: ".sheet-tabs", contentSelector: ".sheet-body", initial: "main" }]
        });
    }


    /** @override */
    get template() {
        if (!this.actor.isOwner || !game.user.isGM) {
            if (this.canLoot) {
                return "systems/osric/templates/actor/lootable-sheet.hbs";
            } else {
                return `systems/osric/templates/actor/lootable-limited-sheet.hbs`;
            }
        }
        return `systems/osric/templates/actor/lootable-sheet.hbs`;
    }

    /** @override */
    get title() {
        const actorName = this.token?.name ?? this.actor.name;
        if (this.canLoot) return `${actorName} [LOOT]`; // `;
        return super.title;
    }

    get canLoot() {
        return this.actor.isLootable && !this.actor.isOwner;
    }

    // give pcs limited view if lootable
    get permission() {
        debug.log("actor-sheet-lootable.js 1")
        if (game.user.isGM || !this.actor.isLootable) {
            debug.log("actor-sheet-lootable.js 2")
            return super.permission;
        }
        debug.log("actor-sheet-lootable.js 3")
        return Math.max(super.permission, 1);
    }


}