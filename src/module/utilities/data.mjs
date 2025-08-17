/**
 * @fileoverview Data Utilities Module
 * 
 * This module provides utility functions for data processing, validation, and manipulation
 * within the Advanced Roleplay System (ARS). It includes functions for text processing,
 * formula validation, data format checking, and system migration tasks.
 * 
 * @module utilities/data

 * 
 * @exports {Function} getUniqueWordsAsArray - Extracts unique words from text as lowercase array
 * @exports {Function} isValidFormula - Validates mathematical formulas with variable support
 * @exports {Function} isJSONString - Tests if a string is valid JSON
 * @exports {Function} getUniqueFormulaName - Generates unique names for effect formulas
 * @exports {Function} createHashFromIds - Creates consistent hash IDs from two input IDs
 * @exports {Function} ConvertOldActionsManually - Migrates legacy action system to new format
 */

/**
 * Pass text in, returns an array of all unique words in lower case
 *
 * @param {*} text
 * @returns {Array}
 */
export function getUniqueWordsAsArray(text) {
    if (!text) return [];
    const words = text.match(/\b(\w+)\b/g);
    if (!words) return [];
    const uniqueWords = [...new Set(words.map((word) => word.toLowerCase()))];
    return uniqueWords;
}

/**
 * Tests if a given formula is valid based on simplified criteria:
 * - Contains mathematical operations and/or recognized JavaScript Math function names.
 * - If non-Math words are present, "@" must also be present anywhere in the formula.
 *
 * @param {string} formula The formula to test.
 * @returns {boolean} True if the formula meets the criteria, false otherwise.
 */
export function isValidFormula(formula) {
    // Check for recognized Math functions and basic operators
    const mathPattern = /(?:[+\-*/()]|Math\.\w+)/;

    // Check for any word characters that are not part of "Math."
    const nonMathWordsPattern = /\b(?!Math\.)[a-zA-Z_]+\w*\b/;

    // If there are non-Math words, the formula must contain '@'
    if (nonMathWordsPattern.test(formula)) {
        return formula.includes('@');
    }

    // Otherwise, it must contain at least one mathematical operator or function
    return mathPattern.test(formula);
}

/**
 * Test if a value is a json parsable string
 *
 * @param {*} value
 * @returns
 */
export function isJSONString(value) {
    try {
        JSON.parse(value);
        return true;
    } catch (e) {
        return false;
    }
}

/**
 *
 * Make sure name used for formula is unique
 *
 * @param {Array} effectFormulas ({ name: `${effect.name}-${change.key}`, formula: details.formula })
 * @param {String} baseName
 * @returns String
 *
 */
export function getUniqueFormulaName(effectFormulas, baseName) {
    let uniqueName = baseName;
    let counter = 1;
    while (effectFormulas.some((formula) => formula.name === uniqueName)) {
        uniqueName = `${baseName}_${counter}`;
        counter++;
    }
    return uniqueName;
}

/**
 *
 * Create a hash id that is the same using the provided effectId and actorId
 *
 * @param {String} effectId
 * @param {String} actorId
 * @returns {String} hash of the 2 ids.
 */
export function createHashFromIds(effectId, actorId) {
    const combinedString = `${effectId}-${actorId}`;
    let hash = 0;
    for (let i = 0; i < combinedString.length; i++) {
        const char = combinedString.charCodeAt(i);
        hash = (hash << 5) - hash + char;
        hash |= 0; // Convert to 32bit integer
    }
    const uniqueId = Math.abs(hash).toString(36).padStart(16, '0').slice(0, 16);
    return uniqueId;
}

/**
 * Convert the old *.system.actions to the new *.system.actionGroups
 *
 * Incase something is missed in a migration this can be used.
 *
 * This is safe to use as it will only convert items that do not
 * have a *.system.actionGroup but do have .actions.
 *
 *
 * This can be removed after v14 probably
 */
