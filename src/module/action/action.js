import { ARS } from '../config.js';
import { ARSItem } from '../item/item.js';
import { ARSActor } from '../actor/actor.js';
import { ActionSheet, ActionGroupSheet } from './action-sheetv2.mjs';
import { ARSToken } from '../token/token.js';
import * as utilitiesManager from '../utilities.js';
import * as dialogManager from '../dialog.js';
import { ARSActionDataModel, ARSActionGroupDataModel, ARSActionGroupsDataModel } from '../data-models/actions.js';
/**
 *
 *
 * Actions that are attached to items or actors,
 * basically in anything
 *
 *
 */
export class ARSAction {
    /**
     *
     * @param {Object} source actor, item
     * @param {Number} atIndex where in the actions list should this be placed?
     * @param {Number} atIndex sort index number
     *
     */
    constructor(source = {}, data = {}) {
        this.source = source;

        // this.sort = atIndex ? atIndex : 0;
        this.sort = data.sort ?? undefined;
        if (data.name) {
            this.name = data.name;
        } else if (source?.name) {
            this.name = source.name;
        } else {
            this.name = 'unknown';
        }
        if (data.img) {
            this.img = data.img;
        } else if (source?.img) {
            this.img = source.img;
        } else {
            this.img = ARS.icons.general.combat.cast;
        }

        // if the old style castShape vars exist, convert
        // to new style, do not use this in datamodel
        if (data?.targetShapeSelection) {
            this.castShape = {
                shape: { type: data.targetShape?.type },
                coneShape: { type: data.targetShapeConeType?.type },
                selection: { type: data.targetShapeSelection?.type },

                properties: {
                    radius: { formula: data.castShapeProperties.castShapeRadius?.formula },
                    range: { formula: data.castShapeProperties?.range?.formula },
                    angle: { formula: data.castShapeProperties?.castShapeAngle?.formula },
                    length: { formula: data.castShapeProperties?.castShapeLength?.formula },
                    width: { formula: data.castShapeProperties?.castShapeWidth?.formula },
                    inRangeColor: data.castShapeProperties?.inRangeColor,
                    outOfRangeColor: data.castShapeProperties?.outOfRangeColor,
                },
            };
        } else {
            // new style structure for castShape
            this.castShape = data.castShape || {
                shape: { type: 'circle' },
                coneShape: { type: 'circle' },
                selection: { type: 'all' },
                properties: {
                    radius: { formula: '' },
                    range: { formula: '' },
                    angle: { formula: '' },
                    length: { formula: '' },
                    width: { formula: '' },
                    inRangeColor: '#f2ed69',
                    outOfRangeColor: '#a80000',
                },
            };
        }

        this.type = data.type || 'cast';
        this.targeting = data.targeting || '';

        this.successAction = data.successAction || '';
        this.formula = data.formula || '';
        this.otherdmg = data.otherdmg || [];
        this.effectList = data.effectList || [];
        this.effect = data.effect || { duration: { formula: '', type: 'round' }, changes: [] };
        this.itemList = data.itemList || [];
        this.speed = data.speed || 0;
        this.damagetype = data.damagetype || 'slashing';
        this.dmonlytext = data.dmonlytext || '';
        this.resource = data.resource || {
            type: 'none',
            itemId: '',
            reusetime: '',
            count: { cost: 1, min: 0, max: 1, value: 0 },
        };
        this.magicpotency = data.magicpotency || 0;
        this.misc = data.misc || '';
        this.properties = data.properties || [];

        this.saveCheck = data.saveCheck || { formula: '', type: 'none' };

        this.ability = data.ability || 'none';

        this.abilityCheck = data.abilityCheck || {
            type: 'none',
            formula: '',
        };

        this.parentuuid = data?.parentuuid ? data.parentuuid : undefined;

        if (!this.parentuuid) {
            this.parentuuid = source?.uuid ? source.uuid : undefined;
        }
        this.id = data.id || foundry.utils.randomID(16);

        // macro and/or script execution as action
        this.macro = data.macro || { script: '' };

        this.#populateFormulaEvals();
    }

    //   newdatamodel_constructor(source = {}, data = {}) {
    //         this.source = source;

    //         // Handle migration for old castShape data before creating the model
    //         if (data?.targetShapeSelection) {
    //             data.castShape = {
    //                 shape: { type: data.targetShape?.type },
    //                 coneShape: { type: data.targetShapeConeType?.type },
    //                 selection: { type: data.targetShapeSelection?.type },
    //                 properties: {
    //                     radius: { formula: data.castShapeProperties.castShapeRadius?.formula },
    //                     range: { formula: data.castShapeProperties?.range?.formula },
    //                     angle: { formula: data.castShapeProperties?.castShapeAngle?.formula },
    //                     length: { formula: data.castShapeProperties?.castShapeLength?.formula },
    //                     width: { formula: data.castShapeProperties?.castShapeWidth?.formula },
    //                     inRangeColor: data.castShapeProperties?.inRangeColor,
    //                     outOfRangeColor: data.castShapeProperties?.outOfRangeColor,
    //                 },
    //             };
    //         }

    //         // Create a new instance of the data model.
    //         // This will apply all defaults and structure the data correctly.
    //         const actionData = new ARSActionDataModel(data);

    //         // Assign all properties from the data model to this instance.
    //         Object.assign(this, actionData.toObject());

    //         // Apply specific overrides or logic based on the source object.
    //         if (!data.name && source?.name) {
    //             this.name = source.name;
    //         }
    //         if (!data.img && source?.img) {
    //             this.img = source.img;
    //         }
    //         if (!this.parentuuid && source?.uuid) {
    //             this.parentuuid = source.uuid;
    //         }

    //         // Populate evaluated formulas for display.
    //         this.#populateFormulaEvals();
    //     }

