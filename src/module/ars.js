// Import Modules
import { ARS } from './config.js';
import { registerSystemSettings } from './settings.js';
import { preloadTemplates } from './preloadTemplates.js';
import { Enrichers } from './text-enrichers.js';
import { AuthoringToolbox } from './authoring_toolbox/authoring-toolbox.js';

// Overrides
import { ARSActor } from './actor/actor.js';
import { ARSItem } from './item/item.js';
import * as dataModels from './data-models/_models.js';
import { ARSAction, ARSActionGroup } from './action/action.js';
import { ARSCombatTracker, ARSCombat } from './combat/combatTracker.js';
import { CombatManager } from './combat/combat.js';
import { ARSPsionics } from './psionics/psionics.js';
import { PartyTracker } from './desktop/party-tracker.mjs';
// import { PartyTracker } from './desktop/party.mjs';
import { ARSToken, ARSTokenDocument, ARSTokenLayer } from './token/token.js';

import { ARSPlaylistDirectory } from './sidebar/playlistDirectory.js';
import { ARSActorDirectory } from './sidebar/actorDirectory.js';
import { ARSCompendiumDirectory } from './sidebar/compendiumDirectory.js';
import { ARSItemDirectory } from './sidebar/itemDirectory.js';
import { ARSSceneDirectory } from './sidebar/sceneDirectory.js';
import { ARSJournalDirectory } from './sidebar/journalDirectory.js';
import { ARSRollTableDirectory } from './sidebar/rollTableDirectory.js';
import { ARSChatLog } from './sidebar/chatlog.js';
import {ARSRollTable, ARSRollTableConfig} from './rolltable/rolltable.mjs';
import {
    ARSCombatant,
    // v13 need to update for this ARSPermissionControl
    // ARSPermissionControl,
    // ARSTokenConfig,
    ARSChatMessage,
    ARSUser,
    ARSTileHUD,
    ARSTileDocument,
    ARSTile,
} from './overrides.js';

import { ARSActiveEffect, ARSActiveEffectConfig } from './effect/effects.js';

import {
    ARSRollBase,
    ARSRoll,
    ARSRollAttack,
    ARSRollCombat,
    ARSRollDamage,
    ARSRollInitiative,
    ARSRollSave,
    ARSRollSkill,
    ARSRollPower,
    ARSRollAbilityCheck,
    ARSRollGeneric,
} from './dice/rolls.js';

import { ARSDamage } from './dice/damage.js';
import { ARSDice } from './dice/dice.js';

// Applications
import { ARSActorSheet } from './actor/actor-sheet.js';
import { ARSLootableSheet } from './actor/actor-sheet-lootable.js';
import { ARSNPCSheet } from './actor/actor-sheet-npc.js';
import { ARSCharacterSheet } from './actor/actor-sheet-character.js';
import { ARSMerchantSheet } from './actor/actor-sheet-merchant.js';

// import { ARSActorSheeV2 } from './actor/actor-sheetv2.mjs';
import { ARSCharacterSheetV2 } from './actor/actor-sheet-characterv2.mjs';
import { ARSNPCSheetV2 } from './actor/actor-sheet-npcv2.mjs';
import { ARSLootableSheetV2 } from './actor/actor-sheet-lootablev2.mjs';
import { ARSMerchantSheetV2 } from './actor/actor-sheet-merchantv2.mjs';

import { ARSJournalEntryPage, ARSJournalEntrySheet } from './journal/journal-entry-sheet.js';
import { ARSItemSheet } from './item/item-sheet.js';
import { ARSItemSheetV2 } from './item/item-sheetv2.mjs';
import { ARSItemAbilitySheetV2 } from './item/ability-sheetv2.mjs';
import { ARSItemArmorSheetV2 } from './item/armor-sheetv2.mjs';
import { ARSItemBackgroundSheetV2 } from './item/background-sheetv2.mjs';
import { ARSItemBundleSheetV2 } from './item/bundle-sheetv2.mjs';
import { ARSItemClassSheetV2 } from './item/class-sheetv2.mjs';
import { ARSItemContainerSheetV2 } from './item/container-sheetv2.mjs';
import { ARSItemCurrencySheetV2 } from './item/currency-sheetv2.mjs';
import { ARSItemEncounterSheetV2 } from './item/encounter-sheetv2.mjs';
import { ARSItemPotionSheetV2 } from './item/potion-sheetv2.mjs';
import { ARSItemPowerSheetV2 } from './item/power-sheetv2.mjs';
import { ARSItemProficiencySheetV2 } from './item/proficiency-sheetv2.mjs';
import { ARSItemRaceSheetV2 } from './item/race-sheetv2.mjs';
import { ARSItemSkillSheetV2 } from './item/skill-sheetv2.mjs';
import { ARSItemSpellSheetV2 } from './item/spell-sheetv2.mjs';
import { ARSItemWeaponSheetV2 } from './item/weapon-sheetv2.mjs';

