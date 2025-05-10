import * as utilitiesManager from './utilities.js';
import { ARSAction, ARSActionGroup } from './action/action.js';

/* -------------------------------------------- */
/*  Hotbar Macros Extended                      */
/* -------------------------------------------- */

/**
 * Creates a macro for the Advanced Roleplay System (ARS) based on the type of data dropped onto the hotbar.
 * Supports various types such as items, actors, journals, compendiums, and more.
 *
 * @async
 * @function createARSMacro
 * @param {Object} dropData - The data object representing the dropped entity.
 * @param {string} dropData.type - The type of the dropped entity (e.g., 'Item', 'Actor', 'Compendium').
 * @param {string} dropData.uuid - The unique identifier of the dropped entity.
 * @param {Object} [dropData.macroData] - Additional macro-specific data (used for certain types like 'Memorization').
 * @param {string} [dropData.macroData.name] - The name of the macro.
 * @param {string} [dropData.macroData.img] - The image/icon for the macro.
 * @param {number} slot - The hotbar slot where the macro will be placed.
 * @returns {Promise<void>} Resolves when the macro is created and assigned to the hotbar.
 */
export async function createARSMacro(dropData, slot) {
    console.log('macros.js createARSMacro', { dropData, slot });
    const macroData = { type: 'script', scope: 'actor' };

    /**
     * Handles the creation of a macro for memorization slots.
     * @private
     */
    switch (dropData.type) {
        case 'Memorization': {
            const actor = fromUuidSync(dropData.actorUuid);
            const command =
                `// Macro to use Memorization slot created for "${actor.name}"\n` +
                `const actor = await fromUuid('${dropData.actorUuid}');\n` +
                `const spell = await fromUuid('${dropData.uuid}');\n` +
                `const macroData = {actor:actor,slotIndex:${dropData.macroData.index},slotLevel:${dropData.macroData.level},slotType:'${dropData.macroData.type}'};\n` +
                `spell.runMacro(macroData);\n`;

            foundry.utils.mergeObject(macroData, {
                name: dropData.macroData.name,
                img: dropData.macroData.img,
                command: command,
                flags: { 'ars.itemMacro': true },
            });
            break;
        }

        /**
         * Handles the creation of a macro for items.
         * @private
         */
        case 'Item': {
            const item = await fromUuid(dropData.uuid);
            if (item) {
                let cmd;
                if (['weapon', 'skill', 'potion'].includes(item.type)) {
                    cmd =
                        `// Macro to use Item created for "${game.user.name}"\n` +
                        `const item = await fromUuid('${item.uuid}');\n` +
                        `item.runMacro();\n`;
                } else {
                    cmd =
                        `// Macro to use Item created for "${game.user.name}"\n` +
                        `const item = await fromUuid('${dropData.itemUuid}');\n` +
                        `item.sheet.render(true);\n`;
                }

                foundry.utils.mergeObject(macroData, {
                    name: item.name,
                    img: item.img,
                    command: cmd,
                    flags: { 'ars.itemMacro': true },
                });
            } else {
                ui.notifications.error(`Cannot find ${dropData.type} to create macro for "${dropData.uuid}".`);
                return true;
            }
            break;
        }

        /**
         * Handles the creation of a macro for actors, roll tables, and journal entries.
         * @private
         */
        case 'Actor':
        case 'RollTable':
        case 'JournalEntry': {
            const objectEntry = await fromUuid(dropData.uuid);
            if (objectEntry) {
                const command =
                    `// Macro to use ${dropData.type}\n` +
                    `const entry = await fromUuid('${objectEntry.uuid}');\n` +
                    `entry.sheet.render(true);\n`;

                foundry.utils.mergeObject(macroData, {
                    name: objectEntry.name,
                    img: objectEntry.img,
                    command: command,
                });
            } else {
                ui.notifications.error(`Cannot find ${dropData.type} to create macro for "${dropData.uuid}".`);
                return true;
            }
            break;
        }

        /**
         * Handles the copying of an existing macro to another slot.
         * @private
         */
        case 'Macro': {
            const copyMacro = await fromUuid(dropData.uuid);
            if (copyMacro) {
                foundry.utils.mergeObject(macroData, copyMacro.toObject());
            } else {
                ui.notifications.error(`Cannot find macro to copy for "${dropData.uuid}".`);
                return true;
            }
            break;
        }

        /**
         * Handles the creation of a macro for opening a compendium.
         * @private
         */
        case 'Compendium': {
            {
                const command = `//Macro to open a Compendium\n` + `game.packs.get("${dropData.collection}").render(true)\n`;
                const compendium = game.packs.get(dropData.collection);
                if (compendium) {
                    foundry.utils.mergeObject(macroData, {
                        name: compendium.title,
                        img: 'icons/svg/book.svg',
                        command: command,
                    });
                } else {
                    ui.notifications.error(`Cannot find compendium to open "${dropData.collection}".`);
                    return true;
                }
            }
            break;
        }

        /**
         * Displays an error notification for unsupported macro types.
         * @private
         */
        default: {
            ui.notifications.error(`Macros for type "${dropData.type}" are not currently supported.`);
            return true;
        }
    }

    const dontClone = game.settings.get('ars', 'macroDontCloneOnDrop');

    /**
     * Prevents duplication of macros based on user settings.
     * @private
     */
    let macro;

    if (dontClone) {
        macro =
            (await game.macros.find((m) => m.name === macroData.name && m.command === macroData.command)) ||
            (await Macro.create(macroData));
    } else {
        macro =
            game.macros.find((m) => m.name === macroData.name && m.command === macroData.command && m.author.isSelf) ||
            (await Macro.create(macroData));
    }

    /**
     * Assigns the created macro to the specified hotbar slot.
     * @private
     */
    game.user.assignHotbarMacro(macro, slot);
}
