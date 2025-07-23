import { ARS } from '../config.js';
import * as dialogManager from '../dialog.js';
import { ARSActionGroup } from '../action/action.js';
import { ARSCharacterSheetV2 } from '../actor/actor-sheet-characterv2.mjs';
import { ARSNPCSheetV2 } from '../actor/actor-sheet-npcv2.mjs';

/**
 * Retrieves the human-readable label of a compendium pack given an item's pack identifier.
 * @param {string} packIdentifier - The compendium pack identifier from item.pack.
 * @returns {string|null} The human-readable label of the compendium, or null if not found.
 */
function getCompendiumLabelFromPackIdentifier(packIdentifier) {
    // Find the compendium pack in the game.packs collection
    const pack = game.packs.find((p) => p.collection === packIdentifier);

    // If the pack is found, return its label; otherwise, return null
    return pack ? pack.metadata.label : null;
}

/**
 * Refresh actor sheets that are opened
 *
 */
export function refreshAllActorSheetsOpened() {
    for (let key in ui.windows) {
        const app = ui.windows[key];
        // Check if the window is an instance of ActorSheet
        if (app instanceof ARSCharacterSheetV2 || app instanceof ARSNPCSheetV2) {
            // Re-render the actor sheet
            app.render(true);
        }
    }
}

/**
 * Sync owned spells with source spells.
 *
 * Search through an actor's owned items for spells, look for matching spells
 * in the game items and compendiums, and update the actor's spell with
 * differences from the found spell.
 *
 * @param {Actor} actor - The actor to search through.
 */
export async function updateActorSpellsFromSources(actor) {
    // Ensure the actor has items
    if (!actor.items) return;

    /** helper function to match spell */
    function validSpellMatch(item, spell) {
        return (
            item.type === 'spell' &&
            item.system?.attributes?.type.toLowerCase() !== 'scroll' &&
            item.name === spell.name &&
            item.system.type === spell.system.type &&
            item.system.level === spell.system.level
        );
    }

    /**
     * Update the spell on the actor with differences from the found spell.
     * @param {Item} spell - The actor's spell to update.
     * @param {Item} foundSpell - The found matching spell.
     */
    async function updateSpell(spell, foundSpell) {
        const diff = foundry.utils.diffObject(spell.toObject(), foundSpell.toObject());

        // Define an array of properties to exclude from the update
        const excludeProperties = ['quantity', 'learned', 'xp', 'attributes', 'weight'];

        // Remove the excluded properties from diff.system if present
        if (diff.system) {
            excludeProperties.forEach((prop) => {
                if (diff.system.hasOwnProperty(prop)) delete diff.system[prop];
            });
        }

        // Check if there's anything left to update after excluding properties
        if (!foundry.utils.isEmpty(diff) && !foundry.utils.isEmpty(diff.system)) {
            // ui.notifications.warn(`Updating ${spell.name}.`);
            console.log(`Updating ${spell.name}`, { spell, foundSpell }, diff);
            await spell.update({ system: diff.system });
            ARSActionGroup.loadAll(spell);
        }
    }

    // Search in compendiums
    const allItemPacks = game.packs.filter((i) => i.metadata.type === 'Item');
    let packItems = [];
    for (let pack of allItemPacks) {
        const packContent = await pack.getDocuments();
        packItems = packItems.concat(packContent);
    }

    // Search for matches in game.items and loaded compendiums

    let loopTotal = game.items.size;
    let loopCount = 0;
    // Create the progress notification
    // const progress = ui.notifications.notify(`Updating spell ${spell.name}`, {
    //     type: 'info',
    //     progress: true,
    //     permanent: true,
    // });
    const progress = ui.notifications.info('Updating spells', { progress: true });
    for (let spell of actor.spells) {
        loopCount++;
        let matches = [];
        game.items.forEach((item) => {
            if (validSpellMatch(item, spell)) {
                matches.push({ item, source: 'World' });
            }
        });

        packItems.forEach((item) => {
            if (validSpellMatch(item, spell)) {
                // matches.push({ item, source: pack.metadata.label });
                matches.push({ item, source: getCompendiumLabelFromPackIdentifier(item.pack) });
            }
        });

        // If there are multiple matches, prompt the user to select one
        if (matches.length > 1) {
            let dialogContent = `<form><div class="form-group"><label>Multiple matches found for ${spell.name}, select one:</label><select id="match-select">`;
            matches.forEach((match, index) => {
                dialogContent += `<option value="${index}">${match.item.name} (${match.source})</option>`;
            });
            dialogContent += `</select></div></form>`;

            new Dialog({
                title: `Select Match for ${spell.name}`,
                content: dialogContent,
                buttons: {
                    select: {
                        icon: '<i class="fas fa-check"></i>',
                        label: 'Select',
                        callback: (html) => {
                            const selectedIndex = parseInt(html.find('#match-select').val());
                            const selectedMatch = matches[selectedIndex];
                            updateSpell(spell, selectedMatch.item);
                        },
                    },
                },
            }).render(true);
        } else if (matches.length === 1) {
            // If there is exactly one match, update the spell directly
            updateSpell(spell, matches[0].item);
        }
        const pct = Math.min((loopCount + 1) / loopTotal, 1.0);
        progress.update({ pct, message: `Updating spell ${spell.name}` });
    }
    progress.update({ pct: 1.0, message: `Updating spells` });
    ui.notifications.notify(`Update complete.`);
}

