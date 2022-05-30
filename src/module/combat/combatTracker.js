import * as dialogManager from "../dialog.js";
export class OSRICCombatTracker extends CombatTracker {

    /** @inheritdoc */
    static get defaultOptions() {
        return foundry.utils.mergeObject(super.defaultOptions, {
            id: "combat",
            template: "systems/osric/templates/sidebar/combat-tracker.hbs",
            title: "COMBAT.SidebarTitle",
            scrollY: [".directory-list"],
            height: 500,
            resizable: true,
        });
    }
    /**
     * Handle a Combatant control toggle
     * @private
     * @param {Event} event   The originating mousedown event
     */
    async _onCombatantControl(event) {
        console.log("combatTracker.js _onCombatantControl", { event });
        event.preventDefault();
        event.stopPropagation();
        const btn = event.currentTarget;
        const li = btn.closest(".combatant");
        const combat = this.viewed;
        const c = combat.combatants.get(li.dataset.combatantId);

        console.log("combatTracker.js _onCombatantControl", { combat, c }, this);

        // Switch control action
        switch (btn.dataset.control) {

            // Toggle combatant visibility
            case "toggleHidden":
                return c.update({ hidden: !c.hidden });

            // Toggle combatant defeated flag
            case "toggleDefeated":
                return this._onToggleDefeatedStatus(c);

            // Roll combatant initiative
            case "rollInitiative":
                // we do this because we reset the turn to 0 which is the 
                // "new" person with first initiative
                if (!game.user.isGM && combat.startedNewRound) {
                    ui.notifications.warn(`You cannot roll initiative once a combat round has begun, you will go last.`);
                    return;
                }
                await combat.rollInitiative([c.id]);
                return await combat.update({ turn: 0 });

            // delay turn to end of turn order +1
            case "delayTurn":
                const lastInit = combat._getLastInInitiative();
                // console.log("_onCombatantControl", c.id, combat.combatant.id);
                if (c.id == combat.combatant.id) {
                    // if the combatant and this person are the same, flip to next turn
                    await combat.nextTurn();
                }
                return combat.setInitiative(c.id, lastInit + 1)
        }
    }
}