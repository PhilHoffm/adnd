export const preloadTemplates = async function () {
    const templatePaths = [
        //Character Sheets

        // character-sheet-tab
        "systems/ars/templates/actor/tabs/character-sheet-tab-main.hbs",


        "systems/ars/templates/parts/actor/character-general-block.hbs",
        "systems/ars/templates/parts/actor/description.hbs",
        "systems/ars/templates/parts/actor/abilityScore-block.hbs",
        "systems/ars/templates/parts/actor/save-block.hbs",
        "systems/ars/templates/parts/actor/inventoryList-Sorted-block.hbs",
        "systems/ars/templates/parts/actor/inventoryList-item.hbs",

        "systems/ars/templates/parts/actor/weaponlist-block.hbs",
        "systems/ars/templates/parts/actor/weaponlist-block-mini.hbs",
        "systems/ars/templates/parts/actor/currency-block.hbs",
        "systems/ars/templates/parts/actor/memorization-block.hbs",
        "systems/ars/templates/parts/actor/memorization-block-mini.hbs",
        "systems/ars/templates/parts/actor/skills-block.hbs",
        "systems/ars/templates/parts/actor/skills-block-mini.hbs",
        "systems/ars/templates/parts/actor/classlist-block.hbs",
        "systems/ars/templates/parts/actor/combat-stats-block.hbs",
        // NPC
        "systems/ars/templates/parts/actor/npc-stat-block.hbs",

        // general Actor
        "systems/ars/templates/actor/tabs/tab-combat.hbs",

        "systems/ars/templates/parts/actor/actions-block-list.hbs",
        "systems/ars/templates/parts/actor/actions-block-inventory.hbs",
        "systems/ars/templates/parts/actor/actions-block-inventory-mini.hbs",

        // hud actions
        "systems/ars/templates/parts/actor/actions-block-list-mini.hbs",
        "systems/ars/templates/parts/actor/itemsByTypeList-block.hbs",
        "systems/ars/templates/actor/hud/hud-mini.hbs",

        // Items sheets
        "systems/ars/templates/parts/item/item-header.hbs",
        "systems/ars/templates/parts/item/item-description-block.hbs",
        "systems/ars/templates/parts/item/item-nav.hbs",
        "systems/ars/templates/parts/item/actions-block-list.hbs",
        "systems/ars/templates/parts/item/subitem-ability-block.hbs",
        "systems/ars/templates/parts/item/contents-block.hbs",
        "systems/ars/templates/parts/item/item-attributes.hbs",
        "systems/ars/templates/parts/item/item-skillmods-block.hbs",
        "systems/ars/templates/parts/item/conditionals-block.hbs",


        // Actions
        "systems/ars/templates/parts/apps/action-properties-block.hbs",
        // Effects
        "systems/ars/templates/parts/active-effects.hbs",
        "systems/ars/templates/parts/actions-block.hbs",
        //mini
        "systems/ars/templates/parts/actions-block-mini.hbs",
        //sidebar
        "systems/ars/templates/sidebar/party-tracker.hbs",
        "systems/ars/templates/sidebar/combat-tracker-actor-entry.hbs",
        "systems/ars/templates/sidebar/party-dialog-addmember.hbs",
        // Chat Cards
        "systems/ars/templates/parts/chat/chatCard-actions-block.hbs",
        "systems/ars/templates/parts/chat/chatCard-action-block-entry.hbs",
        "systems/ars/templates/parts/chat/chat-message.hbs",
        "systems/ars/templates/parts/chat/chatCard-weapon.hbs",
        "systems/ars/templates/parts/chat/chatCard-dice-roll.hbs",
        "systems/ars/templates/parts/chat/chatCard-sidevside-roll.hbs",

        // dialogs
        "systems/ars/templates/dialogs/dialog-quantity.hbs",
        "systems/ars/templates/dialogs/dialog-get-attack.hbs",
        "systems/ars/templates/dialogs/dialog-get-damage.hbs",
        "systems/ars/templates/dialogs/dialog-trade-requested.hbs",
        "systems/ars/templates/dialogs/dialog-trade-make-request.hbs",
        "systems/ars/templates/dialogs/parts/dialog-rollMode-selection.hbs",

        //scene
        "systems/ars/templates/scene/token-config.hbs",
        //scene/parts
        "systems/ars/templates/scene/parts/token-aura.hbs",

        //apps
        "systems/ars/templates/apps/settings-audio.hbs",
        "systems/ars/templates/apps/settings-combat.hbs",
        "systems/ars/templates/apps/item-browser.hbs",
        "systems/ars/templates/apps/changelog-view.hbs",
        "systems/ars/templates/apps/import-sheet.hbs",


    ];
    return loadTemplates(templatePaths);
};
