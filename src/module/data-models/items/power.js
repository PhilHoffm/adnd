import { itemDataSchema, itemSoundSchema } from './item.js';
export default class ARSItemPower extends itemDataSchema {
    /** @inheritDoc */
    static defineSchema() {
        const fields = foundry.data.fields;
        // #psionic - power data model - subject to change/extension
        const schema = foundry.utils.mergeObject(super.defineSchema(), {
            ...itemSoundSchema.defineSchema(),

            groups: new fields.StringField({ default: '' }),
            discipline: new fields.StringField({ default: '', initial: 'Clairsentience', default: 'Clairsentience' }),
            powercost: new fields.NumberField({ required: true, initial: 0, default: 0 }),
            maintenance: new fields.NumberField({ required: true, initial: 0, default: 0 }),
            range: new fields.StringField({ default: '' }),
            castingTime: new fields.StringField({ default: '' }),
            areaOfEffect: new fields.StringField({ default: '' }),
            prerequisites: new fields.StringField({ default: '' }),
            ability: new fields.StringField({ required: true, initial: 'wis', default: 'wis' }),
            abilityMod: new fields.StringField({ default: '' }),
            type: new fields.StringField({ required: true, initial: 'descending', default: 'descending' }),
            formula: new fields.StringField({ required: true, initial: '1d20', default: '1d20' }),
            isPSP: new fields.BooleanField({ initial: false, default: false }),
            modifiers: new fields.SchemaField({
                formula: new fields.StringField({ default: '' }),
                class: new fields.NumberField({ default: 0 }),
                background: new fields.NumberField({ default: 0 }),
                ability: new fields.NumberField({ default: 0 }),
                armor: new fields.NumberField({ default: 0 }),
                item: new fields.NumberField({ default: 0 }),
                race: new fields.NumberField({ default: 0 }),
                other: new fields.NumberField({ default: 0 }),
            }),

            // todo:
            // special data property - isPSP - by allowing a power to behave like a PSP item, you solve 1e's issue of multiple PSP -
            // using this approach, you leave psp up to the content
            // when creating the powers, you select which PSP pool
            // secondly, the dashboard, will iterate, display all PSP items - PSP items will only show in abilities and psionics tab (special grid)
        });

        console.log(`==================== ARSItemPower Schema ======================: ${schema}`);

        return schema;
    }
}
