import * as debug from "../debug.js"
/**
 * A form designed for creating and editing an Active Effect on an Actor or Item entity.
 * @implements {FormApplication}
 *
 * @param {ActiveEffect} object     The target active effect being configured
 * @param {object} [options]        Additional options which modify this application instance
 */
export class OSRICActiveEffectConfig extends ActiveEffectConfig {
    // /** @override */
    // static get defaultOptions() {
    //     return mergeObject(super.defaultOptions, {
    //         classes: ["sheet", "active-effect-sheet"],
    //         title: "EFFECT.ConfigTitle",
    //         template: "templates/effects/active-effect-config.hbs",
    //         width: 560,
    //         height: "auto",
    //         tabs: [{ navSelector: ".tabs", contentSelector: "form", initial: "details" }]
    //     });
    // }

    get template() {
        return "systems/osric/templates/effects/active-effect-config.hbs";
    }

    getData() {
        const sheetData = mergeObject(super.getData(), {
            config: CONFIG.OSRIC
        });

        debug.log("active-effect-config.js getData", { sheetData })

        return sheetData;
    }


    /** @override */
    activateListeners(html) {
        super.activateListeners(html);
        html.find(".effect-change-toggleCombatOnly").click(this._toggleCombatOnly.bind(this));
    }

    async _toggleCombatOnly(event) {
        event.preventDefault();
        const element = event.currentTarget;
        const li = element.closest("li");

        const context = event.currentTarget;
        debug.log("active-effect-config.js _toggleCombatOnly", this, { event }, li.dataset, li.dataset.id, li.dataset.index)
        const changeBundle = foundry.utils.deepClone(this.document.data.changes);
        debug.log("active-effect-config.js _toggleCombatOnly", { changeBundle })
        changeBundle[li.dataset.index].inCombatOnly = !changeBundle[li.dataset.index].inCombatOnly;
        // const currentFlag = this.document.getFlag(`data.changes.${li.dataset.index}`, "osric", "inCombatOnly");
        // await this.document.setFlag(`data.changes.${li.dataset.index}`, "osric", "inCombatOnly", !currentFlag);
        await this.document.update({ 'data.changes': changeBundle });
        debug.log("active-effect-config.js _toggleCombatOnly===========>", this)
    }
}