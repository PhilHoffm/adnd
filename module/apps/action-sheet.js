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
            height: "auto",
            actionId: undefined
        });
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
}
