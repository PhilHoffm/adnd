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
export default function () {
    if (!game.osric.library.isImporting) {
        let compendiumSpells;
        let worldSpells;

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

        let promiseCompendiumSpells = new Promise(function (resolve, reject) {
            resolve(game.packs.get("world.spell.compendium").getDocuments());
        });
        promiseCompendiumSpells.then(
            cSpells => {
                compendiumSpells = cSpells;
                let promiseWorldSpells = new Promise(function (resolve, reject) {
                    resolve(game.items.filter(it => { return it.type === 'spell' }));
                });
                promiseWorldSpells.then(
                    wSpells => {
                        worldSpells = wSpells;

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
                    });

            });
    }
}