import { ARSItemBrowser } from './apps/item-browser.js';
import { ARSActorBrowser } from './apps/actor-browser.js';
import { ARSCombatHUD } from './apps/combat-hudv2.mjs';
import { ImportSheet, ImportManager } from './apps/import-tools.js';
// Import Helpers
// import * as chat from "./chat.js";
import * as debug from './debug.js';
import * as effectManager from './effect/effects.js';
import * as chatManager from './chat.js';
import * as utilitiesManager from './utilities.js';
import * as gmTools from './tools/gmtools.mjs';
import * as macrosManager from './macros.js';
import * as dialogManager from './dialog.js';
import * as migrationManager from './system/migration.js';
import * as initHooks from './hooks.js';
import * as initHandlebars from './handlebars.js';
import * as actionsManager from './action/action.js';

Hooks.once('init', async function () {
    console.log('ars | Initializing ARS.System');

    // DEBUG hooks
    // CONFIG.debug.hooks = true;

    game.ars = {
        // Variable we use to make sure we don't run the same request if we have multiple GMs.
        runAsGMRequestIds: [],
        lootables: new Map(),
        applications: {
            ARSCharacterSheet,
            ARSCombatHUD,
            ARSNPCSheet,
            ARSLootableSheet,
            ARSCombatant,
            // v13 need to update for this ARSPermissionControl
            // ARSPermissionControl,
            // ARSFolder,
            ARSActiveEffectConfig,
            JournalEntryPage,
            ARSRollTableConfig,
            ARSChatLog,
            ARSItemBrowser,
            ARSActorBrowser,
            ImportSheet,
        },
        ARSUser,
        ARSActor,
        ARSItem,
        ARSActorSheet,
        JournalEntryPage,
        ARSTokenDocument,
        ARSDice,
        ARSDamage,
        ARSRoll,
        ARSRollTable,
        ARSAction,
        ARSActionGroup,
        config: ARS,
        const: CONST,
        macrosManager: macrosManager,
        chatManager: chatManager,
        effectManager: effectManager,
        actionsManager: actionsManager,
        ARSPsionics: ARSPsionics,
        utilitiesManager: utilitiesManager,
        gmTools: gmTools,
        dialogManager: dialogManager,
        combatManager: CombatManager,
        migrationManager: migrationManager,
        importManager: ImportManager,
        AuthoringToolbox,
        library: {},
        //    chat: chat,
        // rollItemMacro: macrosManager.rollItemMacro,
    };

    // ars config
    CONFIG.ARS = ARS;

    // some templates remain for ranks, actions that will be around for awhile
    const ars_template = await fetch('/systems/ars/module/system/template.json');
    game.ars.templates = await ars_template.json();
    //

    //
    /**
     * Turn off legacy ActiveEffects (.parent now .target on effects)
     *
     */
    CONFIG.ActiveEffect.legacyTransferral = false;
    //

    // default initiative
    CONFIG.Combat.initiative = {
        formula: '1d10',
        decimals: 2,
    };

    if (CONFIG.Combat?.skipDefeated === undefined) CONFIG.Combat.skipDefeated = true;

    // round/turn time (in seconds)
    CONFIG.time.roundTime = 60;
    CONFIG.time.turnTime = 600;
    CONFIG.time.hourTime = 3600;
    CONFIG.time.dayTime = 86400; // 24 hours
    CONFIG.time.weekTime = CONFIG.time.dayTime * 7;
    CONFIG.time.monthTime = CONFIG.time.dayTime * 30;

    // Define custom Entity classes
    CONFIG.ChatMessage.documentClass = ARSChatMessage;

    CONFIG.Dice.rolls = [
        ARSRollBase,
        ARSRoll,
        ARSRollCombat,
        ARSRollAttack,
        ARSRollDamage,
        ARSRollSave,
        ARSRollSkill,
        ARSRollPower,
        ARSRollAbilityCheck,
        ARSRollInitiative,
        ARSRollGeneric,
    ];
    CONFIG.Actor.documentClass = ARSActor;
    CONFIG.Actor.dataModels = {
        character: dataModels.character,
        npc: dataModels.npc,
        lootable: dataModels.lootable,
        merchant: dataModels.merchant,
    };
    CONFIG.Item.documentClass = ARSItem;
    CONFIG.Item.dataModels = {
        item: dataModels.itemData,
        bundle: dataModels.bundle,
        ability: dataModels.ability,
        race: dataModels.race,
        proficiency: dataModels.proficiency,
        currency: dataModels.currency,
        container: dataModels.container,
        potion: dataModels.potion,
        background: dataModels.background,
        encounter: dataModels.encounter,
        skill: dataModels.skill,
        spell: dataModels.spell,
        power: dataModels.power,
        weapon: dataModels.weapon,
        armor: dataModels.armor,
        class: dataModels.class,
    };
    CONFIG.User.documentClass = ARSUser;
    CONFIG.Combat.documentClass = ARSCombat;
    CONFIG.Combatant.documentClass = ARSCombatant;
    CONFIG.RollTable.documentClass = ARSRollTable;
    CONFIG.ActiveEffect.documentClass = ARSActiveEffect;
    // CONFIG.ActiveEffect.dataModels.custom = dataModels.activeEffectData;
    CONFIG.Token.documentClass = ARSTokenDocument;
    CONFIG.Token.objectClass = ARSToken;
    // CONFIG.Token.prototypeSheetClass = ARSTokenConfig;
    //
    CONFIG.JournalEntryPage.documentClass = ARSJournalEntryPage;

    // CONFIG.Token.documentClass = ARSFormApplication;

    //  * Configuration for the ChatMessage document
    //  *
    //  * needed to tweak the chat-message template
    //  */
    CONFIG.ChatMessage = {
        documentClass: ARSChatMessage,
        collection: foundry.documents.collections.ChatMessages,
        template: 'systems/ars/templates/chat/chat-message.hbs',
        sidebarIcon: 'fas fa-comments',
        batchSize: 100,
    };

    console.log('CONFIG===============', CONFIG);
    // CONFIG.ChatMessage.template
    CONFIG.Canvas.layers.tokens.layerClass = ARSTokenLayer;
    CONFIG.ui.chat = ARSChatLog;
    CONFIG.ui.combat = ARSCombatTracker;
    CONFIG.ui.journal = ARSJournalDirectory;
    CONFIG.ui.items = ARSItemDirectory;
    CONFIG.ui.scenes = ARSSceneDirectory;
    CONFIG.ui.tables = ARSRollTableDirectory;
    CONFIG.ui.playlists = ARSPlaylistDirectory;
    CONFIG.ui.compendium = ARSCompendiumDirectory;
    CONFIG.ui.actors = ARSActorDirectory;
    CONFIG.ui.party = PartyTracker;
    CONFIG.Tile.objectClass = ARSTile;
    CONFIG.Tile.documentClass = ARSTileDocument;
    CONFIG.Tile.hudClass = ARSTileHUD;

    // CONFIG.Folder.documentClass = ARSFolder;
    // this overrides/extends the PermissionControl app class, we
    // do subfolder permission settings with this.
    // DocumentOwnershipConfig = ARSPermissionControl;

    // Register System Settings
    registerSystemSettings();

    CONFIG.Combat.initiative.formula = game.settings.get('ars', 'initiativeFormula');
    CONFIG.ARS.settings = {
        autohitfail: game.settings.get('ars', 'useAutoHitFailDice'),
        automateLighting: game.settings.get('ars', 'automateLighting'),
        automateVision: game.settings.get('ars', 'automateVision'),
        npcLootable: game.settings.get('ars', 'npcLootable'),
        debugMode: game.settings.get('ars', 'debugMode'),
        ctShowOnlyVisible: game.settings.get('ars', 'ctShowOnlyVisible'),
        encumbranceIncludeCoin: game.settings.get('ars', 'encumbranceIncludeCoin'),
        identificationActor: game.settings.get('ars', 'identificationActor'),
        identificationItem: game.settings.get('ars', 'identificationItem'),
        systemVariant: game.settings.get('ars', 'systemVariant'),
        useArmorDamage: game.settings.get('ars', 'useArmorDamage'),
        initiativeUseSpeed: game.settings.get('ars', 'initiativeUseSpeed'),
        automateEncumbrance: game.settings.get('ars', 'automateEncumbrance'),
        usePsionics: game.settings.get('ars', 'usePsionics'), // #psionic
        usePsionicsV1: game.settings.get('ars', 'usePsionicsV1'), // #psionic
        combineStack: game.settings.get('ars', 'combineStack'),
        macroDontCloneOnDrop: game.settings.get('ars', 'macroDontCloneOnDrop'),
        useInfoHelper: game.settings.get('ars', 'useInfoHelper'),
        useExperimental: game.settings.get('ars', 'useExperimental'),
        useAscendingAC: game.settings.get('ars', 'useAscendingAC'),
        useComeliness: game.settings.get('ars', 'useComeliness'),
        useHonor: game.settings.get('ars', 'useHonor'),
    };
    // set this setting dependant on variant type
    // game.settings.settings.get("ars.useArmorDamage").config = CONFIG.ARS.settings.systemVariant == '2';

    // hook debug
    CONFIG.debug.hooks = CONFIG.ARS.settings.debugMode;

    // Register sheet application classes
    foundry.documents.collections.Actors.unregisterSheet('core', foundry.appv1.sheets.ActorSheet);
    // Actors.registerSheet("ars", ARSActorSheet, { makeDefault: true });

    // Register V1 sheets
    // foundry.documents.collections.Actors.registerSheet('ars', ARSCharacterSheet, {
    //     types: ['character'],
    //     makeDefault: false,
    //     label: 'ARS.sheet.actor.character',
    // });
    // foundry.documents.collections.Actors.registerSheet('ars', ARSNPCSheet, {
    //     types: ['npc'],
    //     makeDefault: false,
    //     label: 'ARS.sheet.actor.npc',
    // });
    // foundry.documents.collections.Actors.registerSheet('ars', ARSLootableSheet, {
    //     types: ['lootable'],
    //     makeDefault: false,
    //     label: 'ARS.sheet.actor.lootable',
    // });
    // foundry.documents.collections.Actors.registerSheet('ars', ARSMerchantSheet, {
    //     types: ['merchant'],
    //     makeDefault: false,
    //     label: 'ARS.sheet.actor.merchant',
    // });

    // Register V2 sheets
    foundry.documents.collections.Actors.registerSheet('ars', ARSCharacterSheetV2, {
        types: ['character'],
        label: 'Character V2 Sheet',
        makeDefault: true,
    });
    foundry.documents.collections.Actors.registerSheet('ars', ARSNPCSheetV2, {
        types: ['npc'],
        label: 'NPC V2 Sheet',
        makeDefault: false,
    });
    foundry.documents.collections.Actors.registerSheet('ars', ARSLootableSheetV2, {
        types: ['lootable'],
        label: 'Lootable V2 Sheet',
        makeDefault: false,
    });
    foundry.documents.collections.Actors.registerSheet('ars', ARSMerchantSheetV2, {
        types: ['merchant'],
        label: 'Merchant V2 Sheet',
        makeDefault: false,
    });

    // foundry.documents.collections.Items.unregisterSheet('core', foundry.appv1.sheets.ItemSheet);
    // foundry.documents.collections.Items.registerSheet('ars', ARSItemSheet, {
    //     makeDefault: true,
    //     label: 'Item Sheet',
    // });

    // Register V2 Item sheets
    foundry.documents.collections.Items.registerSheet('ars', ARSItemSheetV2, {
        makeDefault: true,
        label: 'Item V2 Sheet',
    });
    foundry.documents.collections.Items.registerSheet('ars', ARSItemAbilitySheetV2, {
        types: ['ability'],
        makeDefault: true,
        label: 'Ability Item V2 Sheet',
    });
    foundry.documents.collections.Items.registerSheet('ars', ARSItemArmorSheetV2, {
        types: ['armor'],
        makeDefault: true,
        label: 'Armor Item V2 Sheet',
    });
    foundry.documents.collections.Items.registerSheet('ars', ARSItemBackgroundSheetV2, {
        types: ['background'],
        makeDefault: true,
        label: 'Background Item V2 Sheet',
    });
    foundry.documents.collections.Items.registerSheet('ars', ARSItemBundleSheetV2, {
        types: ['bundle'],
        makeDefault: true,
        label: 'Bundle Item V2 Sheet',
    });
    foundry.documents.collections.Items.registerSheet('ars', ARSItemClassSheetV2, {
        types: ['class'],
        makeDefault: true,
        label: 'Class Item V2 Sheet',
    });
    foundry.documents.collections.Items.registerSheet('ars', ARSItemContainerSheetV2, {
        types: ['container'],
        makeDefault: true,
        label: 'Container Item V2 Sheet',
    });
    foundry.documents.collections.Items.registerSheet('ars', ARSItemCurrencySheetV2, {
        types: ['currency'],
        makeDefault: true,
        label: 'Currency Item V2 Sheet',
    });
    foundry.documents.collections.Items.registerSheet('ars', ARSItemEncounterSheetV2, {
        types: ['encounter'],
        makeDefault: true,
        label: 'Encounter Item V2 Sheet',
    });
    foundry.documents.collections.Items.registerSheet('ars', ARSItemPotionSheetV2, {
        types: ['potion'],
        makeDefault: true,
        label: 'Potion Item V2 Sheet',
    });
    foundry.documents.collections.Items.registerSheet('ars', ARSItemPowerSheetV2, {
        types: ['power'],
        makeDefault: true,
        label: 'Power Item V2 Sheet',
    });
    foundry.documents.collections.Items.registerSheet('ars', ARSItemProficiencySheetV2, {
        types: ['proficiency'],
        makeDefault: true,
        label: 'Proficiency Item V2 Sheet',
    });
    foundry.documents.collections.Items.registerSheet('ars', ARSItemRaceSheetV2, {
        types: ['race'],
        makeDefault: true,
        label: 'Race Item V2 Sheet',
    });
    foundry.documents.collections.Items.registerSheet('ars', ARSItemSkillSheetV2, {
        types: ['skill'],
        makeDefault: true,
        label: 'Skill Item V2 Sheet',
    });
    foundry.documents.collections.Items.registerSheet('ars', ARSItemSpellSheetV2, {
        types: ['spell'],
        makeDefault: true,
        label: 'Spell Item V2 Sheet',
    });

    foundry.documents.collections.Items.registerSheet('ars', ARSItemWeaponSheetV2, {
        types: ['weapon'],
        makeDefault: true,
        label: 'Weapon Item V2 Sheet',
    });

    // foundry.applications.apps.DocumentSheetConfig.registerSheet(TokenDocument, 'ars', ARSTokenConfig, { makeDefault: true });
    foundry.applications.apps.DocumentSheetConfig.registerSheet(ActiveEffect, 'ars', ARSActiveEffectConfig, {
        makeDefault: true,
    });
    foundry.applications.apps.DocumentSheetConfig.registerSheet(RollTable, 'ars', ARSRollTableConfig, { makeDefault: true });

    // DocumentSheetConfig.registerSheet(ActiveEffect, "ars", ARSActiveEffect, {
    //   makeDefault: true,
    //   label: "ARS.ActiveEffect"
    // });

    // foundry.applications.apps.DocumentSheetConfig.unregisterSheet(
    //     foundry.applications.sheets.journal.JournalEntrySheet,
    //     'core',
    //     foundry.applications.sheets.journal.JournalEntrySheet
    // );
    foundry.applications.apps.DocumentSheetConfig.unregisterSheet(
        CONFIG.JournalEntry.documentClass,
        'core',
        foundry.applications.sheets.journal.JournalEntrySheet
    );

    foundry.applications.apps.DocumentSheetConfig.registerSheet(
        CONFIG.JournalEntry.documentClass,
        'ars',
        ARSJournalEntrySheet,
        {
            makeDefault: true,
        }
    );

    //include ruleset specific statusEffects
    // variant specific status effects
    ARS.statusEncumbranceEffects[CONFIG.ARS.settings.systemVariant].forEach((status) => {
        CONFIG.statusEffects.push(status);
    });
    // default status effects
    ARS.defaultStatusEffects.forEach((status) => {
        CONFIG.statusEffects.push(status);
    });

    // set defeated icon to something special
    CONFIG.controlIcons.defeated = ARS.icons.general.combat.effects.defeated;
    const deadIndex = CONFIG.statusEffects.findIndex((entry) => {
        return entry.id === 'dead';
    });
    if (deadIndex > -1) CONFIG.statusEffects[deadIndex].img = ARS.icons.general.combat.effects.defeated;

    // set some global consts to be used

    initHandlebars.default();

    await preloadTemplates();

    Enrichers.registerCustomEnrichers();

    // Register the Config/Dialog Queries
    dialogManager.registerDialogQueries();
});

initHooks.default();
