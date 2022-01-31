// Import Modules
import { OSRIC } from './config.js';
import { registerSystemSettings } from "./settings.js";
import { preloadHandlebarsTemplates } from "./preloadTemplates.js";

// Overrides
import { OSRICActor } from "./actor/actor.js";
import { OSRICItem } from "./item/item.js";
import { OSRICCombat } from "./combat/combat.js";
import { OSRICToken } from "./token/token.js";

// Applications
import { OSRICActorSheet } from "./actor/actor-sheet.js";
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
import * as initLibrary from "./library.js"

/**
 * 
 * Extend this to override _applyUpgrade
 * 
 * //TODO: Reported as bug, remove when fixed
 * 
 * Still not working in 9.245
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
  /**
   * 
   * Overriding this until patched (current 0.9). 
   * 
   * Still not working in 9.245
   * 
   * If "current" is null it will set the update to String even if the value is number.
   * This fixed it:
   * 
   * update = Number.isNumeric(value) ? Number(value) : value;
   * 
   */
  _applyAdd(actor, change) {
    const { key, value } = change;
    const current = foundry.utils.getProperty(actor.data, key) ?? null;
    const ct = foundry.utils.getType(current);
    let update = null;

    // Handle different types of the current data
    switch (ct) {
      case "null":
        update = Number.isNumeric(value) ? Number(value) : value;
        break;
      case "string":
        update = current + String(value);
        break;
      case "number":
        if (Number.isNumeric(value)) update = current + Number(value);
        break;
      case "Array":
        const at = foundry.utils.getType(current[0]);
        if (!current.length || (foundry.utils.getType(value) === at)) update = current.concat([value]);
    }
    if (update !== null) foundry.utils.setProperty(actor.data, key, update);
    return update;
  }
}

class OSRICTokenLayer extends TokenLayer {

  async _onDropActorData(event, data) {
    console.log("osric.js _onDropActorData", { event, data });
    super._onDropActorData(event, data);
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
    library: {},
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
  CONFIG.Token.objectClass = OSRICToken;
  // CONFIG.TokenLayer. = OSRICTokenLayer;

  // use my custom edit config
  // CONFIG.ActiveEffect.sheetClass = OSRICActiveEffectConfig;

  // Register System Settings
  registerSystemSettings();

  CONFIG.Combat.initiative.formula = game.settings.get("osric", "initiativeFormula");
  CONFIG.OSRIC.settings = {
    autohitfail: game.settings.get("osric", "useAutoHitFailDice"),
  }

  // Register sheet application classes
  Actors.unregisterSheet("core", ActorSheet);
  Actors.registerSheet("osric", OSRICActorSheet, { makeDefault: true });
  // Actors.registerSheet("osric", OSRICActorSheetAlternate, { makeDefault: false });
  Items.unregisterSheet("core", ItemSheet);
  Items.registerSheet("osric", OSRICItemSheet, { makeDefault: true });
  // Items.unregisterSheet("core", ActiveEffectConfig);
  // Items.registerSheet("osric", OSRICActiveEffectConfig, { makeDefault: true });

  initHandlebars.default();

  await preloadHandlebarsTemplates();

  // individually override a function
  // TokenLayer.prototype._onDropActorData = (event, data) => {
  //   console.log("osric.js _onDropActorData", { event, data });
  //   // super._onDropActorData(event, data);
  // }

});

initHooks.default();

