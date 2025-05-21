import { ViewState } from '../../viewstate.js';
import { prepareActiveEffectCategories } from '../../effect/effects.js';
import { ARS } from '../../config.js';

/**
 * Prepare ability and save labels for the context.
 * @param {object} context
 * @param {Actor} actor
 */
export function prepareAbilityAndSaveLabels(context, actor) {
    context.abilityLabels = {};
    context.saveLabels = {};
    for (const [key, value] of Object.entries(actor.system.abilities)) {
        context.abilityLabels[key] = game.i18n.localize(CONFIG.ARS.abilityTypes[key] || key);
    }
    for (const [key, value] of Object.entries(actor.system.saves)) {
        context.saveLabels[key] = game.i18n.localize(CONFIG.ARS.saves[key] || key);
    }
}

/**
 * Prepare weapon proficiency indicator for the context.
 * @param {object} context
 * @param {Actor} actor
 */
export function prepareWeaponProficiencyIndicator(context, actor) {
    context.weaponProficiencyIndicator = {};
    for (const weapon of actor.weapons) {
        context.weaponProficiencyIndicator[weapon.id] = weapon.system.proficient;
    }
}

/**
 * Prepare hit table for the context.
 * @param {object} context
 * @param {Actor} actor
 */
export function hitTable(context, actor) {
    // Example: Add a hit table to the context (customize as needed)
    context.hitTable = actor.system.combat?.hitTable || [];
}

/**
 * Prepare the context data for ARSActorSheetV2 and its descendants.
 * @param {ARSActorSheetV2} sheet - The sheet instance.
 * @param {object} options - The options passed to _prepareContext.
 * @returns {Promise<object>} The context object for the Handlebars template.
 */
export async function prepareContext(sheet, options) {
    const variant = game.ars.config.settings.systemVariant;
    ViewState.initViewState(sheet.actor);

    const superData = await sheet._superPrepareContext(options);

    let enrichedBiography = '';
    try {
        enrichedBiography = await foundry.applications.ux.TextEditor.implementation.enrichHTML(
            sheet.actor.system.details.biography?.value || '',
            { async: true }
        );
    } catch (error) {
        console.error('Error enriching biography:', error);
    }

    const context = {
        ...superData,
        isDM: game.user.isDM,
        isGM: game.user.isGM,
        variant,
        isNPC: sheet.actor.type === 'npc',
        isPC: sheet.actor.type === 'character',
        cssClass: sheet.actor.owner ? 'editable' : 'locked',
        owner: sheet.actor.isOwner,
        editable: sheet.isEditable,
        config: CONFIG.ARS,
        const: foundry.utils.getProperty(globalThis, 'CONST') || {},
        game,
        enrichedBiography,
        actor: sheet.actor,
        token: sheet.token,
        effects: prepareActiveEffectCategories(sheet.actor.allApplicableEffects()),
        items: sheet.actor.items,
        system: sheet.actor.system,
        hasActions:
            sheet.actor.system?.actions?.length > 0 ||
            (sheet.actor.actionInventory && sheet.actor.actionInventory.some((item) => item.system?.actions?.length > 0)),
        attackMatrixIds: ARS.matrixIds[variant],
    };

    if (sheet.actor.isOwner) {
        prepareAbilityAndSaveLabels(context, sheet.actor);
        prepareWeaponProficiencyIndicator(context, sheet.actor);
        hitTable(context, sheet.actor);
    }

    return context;
}
