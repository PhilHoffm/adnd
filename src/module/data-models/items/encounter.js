import { itemDataSchema } from './item.js';
import * as utilitiesManager from '../../utilities.js';
import * as canvasUtilities from '../../utilities/canvas.mjs';
export default class ARSItemEncounter extends itemDataSchema {
    /** @inheritDoc */
    static defineSchema() {
        const fields = foundry.data.fields;
        return foundry.utils.mergeObject(super.defineSchema(), {
            // proficiencies: new fields.SchemaField({
            //     weapon: new fields.StringField({ required: true }),
            //     skill: new fields.StringField({ required: true }),
            // }),
            // name: new fields.StringField(),
            // type: new fields.StringField(),

            xp: new fields.StringField({ nullable: true, initial: '0', default: '0' }),
            
            npcList: new fields.ArrayField(
                new fields.SchemaField({
                    id: new fields.StringField({ required: true }),
                    uuid: new fields.StringField({ required: true }),
                    name: new fields.StringField({ required: true }),
                    img: new fields.StringField({ required: true }),
                    count: new fields.StringField({ initial: '1', default: '1' }),
                    pack: new fields.StringField({ nullable: true }),
                    hp: new fields.NumberField({ integer: true, default: 0 }),
                    xp: new fields.StringField({ nullable: true, initial: '0', default: '0' }),
                })
            ),
        });
    }

    static migrateData(source) {
        super.migrateData(source);
    }
}
