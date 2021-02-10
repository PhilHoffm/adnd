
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
        let data = super.getData();
        data.config = CONFIG.OSRIC;
        return data;
    }

    async _updateObject(event, formData) {
        console.log('action-effect-config.js', "_updateObject", "event", event);
        console.log('action-effect-config.js', "_updateObject", "formData", formData);
        // const actionId = this.options.actionId;
        // const item = this.object;

        // let dataUpdate = duplicate(item.data.data.actions);

        // for (const [key, value] of Object.entries(formData)) {
        //     setProperty(dataUpdate[actionId], key, value);
        // }

        // // now set all the changes just made on the item.
        // await item.update({ "data.actions": dataUpdate });

        // // render after the changes for possible dynamic options using handlebars 
        // this.render();
    }


}  