const fields = foundry.data.fields;
export class arsBaseDataModel extends foundry.abstract.TypeDataModel {
    static migrateData(source) {
        super.migrateData(source);

        if (source.hasOwnProperty('version') && (source.version === undefined || source.version === null)) {
            console.log('arsBaseDataModel migrateData version not found', { source });
            source.version = game.system.version;
            source.migrate = true;
        }
    }
    // _initializeSource(data, options = {}) {
    //     console.log('arsBaseDataModel _initializeSource', { data, options }, this);
    //     return super._initializeSource(data, options);
    // }

    // use this to use fields in dataModels in html
    // {{formGroup lightFields.animation.fields.speed choices=??? value=object.light.animation.speed}}

    static defineSchema() {
        return {
            version: new fields.StringField({
                required: true,
                nullable: true,
                initial: null,
                default: null,
                gmOnly: true,
                hint: 'Version of the data model',
                label: 'Version',
            }),
            migrate: new fields.BooleanField({
                hint: 'Flag to trigger migration process on next reload',
                label: 'Needs Migration',
                nullable: false,
                required: true,
                initial: false,
                default: false,
                gmOnly: true,
            }),
        };
    }
}

/**
 * look into "choices" option on StringField({choices: {a: 'a',b: 'b'}}) ??
 */

/**
 * Currency data schema used in actors and items
 */
export class currencyDataSchema extends arsBaseDataModel {
    static defineSchema() {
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
