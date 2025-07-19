// TODO: Action data model. Not implemented

/**
 *
 *
 *  This is not being used and im not sure it will be, TBD
 *
 *
 */

const fields = foundry.data.fields;
import { ARS } from '../config.js';

/**
 * Data model for a collection of ARSActionGroups.
 */
export class ARSActionGroupsDataModel extends foundry.abstract.DataModel {
    /** @inheritdoc */
    static defineSchema() {
        return {
            groups: new fields.ArrayField(new fields.EmbeddedDataField(ARSActionGroupDataModel, {}), {
                label: 'ARS.ActionGroups',
                hint: 'ARS.ActionGroupsTooltip',
                required: true,
                initial: [],
            }),
        };
    }
}

/**
 * Data model for an ARSActionGroup.
 *
 * This class defines the data schema for a group of actions,
 * following the Foundry VTT DataModel pattern.
 */
export class ARSActionGroupDataModel extends foundry.abstract.DataModel {
    /** @inheritdoc */
    static defineSchema() {
        return {
            id: new fields.StringField({ required: true, blank: false, initial: () => foundry.utils.randomID(16) }),
            name: new fields.StringField({ required: true, blank: false, initial: 'unknown-group' }),
            img: new fields.StringField({ initial: ARS.icons.general.combat.cast }),
            description: new fields.HTMLField({ initial: '' }),
            sort: new fields.NumberField({ required: true, integer: true, initial: 0 }),
            actions: new fields.ArrayField(new fields.SchemaField(ARSActionDataModel.defineSchema()), { initial: [] }),
            sourceuuid: new fields.StringField(),
            // Properties derived at runtime but useful to store
            isSpell: new fields.BooleanField({ initial: false }),
            isScroll: new fields.BooleanField({ initial: false }),
            isPsionic: new fields.BooleanField({ initial: false }),
            hasMelee: new fields.BooleanField({ initial: false }),
            hasBulkAttack: new fields.BooleanField({ initial: false }),
            hasCast: new fields.BooleanField({ initial: false }),
            hasDamage: new fields.BooleanField({ initial: false }),
            hasBulkDamage: new fields.BooleanField({ initial: false }),
            hasResource: new fields.BooleanField({ initial: false }),
            hasUses: new fields.NumberField({ integer: true, initial: 0 }),
            collapsedState: new fields.StringField({ initial: 'none' }),
        };
    }
}

/**
 * Data model for an ARSAction.
 *
 * This class defines the data schema for an action, with default values,
 * following the Foundry VTT DataModel pattern.
 */
export class ARSActionDataModel extends foundry.abstract.DataModel {
    /** @inheritdoc */
    static defineSchema() {
        return {
            id: new fields.StringField({ required: true, blank: false, initial: () => foundry.utils.randomID(16) }),
            sort: new fields.NumberField({ required: true, integer: true, initial: 0 }),
            name: new fields.StringField({ required: true, blank: false, initial: 'unknown' }),
            img: new fields.StringField({ initial: ARS.icons.general.combat.cast }),
            type: new fields.StringField({ initial: 'cast' }),
            targeting: new fields.StringField({ initial: '' }),
            successAction: new fields.StringField({ initial: '' }),
            formula: new fields.StringField({ initial: '' }),
            otherdmg: new fields.ArrayField(new fields.ObjectField(), { initial: [] }),
            effectList: new fields.ArrayField(new fields.ObjectField(), { initial: [] }),
            effect: new fields.SchemaField({
                duration: new fields.SchemaField({
                    formula: new fields.StringField({ initial: '' }),
                    type: new fields.StringField({ initial: 'round' }),
                }),
                changes: new fields.ArrayField(new fields.ObjectField(), { initial: [] }),
            }),
            itemList: new fields.ArrayField(new fields.ObjectField(), { initial: [] }),
            speed: new fields.NumberField({ required: true, integer: true, initial: 0 }),
            damagetype: new fields.StringField({ initial: 'slashing' }),
            dmonlytext: new fields.HTMLField({ initial: '' }),
            resource: new fields.SchemaField({
                type: new fields.StringField({ initial: 'none' }),
                itemId: new fields.StringField({ initial: '' }),
                reusetime: new fields.StringField({ initial: '' }),
                count: new fields.SchemaField({
                    cost: new fields.NumberField({ initial: 1 }),
                    min: new fields.NumberField({ initial: 0 }),
                    max: new fields.NumberField({ initial: 1 }),
                    value: new fields.NumberField({ initial: 0 }),
                }),
            }),
            magicpotency: new fields.NumberField({ initial: 0 }),
            misc: new fields.StringField({ initial: '' }),
            properties: new fields.ArrayField(new fields.ObjectField(), { initial: [] }),
            saveCheck: new fields.SchemaField({
                formula: new fields.StringField({ initial: '' }),
                type: new fields.StringField({ initial: 'none' }),
            }),
            ability: new fields.StringField({ initial: 'none' }),
            abilityCheck: new fields.SchemaField({
                type: new fields.StringField({ initial: 'none' }),
                formula: new fields.StringField({ initial: '' }),
            }),
            castShape: new fields.SchemaField({
                shape: new fields.SchemaField({
                    type: new fields.StringField({ initial: 'circle' }),
                }),
                coneShape: new fields.SchemaField({
                    type: new fields.StringField({ initial: 'circle' }),
                }),
                selection: new fields.SchemaField({
                    type: new fields.StringField({ initial: 'all' }),
                }),
                properties: new fields.SchemaField({
                    radius: new fields.SchemaField({ formula: new fields.StringField({ initial: '' }) }),
                    range: new fields.SchemaField({ formula: new fields.StringField({ initial: '' }) }),
                    angle: new fields.SchemaField({ formula: new fields.StringField({ initial: '' }) }),
                    length: new fields.SchemaField({ formula: new fields.StringField({ initial: '' }) }),
                    width: new fields.SchemaField({ formula: new fields.StringField({ initial: '' }) }),
                    inRangeColor: new fields.StringField({ initial: '#f2ed69' }),
                    outOfRangeColor: new fields.StringField({ initial: '#a80000' }),
                }),
            }),
            macro: new fields.SchemaField({
                script: new fields.StringField({ initial: '' }),
            }),
            parentuuid: new fields.StringField(),
        };
    }
}
