import { OSRICItem } from "./item/item.js";
import * as chatManager from "./chat.js";
import * as utilitiesManager from "./utilities.js";
import * as macrosManager from "./macros.js";
import * as combatManager from "./combat.js";

/**
 * 
 * This scans compendiums and world spells and places them into game.osric.library.spells.*
 * for use in various spell lists
 * 
 */
export default async function () {
    if (!game.osric.library.isImporting) {

        //await game.packs.get("world.spell.compendium").getIndex({fields: ['data']}) // value.data.*
        console.log("library.js default() - START")
        const compendiumSpells = await game.packs.get("world.spell.compendium").getDocuments();
        const worldSpells = await game.items.filter(it => { return it.type === 'spell' });
        console.log("library.js default() - COLLECTED")
        const _sortByName = (a, b) => {
            const nameA = a.name.toUpperCase();
            const nameB = b.name.toUpperCase();
            if (nameA < nameB) {
                return -1;
            }
            if (nameA > nameB) {
                return 1;
            }

            // names must be equal
            return 0;
        }

        const _spellCombine = (type) => {
            let spellList = [];
            compendiumSpells.forEach(element => {
                if (type && element.data.data.type.toLowerCase() === type) {
                    spellList.push(element);
                } else if (!type) {
                    spellList.push(element);
                }
            });
            worldSpells.forEach(element => {
                if (type && element.data.data.type.toLowerCase() === type) {
                    spellList.push(element);
                } else if (!type) {
                    spellList.push(element);
                }
            });

            spellList.sort(_sortByName)
            return spellList;
        }

        const arcaneList = _spellCombine('arcane');
        const divineList = _spellCombine('divine');

        game.osric.library.spells = {
            all: _spellCombine(),
            arcane: {
                all: arcaneList,
            },
            divine: {
                all: divineList,
            },
        }

        console.log("library.js completed game.osric.library.spells build.",)
    }
}

