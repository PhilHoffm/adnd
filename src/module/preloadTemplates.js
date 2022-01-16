import * as debug from "./debug.js"
export const preloadHandlebarsTemplates = async function () {
    const templatePaths = [
        //Character Sheets
        "systems/osric/templates/parts/actor/character-header.hbs",
        "systems/osric/templates/parts/actor/npc-header.hbs",
        "systems/osric/templates/parts/actor/character-nav.hbs",
        "systems/osric/templates/parts/actor/character-nav-alt.hbs",
        "systems/osric/templates/parts/actor/character-nav-items.hbs",
        "systems/osric/templates/parts/actor/character-general-block.hbs",
        "systems/osric/templates/parts/actor/tabs/main-tab.hbs",
        "systems/osric/templates/parts/actor/tabs/actions-tab.hbs",
        "systems/osric/templates/parts/actor/tabs/skills-tab.hbs",
        "systems/osric/templates/parts/actor/character-notes.hbs",
        "systems/osric/templates/parts/actor/description.hbs",
        "systems/osric/templates/parts/actor/abilityScore-block.hbs",
        "systems/osric/templates/parts/actor/save-block.hbs",
        "systems/osric/templates/parts/actor/tabs/inventory-tab.hbs",
        "systems/osric/templates/parts/actor/inventory-weaponlist-block.hbs",
        "systems/osric/templates/parts/actor/inventory-armorlist-block.hbs",
        "systems/osric/templates/parts/actor/inventory-containerlist-block.hbs",
        "systems/osric/templates/parts/actor/inventory-spellslist-block.hbs",
        "systems/osric/templates/parts/actor/inventory-gearlist-block.hbs",
        "systems/osric/templates/parts/actor/memorization-block.hbs",
        "systems/osric/templates/parts/actor/skills-block.hbs",
        "systems/osric/templates/parts/actor/classlist-block.hbs",
        "systems/osric/templates/parts/actor/abilityList-block.hbs",
        // NPC
        "systems/osric/templates/parts/actor/npc-nav.hbs",
        "systems/osric/templates/parts/actor/npc-nav-alt.hbs",
        "systems/osric/templates/parts/actor/npc-nav-items.hbs",
        "systems/osric/templates/parts/actor/npc-stat-block.hbs",
        "systems/osric/templates/parts/actor/npc-general-block.hbs",
        // Items sheets
        "systems/osric/templates/parts/item-attributes-block.hbs",
        "systems/osric/templates/parts/active-effects.hbs",
        "systems/osric/templates/parts/actions-block.hbs",
        "systems/osric/templates/parts/item/item-header.hbs",
        "systems/osric/templates/parts/item/item-description-block.hbs",
        "systems/osric/templates/parts/item/item-nav.hbs",
        // Chat Cards
        "systems/osric/templates/parts/chat/chatCard-actions-block.hbs"
    ];
    return loadTemplates(templatePaths);
};