export async function ConvertOldActionsManually() {
    /**
     * this is the code used to convert old actions to new style
     *
     * this might be used in older migrate style
     *
     * const ag1 = game.ars.ARSAction.convertFromActionBundle(_token.actor, _token.actor.system.actions);
     *
     * const t1 = game.ars.ARSActionGroup.serializeGroups(ag1);
     *
     * _token.actor.update({'system.actionGroups':t1})
     *
     */
    ui.notifications.info(`Starting action to actionV2...`);

    // convert the bundle to actionGroups
    async function processObject(obj) {
        if (obj?.system?.actions && !obj?.system?.actionGroups) {
            const ag = game.ars.ARSAction.convertFromActionBundle(obj, obj.system.actions);
            const agSerial = game.ars.ARSActionGroup.serializeGroups(ag);
            await obj.update({ 'system.actionGroups': agSerial, 'system.-=actions': null });
        }
    }

    // convert actor and their contained items actions
    async function processActor(actor) {
        await processObject(actor);
        for (const item of actor.items) {
            await processObject(item);
        }
    }

    // check all scenes and convert all tokens actions
    for (const scene of game.scenes) {
        for (const token of scene.tokens) {
            if (token.actor) {
                await processActor(token.actor);
            }
        }
    }

    // check all actors in world and process actions
    for (const actor of game.actors) {
        await processActor(actor);
    }

    // check all items in world and process actions
    for (const item of game.items) {
        await processObject(item);
    }
    ui.notifications.info(`...DONE`, { permanent: true });
}

/**
 * Sets the weapon damage types configuration by merging base damage types with additional custom types.
 *
 * This function processes a comma-separated string of damage types and creates key-value pairs
 * where both the key and value are the trimmed damage type name. These are then merged with
 * the base weapon damage types to create the final configuration.
 *
 * @function setDamageTypes
 * @param {string} extraDamageTypes - Comma-separated string of additional damage types to add
 *                                   (e.g., "normal-fire,hot-fire,magical-fire")
 *
 * @example
 * // Add custom damage types to the system
 * setDamageTypes("holy-fire,dark-ice,void-energy");
 *
 * // Results in CONFIG.ARS.damageTypes containing:
 * // {
 * //   "slashing": "ARS.damageTypes.slashing",     // from base types
 * //   "piercing": "ARS.damageTypes.piercing",     // from base types
 * //   "holy-fire": "holy-fire",                   // from extraDamageTypes
 * //   "dark-ice": "dark-ice",                     // from extraDamageTypes
 * //   "void-energy": "void-energy"                // from extraDamageTypes
 * // }
 *
 * @example
 * // Handle empty or whitespace-heavy input
 * setDamageTypes("  fire-bolt  ,  ice-shard  ");
 * // Creates: { "fire-bolt": "fire-bolt", "ice-shard": "ice-shard" }
 *
 * @since v14
 * @see {@link CONFIG.ARS.baseDamageTypes} The base damage types that are always included
 * @see {@link CONFIG.ARS.damageTypes} The final merged damage types configuration
 */
export function setDamageTypes(extraDamageTypes) {
    const addTheseTypes =
        typeof extraDamageTypes === 'string'
            ? extraDamageTypes.split(',').reduce((acc, type) => {
                  const trimmedType = type.trim();
                  if (trimmedType) {
                      acc[trimmedType] = trimmedType.charAt(0).toUpperCase() + trimmedType.slice(1);
                  }
                  return acc;
              }, {})
            : {};

    const variant = game.ars?.config?.settings?.systemVariant;
    const variantDamageTypes = CONFIG.ARS.variantDamageTypes?.[variant] || {};
    const hasExtra = Object.keys(addTheseTypes).length > 0;
    const hasVariant = Object.keys(variantDamageTypes).length > 0;

    // Merge order: base -> variant -> extra; later entries override earlier keys
    CONFIG.ARS.damageTypes = {
        ...CONFIG.ARS.baseDamageTypes,
        ...(hasVariant ? variantDamageTypes : {}),
        ...(hasExtra ? addTheseTypes : {}),
    };
}
