// Import Modules
import { OSRIC } from './config.js';
import { registerSystemSettings } from "./settings.js";
import { preloadHandlebarsTemplates } from "./preloadTemplates.js";

// Actor entries
import { OSRICActor } from "./actor/actor.js";
import { OSRICItem } from "./item/item.js";
import { OSRICCombat } from "./combat/combat.js";

// Applications
import { OSRICActorSheet, OSRICActorSheetAlternate } from "./actor/actor-sheet.js";
import { OSRICItemSheet } from "./item/item-sheet.js";
// import { OSRICActiveEffectConfig } from "./effect/active-effect-config.js";
import { ActionSheet } from "./apps/action-sheet.js";
// Import Helpers
// import * as chat from "./chat.js";
import * as diceManager from "./dice.js";
import * as effectManager from "./effects.js";
import * as chatManager from "./chat.js";
import * as utilitiesManager from "./utilities.js";
import * as macrosManager from "./macros.js";
import * as actionManager from "./apps/action.js";
import * as initHooks from "./hooks.js"
import * as initHandlebars from "./handlebars.js"
import * as debug from "./debug.js"

/**
 * 
 * Extend this to override _applyUpgrade
 * 
 * //TODO: Reported as bug, remove when fixed
 * 
 */
class OSRICActiveEffect extends ActiveEffect {
  _applyUpgrade(actor, change) {
    // console.log("osric.js _applyUpgrade", { actor, change });
    let { key, value, mode } = change;
    // console.log("osric.js _applyUpgrade key, value, mode", { key, value, mode });
    const current = foundry.utils.getProperty(actor.data, key);
    // console.log("osric.js _applyUpgrade current", { current });
    // if ((typeof (current) !== "number") || !Number.isNumeric(value)) return null;
    if (current && (typeof (current) !== "number")) return null;
    if (!Number.isNumeric(value)) return null;
    value = Number(value);
    // console.log("osric.js _applyUpgrade value 1", { value });
    if (current && (mode === CONST.ACTIVE_EFFECT_MODES.UPGRADE) && (current >= value)) return null;
    if (current && (mode === CONST.ACTIVE_EFFECT_MODES.DOWNGRADE) && (current <= value)) return null;
    foundry.utils.setProperty(actor.data, key, value);
    // console.log("osric.js _applyUpgrade value 2", { value });
    return value;
  }

}


Hooks.once('init', async function () {

  console.log("osric | Initializing OSRIC System");

  console.log("OSRIC: game.system.template", game.system.template);

  // DEBUG hooks
  // CONFIG.debug.hooks = true;

  game.osric = {
    // Variable we use to make sure we don't run the same request if we have multiple GMs.
    runAsGMRequestIds: [],
    applications: {
      ActionSheet,
    },
    OSRICActor,
    OSRICItem,
    // OSRICCombat,
    config: OSRIC,
    const: CONST,
    diceManager: diceManager,
    macrosManager: macrosManager,
    chatManager: chatManager,
    effectManager: effectManager,
    actionManager: actionManager,
    utilitiesManager: utilitiesManager,
    //    chat: chat,
    rollItemMacro: macrosManager.rollItemMacro,
  };

  CONFIG.OSRIC = OSRIC;

  // Combat.prototype._sortCombatants = sortCombatants;
  // Combat.prototype.nextRound = nextRound;
  // Combat.prototype.rollInitiative = rollInitiative;
  CONFIG.Combat.initiative = {
    formula: "1d10",
    decimals: 2
  };

  CONFIG.time.roundTime = 60;
  // Define custom Entity classes
  CONFIG.Actor.documentClass = OSRICActor;
  CONFIG.Item.documentClass = OSRICItem;
  CONFIG.Combat.documentClass = OSRICCombat;
  CONFIG.ActiveEffect.documentClass = OSRICActiveEffect;

  // Charsheet tweaks
  CONFIG.sidetab = false;


  // use my custom edit config
  // CONFIG.ActiveEffect.sheetClass = OSRICActiveEffectConfig;

  // Register System Settings
  registerSystemSettings();

  CONFIG.Combat.initiative.formula = game.settings.get("osric", "initiativeFormula");
  CONFIG.OSRIC.settings = {
    autohitfail: game.settings.get("osric", "useAutoHitFailDice"),
    debugMode: game.settings.get("osric", "debugMode"),
  }

  // Register sheet application classes
  Actors.unregisterSheet("core", ActorSheet);
  Actors.registerSheet("osric", OSRICActorSheet, { makeDefault: true });
  Actors.registerSheet("osric", OSRICActorSheetAlternate, { makeDefault: false });
  Items.unregisterSheet("core", ItemSheet);
  Items.registerSheet("osric", OSRICItemSheet, { makeDefault: true });
  // Items.unregisterSheet("core", ActiveEffectConfig);
  // Items.registerSheet("osric", OSRICActiveEffectConfig, { makeDefault: true });

  initHandlebars.default();

  await preloadHandlebarsTemplates();
});

initHooks.default();