    // serialize() {
    //     return {
    //         id: this.id,
    //         sort: this.sort,
    //         name: this.name,
    //         img: this.img,
    //         ability: this.ability,
    //         abilityCheck : this.abilityCheck,
    //         castShapeAngle: this.castShapeAngle,
    //         castShapeLength: this.castShapeLength,
    //         castShapeRadius: this.castShapeRadius,
    //         castShapeWidth: this.castShapeWidth,
    //         castShapeProperties: this.castShapeProperties,
    //         type: this.type,
    //         targeting: this.targeting,
    //         targetShape: this.targetShape,
    //         targetShapeSelection: this.targetShapeSelection,
    //         successAction: this.successAction,
    //         formula: this.formula,
    //         otherdmg: this.otherdmg,
    //         effectList: this.effectList,
    //         effect: this.effect,
    //         itemList: this.itemList,
    //         speed: this.speed,
    //         damagetype: this.damagetype,
    //         dmonlytext: this.dmonlytext,
    //         resource: this.resource,
    //         magicpotency: this.magicpotency,
    //         misc: this.misc,
    //         properties: this.properties,
    //         saveCheck: this.saveCheck,
    //         parentuuid: this.parentuuid,
    //         sourceuuid: this.source.uuid,
    //     };
    // }

    get uuid() {
        return `${this.source.uuid}.Action.${this.id}`;
    }
    serialize() {
        // Extract the source UUID if available, otherwise use a placeholder
        const sourceUuid = this.source && this.source.uuid ? this.source.uuid : 'unknown-source';

        // Create a serialized representation of the ARSAction instance.
        // Use object destructuring to exclude the `source` property and manually include all other properties.
        const { ...serialized } = this;

        // remove thse from serialization (item/owner object, add these via its uuid during load/creation)
        delete serialized.source;
        delete serialized.parentGroup;
        delete serialized.formulaEvaluated;

        // Return the serialized data with the source UUID explicitly added.
        return {
            ...serialized, // Spread the remaining properties of the action
            sourceuuid: sourceUuid, // Include the source UUID
        };
    }

    /** deserilize data into class based style for ease of use */
    static deserialize(source, data = {}) {
        // const source = fromUuidSync(data.sourceuuid);
        return new ARSAction(source, data);
    }

    // Convert the class instance to a simple object
    toObject() {
        return Object.assign({}, this);
    }

    /**
     * convience function to save.
     *
     * @returns
     */
    save() {
        // console.log('triggering action save', this);
        return this.parentGroup.save();
    }
    /**
     *
     * Create ARSAction from raw actionObject (not ARSAction yet)
     *
     * Used for conversion of old actions to ARSAction
     *
     * @param {Object} actionObject
     */
    static createFromOldAction(actionObject) {
        if (typeof actionObject !== 'object' || actionObject === null) {
            console.error('Invalid actionObject provided to ARSAction createFromAction');
        }

        // Copy all enumerable properties from actionObject to this
        Object.assign(this, actionObject);

        // Deep clone specific properties
        this.sort = actionObject.index;
        this.properties = foundry.utils.deepClone(actionObject.properties);
        this.effectList = foundry.utils.deepClone(actionObject.effectList);
        this.effect = foundry.utils.deepClone(actionObject.effect);
        this.resource = foundry.utils.deepClone(actionObject.resource);

        return this;
    }

    /**
     *
     * Convert an old actions bundle to ARSActionGroup
     *
     * @param {Object} actionSource
     * @param {Object} bundle
     * @returns
     */
    static convertFromActionBundle(actionSource, bundle) {
        // console.log(`ARSAction convertFromActionBundle ${actionSource.name}`, { actionSource, bundle });
        const actionGroups = new Map();

        if (!Array.isArray(bundle) || bundle.length === 0) {
            // throw new Error('Invalid or empty bundle provided');
            return actionGroups;
        }

        if (!game.user.isGM && actionSource instanceof ARSItem && !actionSource.isIdentified) {
            actionSource.system.actionCount = 0;
            return actionGroups;
        }

        const actions = {};
        let sortOrder = 1;
        // First loop: Create ARSAction instances and group them by name
        for (const action of bundle) {
            if (!action || !action.name) {
                throw new Error('Invalid action structure in bundle');
            }

            const newAction = new ARSAction(actionSource, action);
            if (!actions[action.name]) {
                actions[action.name] = [];
            }
            newAction.sort = sortOrder;
            actions[action.name].push(newAction);
            sortOrder++;
        }

        // Second loop: Create ARSActionGroup instances from the grouped actions
        Object.entries(actions).forEach(([name, groupActions]) => {
            const actionWithSpeed = groupActions.find((action) => ['cast', 'melee', 'thrown', 'ranged'].includes(action.type));
            const speed = actionWithSpeed ? actionWithSpeed.speed : 0;

            let actionGroupName = `${actionSource.name}: ${name}`;
            const agNames = actionSource.name.split(':').map((text) => text.trim());
            if (agNames.length >= 2 && agNames[0] == agNames[1]) {
                actionGroupName = agNames[0];
            }
            if (actionSource.name == name) {
                actionGroupName = actionSource.name;
            }
            const newGroup = new ARSActionGroup(
                actionSource,
                { name: actionGroupName, speed, description: actionSource.system?.description },
                groupActions
            );
            actionGroups.set(newGroup.id, newGroup);
        });

        return actionGroups;
    }

