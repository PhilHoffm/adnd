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
    // console.log("macros.js createOSRICMacro", { data, slot })
    let macro;
    let newMacro = {
        // id: 0,
        name: "",
        type: "script",
        img: "",
        command: "",
        flags: { "osric.ItemMacrow": true }
    }
    if (data.type === 'Memorization') {
        // console.log("macros.js", "createOSRICMacro", { item })
        // Create the macro command
        newMacro.name = data.data.name;
        newMacro.img = data.data.img;
        newMacro.command = `game.osric.rollItemMacro("memorization;${data.data.level};${data.data.index};${data.data.type};${data.data.name}");`;
        newMacro.flags = {
            "osric.ItemMacrow": true,
            "osric.memorization": {
                "level": data.data.level,
                "index": data.data.index,
                "type": data.data.type,
            }
        }

        macro = game.macros.find(m => (m.command === newMacro.command));
    } else if (data.type === 'Item') {
        if (!("data" in data)) return ui.notifications.warn("You can only create macro buttons for owned Items");
        const item = data.data;
        // console.log("macros.js createOSRICMacro Item", { item })
        if (['weapon', 'skill', 'potion'].includes(item.type)) {
            // Create the macro command
            // newMacro.id = item.id;
            newMacro.name = item.name;
            newMacro.img = item.img;
            newMacro.command = `game.osric.rollItemMacro("${item.type};${item._id};${item.name}");`;

            macro = game.macros.find(m => (m.id === item.id) && (m.command === newMacro.command));
        } else {
            ui.notifications.warn(`Cannot create macro for "${item.type}" items.`);
            return;
        }
    } else {
        // do nothing
        return;
    }


    if (!macro) {
        // console.log("macros.js", "createOSRICMacro", { macro, newMacro })
        macro = await Macro.create(newMacro);
        game.user.assignHotbarMacro(macro, slot);
    }
    return false;
}

/**
 * Create a Macro from an Item drop.
 * 
 * Get an existing item macro if one exists, otherwise create a new one.
 * 
 * @param {string} rollParameters Comma dilemited valued: type,id,name of item
 * @return {Promise}
 */
export async function rollItemMacro(rollParameters) {
    const params = rollParameters.split(';');
    const type = params[0].trim();
    let id, name, sindex, slevel, stype;
    if (type === 'memorization') {
        slevel = parseInt(params[1].trim());
        sindex = parseInt(params[2].trim());
        stype = params[3].trim();
        name = params.slice(4, params.length).join(";").trim(); // get everything else as name
    } else {
        id = params[1].trim();
        name = params.slice(2, params.length).join(";").trim(); // get everything else as name
    }
    const speaker = ChatMessage.getSpeaker();
    let actor;
    if (speaker.token) actor = game.actors.tokens[speaker.token];
    if (!actor) actor = game.actors.get(speaker.actor);
    let item, macroData;
    // console.log("macros.js", "rollItemMacro=====================", { params, type, id, name, speaker, actor })
    if (!actor) return ui.notifications.warn(`You have no controlled actor`);

    if (type === 'memorization') {
        // console.log("macros.js", "rollItemMacro", { slevel, sindex, stype, name })
        const macro = game.macros.find(m => (parseInt(getProperty(m, "data.flags.osric.memorization.level")) === slevel &&
            parseInt(getProperty(m, "data.flags.osric.memorization.index")) === sindex &&
            getProperty(m, "data.flags.osric.memorization.type") === stype));
        // console.log("macros.js", "rollItemMacro", { macro })
        if (macro) {
            const memSlots = getProperty(actor, "data.data.spellInfo.memorization");
            const memSlot = memSlots[stype][slevel][sindex];
            // console.log("macros.js rollItemMacro", { memSlots, memSlot })
            item = await actor.getEmbeddedDocument("Item", memSlot.id);
            if (!item) item = await utilitiesManager.getItem(memSlot.id);// actor._getSpellById(game.osric.library.spells[stype].all, memSlot.id);
            macroData = {
                index: sindex,
                level: slevel,
                type: stype,
            }
        }
    } else {
        // item = actor ? actor.items.find(i => i.id === id) : null;
        item = await actor.getEmbeddedDocument("Item", id);
    }
    if (item) {
        console.log("macros.js rollItemMacro", { item, type, macroData })
        // Trigger the item roll
        return item.runMacro(actor, type, macroData);
    } else {
        return ui.notifications.warn(`Your controlled Actor does not have an item named ${name}`);
    }
}
