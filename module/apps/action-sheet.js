import { onManageActiveEffect, prepareActiveEffectCategories } from "../effects.js";

/**
 * A specialized form used to select from a checklist of attributes, traits, or properties
 * @implements {FormApplication}
 */
export class ActionSheet extends FormApplication {

    /** @override */
    static get defaultOptions() {
        return mergeObject(super.defaultOptions, {
            closeOnSubmit: false,
            submitOnClose: true,
            submitOnChange: true,
            resizable: true,
            id: "action-sheet",
            classes: ["osric"],
            title: "Item Action",
            template: "systems/osric/templates/apps/action-sheet.hbs",
            width: 500,
            height: 400,
            actionId: undefined
        });
    }

    /** @override */
    activateListeners(html) {
        super.activateListeners(html);

        // Everything below here is only needed if the sheet is editable
        if (!this.options.editable) return;

        html.find(".action-control").click(this._onActionDamageOtherControl.bind(this));
    }

    /** @override */
    getData() {
        // console.log('action-sheet.js', "getData", "this", this);
        // console.log('action-sheet.js', "getData", "this.object", this.object);
        const item = this.object;
        const data = item.data;
        data.config = CONFIG.OSRIC;
        const actionId = this.options.actionId;
        const actionData = duplicate(item.data.data.actions[actionId]);

        // Prepare Active Effects
        // for (let action of item.data.actions) {
        //     action.effects = prepareActiveEffectCategories(action.effects);
        // }

        return {
            data: data,
            config: data.config,
            action: actionData,
            actionId: actionId
        }
    }

    /* -------------------------------------------- */

    /** @override */
    async _updateObject(event, formData) {
        // console.log('action-sheet.js', "_updateObject", "event", event);
        // console.log('action-sheet.js', "_updateObject", "formData", formData);
        const actionId = this.options.actionId;
        const item = this.object;

        let dataUpdate = duplicate(item.data.data.actions);

        for (const [key, value] of Object.entries(formData)) {
            setProperty(dataUpdate[actionId], key, value);
        }

        // now set all the changes just made on the item.
        await item.update({ "data.actions": dataUpdate });

        // render after the changes for possible dynamic options using handlebars 
        this.render();
    }

    async _onActionDamageOtherControl(event) {
        // console.log("_onActionDamageOtherControl", "event", event);
        event.preventDefault();
        const element = event.currentTarget;
        const dataset = element.dataset;
        const item = this.object;
        const actionId = this.options.actionId;

        // console.log("_onDamageOtherControl", "actionId", actionId);

        // let dataUpdate = duplicate(item.data.data.actions);

        let otherdmg = duplicate(item.data.data.actions[actionId].otherdmg);
        otherdmg = Object.values(otherdmg);

        if (element.classList.contains("add-damage")) {
            // console.log("_onActionDamageOtherControl", "add-damage otherdmg", otherdmg);
            let newDMG = {};
            newDMG.type = "slashing";
            newDMG.formula = "1d4";
            otherdmg.push(newDMG);

            await setProperty(item.data.data.actions[actionId], 'otherdmg', otherdmg);

            // setProperty(dataUpdate[actionId], 'otherdmg', otherdmg);
            // // now set all the changes just made on the item.
            // await item.update({ "data.actions": dataUpdate });
        }

        if (element.classList.contains("delete-damage")) {
            let index = Number(dataset.index);
            otherdmg.splice(index, 1);

            await setProperty(item.data.data.actions[actionId], 'otherdmg', otherdmg);

            // setProperty(dataUpdate[actionId], 'otherdmg', otherdmg);
            // // now set all the changes just made on the item.
            // await item.update({ "data.actions": dataUpdate });
        }

        this.render();

    }

}