    /**
     * Helper function to process visual formula for chatCards/etc
     */
    async #populateFormulaEvals() {
        if (this.formula) {
            let rollData = this.source?.getRollData ? this.source?.getRollData() ?? '' : '';
            if (this.source instanceof ARSItem && this.source.isOwned) rollData = this.source?.actor?.getRollData() ?? '';
            try {
                let roll = new Roll(this.formula, rollData);
                await roll.evaluate();
                this.formulaEvaluated = roll.formula;
            } catch (err) {
                console.warn(`action.js #populateFormulaEvals formula ${this.formula}`, { err }, this);
            }
        }
    }

    /**
     * Create a copy of a existing actionObject in map()
     *
     * @param {*} action map object
     * @param {*} source
     * @returns
     */
    static copyAction(action, source = undefined) {
        const actionData = action.serialize();
        delete actionData.id;
        delete actionData.parentuuid;
        delete actionData.sourceUuid;
        const newAction = new ARSAction(source, actionData);
        return newAction;
    }
} // end class ARSAction

/**
 * Class that is a group of Actions.
 */
export class ARSActionGroup {
    /**
     *
     * @param {Object} actor or item object this action group is from
     * @param {Obect} context
     * @param {Array} actions
     */
    constructor(object = undefined, context = { name: 'unknown-group', speed: 0 }, actions = []) {
        // console.log('ARSActionGroup constructor', { object, context, actions });
        // Initialize the instance with provided values or defaults.
        this.source = object;
        this.name = context?.name;
        if (context.img) {
            this.img = context.img;
        } else if (object?.img) {
            this.img = object.img;
        } else {
            this.img = ARS.icons.general.combat.cast;
        }
        this.description = context.description ? context.description : object?.description ?? '';
        this.sort = context.sort ?? 0;

        this.actions = new Map(); // Initialize an empty Map to store action details.

        // Sort actions based on their sort value to ensure processing order.
        if (actions.length) actions?.sort((a, b) => a.sort - b.sort);

        // Flags to track specific types of actions present in the input.
        let hasMelee = false,
            hasBulkAttack = false,
            hasCast = false,
            hasDamage = false,
            hasBulkDamage = false,
            hasResource = false,
            hasUses = 0;

        // Determine the type of `object` to set `actor` and `item` appropriately.
        const actor = object instanceof ARSActor ? object : object.actor;
        const item = object instanceof ARSItem ? object : undefined;

        this.isSpell = false;
        this.isScroll = false;
        this.isPsionic = item?.type === 'power'; // #psionic

        if (item && item.type == 'spell') {
            this.isSpell = !item.isScroll;
            this.isScroll = item.isScroll;
        }
        let sortOrder = 1;

        // Iterate over each action to configure and evaluate its properties.
        if (actions.length) {
            // check for bulk attack/damage support
            hasBulkAttack = actions.filter((obj) => obj.type === 'melee').length > 1;
            hasBulkDamage = actions.filter((obj) => obj.type === 'damage').length > 1;

            actions.forEach((action) => {
                // Ensure each action is a valid object with necessary properties.
                if (typeof action !== 'object' || !('sort' in action)) {
                    throw new Error('Invalid action structure. Each action must be an object with a `sort` property.');
                }

                // property pointing to parent group the action resides in
                action.parentGroup = this;

                // Process each action based on its type to set flags.
                switch (action.type) {
                    case 'cast':
                        hasCast = true;
                        break;
                    case 'melee':
                        hasMelee = true;
                        break;
                    case 'damage':
                    case 'heal':
                        hasDamage = true;
                        break;
                }

                // Check if the action involves resources and update flags accordingly.
                if (action.resource?.type !== 'none') {
                    hasResource = true;
                    // Calculate resource uses if applicable.
                    if (actor && action.resource.type !== 'none') {
                        hasUses = utilitiesManager.getActionCharges(actor, item, action);
                    }
                }
                if (!action.sort) action.sort = sortOrder;
                this.add(action);

                sortOrder++;
            });
        }

        // Store flags as instance properties.
        this.hasMelee = hasMelee;
        this.hasBulkAttack = hasBulkAttack;
        this.hasCast = hasCast;
        this.hasDamage = hasDamage;
        this.hasBulkDamage = hasBulkDamage;
        this.hasResource = hasResource;
        this.hasUses = hasUses;

        // Add each action to the instance's Map for further processing or reference.
        // actions.forEach((action) => this.add(action));

        // Generate a unique ID for the instance for identification purposes.
        this.id = context.id ? context.id : foundry.utils.randomID(16);
        const collapsedState = object.getFlag
            ? object.getFlag('ars', `actions.${this.id}.display.collapsedState`) || 'none'
            : 'none';
        this.collapsedState = collapsedState;
    }

    //  datamodel_constructor(object = undefined, context = {}, actions = []) {
    //     this.source = object;

    //     // Create a new instance of the data model to apply defaults.
    //     const groupData = new ARSActionGroupDataModel(context);
    //     Object.assign(this, groupData.toObject());

    //     // Apply specific overrides or logic based on the source object and context.
    //     if (context.name) this.name = context.name;
    //     else if (object?.name) this.name = object.name;

    //     if (context.img) this.img = context.img;
    //     else if (object?.img) this.img = object.img;

    //     if (context.description) this.description = context.description;
    //     else if (object?.description) this.description = object.description;

    //     this.actions = new Map();

    //     // Sort actions based on their sort value to ensure processing order.
    //     if (actions.length) actions?.sort((a, b) => a.sort - b.sort);

    //     // Flags to track specific types of actions present in the input.
    //     let hasMelee = false,
    //         hasBulkAttack = false,
    //         hasCast = false,
    //         hasDamage = false,
    //         hasBulkDamage = false,
    //         hasResource = false,
    //         hasUses = 0;

    //     // Determine the type of `object` to set `actor` and `item` appropriately.
    //     const actor = object instanceof ARSActor ? object : object?.actor;
    //     const item = object instanceof ARSItem ? object : undefined;

    //     this.isSpell = false;
    //     this.isScroll = false;
    //     this.isPsionic = item?.type === 'power';

    //     if (item && item.type == 'spell') {
    //         this.isSpell = !item.isScroll;
    //         this.isScroll = item.isScroll;
    //     }
    //     let sortOrder = 1;

