import { OSRICActorSheet } from "./actor-sheet.js";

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
}