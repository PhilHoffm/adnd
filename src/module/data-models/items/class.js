import { itemDataSchema, itemSoundSchema } from './item.js';
import { arsBaseDataModel } from '../schema.js';
/**
 * Data model representing a character class rank
 */
export class ARSClassRank extends foundry.abstract.DataModel {

    static migrateData(source) {
        super.migrateData(source);

        if (source.hasOwnProperty('version') && (source.version === undefined || source.version === null)) {
            console.log('ARSClassRank migrateData version not found', { source });
            source.version = game.system.version;
            source.migrate = true;
        }
    }

    /** @inheritDoc */
    static defineSchema() {
        const fields = foundry.data.fields;

        return {
            version: new fields.StringField({
                required: true,
                nullable: true,
                initial: game.system.version,
                default: null,
                gmOnly: true,
                hint: 'Version of the data model',
                label: 'Version',
            }),
            migrate: new fields.BooleanField({
                hint: 'Flag to trigger migration process on next reload',
                label: 'Needs Migration',
                nullable: false,
                required: true,
                initial: false,
                default: false,
                gmOnly: true,
            }),

            level: new fields.NumberField({ required: true, integer: true, min: 1, initial: 1, default: 1 }),
            thaco: new fields.NumberField({ required: true, integer: true, initial: 20, default: 20 }),
            bab: new fields.NumberField({ required: true, integer: true, initial: 0, default: 0 }),
            numatks: new fields.StringField({ required: true, initial: '1/1', default: '1/1' }),
            turnLevel: new fields.NumberField({ required: true, integer: true, initial: 0, default: 0 }),
            xp: new fields.NumberField({ required: true, integer: true, initial: 2000, default: 2000 }),
            hdformula: new fields.StringField({ required: true, initial: '1d6', default: '1d6' }),
            baseMove: new fields.NumberField({ required: false, nullable: true, initial: null, default: null }),
            baseAC: new fields.NumberField({ required: false, nullable: true, initial: null, default: null }),
            classpoints: new fields.NumberField({ required: true, initial: 0, default: 0 }),
            title: new fields.StringField({ required: true, initial: '', default: '' }),

            // Saving throws
            paralyzation: new fields.NumberField({ required: true, integer: true, initial: 20, default: 20 }),
            poison: new fields.NumberField({ required: true, integer: true, initial: 20, default: 20 }),
            death: new fields.NumberField({ required: true, integer: true, initial: 20, default: 20 }),
            rod: new fields.NumberField({ required: true, integer: true, initial: 20, default: 20 }),
            staff: new fields.NumberField({ required: true, integer: true, initial: 20, default: 20 }),
            wand: new fields.NumberField({ required: true, integer: true, initial: 20, default: 20 }),
            petrification: new fields.NumberField({ required: true, integer: true, initial: 20, default: 20 }),
            polymorph: new fields.NumberField({ required: true, integer: true, initial: 20, default: 20 }),
            breath: new fields.NumberField({ required: true, integer: true, initial: 20, default: 20 }),
            spell: new fields.NumberField({ required: true, integer: true, initial: 20, default: 20 }),

            // Spell slots
            divine: new fields.ArrayField(new fields.NumberField({ required: true, integer: true, min: 0, default: 0 }), {
                required: true,
                initial: [0, 0, 0, 0, 0, 0, 0, 0],
                default: [0, 0, 0, 0, 0, 0, 0, 0],
            }),
            arcane: new fields.ArrayField(new fields.NumberField({ required: true, integer: true, min: 0, default: 0 }), {
                required: true,
                initial: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
                default: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            }),

            // Psionic abilities
            psionic: new fields.SchemaField({
                disciplines: new fields.NumberField({ required: true, integer: true, min: 0, initial: 0, default: 0 }),
                sciences: new fields.NumberField({ required: true, integer: true, min: 0, initial: 0, default: 0 }),
                devotions: new fields.NumberField({ required: true, integer: true, min: 0, initial: 0, default: 0 }),
                defenseModes: new fields.NumberField({ required: true, integer: true, min: 0, initial: 0, default: 0 }),
                psp: new fields.NumberField({ required: true, integer: true, min: 0, initial: 0, default: 0 }),
            }),

            // Caster level tracking
            casterlevel: new fields.SchemaField({
                arcane: new fields.NumberField({ required: true, integer: true, min: 0, initial: 0, default: 0 }),
                divine: new fields.NumberField({ required: true, integer: true, min: 0, initial: 0, default: 0 }),
                psionic: new fields.NumberField({ required: true, integer: true, min: 1, initial: 1, default: 1 }),
            }),
        };
    }
}

export default class ARSItemClass extends itemDataSchema {
    /** @inheritDoc */
    static defineSchema() {
        const fields = foundry.data.fields;
        return foundry.utils.mergeObject(super.defineSchema(), {
            active: new fields.BooleanField({ required: true, initial: true, default: true }),
            xp: new fields.NumberField({ required: true, initial: 0, default: 0 }),
            xpbonus: new fields.NumberField({ required: true, initial: 0, default: 0 }),
            advancement: new fields.ArrayField(new fields.ObjectField({ default: '' })),
            features: new fields.SchemaField({
                acDexFormula: new fields.StringField({
                    required: true,
                    initial: '@abilities.dex.defensive',
                    default: '@abilities.dex.defensive',
                }),
                hpConFormula: new fields.StringField({ initial: '', default: '' }),
                lasthitdice: new fields.NumberField({ required: true, initial: 9, default: 9 }),
                bonuscon: new fields.BooleanField({ initial: false, required: true, default: false }),
                wisSpellBonusDisabled: new fields.BooleanField({ initial: false, required: true, default: false }),
                // spellFreecast: new fields.BooleanField({ required: true, default: false }),
                focus: new fields.SchemaField({
                    major: new fields.StringField({ default: '' }),
                    minor: new fields.StringField({ default: '' }),
                }),
            }),
            proficiencies: new fields.SchemaField({
                penalty: new fields.NumberField({ required: true, initial: -4, default: -4 }),
                weapon: new fields.SchemaField({
                    starting: new fields.NumberField({ required: true, initial: 0, default: 0 }),
                    earnLevel: new fields.NumberField({ required: true, initial: 3, default: 3 }),
                }),
                skill: new fields.SchemaField({
                    starting: new fields.NumberField({ required: true, initial: 0, default: 0 }),
                    earnLevel: new fields.NumberField({ required: true, initial: 3, default: 3 }),
                }),
            }),
            type: new fields.StringField({ initial: '', required: true, trim: true, default: '' }),
            isPsionic: new fields.BooleanField({ required: false, initial: false, default: false }),
            matrixTable: new fields.StringField({ default: '' }),
            // ranks: new fields.ArrayField(new fields.ObjectField()),
            ranks: new fields.ArrayField(new fields.EmbeddedDataField(ARSClassRank, {}), {
                label: 'ARS.ranks',
                hint: 'ARS.ranksTooltip',
                required: true,
                min: 0,
                initial: [],
            }),
        });
    }

    static migrateData(source) {
        super.migrateData(source);
    }
}