    //     // Iterate over each action to configure and evaluate its properties.
    //     if (actions.length) {
    //         // check for bulk attack/damage support
    //         hasBulkAttack = actions.filter((obj) => obj.type === 'melee').length > 1;
    //         hasBulkDamage = actions.filter((obj) => obj.type === 'damage').length > 1;

    //         actions.forEach((action) => {
    //             // Ensure each action is a valid object with necessary properties.
    //             if (typeof action !== 'object' || !('sort' in action)) {
    //                 throw new Error('Invalid action structure. Each action must be an object with a `sort` property.');
    //             }

    //             // property pointing to parent group the action resides in
    //             action.parentGroup = this;

    //             // Process each action based on its type to set flags.
    //             switch (action.type) {
    //                 case 'cast':
    //                     hasCast = true;
    //                     break;
    //                 case 'melee':
    //                     hasMelee = true;
    //                     break;
    //                 case 'damage':
    //                 case 'heal':
    //                     hasDamage = true;
    //                     break;
    //             }

    //             // Check if the action involves resources and update flags accordingly.
    //             if (action.resource?.type !== 'none') {
    //                 hasResource = true;
    //                 // Calculate resource uses if applicable.
    //                 if (actor && action.resource.type !== 'none') {
    //                     hasUses = utilitiesManager.getActionCharges(actor, item, action);
    //                 }
    //             }
    //             if (!action.sort) action.sort = sortOrder;
    //             this.add(action);

    //             sortOrder++;
    //         });
    //     }

    //     // Store flags as instance properties.
    //     this.hasMelee = hasMelee;
    //     this.hasBulkAttack = hasBulkAttack;
    //     this.hasCast = hasCast;
    //     this.hasDamage = hasDamage;
    //     this.hasBulkDamage = hasBulkDamage;
    //     this.hasResource = hasResource;
    //     this.hasUses = hasUses;

    //     // Get collapsed state from flags
    //     const collapsedState = object?.getFlag
    //         ? object.getFlag('ars', `actions.${this.id}.display.collapsedState`) || 'none'
    //         : 'none';
    //     this.collapsedState = collapsedState;
    // }

    get speed() {
        // Define the valid action types
        const validActionTypes = ['cast', 'melee', 'ranged', 'thrown'];

        const validActions = Array.from(this.actions.values()).filter((action) => validActionTypes.includes(action.type));

        let sourceActor = undefined;
        if (this.source instanceof ARSItem) {
            sourceActor = this.source?.actor;
        }
        if (this.source instanceof ARSActor) {
            sourceActor = this.source;
        }

        // Return the lowest evaluated speed from valid actions
        const result = validActions.reduce((minSpeed, action) => {
            const rollData = sourceActor ? sourceActor.getRollData() : undefined;
            const evaluatedSpeed = utilitiesManager.evaluateFormulaValueSync(action.speed, rollData);
            return evaluatedSpeed < minSpeed ? evaluatedSpeed : minSpeed;
        }, Infinity);

        // Return 0 if no valid actions found (Infinity would indicate no actions)
        return result === Infinity ? 0 : result;
    }

    // Convert the class instance to a simple object
    toObject() {
        return Object.assign({}, this);
    }

    /**
     *
     * move actiontoMove action to before actionTarget or to end if no actionTarget
     *
     * @param {ARSAction} actionToMove
     * @param {ARSAction} actionTarget
     */
    moveAction(actionToMove, actionTarget) {
        if (!this.actions.has(actionToMove.id)) {
            throw new Error('actionToMove not found in the group');
        }

        let actionList = Array.from(this.actions.values());

        // Remove actionToMove from its current position
        actionList = actionList.filter((action) => action.id !== actionToMove.id);

        // Determine the insertion index for actionToMove
        let targetIndex = actionTarget ? actionList.findIndex((action) => action.id === actionTarget.id) : actionList.length;
        if (actionTarget && targetIndex === -1) {
            throw new Error('actionTarget not found in the group');
        }

        // Insert actionToMove at the target index or at the end if actionTarget is null
        actionList.splice(targetIndex, 0, actionToMove);

        // Update the index and sort value for each action based on its new position
        this.actions.clear();
        actionList.forEach((action, index) => {
            action.sort = index; // Update the action's sort property to match its index
            this.actions.set(action.id, action);
        });
    }

    /**
     *
     * Move a group within a source to position of targetGroup
     *
     * @param {Object} groupToMove
     *
     */
    moveGroup(groupToMove) {
        const targetGroup = this;
        const targetSource = targetGroup.source;

        if (!targetSource.actionGroups.has(groupToMove.id)) {
            throw new Error('groupToMove not found in the sources group');
        }

        let groupList = Array.from(targetSource.actionGroups.values());

        // Remove groupToMove from its current position
        groupList = groupList.filter((group) => group.id !== groupToMove.id);

        // Determine the insertion index for groupToMove
        let targetIndex = targetGroup ? groupList.findIndex((group) => group.id === targetGroup.id) : groupList.length;
        if (targetGroup && targetIndex === -1) {
            throw new Error('targetGroup not found in the group');
        }

        // Insert groupToMove at the target index or at the end if targetGroup is null
        groupList.splice(targetIndex, 0, groupToMove);

        // Update the index and sort value for each action based on its new position
        targetSource.actionGroups.clear();
        groupList.forEach((group, index) => {
            group.sort = index; // Update the action's sort property to match its index
            targetSource.actionGroups.set(group.id, group);
        });
    }

