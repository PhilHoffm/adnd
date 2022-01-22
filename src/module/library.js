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

    // set some global consts to be used

    game.osric.library.const = {
        location: {
            CARRIED: 'carried',
            EQUIPPED: 'equipped',
            NOCARRIED: 'nocarried',
        }
    }

    /**
     * This scans compendiums and world spells and places them into game.osric.library.spells.*
     * 
     *  build list of spells from all packs and world files
     *  used for priest spell selection in memorization block
     */
    if (!game.osric.library.isImporting) {

        //await game.packs.get("world.spell.compendium").getIndex({fields: ['data']}) // value.data.*
        const allItemPacks = game.packs.filter(p => { return p.metadata.type === 'Item' });
        let allSpellItems = [];
        for (const pack of allItemPacks) {
            const items = await pack.getDocuments();
            const spells = items.filter(s => { return s.type === 'spell' });
            // console.log("library.js default() - spells", spells, pack.metadata.label)
            if (spells) {
                allSpellItems = allSpellItems.concat(spells);
            }
        }
        const compendiumSpells = allSpellItems;
        // console.log("library.js default() - compendiumSpells", compendiumSpells)
        // const compendiumSpells = await game.packs.get("world.spell.compendium").getDocuments();
        const worldSpells = game.items.filter(it => { return it.type === 'spell' });

        const _spellCombine = (type) => {
            let spellList = [];
            compendiumSpells.forEach(element => {
                // console.log("library.js default() - element", element)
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

            spellList.sort(utilitiesManager.sortByRecordName)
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

