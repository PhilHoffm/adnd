import { actorDataSchema } from './actor.js';
/**
 * Schema for NPC
 */
export default class ARSActorNPC extends actorDataSchema {
    /** @inheritdoc */
    static migrateData(source) {
        super.migrateData(source);
        // console.log('ARSActorNPC migrateData', { source }, source.attributes.movement.value);
        // if (!Number.isFinite(source.attributes.movement.value)) {
        //     console.log('ARSActorNPC migrateData 1', { source }, source.attributes.movement.value);
        //     source.attributes.movement.value = Number(source.attributes.movement.value) || 0;
        //     console.log('ARSActorNPC migrateData 1', { source }, source.attributes.movement.value);
        // }
    }

    /** @inheritDoc */
    static defineSchema() {
        const fields = foundry.data.fields;
        return foundry.utils.mergeObject(super.defineSchema(), {
            climate: new fields.StringField({ trim: true, default: '' }),
            frequency: new fields.StringField({ trim: true, default: '' }),
            organization: new fields.StringField({ trim: true, default: '' }),
            diet: new fields.StringField({ trim: true, default: '' }),
            activity: new fields.StringField({ trim: true, default: '' }),
            intelligence: new fields.StringField({ trim: true, default: '' }),
            inlair: new fields.StringField({ trim: true, default: '' }),
            treasureType: new fields.StringField({ trim: true, default: '' }),
            numberAppearing: new fields.StringField({ trim: true, default: '' }),
            movement: new fields.StringField({ trim: true, default: '' }),
            hitdice: new fields.StringField({ trim: true, default: '1' }),
            hitediceNotes: new fields.StringField({ trim: true, default: '' }),
            hpCalculation: new fields.StringField({ trim: true, default: '' }),
            numberAttacks: new fields.StringField({ trim: true, default: '' }),
            damage: new fields.StringField({ trim: true, default: '1d6' }),
            specialAttacks: new fields.StringField({ trim: true, default: '' }),
            specialDefenses: new fields.StringField({ trim: true, default: '' }),
            sizenote: new fields.StringField({ trim: true, default: '' }),
            acNote: new fields.StringField({ trim: true, default: '' }),
            magicresist: new fields.StringField({ trim: true, default: '' }),
            abilityNotes: new fields.ArrayField(new fields.ObjectField()),
            resistances: new fields.SchemaField({
                weapon: new fields.SchemaField({
                    magicpotency: new fields.NumberField({ default: 0 }),
                    metals: new fields.ArrayField(new fields.StringField({ trim: true, default: '' })),
                }),
            }),
            xp: new fields.SchemaField({
                value: new fields.StringField({ trim: true, default: '' }),
            }),
            // details: foundry.utils.mergeObject(super.defineSchema().details, {
            //     type: new fields.StringField({ trim: true, default: '' }),
            //     source: new fields.StringField({ trim: true, default: '' }),
            // }),
            // details: new fields.SchemaField({
            //     type: new fields.StringField({ trim: true, default: '' }),
            //     source: new fields.StringField({ trim: true, default: '' }),
            // }),
            // attributes: new fields.SchemaField({
            //     movement: new fields.SchemaField({
            //         // migrate value to integer
            //         value: new fields.StringField({ default: 0 }),
            //         text: new fields.StringField({ initial: '', default: '' }),
            //         unit: new fields.StringField({ default: 'ft' }),
            //     }),
            // }),
            morale: new fields.StringField({ trim: true, default: '' }),
            disablelooting: new fields.BooleanField({ default: false }),
        });
    }
}
