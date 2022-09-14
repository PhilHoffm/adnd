import * as utilitiesManager from "./utilities.js";

/* -------------------------------------------- */
/*  Hotbar Macros                               */
/* -------------------------------------------- */

/**
 * Create a Macro from an Item drop.
 * Get an existing item macro if one exists, otherwise create a new one.
 * 
 * @param {Object} data     The dropped data
 * @param {number} slot     The hotbar slot to use
 * @returns {Promise}
 */
export async function createOSRICMacro(data, slot) {
    console.log("macros.js createOSRICMacro", { data, slot })
    const macroData = { type: "script", scope: "actor" };
    switch (data.type) {

        case 'Memorization':
            const actor = fromUuidSync(data.actorUuid);
            const command =
                `// Macro to use Memorization slot created for "${actor.name}"\n` +
                `const actor = fromUuidSync('${data.actorUuid}');\n` +
                `const spell = fromUuidSync('${data.uuid}');\n` +
                `const macroData = {actor:actor,slotIndex:${data.macroData.index},slotLevel:${data.macroData.level},slotType:'${data.macroData.type}'};\n` +
                `spell.runMacro(macroData);\n`;

            foundry.utils.mergeObject(macroData, {
                name: data.macroData.name,
                img: data.macroData.img,
                // command: `game.osric.rollItemMacro("memorization;${data.data.level};${data.data.index};${data.data.type};${data.data.name}");`,
                command: command,
                flags: { "osric.itemMacro": true },
            });
            break;

        case 'Item':
            const item = await fromUuid(data.uuid);
            if (['weapon', 'skill', 'potion'].includes(item.type)) {

                const command =
                    `// Macro to use Item created for "${item.actor.name}"\n` +
                    `const item = fromUuidSync('${item.uuid}');\n` +
                    `item.runMacro();\n`

                foundry.utils.mergeObject(macroData, {
                    name: item.name,
                    img: item.img,
                    command: command,
                    flags: { "osric.itemMacro": true }
                });
            }
            break;
        default:
            ui.notifications.warn(`Cannot create macro for "${data.type}" items.`);
            break;
    }

    // console.log("macros.js createOSRICMacro", { slot, macroData })

    const macro = game.macros.find(m => (m.name === macroData.name) && (m.command === macroData.command)
        && m.author.isSelf) || await Macro.create(macroData);
    // console.log("macros.js createOSRICMacro", duplicate(macro))
    game.user.assignHotbarMacro(macro, slot);
}

// /**
//  * //TODO: this should be removed probably unless I want to keep spell slot macros
//  * 
//  * Create a Macro from an Item drop.
//  * 
//  * Get an existing item macro if one exists, otherwise create a new one.
//  * 
//  * @param {string} rollParameters Comma dilemited valued: type,id,name of item
//  * @return {Promise}
//  */
// export async function rollItemMacro(rollParameters) {
//     const params = rollParameters.split(';');
//     const type = params[0].trim();
//     let uuid, name, sindex, slevel, stype;
//     if (type === 'memorization') {
//         slevel = parseInt(params[1].trim());
//         sindex = parseInt(params[2].trim());
//         stype = params[3].trim();
//         name = params.slice(4, params.length).join(";").trim(); // get everything else as name
//     } else {
//         uuid = params[1].trim();
//         name = params.slice(2, params.length).join(";").trim(); // get everything else as name
//     }
//     const speaker = ChatMessage.getSpeaker();
//     let actor;
//     if (speaker.token) actor = game.actors.tokens[speaker.token];
//     if (!actor) actor = game.actors.get(speaker.actor);
//     let item, macroData;
//     // console.log("macros.js", "rollItemMacro=====================", { params, type, uuid, name, speaker, actor })
//     if (!actor) return ui.notifications.warn(`You have no controlled actor`);

//     if (type === 'memorization') {
//         // console.log("macros.js", "rollItemMacro", { slevel, sindex, stype, name })
//         const macro = game.macros.find(m => (parseInt(getProperty(m, "flags.osric.memorization.level")) === slevel &&
//             parseInt(getProperty(m, "flags.osric.memorization.index")) === sindex &&
//             getProperty(m, "flags.osric.memorization.type") === stype));
//         // console.log("macros.js", "rollItemMacro", { macro })
//         if (macro) {
//             const memSlots = getProperty(actor, "system.spellInfo.memorization");
//             const memSlot = memSlots[stype][slevel][sindex];
//             // console.log("macros.js rollItemMacro", { memSlots, memSlot })
//             item = await actor.getEmbeddedDocument("Item", memSlot.id);
//             if (!item) item = await utilitiesManager.getItem(memSlot.id);// actor._getSpellById(game.osric.library.spells[stype].all, memSlot.id);
//             macroData = {
//                 index: sindex,
//                 level: slevel,
//                 type: stype,
//             }
//         }
//     } else {
//         item = await fromUuid(uuid);
//     }
//     if (item) {
//         // console.log("macros.js rollItemMacro", { item, type, macroData })
//         // Trigger the item roll
//         return item.runMacro(actor, type, macroData);
//     } else {
//         return ui.notifications.warn(`Your controlled Actor does not have an item named ${name}`);
//     }
// }