    /**
     *
     * Add action to an actionGroup
     *
     * @param {*} action
     * @param {*} sortIndex
     */
    add(action, sortIndex = undefined) {
        if (!action || typeof action !== 'object') {
            throw new Error('Invalid action provided');
        }

        // Determine the sort index for the new action
        if (sortIndex !== undefined && typeof sortIndex !== 'number') {
            throw new Error('Sort index must be a number');
        }

        if (sortIndex === undefined) {
            // If no sort index is provided, set it to the highest current index + 1
            const maxIndex = Array.from(this.actions.values()).reduce((max, curr) => Math.max(max, curr.sort), -1);
            sortIndex = maxIndex + 1;
        }

        // Set the sort property on the action
        action.sort = sortIndex;

        action.parentGroup = this;
        // Insert action into the map
        this.actions.set(action.id, action);

        // Optional: re-sort actions in the map if order is important in subsequent operations
        this.sortActions();
    }

    /**sort the actions map */
    sortActions() {
        const sortedActions = Array.from(this.actions.values()).sort((a, b) => a.sort - b.sort);
        this.actions.clear();
        sortedActions.forEach((action) => this.actions.set(action.id, action));
    }

    /**
     * Remove action from group
     *
     * @param {*} action
     * @returns
     */
    remove(action) {
        const actionId = action.id;
        if (action) {
            action.group = null;
            this.actions.delete(actionId); // Remove from the actions
        }

        return this;
    }

    /** serialize data for save to database */
    serialize() {
        const actionsSerialized = Array.from(this.actions.values()).map((action) => action.serialize());
        return {
            id: this.id,
            name: this.name,
            img: this.img ?? '',
            description: this.description ?? '',
            // speed: this.speed,
            actions: actionsSerialized,
            sourceuuid: this.source.uuid,
        };
    }

    /**
     *
     * Sort actionGroup by .sort
     *
     * @param {*} actionGroups
     * @returns
     */
    static sortActionGroups(actionGroups) {
        const sortedGroups = Array.from(actionGroups.values()).sort((a, b) => a.sort - b.sort);
        actionGroups.clear();
        sortedGroups.forEach((ag, index) => {
            ag.sort = index;
            actionGroups.set(ag.id, ag);
        });

        return actionGroups;
    }

    static deserialize(source, serializedGroup) {
        if (!Array.isArray(serializedGroup)) {
            throw new Error('Expected an array of serialized groups');
        }

        const actions = (serializedGroup.actions || []).map((actionData) => {
            // set parentuuid to this source, it might have changed.
            actionData.parentuuid = source.uuid;
            return ARSAction.deserialize(source, actionData);
        });
        const group = new ARSActionGroup(source, { ...serializedGroup }, actions);
        return group;
    }

    /** deserialize an array of serialized ARSActionGroup objects */
    static deserializeGroups(source) {
        const serializedGroups = source.system.actionGroups;
        if (!Array.isArray(serializedGroups)) {
            throw new Error('Expected an array of serialized groups');
        }

        const deserializedMap = new Map();

        serializedGroups.forEach((groupData) => {
            // const source = fromUuidSync(groupData.sourceuuid);

            const actions = (groupData.actions || []).map((actionData) => {
                // set parentuuid to this source, it might have changed.
                actionData.parentuuid = source.uuid;
                return ARSAction.deserialize(source, actionData);
            });
            const group = new ARSActionGroup(source, { ...groupData }, actions);
            deserializedMap.set(groupData.id, group);
        });

        return deserializedMap;
    }

    /** serialize an array of ARSActionGroup class objects */
    static serializeGroups(allGroups = new Map()) {
        if (!(allGroups instanceof Map)) {
            console.error('Expected a Map of ARSActionGroup instances');
        }
        return Array.from(allGroups.values()).map((group) => group.serialize());
    }

    /**
     * Save all actionGroups on source
     *
     * @param {*} source
     * @returns
     */
    static async saveAll(source = undefined) {
        const serializedGroups = this.serializeGroups(source.actionGroups);
        // console.log('action.js saveAll', { source, serializedGroups });
        await source.update({ 'system.actionGroups': serializedGroups });
        // refresh Map() with saved data by loading the new saved data
        // this might be moved to actor.prepareData()??
        // re-load the action groups to ensure consistency
        // do this because dont have a prepareData for just actions
        // for things like calculated speed for the actionGroup
        source.actionGroups = this.loadAll(source);
    }

    /**
     *
     * Convenience function for maintenance
     *
     * Remove all actions from an actor
     *
     * @param {ARSActor} source
     * @returns
     */
    static async removeAll(source = undefined) {
        source.actionGroups = new Set();
        return this.saveAll(source);
    }
    /**
     * Load the actionGroups for this source
     *
     * @param {*} source
     * @returns @returns {Map(ARSActionGroup)}
     */
    static loadAll(source = undefined) {
        const actionGroups = this.deserializeGroups(source);

        // set the top level map
        source.actionGroups = this.sortActionGroups(actionGroups);
        return actionGroups;
    }

    /**
     *
     * Save a specific ActionGroup.
     * @param {ARSActionGroup} actionGroup - The ActionGroup to be saved.
     * @returns {Promise<void>}
     *
     */
    static async saveGroup(actionGroup) {
        if (!(actionGroup instanceof ARSActionGroup)) {
            throw new Error('Invalid ActionGroup provided');
        }

        const serializedGroup = actionGroup.serialize();
        // console.log('Saving specific ActionGroup', { serializedGroup });

        // Assuming 'source' here refers to the actor or item the ActionGroup belongs to.
        const source = actionGroup.source;
        if (!source) {
            throw new Error('ActionGroup has no source to save to');
        }

        // Find the specific action group within the source's action groups
        const existingGroups = source.system.actionGroups || [];
        const groupIndex = existingGroups.findIndex((group) => group.id === serializedGroup.id);

        if (groupIndex !== -1) {
            // Update the existing action group
            existingGroups[groupIndex] = serializedGroup;
        } else {
            // Add the new action group
            existingGroups.push(serializedGroup);
        }

        await source.update({ 'system.actionGroups': existingGroups });

        // re-load the action groups to ensure consistency
        // ARSActionGroup.loadAll(source);
        actionGroup.source.actionGroups = this.loadAll(source);
    }