/**
 * Sync owned powers with source powers. A simple port of the sync-spells method
 * @param {Actor} actor - The actor to search through.
 */
export async function updateActorPowersFromSources(actor) {
    // Ensure the actor has items
    if (!actor.items) return;

    /** helper function to match power */
    function validPowerMatch(item, power) {
        return item.type === 'power' && item.name === power.name;
    }

    /**
     * Update the power on the actor with differences from the found power.
     * @param {Item} power - The actor's power to update.
     * @param {Item} foundPower - The found matching power.
     */
    async function updatePower(power, foundPower) {
        const diff = foundry.utils.diffObject(power.toObject(), foundPower.toObject());

        // Define an array of properties to exclude from the update
        const excludeProperties = ['quantity', 'learned', 'xp', 'attributes', 'weight'];

        // Remove the excluded properties from diff.system if present
        if (diff.system) {
            excludeProperties.forEach((prop) => {
                if (diff.system.hasOwnProperty(prop)) delete diff.system[prop];
            });
        }

        // Check if there's anything left to update after excluding properties
        if (!foundry.utils.isEmpty(diff) && !foundry.utils.isEmpty(diff.system)) {
            // ui.notifications.warn(`Updating ${power.name}.`);
            console.log(`Updating ${power.name}`, { power, foundPower }, diff);
            await power.update({ img: foundPower.img, system: diff.system });
            ARSActionGroup.loadAll(power);
        }
    }

    // Search in compendiums
    const allItemPacks = game.packs.filter((i) => i.metadata.type === 'Item');
    let packItems = [];
    for (let pack of allItemPacks) {
        const packContent = await pack.getDocuments();
        packItems = packItems.concat(packContent);
    }

    // Search for matches in game.items and loaded compendiums
    let loopTotal = game.items.size;
    let loopCount = 0;
    // Create the progress notification
    const progress = ui.notifications.info('Updating powers', { progress: true });
    for (let power of actor.powers) {
        loopCount++;
        let matches = [];
        game.items.forEach((item) => {
            if (validPowerMatch(item, power)) {
                matches.push({ item, source: 'World' });
            }
        });

        packItems.forEach((item) => {
            if (validPowerMatch(item, power)) {
                // matches.push({ item, source: pack.metadata.label });
                matches.push({ item, source: getCompendiumLabelFromPackIdentifier(item.pack) });
            }
        });

        // If there are multiple matches, prompt the user to select one
        if (matches.length > 1) {
            let dialogContent = `<form><div class="form-group"><label>Multiple matches found for ${power.name}, select one:</label><select id="match-select">`;
            matches.forEach((match, index) => {
                dialogContent += `<option value="${index}">${match.item.name} (${match.source})</option>`;
            });
            dialogContent += `</select></div></form>`;

            new Dialog({
                title: `Select Match for ${power.name}`,
                content: dialogContent,
                buttons: {
                    select: {
                        icon: '<i class="fas fa-check"></i>',
                        label: 'Select',
                        callback: (html) => {
                            const selectedIndex = parseInt(html.find('#match-select').val());
                            const selectedMatch = matches[selectedIndex];
                            updatePower(power, selectedMatch.item);
                        },
                    },
                },
            }).render(true);
        } else if (matches.length === 1) {
            // If there is exactly one match, update the power directly
            updatePower(power, matches[0].item);
        }
        const pct = Math.min((loopCount + 1) / loopTotal, 1.0);
        progress.update({ pct, message: `Updating power ${power.name}` });
    }
    progress.update({ pct: 1.0, message: `Updating powers` });
    ui.notifications.notify(`Update complete.`);
}

/**
 * @summary Sort by item type and alpha - maintaining hierarchy
 * @param {*} actor
 */
