export class arsBaseDataModel extends foundry.abstract.TypeDataModel {
    // _initializeSource(data, options = {}) {
    //     console.log('arsBaseDataModel _initializeSource', { data, options }, this);
    //     return super._initializeSource(data, options);
    // }

    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            migrate: new fields.BooleanField({ required: true, initial: false, default: false }),
            actionGroups: new fields.ArrayField(new fields.ObjectField()),
        };
    }
}

/**
 * Currency data schema used in actors and items
 */
export class currencyDataSchema extends arsBaseDataModel {
    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            currency: new fields.SchemaField({
                // using string because we can have formulas in
                // these for npcs not placed on map
                pp: new fields.StringField({ default: 0 }),
                gp: new fields.StringField({ default: 0 }),
                ep: new fields.StringField({ default: 0 }),
                sp: new fields.StringField({ default: 0 }),
                cp: new fields.StringField({ default: 0 }),
            }),
        };
    }
}