    /**
     *
     * Copy a action object into targetActionGroup object
     *
     * @param {*} targetActionGroup
     * @param {*} action
     *
     */
    static copyActionToGroup(targetActionGroup, action) {
        const newAction = ARSAction.copyAction(action, targetActionGroup.source);
        targetActionGroup.add(newAction);
    }
    /**
     * Copy source actionGroup to targetObject
     *
     * @param {*} sourceGroup
     * @param {*} targetObject
     *
     */
    static copyActionGroup(sourceGroup, targetObject) {
        const groupData = sourceGroup.serialize();
        groupData.id = foundry.utils.randomID(16);
        groupData.sourceuuid = targetObject.uuid;
        const actions = groupData.actions;
        delete groupData.actions;
        const group = new ARSActionGroup(targetObject, { ...groupData }, {});
        for (const action of actions) {
            action.id = foundry.utils.randomID(16);
            action.parentuuid = targetObject.uuid;
            const newAction = new ARSAction(targetObject, { ...action });
            group.add(newAction);
        }
        group.sortActions();
        targetObject.actionGroups.set(group.id, group);
        this.prepareDerivedData(targetObject instanceof ARSActor ? targetObject : undefined, targetObject);
    }

    /**
     * prepareDerivedData for this object when needed
     *
     * @param {*} object
     */
    static prepareDerivedData(actor, object) {
        for (const actionGroup of object.actionGroups.values()) {
            actionGroup.hasCast = false;
            actionGroup.hasMelee = false;
            actionGroup.hasDamage = false;
            actionGroup.hasResource = false;
            actionGroup.hasUses = 0;

            for (const action of actionGroup.actions.values()) {
                // refresh this information
                switch (action.type) {
                    case 'cast':
                        actionGroup.hasCast = true;
                        break;
                    case 'melee':
                        actionGroup.hasMelee = true;
                        break;
                    case 'damage':
                    case 'heal':
                        actionGroup.hasDamage = true;
                        break;
                    default:
                        break;
                }
                if (action.resource?.type !== 'none') {
                    actionGroup.hasResource = true;
                    if (actor) {
                        actionGroup.hasUses = utilitiesManager.getActionCharges(actor, object, action);
                    }
                }
                // if (actor && action.resource.type !== 'none') {
                //     actionGroup.hasUses = utilitiesManager.getActionCharges(actor, object, action);
                // }
            }
        }
    }
    //convenience function to save all from a actionGroup entry
    save() {
        return ARSActionGroup.saveAll(this.source);
    }

    //convenience function to load all all from a actionGroup entry
    load() {
        return ARSActionGroup.loadAll(this.source);
    }
} // end class ARSActionGroup

/**
 * Finds an action by its ID within a nested Map structure.
 *
 * @param {Map} actionGroups - A Map of action groups, where each group contains a Map of actions.
 * @param {string} actionId - The ID of the action to find.
 * @returns {object|null} - The action object if found, otherwise null.
 */
export function findActionById(actionGroups, actionId) {
    // Check if actionGroups is a Map
    if (!(actionGroups instanceof Map)) {
        console.error('Invalid input: actionGroups should be a Map');
        return null;
    }

    // Check if actionId is provided and is a non-empty string
    if (typeof actionId !== 'string' || actionId.trim() === '') {
        console.error('Invalid input: actionId should be a non-empty string');
        return null;
    }

    // Iterate through each action group in the Map
    for (const [groupKey, actionGroup] of actionGroups) {
        // Check if the actionGroup has a Map of actions
        if (actionGroup.actions instanceof Map) {
            // Iterate through each action in the actionGroup's actions Map
            for (const [actionKey, action] of actionGroup.actions) {
                // Check if the current action's ID matches the provided actionId
                if (action.id === actionId) {
                    return action;
                }
            }
        } else {
            console.warn(`actionGroup with key ${groupKey} does not contain a Map of actions`);
        }
    }

    // Return null if no action with the given ID is found
    return null;
}

/**
 * Manage actions (add/delete/edit)
 * @param {*} event
 * @param {*} object
 */
export async function manageActions(event, object) {
    event.stopPropagation();

    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;
    const li = element.closest('li');
    const actionToPerform = dataset.action;
    const actionGroupId = li.dataset.actionGroupId;
    const actionId = li.dataset.actionId;
    // const effectId = li.dataset.effectId;
    const sourceitemUuid = li.dataset.sourceitemUuid;

    // find the source of this actionGroup
    const sourceObject = sourceitemUuid ? await fromUuid(sourceitemUuid) : object;

    // find the actionGroup
    const actionGroup = sourceObject.actionGroups.get(actionGroupId);

    // find the action in the group
    const action = actionGroup ? actionGroup.actions.get(actionId) ?? undefined : undefined;

    console.log('action.js manageActions', { sourceObject, element, dataset, li, actionToPerform, actionGroup, action });
    switch (actionToPerform) {
        case 'create':
            actionGroup.add(new ARSAction(sourceObject, { name: `${actionGroup.name}`, speed: 0 }));
            await actionGroup.save();
            break;

        case 'delete':
            if (await dialogManager.confirm('Delete action?', `Delete ${action.name}`)) {
                actionGroup.actions.delete(actionId);
                await actionGroup.save();
            }
            break;

        case 'edit':
            const actionSheet = new ActionSheet(action);
            actionSheet.render(true);
            break;

        default:
            console.log('action.js manageActions Unknown actionToPerform type=', actionToPerform);
            break;
    }
}

/**
 * Manage Action Groups (add/delete/edit)
 *
 * @param {*} event
 * @param {*} object
 */
