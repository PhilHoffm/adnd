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
        console.log("combat.js", "nextRound", this);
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

        // allows all to roll initiative
        this.resetAll();

        //TODO check for systemsetting that doesn't want to re-roll each round?
        const combatantIds = this.combatants.reduce((arr, c) => {
            // filter just NPCs?
            if (!c.actor.hasPlayerOwner) {
                arr.push(c._id);
            } else {
                //TODO reset PC initiative to 0?
                // setDefeatedStatus(c);
                // c.initiative = 0;
            }
            return arr;
        }, []);

        // this forces npcs to auto-roll initiative
        await this.rollInitiative(combatantIds, { messageOptions: { create: false, rollMode: 'blindroll' } });
        // end reroll section

        return this.update({ round: this.round + 1, turn: turn }, { advanceTime });
    }
}