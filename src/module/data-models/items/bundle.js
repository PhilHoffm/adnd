import { itemDataSchema, currencyDataSchema } from '../schema.js';
export default class ARSItemBundle extends itemDataSchema {
    /** @inheritDoc */
    static defineSchema() {
        const fields = foundry.data.fields;
        return foundry.utils.mergeObject(super.defineSchema(), {
            ...currencyDataSchema.defineSchema(),
        });
    }
}
