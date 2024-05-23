import { actorDataSchema } from './actor.js';

/**
 * Schema for Lootables
 */
export default class ARSActorLootable extends actorDataSchema {
    /** @inheritdoc */
    static migrateData(source) {
        super.migrateData(source);
        // console.log('ARSActorLootable migrateData', { source }, source.attributes.movement.value);
    }

    /** @inheritDoc */
    static defineSchema() {
        const fields = foundry.data.fields;
        return foundry.utils.mergeObject(super.defineSchema(), {
            lootable: new fields.BooleanField({ default: false }),
        });
    }
}
