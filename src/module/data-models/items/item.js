import { itemDataSchema, itemCostSchema } from '../schema.js';
export default class ARSItemData extends itemDataSchema {
    /** @inheritDoc */
    static defineSchema() {
        const fields = foundry.data.fields;
        return foundry.utils.mergeObject(super.defineSchema(), {
            ...itemCostSchema.defineSchema(),
            alias: new fields.StringField({ default: '' }),
        });
    }
}