export async function manageActionGroups(event, object) {
    event.stopPropagation();

    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;
    const li = element.closest('li');
    const actionToPerform = dataset.action;
    const actionGroupId = li?.dataset?.actionGroupId;
    const actionId = dataset.actionId;

    const sourceitemUuid = li?.dataset?.sourceitemUuid ?? undefined;

    // find the source of this actionGroup
    const sourceObject = sourceitemUuid ? await fromUuid(sourceitemUuid) : object;

    // find the actionGroup
    const actionGroup = actionGroupId ? sourceObject.actionGroups.get(actionGroupId) : undefined;

    // const actionGroup = object.actionGroups.get(actionGroupId) ?? undefined;

    // const actionGroup = object.actionGroups?.get(actionGroupId) ?? undefined;
    // const effectId = li.dataset.effectId;

    console.log('action.js manageActionGroups', { sourceObject, element, dataset, li, actionToPerform });
    switch (actionToPerform) {
        case 'create':
            const newActionGroup = new ARSActionGroup(sourceObject, { name: 'New Group' }, [
                new ARSAction(sourceObject, { name: `New Action`, speed: 0 }),
            ]);
            sourceObject.actionGroups.set(newActionGroup.id, newActionGroup);
            await newActionGroup.save();
            // object.sheet.render();
            break;

        case 'delete':
            if (await dialogManager.confirm('Delete Action Group and all actions within?', `Delete ${actionGroup.name}`)) {
                sourceObject.actionGroups.delete(actionGroupId);
                await ARSActionGroup.saveAll(sourceObject);
            }
            break;

        case 'edit':
            // new ActionGroupSheet({ actionGroup }, {}).render(true);
            const actionGroupEditSheet = new ActionGroupSheet({ actionGroup }, {});
            actionGroupEditSheet.render(true);
            // const result = await dialogManager.getActionGroupDetails(actionGroup, `Edit Action Group: ${actionGroup.name}`);
            // if (result.name) actionGroup.name = result.name;
            // await actionGroup.save();
            break;
        default:
            console.log('action.js manageActionGroups Unknown actionToPerform type=', actionToPerform);
            break;
    }
}

/**
 *
 * build drag package for action
 *
 * @param {*} event
 * @returns
 */
export async function onDragActionStart(event) {
    console.log('action.js onDragStart', { event });
    const classes = Array.from(event.target.classList);
    if (classes.includes('action-move-control') || classes.includes('actionGroup-move-control')) {
        console.log('Has action-move-control class');
        event.stopPropagation();
        const dragtype = classes.includes('actionGroup-move-control') ? 'ActionGroup' : 'Action';
        const element = event.target;
        const listItem = element.closest('li');
        if (listItem) {
            const actionId = listItem.dataset.actionId;
            const actionGroupId = listItem.dataset.actionGroupId;
            const sourceUuid = listItem.dataset.sourceitemUuid;
            const dragData = {
                type: dragtype,
                sourceUuid: sourceUuid,
                actionId: actionId,
                actionGroupId: actionGroupId,
            };
            console.log('action.js onDragStart', { dragData });
            event.dataTransfer.setData('text/plain', JSON.stringify(dragData));
        }
        return true;
    } // end action-move-control
    return false;
}

/**
 *
 * capture onDrops for actions (move/copy/etc)
 *
 * @param {*} event
 * @returns
 */
export async function onDropAction(event, isV2 = false) {
    console.log('action.js onDropAction', { event });

    // Use .closest() to find the specific item being dropped on, or the general container
    const dropTargetItem = event.target.closest('.action-move-control, .actionGroup-move-control');
    const dropContainer = event.target.closest('.actions');

    if (!dropTargetItem && !dropContainer) return false;

    const data = event.dataTransfer.getData('text');
    if (!data) return false;

    event.preventDefault();
    event.stopPropagation();

    const context = JSON.parse(data);
    if (!context.type) return false;

    console.log('action.js onDropAction Dropped data:', data);

    // Logic for when dropping onto a specific Action or ActionGroup (for reordering/copying)
    if (dropTargetItem && context.sourceUuid) {
        const classes = Array.from(dropTargetItem.classList);
        const droptype = classes.includes('actionGroup-move-control') ? 'ActionGroup' : 'Action';

        const source = await fromUuid(context.sourceUuid);
        const actionGroup = source ? source.actionGroups.get(context.actionGroupId) : undefined;
        const action = actionGroup ? actionGroup.actions.get(context.actionId) : undefined;
        console.log('action.js onDropAction (source)', { source, actionGroup, action });

        const listItem = dropTargetItem.closest('li');
        const actionId = listItem ? listItem.dataset.actionId : undefined;
        const actionGroupId = listItem ? listItem.dataset.actionGroupId : undefined;
        const sourceUuid = listItem ? listItem.dataset.sourceitemUuid : undefined;
        const targetSource = sourceUuid ? await fromUuid(sourceUuid) : this;
        const targetActionGroup =
            actionGroupId && targetSource.actionGroups ? targetSource.actionGroups.get(actionGroupId) : undefined;
        const targetAction = actionId && targetActionGroup ? targetActionGroup.actions.get(actionId) : undefined;
        console.log('action.js onDropAction (target)', { targetSource, targetActionGroup, targetAction });

        if (context.type === droptype) {
            if (actionGroup === targetActionGroup) {
                if (context.type === 'Action') {
                    targetActionGroup.moveAction(action, targetAction);
                    await targetActionGroup.save();
                }
            } else if (context.type === 'ActionGroup' && actionGroup.source === targetActionGroup?.source) {
                targetActionGroup.moveGroup(actionGroup);
                await ARSActionGroup.saveAll(targetActionGroup.source);
            } else if (context.type === 'ActionGroup' && source !== targetSource) {
                if (
                    await dialogManager.confirm(
                        `Copy action group ${actionGroup.name} to ${targetSource.name}?`,
                        'Copy Action Group?'
                    )
                ) {
                    ARSActionGroup.copyActionGroup(actionGroup, targetSource);
                    await ARSActionGroup.saveAll(targetSource);
                }
            }
            if (this.sheet) this.sheet.render();
        } else if (context.type.toLowerCase() === 'action' && droptype === 'ActionGroup') {
            if (
                await dialogManager.confirm(`Copy action ${action.name} into ${targetActionGroup.name} group?`, 'Copy Action')
            ) {
                ARSActionGroup.copyActionToGroup(targetActionGroup, action);
                await ARSActionGroup.saveAll(targetActionGroup.source);
            }
        } else {
            ui.notifications.info(`${context.type} cannot be dropped on a ${droptype} area.`);
        }
        return true;
    }

    // Logic for when dropping into the general container area
    if (dropContainer) {
        if (context.type === 'Item') {
            const item = await fromUuid(context.uuid);
            if (item) {
                if (await dialogManager.confirm(`Copy all actions on ${item.name} here?`, 'Copy Actions?')) {
                    // copy all actionGroups on this item.
                    for (const actionGroup of item.actionGroups.values()) {
                        ARSActionGroup.copyActionGroup(actionGroup, this);
                    }
                    await ARSActionGroup.saveAll(this);
                }
                if (this.sheet) this.sheet.render();
            }
        } else if (context.type === 'ActionGroup') {
            const source = await fromUuid(context.sourceUuid);
            const actionGroup = source ? source.actionGroups.get(context.actionGroupId) : undefined;
            if (source !== this) {
                if (
                    await dialogManager.confirm(`Copy actionGroup ${actionGroup.name} to ${this.name} here?`, 'Copy Actions?')
                ) {
                    ARSActionGroup.copyActionGroup(actionGroup, this);
                    await ARSActionGroup.saveAll(this);
                }
            }
        } else {
            // Optionally notify for unhandled drop types on the container
            // ui.notifications.info(`Cannot drop ${context.type} here.`);
        }
        return true;
    }

    return false;
}