export async function sortActorItems(actor) {
    // Filter items by ARS.itemGearTypes
    const filteredItems = actor.inventoryItems;

    // Identify containers and their IDs
    const containerIds = new Set(filteredItems.filter((item) => item.type === 'container').map((container) => container.id));

    // Map items into containers or loose items
    const containerMap = new Map(); // Map of container IDs to their contents
    const looseItems = []; // Loose items not inside any container

    for (const item of filteredItems) {
        const containerId = item.containedIn?.id; // Get the ID from the containedIn object
        if (containerId && containerIds.has(containerId)) {
            // If item belongs to a valid container
            if (!containerMap.has(containerId)) {
                containerMap.set(containerId, []);
            }
            containerMap.get(containerId).push(item);
        } else {
            // Loose item (no container or invalid container)
            looseItems.push(item);
        }
    }

    // Helper function to sort items by type and then alphabetically
    const sortItems = (items) => {
        return items.sort((a, b) => {
            // Sort by type first
            const typeCompare = a.type.localeCompare(b.type);
            if (typeCompare !== 0) return typeCompare;

            // If same type, sort alphabetically by name
            return a.name.localeCompare(b.name);
        });
    };

    // Sort loose items
    const sortedLooseItems = sortItems(looseItems);

    // Sort each container's contents
    for (const [containerId, containerItems] of containerMap.entries()) {
        containerMap.set(containerId, sortItems(containerItems));
    }

    // Rebuild items array with sorted containers and their contents
    const rebuildHierarchy = (items, containerMap) => {
        const result = [];
        for (const item of items) {
            result.push(item); // Add the item itself
            if (containerMap.has(item.id)) {
                // If the item is a container, add its sorted contents
                const sortedContents = rebuildHierarchy(containerMap.get(item.id), containerMap);
                result.push(...sortedContents);
            }
        }
        return result;
    };

    const sortedItems = rebuildHierarchy(sortedLooseItems, containerMap);

    // Prepare update data for reordering in the actor's inventory
    const updates = [];
    let sortIndex = 0;

    for (const item of sortedItems) {
        updates.push({
            _id: item.id,
            sort: sortIndex * 10, // Assign a numeric sort value for ordering
        });
        sortIndex++;
    }

    // Apply the updated sort order to the actor's items
    await actor.updateEmbeddedDocuments('Item', updates);

    // console.log('Actor items sorted successfully, maintaining container hierarchy.');
}

/**
 * Get the compendium name an actor belongs to.
 * @param {Actor} actor - The actor record to check.
 * @returns {string|null} - The compendium name if the actor is from a compendium, otherwise null.
 */
export function getActorCompendiumName(actor) {
    // Check if the actor has a `pack` property
    if (actor.pack) {
        return actor.pack; // This is the compendium identifier (e.g., "Compendium.osric-compendium")
    }
    // console.warn('This actor does not belong to a compendium.');
    return null;
}

/**
 *
 * Prompt for NPC Actor UUID and replicate their memorized spells
 * into a spellbook in the world item list.
 *
 * 'Spellbook: ${actor.name}'
 *
 * @returns
 */
export async function buildSpellbookFromActorMemorizations(actor = undefined) {
    if (!actor) {
        // Prompt the user to input the Actor UUID
        // const actorUuid = await new Promise((resolve) => {
        //     new Dialog({
        //         title: 'Enter Actor UUID',
        //         content: `
        //             <p>Please enter the Actor UUID:</p>
        //             <div class="form-group">
        //                 <label for="actor-uuid">UUID:</label>
        //                 <input type="text" id="actor-uuid" style="width:100%;" />
        //             </div>
        //         `,
        //         buttons: {
        //             ok: {
        //                 label: 'Submit',
        //                 callback: (html) => resolve(html.find('#actor-uuid').val()),
        //             },
        //             cancel: {
        //                 label: 'Cancel',
        //                 callback: () => resolve(null),
        //             },
        //         },
        //         default: 'ok',
        //     }).render(true);
        // });

        // Prompt the user to input the Actor UUID
        const actorUuid = await foundry.applications.api.DialogV2.prompt({
            window: { title: 'Enter Actor UUID' },
            content: `
        <p>Please enter the Actor UUID:</p>
        <div class="form-group">
            <label for="actor-uuid">UUID:</label>
            <input type="text" id="actor-uuid" style="width:100%;" />
        </div>
    `,
            ok: {
                label: 'Submit',
                callback: (event, button, dialog) => {
                    return dialog.element.querySelector('#actor-uuid').value;
                },
            },
            cancel: {
                label: 'Cancel',
            },
            rejectClose: false,
        });
        
        // Exit if no UUID is provided
        if (!actorUuid) return ui.notifications.warn('No Actor UUID provided!');

        // Load the actor using the UUID
        actor = await fromUuid(actorUuid);
    }
    if (!actor) return ui.notifications.error('Actor not found!');

    if (!(await dialogManager.confirm('Are you sure you want to build a spellbook from memorized spells?'))) {
        return ui.notifications.warn('Spellbook creation cancelled.');
    }

    // Helper function to collect spell objects
    const collectSpellObjects = (spellInfo) => {
        const items = [];
        for (const type of ['arcane', 'divine']) {
            if (!spellInfo[type]) continue;
            for (let level = 0; level <= 9; level++) {
                if (!spellInfo[type][level]) continue;
                for (const spell of Object.values(spellInfo[type][level])) {
                    if (spell.uuid) {
                        items.push({
                            uuid: spell.uuid,
                            sourceuuid: spell.uuid,
                            type: 'spell',
                            name: spell.name || 'Unknown Spell',
                            img: spell.img || 'icons/svg/mystery-man.svg',
                            id: spell.id || foundry.utils.randomID(),
                            quantity: 1,
                            count: 0,
                            cost: 0,
                            level: level,
                            skilltarget: 0,
                        });
                    }
                }
            }
        }
        return items;
    };

    // Collect all spell objects from the actor's spell info
    let spellItems = collectSpellObjects(actor.system.spellInfo?.memorization);

    if (spellItems.length === 0) {
        return ui.notifications.info(`${actor.name} has no memorized spells.`);
    }

    // Remove duplicate spells based on their UUID
    const uniqueSpells = new Map(); // Use a Map for unique checks
    spellItems.forEach((spell) => {
        if (!uniqueSpells.has(spell.uuid)) {
            uniqueSpells.set(spell.uuid, spell);
        }
    });
    spellItems = Array.from(uniqueSpells.values()); // Convert back to an array

    // Create the Spellbook container item in the world
    const spellbookData = {
        name: `Spellbook: ${actor.name}`,
        type: 'container',
        img: 'icons/sundries/books/book-clasp-spiral-green.webp',
        system: {
            itemList: [], // Initialize with an empty item list
        },
    };
    const spellbookItem = await Item.create(spellbookData, { showItem: true });

    if (!spellbookItem) {
        return ui.notifications.error('Failed to create Spellbook item!');
    }

    // Copy the collected unique spell objects to the Spellbook's itemList
    await spellbookItem.update({
        'system.itemList': spellItems,
    });

    ui.notifications.info(`"Spellbook: ${actor.name}" created for ${actor.name} with ${spellItems.length} unique spells.`);
}

