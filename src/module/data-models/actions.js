// import { currencyDataSchema } from './schema.js';
export class actionDataSchema {
    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            //TODO: define action schema
        };
    }
}
export class actionGroupDataSchema {
    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            actionGroup: new fields.ArrayField({
                ...actionDataSchema.defineSchema(),
            }),
            //TODO: define actionGroup schema
        };
    }
}

export class ARSActionsSchema {
    static defineSchema() {
        const fields = foundry.data.fields;
        return {
            actionGroups: new fields.ArrayField({
                ...actionGroupDataSchema.defineSchema(),
            }),
        };
    }
}
