import { arsBaseDataModel, currencyDataSchema } from '../schema.js';

/**
 * Base Actor schema
 */
export class actorDataSchema extends arsBaseDataModel {
    // /** @inheritdoc */
    static migrateData(source) {
        // console.log('actorDataSchema migrateData', { source });
        if (source.attributes && source.attributes.movement && !Number.isFinite(source.attributes.movement.value)) {
            console.log('actorDataSchema migrateData movement.value', { source }, source.attributes.movement.value);
            source.attributes.movement.text = String(source.attributes.movement.value);
            source.attributes.movement.value = Number(source.attributes.movement.value) || 0;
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
                size: new fields.StringField({ default: 'medium' }),
                identified: new fields.BooleanField({ default: false }),
            }),
            details: new fields.SchemaField({
                biography: new fields.SchemaField({
                    value: new fields.StringField({ default: '' }),
                    public: new fields.StringField({ default: '' }),
                    source: new fields.StringField({ trim: true, default: '' }),
                }),
                provisions: new fields.SchemaField({
                    food: new fields.StringField({ blank: true, nullable: true, initial: '', default: '' }),
                    water: new fields.StringField({ blank: true, nullable: true, initial: '', default: '' }),
                }),
                alignment: new fields.StringField({ initial: 'n', trim: true, default: '' }),

                //npc specific
                type: new fields.StringField({ trim: true, default: '' }),
                source: new fields.StringField({ trim: true, default: '' }),

                // pc specific
                age: new fields.StringField({ default: '' }),
                sex: new fields.StringField({ default: '' }),
                height: new fields.StringField({ default: '' }),
                weight: new fields.StringField({ default: '' }),
                deity: new fields.StringField({ default: '' }),
                patron: new fields.StringField({ default: '' }),
                background: new fields.StringField({ default: '' }),
                notes: new fields.StringField({ default: '' }),
                xp: new fields.NumberField({ default: 0 }),
                applyxp: new fields.NumberField({ default: 0 }),
            }),
            ...currencyDataSchema.defineSchema(),
            properties: new fields.ArrayField(new fields.StringField()),
            mods: new fields.ObjectField(),
            matrix: new fields.ArrayField(new fields.ObjectField()),
            rank: new fields.ObjectField(),
            actions: new fields.ArrayField(new fields.ObjectField()),
            alias: new fields.StringField({ default: '' }),
        };
    }
}

/**
 * Default Actor data
 */
export default class ARSActorData extends actorDataSchema {
    /** @inheritdoc */
    static migrateData(source) {
        // console.log('ARSActorData migrateData', { source });
    }

    /** @inheritDoc */
    static defineSchema() {
        const fields = foundry.data.fields;
        return foundry.utils.mergeObject(super.defineSchema(), {});
    }
}
