import { OSRICActorSheet } from "./actor-sheet.js";
import * as diceManager from "../dice/dice.js";
import { onManageActiveEffect, prepareActiveEffectCategories } from "../effect/effects.js";
import * as actionManager from "../apps/action.js";
import * as utilitiesManager from "../utilities.js";
import * as debug from "../debug.js"
export class OSRICNPCSheet extends OSRICActorSheet {

    /** @override */
    static get defaultOptions() {
        return mergeObject(super.defaultOptions, {
            classes: ["osric", "sheet", "actor", "npc"],
            template: "systems/osric/templates/actor/npc-sheet.hbs",
            actor: this.actor, // for actor access in character-sheet.hbs
            width: 550,
            height: 900,
            // height: "auto",
            tabs: [{ navSelector: ".sheet-tabs", contentSelector: ".sheet-body", initial: "main" }]
        });
    }

    /** @override */
    get template() {
        // //TODO Add lootable sheet for npcs
        if (!this.actor.isOwner || !game.user.isGM) {
            if (this.canLoot) {
                debug.log("actor-sheet.js template using npc-loot-sheet")
                this.position.width = 500;
                this.position.height = 500;
                return `systems/osric/templates/actor/npc-loot-sheet.hbs`;
            } else {
                debug.log("actor-sheet.js template using npc-limited-sheet")
                return `systems/osric/templates/actor/npc-limited-sheet.hbs`;
            }
        }

        return `systems/osric/templates/actor/npc-sheet.hbs`;
    }

    /** @override */
    get title() {
        if (this.canLoot) {
            const actorName = this.token?.name ?? this.actor.name;
            if (this.actor.isDead) {
                return `${actorName} [DEAD]`; // `;
            } else {
                return actorName;
            }
        }
        return super.title;
    }

}