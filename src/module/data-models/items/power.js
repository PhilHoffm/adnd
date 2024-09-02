import { itemDataSchema, itemSoundSchema } from './item.js';

// #psionic - power data model - subject to change/extension

export default class ARSItemPower extends itemDataSchema {
    /** @inheritDoc */
    static defineSchema() {
        const fields = foundry.data.fields;
        const schema = foundry.utils.mergeObject(super.defineSchema(), {
            ...itemSoundSchema.defineSchema(),

            groups: new fields.StringField({ default: '' }),
            discipline: new fields.StringField({ default: '', initial: 'Clairsentience', default: 'Clairsentience' }),
            powerCategory: new fields.StringField({ default: '', initial: 'Science', default: 'Science' }),
            powercost: new fields.NumberField({ required: true, initial: 0, default: 0 }),
            powerCostAttack: new fields.NumberField({ required: true, initial: 0, default: 0 }),
            powerCostDefense: new fields.NumberField({ required: true, initial: 0, default: 0 }),
            maintenance: new fields.NumberField({ required: true, initial: 0, default: 0 }), // todo: formula support
            range: new fields.StringField({ default: '' }),
            prepTime: new fields.StringField({ default: '', initial: '0', default: '0'  }),
            areaOfEffect: new fields.StringField({ default: '', initial: 'personal', default: 'personal' }),
            prerequisites:  new fields.StringField({ default: '', initial: 'none', default: 'none' }),
            ability: new fields.StringField({ required: true, initial: 'wis', default: 'wis' }),
            abilityMod: new fields.StringField({ default: '' }),
            type: new fields.StringField({ required: true, initial: 'descending', default: 'descending' }),
            formula: new fields.StringField({ required: true, initial: '1d20', default: '1d20' }),
            isPSP: new fields.BooleanField({ initial: false, default: false }),
            isDefenseMode: new fields.BooleanField({ required: true, initial: false, default: false }),
            isAttackMode: new fields.BooleanField({ required: true, initial: false, default: false }),
            modifiers: new fields.SchemaField({
                class: new fields.NumberField({ default: 0 }),
                background: new fields.NumberField({ default: 0 }),
                ability: new fields.NumberField({ default: 0 }),
                armor: new fields.NumberField({ default: 0 }),
                item: new fields.NumberField({ default: 0 }),
                race: new fields.NumberField({ default: 0 }),
                other: new fields.NumberField({ default: 0 }),
            })
        });

        // console.log(`==================== ARSItemPower Schema ======================: ${schema}`);

        return schema;
    }
}
