export const preloadHandlebarsTemplates = async function () {
    const templatePaths = [
        //Character Sheets

        "systems/osric/templates/parts/actor/npc-header.hbs",
        // "systems/osric/templates/actor/npc-loot-sheet.hbs",
        // "systems/osric/templates/actor/npc-limited-sheet.hbs",

        // character-sheet-tab
        "systems/osric/templates/actor/tabs/character-sheet-tab-main.hbs",
        "systems/osric/templates/actor/tabs/character-sheet-tab-combat.hbs",

        "systems/osric/templates/parts/actor/character-header.hbs",
        "systems/osric/templates/parts/actor/character-nav.hbs",
        "systems/osric/templates/parts/actor/character-nav-alt.hbs",
        "systems/osric/templates/parts/actor/character-nav-items.hbs",
        "systems/osric/templates/parts/actor/character-general-block.hbs",
        "systems/osric/templates/parts/actor/tabs/actor-main-tab.hbs",
        "systems/osric/templates/parts/actor/tabs/actions-tab.hbs",
        "systems/osric/templates/parts/actor/character-details.hbs",
        "systems/osric/templates/parts/actor/description.hbs",
        "systems/osric/templates/parts/actor/abilityScore-block.hbs",
        "systems/osric/templates/parts/actor/save-block.hbs",
        "systems/osric/templates/parts/actor/tabs/inventory-tab.hbs",
        "systems/osric/templates/parts/actor/inventorylist-block.hbs",
        "systems/osric/templates/parts/actor/weaponlist-block.hbs",
        "systems/osric/templates/parts/actor/weaponlist-block-mini.hbs",
        "systems/osric/templates/parts/actor/currency-block.hbs",
        // "systems/osric/templates/parts/actor/inventory-armorlist-block.hbs",
        // "systems/osric/templates/parts/actor/inventory-containerlist-block.hbs",
        // "systems/osric/templates/parts/actor/inventory-spellslist-block.hbs",
        // "systems/osric/templates/parts/actor/inventory-gearlist-block.hbs",
        "systems/osric/templates/parts/actor/memorization-block.hbs",
        "systems/osric/templates/parts/actor/memorization-block-mini.hbs",
        "systems/osric/templates/parts/actor/skills-block.hbs",
        "systems/osric/templates/parts/actor/skills-block-mini.hbs",
        "systems/osric/templates/parts/actor/classlist-block.hbs",
        // NPC
        "systems/osric/templates/parts/actor/npc-nav.hbs",
        "systems/osric/templates/parts/actor/npc-nav-alt.hbs",
        "systems/osric/templates/parts/actor/npc-nav-items.hbs",
        "systems/osric/templates/parts/actor/npc-stat-block.hbs",
        // general Actor
        "systems/osric/templates/parts/actor/actions-block-list.hbs",
        "systems/osric/templates/parts/actor/actions-block-inventory.hbs",
        "systems/osric/templates/parts/actor/actions-block-inventory-mini.hbs",
        // hud actions
        "systems/osric/templates/parts/actor/actions-block-list-mini.hbs",
        // "systems/osric/templates/parts/actor/academics-block.hbs",
        "systems/osric/templates/parts/actor/itemsByTypeList-block.hbs",
        // Items sheets
        "systems/osric/templates/parts/item/item-header.hbs",
        "systems/osric/templates/parts/item/item-description-block.hbs",
        "systems/osric/templates/parts/item/item-nav.hbs",
        "systems/osric/templates/parts/item/actions-block-list.hbs",
        "systems/osric/templates/parts/item-attributes-block.hbs",
        "systems/osric/templates/parts/item/subitem-ability-block.hbs",

        // Actions
        "systems/osric/templates/parts/apps/action-properties-block.hbs",

        // Effects
        "systems/osric/templates/parts/active-effects.hbs",
        "systems/osric/templates/parts/actions-block.hbs",
        //mini
        "systems/osric/templates/parts/actions-block-mini.hbs",
        //sidebar
        "systems/osric/templates/sidebar/party-tracker.hbs",
        // Chat Cards
        "systems/osric/templates/parts/chat/chatCard-actions-block.hbs",
        "systems/osric/templates/parts/chat/chatCard-combatSelection-block.hbs",
        "systems/osric/templates/parts/chat/chatCard-combatSelectionWeapon-block.hbs",
        // dialogs
        "systems/osric/templates/dialogs/dialog-quantity.hbs",
    ];
    return loadTemplates(templatePaths);
};
