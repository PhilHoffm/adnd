export class arsBaseDataModel extends foundry.abstract.TypeDataModel {
    // _initializeSource(data, options = {}) {
    //     console.log('arsBaseDataModel _initializeSource', { data, options }, this);
    //     return super._initializeSource(data, options);
    // }

    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            migrate: new fields.BooleanField({ required: true, initial: false, default: false }),
        };
    }
}

export class itemListSchema {
    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            uuid: new fields.StringField({ required: true }),
            sourceuuid: new fields.StringField({ required: true }),
            type: new fields.StringField({ required: true }),
            name: new fields.StringField({ required: true }),
            img: new fields.StringField({ required: true }),
            id: new fields.StringField({ required: true }),
            count: new fields.NumberField({ initial: 0, integer: true, default: 0 }),
            level: new fields.NumberField({ initial: 0, integer: true, default: 0 }),
        };
    }
}
export class itemDescriptionSchema {
    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            description: new fields.StringField({ required: true, default: '' }),
            dmonlytext: new fields.StringField({ required: true, default: '' }),
        };
    }
}

export class itemDetailsSchema {
    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            // alias: new fields.StringField({ required: true, default: '' }),
            attributes: new fields.SchemaField({
                rarity: new fields.StringField({ required: true, default: '' }),
                type: new fields.StringField({ required: true, default: '' }),
                subtype: new fields.StringField({ required: true, default: '' }),
                magic: new fields.BooleanField({ required: true, default: false }),
                properties: new fields.ArrayField(new fields.StringField()),
                skillmods: new fields.ArrayField(
                    new fields.SchemaField({
                        name: new fields.StringField({ required: true }),
                        value: new fields.NumberField({ required: true, integer: true }),
                    })
                ),
                conditionals: new fields.ArrayField(
                    new fields.SchemaField({
                        key: new fields.StringField({ required: true }),
                        value: new fields.StringField({ required: true }),
                    })
                ),
                identified: new fields.BooleanField({ default: true }),
                infiniteammo: new fields.BooleanField({ required: true, default: false }),
            }),
            charges: new fields.SchemaField({
                value: new fields.NumberField({ required: true, initial: 0, default: 0 }),
                min: new fields.NumberField({ required: true, initial: 0, default: 0 }),
                max: new fields.NumberField({ required: true, initial: 0, default: 0 }),
                reuse: new fields.StringField({ required: true, initial: 'none', default: 'none' }),
            }),
            location: new fields.SchemaField({
                state: new fields.StringField({ required: true, default: 'carried' }),
                parent: new fields.StringField({ required: true, default: '' }),
            }),
            resource: new fields.SchemaField({
                itemId: new fields.StringField({ required: true, default: '' }),
            }),
            actions: new fields.ArrayField(new fields.ObjectField()),
            quantity: new fields.NumberField({ required: true, initial: 0, default: 0 }),
            weight: new fields.NumberField({ required: true, initial: 0, default: 0 }),
            itemList: new fields.ArrayField(new fields.SchemaField({ ...itemListSchema.defineSchema() })),
            source: new fields.StringField({ required: true, default: '' }),
            xp: new fields.NumberField({ required: true, initial: 0, default: 0 }),
        };
    }
}

export class itemSoundSchema {
    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            audio: new fields.SchemaField({
                file: new fields.StringField({ required: true, default: '' }),
                volume: new fields.NumberField({ required: true, default: 0.5 }),
                effect: new fields.StringField({ required: true, default: '' }),
                success: new fields.StringField({ required: true, default: '' }),
                failure: new fields.StringField({ required: true, default: '' }),
            }),
        };
    }
}

export class itemCostSchema {
    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            cost: new fields.SchemaField({
                value: new fields.NumberField({ required: true, initial: 0, default: 0 }),
                currency: new fields.StringField({ required: true, default: 'gp' }),
            }),
        };
    }
}

export class itemDataSchema extends arsBaseDataModel {
    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            ...super.defineSchema(),
            ...itemDescriptionSchema.defineSchema(),
            ...itemDetailsSchema.defineSchema(),
            alias: new fields.StringField({ default: '' }),
        };
    }
}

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

