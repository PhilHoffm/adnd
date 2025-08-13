import { itemDataSchema } from './item.js';
import * as utilitiesManager from '../../utilities.js';
import * as canvasUtilities from '../../utilities/canvas.mjs';
export default class ARSItemEncounter extends itemDataSchema {
    /** @inheritDoc */
    static defineSchema() {
        const fields = foundry.data.fields;
        return foundry.utils.mergeObject(super.defineSchema(), {
            encounter: new fields.SchemaField({
                xp: new fields.StringField({ initial: '0', default: '0' }),
            }),

            npcList: new fields.ArrayField(
                new fields.SchemaField({
                    id: new fields.StringField({ required: true }),
                    uuid: new fields.StringField({ required: true }),
                    name: new fields.StringField({ required: true }),
                    img: new fields.StringField({ required: true }),
                    count: new fields.StringField({ initial: '1', default: '1' }),
                    pack: new fields.StringField({ nullable: true }),
                    hp: new fields.NumberField({ integer: true, default: 0 }),
                    xp: new fields.StringField({ initial: '0', default: '0' }),
                    npcDiff: new fields.ObjectField(),
                    itemList: new fields.ArrayField(
                        new fields.SchemaField({
                            uuid: new fields.StringField({ required: true }),
                            name: new fields.StringField({ required: true }),
                            img: new fields.StringField({ required: true }),
                            count: new fields.StringField({ default: '1', initial: '1' }),
                            location: new fields.StringField({
                                initial: 'carried',
                                default: 'carried',
                                choices: ['carried', 'equipped', 'nocarried'],
                            }),
                            itemDiff: new fields.ObjectField(),
                        })
                    ),
                })
            ),
        });
    }

    static migrateData(source) {
        super.migrateData(source);
    }
}