/**
 * Generate a random name and set it on the actor.
 *
 * @param {ARSActor} actor - The actor to assign the generated name.
 */
export async function generateRandomName(actor, tokenUuid) {
    console.log('utilities/actor.mjs generateRandomName', { actor, tokenUuid });
    // Helper function to generate a random first name from two parts
    function generateFirstName(type) {
        const part1 = ARS.nameSegments.first[type].part1[Math.floor(Math.random() * ARS.nameSegments.first[type].part1.length)];
        const part2 = ARS.nameSegments.first[type].part2[Math.floor(Math.random() * ARS.nameSegments.first[type].part2.length)];
        return `${part1}${part2}`; // Combine first name segments
    }

    // Helper function to generate a random last name from two parts, avoiding duplicates
    function generateLastName() {
        let part1, part2;

        do {
            part1 = ARS.nameSegments.last.part1[Math.floor(Math.random() * ARS.nameSegments.last.part1.length)];
            part2 = ARS.nameSegments.last.part2[Math.floor(Math.random() * ARS.nameSegments.last.part2.length)];
        } while (part1.toLowerCase() === part2.toLowerCase()); // Ensure no "same-same" last names

        return `${part1}${part2}`; // Combine last name segments
    }

    // Helper function to generate a random full name (first + last)
    function generateFullName(type) {
        const firstName = generateFirstName(type);
        const lastName = generateLastName();
        return `${firstName} ${lastName}`;
    }

    let content = `<p>Generate a name for a male or female character?</p>`;
    if (actor) {
        content = `${content} <p>Note: Will change Actor name.</p>`;
    }
    // Create a Promise to handle dialog input
    const name = await new Promise((resolve) => {
        new Dialog({
            title: 'Name Generator',
            content,
            buttons: {
                male: {
                    label: 'Male',
                    callback: () => {
                        const generatedName = generateFullName('male');
                        ChatMessage.create({
                            content: `<strong>Generated Male Name:</strong> ${generatedName}`,
                            whisper: [game.user.id], // Send the message only to the current user
                        });
                        resolve(generatedName); // Resolve the Promise with the generated name
                    },
                },
                female: {
                    label: 'Female',
                    callback: () => {
                        const generatedName = generateFullName('female');
                        ChatMessage.create({
                            content: `<strong>Generated Female Name:</strong> ${generatedName}`,
                            whisper: [game.user.id], // Send the message only to the current user
                        });
                        resolve(generatedName); // Resolve the Promise with the generated name
                    },
                },
            },
            default: 'male',
            close: () => resolve(null),
        }).render(true);
    });

    // Update the actor's name if an actor is provided and a name was generated
    if (actor && name) {
        await actor.update({ name });

        const token = tokenUuid ? await fromUuid(tokenUuid) : actor.token;
        if (token) await token.update({ name });
    }
}
