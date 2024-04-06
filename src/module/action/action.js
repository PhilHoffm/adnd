import { ARS } from '../config.js';

/**
 * //TODO:
 * 
 * Actions that are attached to items or actors, basically in anything
 * 
 * This class will take the old action object and put it into 
 * the class and it will become a ARSAction object
 * 
 *       "action":{
         "img":"",
         "templates":[
            "itemDescription"
         ],
         "ability":"none",
         "type":"cast",
         "targeting":"",
         "successAction":"",
         "targetType": "",
         "formula":"",
         "otherdmg":[
            
         ],
         "effectList":[
            
         ],
         "effect":{
            "duration":{
               "formula":"",
               "type":"round"
            },
            "changes":[
               
            ]
         },
         "speed":0,
         "damagetype":"slashing",
         "resource":{
            "type":"none",
            "itemId":"",
            "reusetime":"",
            "count":{
               "cost":1,
               "min":0,
               "max":1,
               "value":0
            }
         },
         "magicpotency": 0,
         "properties":[]
      },
 * 
 */
export class ARSAction {
    /**
     *
     * @param {Object} source actor, item
     * @param {Number} atIndex where in the actions list should this be placed?
     */
    constructor(source, data, atIndex) {
        this.sort = atIndex;
        if (source?.name) {
            this.name = source.name;
        } else {
            this.name = data.name ? data.name : 'unknown';
        }
        if (source?.img) {
            this.img = source.img;
        } else {
            // set the default image on action if object unset, to "cast" as it's the default new action type.
            this.img = data.img ? data.img : ARS.icons.general.combat.cast;
        }
        this.ability = data.ability || 'none';
        this.type = data.type || 'cast';
        this.targeting = data.targeting || '';
        this.successAction = data.successAction || '';
        this.formula = data.formula || '';
        this.otherdmg = data.otherdmg || [];
        this.effectList = data.effectList || [];
        this.effect = data.effect || { duration: { formula: '', type: 'round' }, changes: [] };
        this.speed = data.speed || 0;
        this.damagetype = data.damagetype || 'slashing';
        this.resource = data.resource || {
            type: 'none',
            itemId: '',
            reusetime: '',
            count: { cost: 1, min: 0, max: 1, value: 0 },
        };
        this.magicpotency = data.magicpotency || 0;
        this.properties = data.properties || [];

        if (!this.id) this.id = randomID(16);
        this.parentuuid = source.parentuuid ? source.parentuuid : undefined;
    }

    serialize() {
        return {
            sort: this.sort,
            name: this.name,
            img: this.img,
            ability: this.ability,
            type: this.type,
            targeting: this.targeting,
            successAction: this.successAction,
            formula: this.formula,
            otherdmg: this.otherdmg,
            effectList: this.effectList,
            effect: this.effect,
            speed: this.speed,
            damagetype: this.damagetype,
            resource: this.resource,
            magicpotency: this.magicpotency,
            properties: this.properties,
            parentuuid: this.parentuuid,
        };
    }

    // constructor(source, atIndex = 0, inGroup = '') {
    //     let action = duplicate(game.system.template.Item['action']);
    //     if (action.templates instanceof Array) {
    //         action.templates.forEach((t) => {
    //             action = mergeObject(action, game.system.template.Item.templates[t]);
    //         });
    //     }

    //     // add save and ability check templates into action as well, will be action[x].save/action[x].abilityCheck
    //     action = mergeObject(action, game.system.template.Item['saveCheck']);
    //     action = mergeObject(action, game.system.template.Item['castShapeProperties']);
    //     action = mergeObject(action, game.system.template.Item['abilityCheck']);
    //     action.id = randomID(16);
    //     delete action.templates;

    //     action.index = atIndex;
    //     action.sort = atIndex;
    //     if (inGroup) {
    //         action.name = inGroup;
    //     } else if (source && source.name) {
    //         action.name = source.name;
    //     } else {
    //         action.name = 'unknown';
    //     }
    //     if (source && source.img) {
    //         action.img = source.img;
    //     } else {
    //         // set the default image on action if object unset, to "cast" as it's the default new action type.
    //         action.img = ARS.icons.general.combat.cast;
    //     }

    //     if (!action.id) action.id = randomID(16);
    //     action.parentuuid = source.parentuuid;

    //     Object.assign(this, action);
    // }

    // Convert the class instance to a simple object
    toObject() {
        return Object.assign({}, this);
    }

