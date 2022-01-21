import { OSRICItem } from "./item/item.js";
import * as chatManager from "./chat.js";
import * as utilitiesManager from "./utilities.js";
import * as macrosManager from "./macros.js";
import * as combatManager from "./combat.js";

export default async function () {


    const compendiumSpells = await game.packs.get("world.spell.compendium").getDocuments();
    const worldSpells = await game.items.filter(it => { return it.type === 'spell' });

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
        return spellList;
    }

    game.osric.library.spells = {
        all: _spellCombine(),
        arcane: _spellCombine('arcane'),
        divine: _spellCombine('divine'),
    }
}