import * as debug from "./debug.js"
export class OSRICCombat extends Combat {

    /**
     * Sort initiative lowest to highest
     * 
     * @param {Token} a 
     * @param {Token} b 
     */
    _sortCombatants(a, b) {
        // return ((a.initiative > b.initiative) ? 1 : -1);
        const ia = Number.isNumeric(a.initiative) ? a.initiative : 9999;
        const ib = Number.isNumeric(b.initiative) ? b.initiative : 9999;
        const ascendingInitiative = game.settings.get("osric", "InitiativeAscending");
        let ci = ascendingInitiative ? ia - ib : ib - ia;
        if (ci !== 0) return ci;
        let [an, bn] = [a.token?.name || "", b.token?.name || ""];
        let cn = an.localeCompare(bn);
        if (cn !== 0) return cn;
        return a.tokenId - b.tokenId;
    }

    /**
 * @override to force rolling initiative each round in combat.*
 * 
 */
    async nextRound() {
        console.log("combat.js nextRound", this);
        let turn = 0;
        if (this.settings.skipDefeated) {
            turn = this.turns.findIndex(t => {
                return !(t.defeated ||
                    t.actor?.effects.find(e => e.getFlag("core", "statusId") === CONFIG.Combat.defeatedStatusId));
            });
            if (turn === -1) {
                ui.notifications.warn(game.i18n.localize("COMBAT.NoneRemaining"));
                turn = 0;
            }
        }
        let advanceTime = Math.max(this.turns.length - this.data.turn, 1) * CONFIG.time.turnTime;
        advanceTime += CONFIG.time.roundTime;

        const rollInitEachRound = game.settings.get("osric", "rollInitEachRound");
        if (rollInitEachRound) {
            // allows all to roll initiative
            await this.resetAll();
            // get npcs and roll their initiative
            const npcs = this.turns.filter(t => (!t.actor || !t.players.length));
            console.log("combat.js nextRound npcs", npcs);
            await this.rollInitiative(npcs.map(t => t.id), { messageOptions: { rollMode: 'selfroll' } });
        }
        return this.update({ round: this.round + 1, turn: turn }, { advanceTime });
    }
}