    /**
     *
     * Create ARSAction from raw actionObject (not ARSAction yet)
     *
     * @param {Object} actionObject
     */
    createFromAction(actionObject) {
        // Copy all enumerable properties from actionObject to this
        if (typeof actionObject !== 'object' || actionObject === null) {
            throw new Error('Invalid actionObject provided to ARSAction createFromAction');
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
     * @param {Object} bundle
     * @returns
     */
    static convertFromActionBundle(bundle) {
        if (!Array.isArray(bundle) || bundle.length === 0) {
            throw new Error('Invalid or empty bundle provided');
        }

        const actions = {};

        // First loop: Create ARSAction instances and group them by name
        for (const action of bundle) {
            if (!action || action.index < 0 || !action.name) {
                throw new Error('Invalid action structure in bundle');
            }

            const actionSource = fromUuidSync(action.parentuuid);
            const newAction = new ARSAction(actionSource, action, action.index);
            if (!actions[action.name]) {
                actions[action.name] = [];
            }
            actions[action.name].push(newAction);
        }

        const actionGroups = [];

        // Second loop: Create ARSActionGroup instances from the grouped actions
        for (const groupName in actions) {
            const groupActions = actions[groupName];
            const actionWithSpeed = groupActions.find((action) => ['cast', 'melee', 'thrown', 'ranged'].includes(action.type));
            const speed = actionWithSpeed ? actionWithSpeed.speed : 0;

            const newGroup = new ARSActionGroup(groupName, speed, groupActions);
            actionGroups.push(newGroup);
        }

        return actionGroups;
    }
} // end class ARSAction

/**
 * Class that is a group of Actions.
 */
export class ARSActionGroup {
    /**
     *
     * @param {String} name
     * @param {Number} speed
     * @param {Array} actions
     */
    constructor(name, speed, actions) {
        this.name = name;
        this.speedfactor = speed;
        this.actions = {};
        this.actionsMap = new Map();

        if (actions) {
            this.initializeActions(actions);
        }
    }

    initializeActions(actions) {
        actions.sort((a, b) => a.index - b.index);
        actions.forEach((action) => this.add(action));
        this.actionsMap = new Map(Object.entries(this.actions));
    }

    // Convert the class instance to a simple object
    toObject() {
        return Object.assign({}, this);
    }

    /**
     * Add action to group
     *
     * @param {*} action
     * @returns
     */
    add(action) {
        action.group = this;
        this.actions[action.id] = action;
        this.actionsMap.set(action.id, action);
    }

    /**
     * Remove action from group
     *
     * @param {*} action
     * @returns
     */
    remove(action) {
        const actionId = action.id;
        if (action && this.actions[actionId]) {
            action.group = null;
            delete this.actions[actionId];
            this.actionsMap.delete(actionId); // Remove from the actionsMap
        }

        return this;
    }

    /** serialize data for save to database */
    serialize() {
        const actionsSerialized = [];
        for (const [id, action] of Object.entries(this.actions)) {
            actionsSerialized.push(action.serialize());
        }

        return {
            name: this.name,
            speedfactor: this.speedfactor,
            actions: actionsSerialized,
        };
    }

    /** deserilize data into class based style for ease of use */
    static deserialize(data) {
        const actions = [];

        if (data.actions) {
            for (const [id, action] of Object.entries(data.actions)) {
                actions.push(action.deserialize());
            }
        }

        return new ARSActionGroup(data.name, data.speedfactor, actions);
    }
    /**
     * Sort actions in group by order values
     *
     * @returns
     */
    sort() {
        // Step 1: Convert Map to Array
        let mapArray = Array.from(this.actions);

        // Step 2: Sort the Array based on the 'sort' property of the objects
        mapArray.sort((a, b) => a[1].sort - b[1].sort);

        // Step 3: Create a New Map from the Sorted Array
        // this.actions = new Map(mapArray);
        this.actions = mapArray;

        return this;
    }

    /** serialize an array of ARSActionGroup class objects */
    static serializeGroups(allGroups) {
        const serializedGroups = [];
        for (const group of allGroups) {
            serializedGroups.push(group.serialize());
        }

        return serializedGroups;
    }

    /** deserialize an array of serialized ARSActionGroup objects */
    static deserializeGroups(serializedGroups) {
        const allGroups = [];
        for (const serializedGroup of serializedGroups) {
            const group = ARSActionGroup.deserialize(serializedGroup);
            allGroups.push(group);
        }

        return allGroups;
    }
} // end class ARSActionGroup
