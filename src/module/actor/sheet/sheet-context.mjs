import { ViewState } from '../../viewstate.js';
import { prepareActiveEffectCategories } from '../../effect/effects.js';
import { ARS } from '../../config.js';

/**
 * Prepare weapon proficiency indicator for the context.
 * @param {object} context
 * @param {Actor} actor
 */
export function prepareWeaponProficiencyIndicator(context = undefined, actor) {
    let profWeapons = {};
    for (const profItem of actor.proficiencies) {
        for (const weapon of Object.values(profItem.system.appliedto)) {
            profWeapons[weapon.id] = weapon.id;
        }
    } // end profs check

    for (const weap of actor.weapons) {
        let prof = false;
        if (profWeapons[weap.id]) {
            weap.system.proficient = true;
        }
    }
}

/**
 * Prepare hit table for the context.
 * @param {Actor} actor
 */
export function hitTable(actor) {
    const thaco = parseInt(actor.system.attributes.thaco.value);
    const hits = [];
    for (let i = 10; i > -11; i--) {
        hits.push({ ac: i, hit: thaco - i });
    }
    return (actor.system.matrix = hits || []);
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

    let enrichedBiography = '';

    try {
        enrichedBiography = await foundry.applications.ux.TextEditor.enrichHTML(
            sheet.actor.system.details.biography?.value || '',
            { async: true, secrets: sheet.actor.isOwner, relativeTo: sheet.actor }
        );
    } catch (error) {
        console.error('Error enriching biography:', error);
    }

    const context = {
        ARS: ARS,
        isDM: game.user.isDM,
        isGM: game.user.isGM,
        variant,
        isNPC: sheet.actor.type === 'npc',
        isPC: sheet.actor.type === 'character',
        cssClass: sheet.actor.owner ? 'editable' : 'locked',
        owner: sheet.actor.isOwner,
        isOwner: sheet.actor.isOwner,
        editable: sheet.isEditable,
        config: CONFIG.ARS,
        const: foundry.utils.getProperty(globalThis, 'CONST') || {},
        game,
        biographyHTML: enrichedBiography,
        biographyField: new foundry.data.fields.HTMLField(), //sheet.actor.system.schema.getField("details.biography.html").fieldPath,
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
        prepareWeaponProficiencyIndicator(context, sheet.actor);
        // Must do this here, in onRender its too late
        hitTable(sheet.actor);
    }

    return context;
}