export class actorDataSchema extends arsBaseDataModel {
    // /** @inheritdoc */
    static migrateData(source) {
        // console.log('actorDataSchema migrateData', { source });
        if (source.attributes && source.attributes.movement && !Number.isFinite(source.attributes.movement.value)) {
            console.log('actorDataSchema migrateData movement.value 1', { source }, source.attributes.movement.value);
            source.attributes.movement.text = String(source.attributes.movement.value);
            source.attributes.movement.value = Number(source.attributes.movement.value) || 0;
            source.migrate = true;
        }
        if (source.xp && !Number.isFinite(source.xp)) {
            console.log('actorDataSchema migrateData xp 1', { source }, source.xp);
            source.xp = Number(source.xp) || 0;
            source.migrate = true;
        }

        // if (!Number.isFinite(source.attributes.hp.percent)) {
        //     console.log('actorDataSchema source.attributes.hp.percent 1', { source }, source.attributes.hp.percent);
        //     source.attributes.hp.percent = Number(source.attributes.hp.percent) || 0;
        //     source.migrate = true;
        // }
    }

    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            // insert the schema bits from our base
            ...super.defineSchema(),

            power: new fields.SchemaField({
                value: new fields.NumberField({ default: 5 }),
                min: new fields.NumberField({ default: 0 }),
                max: new fields.NumberField({ default: 5 }),
            }),
            abilities: new fields.SchemaField({
                str: new fields.SchemaField({
                    value: new fields.NumberField({ require: true, initial: 9, default: 10 }),
                    percent: new fields.NumberField({ require: true, initial: 0, default: 0 }),
                }),
                dex: new fields.SchemaField({
                    value: new fields.NumberField({ require: true, initial: 9, default: 10 }),
                    percent: new fields.NumberField({ require: true, initial: 0, default: 0 }),
                }),
                con: new fields.SchemaField({
                    value: new fields.NumberField({ require: true, initial: 9, default: 10 }),
                    percent: new fields.NumberField({ require: true, initial: 0, default: 0 }),
                }),
                int: new fields.SchemaField({
                    value: new fields.NumberField({ require: true, initial: 9, default: 10 }),
                    percent: new fields.NumberField({ require: true, initial: 0, default: 0 }),
                }),
                wis: new fields.SchemaField({
                    value: new fields.NumberField({ require: true, initial: 9, default: 10 }),
                    percent: new fields.NumberField({ require: true, initial: 0, default: 0 }),
                }),
                cha: new fields.SchemaField({
                    value: new fields.NumberField({ require: true, initial: 9, default: 10 }),
                    percent: new fields.NumberField({ require: true, initial: 0, default: 0 }),
                }),
            }),
            saves: new fields.SchemaField({
                paralyzation: new fields.SchemaField({
                    value: new fields.NumberField({ required: true, initial: 20, default: 20 }),
                    label: new fields.StringField({ default: 'Needs Label' }),
                }),
                poison: new fields.SchemaField({
                    value: new fields.NumberField({ required: true, initial: 20, default: 20 }),
                    label: new fields.StringField({ default: 'Needs Label' }),
                }),
                death: new fields.SchemaField({
                    value: new fields.NumberField({ required: true, initial: 20, default: 20 }),
                    label: new fields.StringField({ default: 'Needs Label' }),
                }),
                rod: new fields.SchemaField({
                    value: new fields.NumberField({ required: true, initial: 20, default: 20 }),
                    label: new fields.StringField({ default: 'Needs Label' }),
                }),
                staff: new fields.SchemaField({
                    value: new fields.NumberField({ required: true, initial: 20, default: 20 }),
                    label: new fields.StringField({ default: 'Needs Label' }),
                }),
                wand: new fields.SchemaField({
                    value: new fields.NumberField({ required: true, initial: 20, default: 20 }),
                    label: new fields.StringField({ default: 'Needs Label' }),
                }),
                petrification: new fields.SchemaField({
                    value: new fields.NumberField({ required: true, initial: 20, default: 20 }),
                    label: new fields.StringField({ default: 'Needs Label' }),
                }),
                polymorph: new fields.SchemaField({
                    value: new fields.NumberField({ required: true, initial: 20, default: 20 }),
                    label: new fields.StringField({ default: 'Needs Label' }),
                }),
                breath: new fields.SchemaField({
                    value: new fields.NumberField({ required: true, initial: 20, default: 20 }),
                    label: new fields.StringField({ default: 'Needs Label' }),
                }),
                spell: new fields.SchemaField({
                    value: new fields.NumberField({ required: true, initial: 20, default: 20 }),
                    label: new fields.StringField({ default: 'Needs Label' }),
                }),
            }),
            spellInfo: new fields.SchemaField({
                level: new fields.SchemaField({
                    arcane: new fields.SchemaField({
                        value: new fields.NumberField({ default: 0 }),
                        bonus: new fields.NumberField({ default: 0 }),
                    }),
                    divine: new fields.SchemaField({
                        value: new fields.NumberField({ default: 0 }),
                        bonus: new fields.NumberField({ default: 0 }),
                    }),
                }),
                memorization: new fields.SchemaField({
                    arcane: new fields.ArrayField(new fields.ObjectField()),
                    divine: new fields.ArrayField(new fields.ObjectField()),
                }),
                slots: new fields.SchemaField({
                    arcane: new fields.SchemaField({
                        value: new fields.ObjectField(),
                        bonus: new fields.ArrayField(new fields.NumberField({ default: 0 })),
                    }),
                    divine: new fields.SchemaField({
                        value: new fields.ObjectField(),
                        bonus: new fields.ArrayField(new fields.NumberField({ default: 0 })),
                    }),
                }),
            }),
            attributes: new fields.SchemaField({
                ac: new fields.SchemaField({ value: new fields.NumberField({ default: 10 }) }),
                thaco: new fields.SchemaField({ value: new fields.NumberField({ default: 20 }) }),
                hp: new fields.SchemaField({
                    base: new fields.NumberField({ required: true, initial: 0, default: 0 }),
                    value: new fields.NumberField({ required: true, initial: 0, default: 0 }),
                    min: new fields.NumberField({ required: true, initial: -10, default: -10 }),
                    max: new fields.NumberField({ required: true, initial: 0, default: 0 }),
                    // percent: new fields.NumberField({ required: true, initial: 0, default: 0 }),
                    temp: new fields.NumberField({ required: true, initial: 0, default: 0 }),
                    tempmax: new fields.NumberField({ required: true, initial: 0, default: 0 }),
                }),
                init: new fields.SchemaField({
                    value: new fields.NumberField({ default: 0 }),
                    modifier: new fields.NumberField({ default: 0 }),
                }),
                movement: new fields.SchemaField({
                    // migrate value to integer
                    value: new fields.NumberField({ default: 0 }),
                    text: new fields.StringField({ initial: '', default: '' }),
                    unit: new fields.StringField({ default: 'ft' }),
                }),
                proficiencies: new fields.SchemaField({
                    weapon: new fields.SchemaField({
                        value: new fields.NumberField({ default: 0 }),
                        used: new fields.NumberField({ default: 0 }),
                        penalty: new fields.NumberField({ default: 0 }),
                    }),
                    skill: new fields.SchemaField({
                        value: new fields.NumberField({ default: 0 }),
                        used: new fields.NumberField({ default: 0 }),
                    }),
                }),
                size: new fields.StringField({ default: 'medium' }),
                identified: new fields.BooleanField({ default: false }),
            }),
            details: new fields.SchemaField({
                biography: new fields.SchemaField({
                    value: new fields.StringField({ default: '' }),
                    public: new fields.StringField({ default: '' }),
                    alignment: new fields.StringField({ default: '' }),
                }),
                provisions: new fields.SchemaField({
                    food: new fields.StringField({ default: '' }),
                    water: new fields.StringField({ default: '' }),
                }),
            }),
            ...currencyDataSchema.defineSchema(),
            properties: new fields.ArrayField(new fields.StringField()),
            mods: new fields.ObjectField(),
            matrix: new fields.ArrayField(new fields.ObjectField()),
            rank: new fields.ObjectField(),
            actions: new fields.ArrayField(new fields.ObjectField()),
            alias: new fields.StringField({ default: '' }),
            xp: new fields.NumberField({ nullable: true, required: true, initial: 0, default: 0 }),
            applyxp: new fields.NumberField({ nullable: true, required: true, initial: 0, default: 0 }),
        };
    }
}
