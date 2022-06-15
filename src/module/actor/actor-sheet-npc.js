import { OSRIC } from '../config.js';
import { OSRICActorSheet } from "./actor-sheet.js";
import * as diceManager from "../dice/dice.js";
import { onManageActiveEffect, prepareActiveEffectCategories } from "../effect/effects.js";
import * as utilitiesManager from "../utilities.js";
import * as dialogManager from "../dialog.js";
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

    /** @override */
    activateListeners(html) {
        super.activateListeners(html);

        if (this.actor.isOwner) {
            html.find(".saves-recalculate").click((event) => this._recalculateSaves(event));
            html.find(".actor-npc-longrest").click(async (event) => {
                if (await dialogManager.dialogConfirm('Perform long rest?', 'Rest')) {
                    this.actor.longRest();
                } else {
                    debug.log("actor-sheet-nps.js OSRICNPCSheet FALSE CONFIRM");
                }
            });

        }
    }

    /**
     * recalculate npc's saving throws based on current hitdice value
     * 
     * @param {*} event 
     */
    async _recalculateSaves(event) {
        debug.log("actor-sheet-npc.js __recalculateSaves", { event, CONFIG }, this)
        const osricVariant = game.settings.get("osric", "osricVariant");
        const systemSaveTable = OSRIC.npcSaveTable[osricVariant];
        const hdValue = this.getEffectiveLevel();
        if (await dialogManager.dialogConfirm(`Set saves for effective HD${hdValue}?`, 'Recalculate Saves')) {
            const saveBundle = foundry.utils.deepClone(this.actor.data.data.saves);
            for (let [key, cSaveType] of Object.entries(saveBundle)) {
                saveBundle[key].value = systemSaveTable[hdValue][OSRIC.saveArrayMap[key]];
            };
            this.actor.update({ 'data.saves': saveBundle });
        } else {
            debug.log("actor-sheet-nps.js _recalculateSaves FALSE CONFIRM");
        }

    }

    /**
     * Get the effect HD level of the NPC
     * 
     * @returns 
     */
    getEffectiveLevel() {
        const hitDice = this.actor.data.data.hitdice;
        // debug.log("actor-sheet-npc.js getEffectiveLevel", { hitDice })
        const [match, ...remain] = hitDice.match(/^(\d+)(([+\-])(\d+))?/);
        let hdValue = 0;
        if (remain.length) {
            hdValue = remain[0];
            let modType = remain[2] || '';
            let modValue = remain[3] || 0;
            if (hdValue) hdValue = parseInt(hdValue);
            if (modValue) modValue = parseInt(modValue);
            // calculate bonusHD, +1 for every 4. +6 would be bonus hd 1, +8 would be bonus 2 and so on.
            const bonusHD = ((modValue - (modValue % 4)) / 4);
            debug.log("actor-sheet-npc.js getEffectiveLevel", bonusHD, (modValue % 4), (modValue - (modValue % 4)), ((modValue - (modValue % 4)) / 4));
            if (bonusHD) {
                switch (modType) {
                    case '+':
                        hdValue += bonusHD;
                        break;
                    case '-':
                        hdValue -= bonusHD;
                        break;
                }
            }
            if (hdValue > 21) hdValue = 21;
            if (hdValue < 1) hdValue = 0;
        }

        return hdValue;
    }


    /** @override to apply/manage locking lootable npc */
    async render(force, options) {
        // debug.log("actor-sheet-npc.js render", { force, options }, this)
        // when pc openes the loot window, set opened flag
        await utilitiesManager.cleanStaleSheetLocks(this);
        if (force && !game.user.isGM &&
            (!this.object.data.data.opened || this.object.data.data.opened === game.user.id)) {
            utilitiesManager.runAsGM({
                sourceFunction: 'actor-sheet-npc.js render',
                operation: 'actorUpdate',
                user: game.user.id,
                targetTokenId: this.object.token.id,
                update: { 'data.opened': game.user.id },
            });
            utilitiesManager.chatMessage(ChatMessage.getSpeaker(), 'Looting Body', `${game.user.charname} is looting ${this.object.token.name}`, this.object.token.data.img);
            super.render(force, options);
        } else if (game.user.isGM) {
            super.render(force, options);
        }
    }

} // end OSRICNPCSheet