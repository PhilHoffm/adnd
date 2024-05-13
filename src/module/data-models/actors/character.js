import { actorDataSchema } from '../schema.js';
export default class ARSActorCharacter extends actorDataSchema {
    /** @inheritdoc */
    static migrateData(source) {
        super.migrateData(source);
        // console.log('ARSActorCharacter migrateData', { source });
        if (source.details && source.details.xp && !Number.isFinite(source.details.xp)) {
            console.log('ARSActorCharacter migrateData xp', { source }, source.xp);
            source.details.xp = Number(source.details.xp) || 0;
            source.migrate = true;
        }
    }
    /** @inheritDoc */
    static defineSchema() {
        const fields = foundry.data.fields;
        return foundry.utils.mergeObject(super.defineSchema(), {
            details: new fields.SchemaField({
                player: new fields.StringField({ default: '' }),
                age: new fields.StringField({ default: '' }),
                height: new fields.StringField({ default: '' }),
                weight: new fields.StringField({ default: '' }),
                deity: new fields.StringField({ default: '' }),
                background: new fields.StringField({ default: '' }),
                notes: new fields.StringField({ default: '' }),
                xp: new fields.NumberField({ default: 0 }),
                applyxp: new fields.NumberField({ default: 0 }),
            }),
        });
    }
}