/**
 *
 * Toggle action group view state collapsed or full
 *
 * The is a set/getFlag setting stored on the object with actions and as map it to the name of the action group
 *
 * @param {*} event
 */
export async function toggleActionView(event) {
    // console.log('action.js toggleActionView', { event });

    const element = event.currentTarget;
    // const dataset = element.dataset;
    const li = element.closest('li');
    // const actionGroup = li.dataset.actionGroup;
    const sourceUuid = li.getAttribute('data-sourceitem-uuid');
    const sourceObject = await fromUuid(sourceUuid);

    const actionGroupId = li.getAttribute('data-action-group-id');
    const actionGroup = sourceObject.actionGroups.get(actionGroupId);

    const source = sourceObject instanceof ARSToken ? sourceObject.actor : sourceObject;

    const dataKey = `viewState.${source.id}.collapsedState`;
    const collapsedState = source.getFlag('ars', `actions.${actionGroupId}.display.collapsedState`) || 'none';
    // const collapsedState = game.user.getFlag('ars', dataKey) || 'none';
    const newState = collapsedState === 'none' ? 'block' : 'none';
    actionGroup.collapsedState = newState;
    await source.setFlag('ars', `actions.${actionGroupId}.display.collapsedState`, newState);
    actionGroup.save();
    await game.user.setFlag('ars', dataKey, newState);
}

/**
 *
 * Helper to create actions for simple damagelist/name and dmgType
 *
 */
async function createActionFromDamage(object, damageList, actionName = 'Attack', actionSpeed = 0) {
    // create base actionGroup
    const actionGroup = new ARSActionGroup(object, { name: actionName }, []);
    // create melee action entry
    const meleeAction = new ARSAction(object, { name: `${actionGroup.name}`, speed: actionSpeed });
    meleeAction.type = 'melee';
    meleeAction.ability = 'none';
    meleeAction.abilityCheck.type = 'none';
    meleeAction.saveCheck.type = 'none';
    meleeAction.img = ARS.icons.general.combat[meleeAction.type];
    actionGroup.add(meleeAction);
    object.actionGroups.set(actionGroup.id, actionGroup);

    function _createActionEntry(actionName, dmgType, diceString) {
        const newAction = new ARSAction(object, { name: `${actionGroup.name}`, speed: actionSpeed });
        newAction.name = actionName;
        newAction.damagetype = dmgType;
        newAction.type = 'damage';
        newAction.ability = 'none';
        newAction.formula = diceString;
        newAction.abilityCheck.type = 'none';
        newAction.saveCheck.type = 'none';
        newAction.img = ARS.icons.general.combat[newAction.type];
        actionGroup.add(newAction);
    }

    const _actionDamage = (dmg, dmgType = 'slashing') => {
        if (dmg) {
            let diceString = '';
            try {
                const match = dmg?.match(/^(\d+[\-]\d+$)/) || null;
                if (match && match[1]) diceString = match[1];
            } catch (err) {}

            if (diceString) {
                diceString = utilitiesManager.diceFixer(diceString);
            } else {
                diceString = dmg;
            }

            _createActionEntry(actionName, dmgType, diceString);
        } else {
            // console.log("createActionFromDamage", { object, dmg, actionBundle });
        }
    };

    // create damage entries for each valid damage dice we find in string
    damageList.forEach((entry) => {
        if (entry.dmg) {
            _actionDamage(entry.dmg, entry.dmgType);
        } else {
            _actionDamage(entry);
        }
    });

    return actionGroup.save();
}
export function createActionForNPCToken(token, damageList, actionName = 'Attack') {
    if (damageList && damageList.length) {
        return createActionFromDamage(token.actor, damageList, actionName);
    }
}
