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
    diceManager: diceManager,
    macrosManager: macrosManager,
    chatManager: chatManager,
    effectManager: effectManager,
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

  // Charsheet tweaks
  CONFIG.sidetab = false;


  // use my custom edit config
  // CONFIG.ActiveEffect.sheetClass = OSRICActiveEffectConfig;

  // Register System Settings
  registerSystemSettings();
  CONFIG.Combat.initiative.formula = game.settings.get("osric", "initiativeFormula");

  // Register sheet application classes
  Actors.unregisterSheet("core", ActorSheet);
  Actors.registerSheet("osric", OSRICActorSheet, { makeDefault: true });
  Actors.registerSheet("osric", OSRICActorSheetAlternate, { makeDefault: false });
  Items.unregisterSheet("core", ItemSheet);
  Items.registerSheet("osric", OSRICItemSheet, { makeDefault: true });

  // Items.unregisterSheet("core", ActiveEffectConfig);
  // Items.registerSheet("osric", OSRICActiveEffectConfig, { makeDefault: true });

  /**
   * Example use if handlebars #if
   * 
   * {{#if (or (eq data.type "potion") (eq data.type "decoction"))}} 
   * 
   */



  // If you need to add Handlebars helpers, here are a few useful examples:
  Handlebars.registerHelper('or', (a, b) => {
    return a || b;
  }
  );

  Handlebars.registerHelper('getDmgIcon', (dmgType) => {
    let idx = Object.keys(CONFIG.OSRIC.dmgTypeIcons).find(k => (k === dmgType));
    return CONFIG.OSRIC.dmgTypeIcons[idx];
  }
  );

  Handlebars.registerHelper('concat', function () {
    var outStr = '';
    for (var arg in arguments) {
      if (typeof arguments[arg] != 'object') {
        outStr += arguments[arg];
      }
    }
    return outStr;
  });

  Handlebars.registerHelper('toLowerCase', function (str) {
    return str.toLowerCase();
  });

  Handlebars.registerHelper('checklength', function (v1, v2, options) {
    'use strict';

    if (typeof v1 === 'object') {
      const vTest = Object.values(v1);
      if (vTest.length > v2) {
        return options.fn(this);
      }
    } else {
      if (v1.length > v2) {
        return options.fn(this);
      }

    }

    return options.inverse(this);
  });

  /**
   * Does the object contain any of these items.
   */
  Handlebars.registerHelper('includes', function (data, content, options) {
    let contents = undefined

    if (content.match("(\|\|)")) {
      contents = content.split("\|\|");
    } else {
      contents = [content];
    }
    for (let word of contents) {
      if (data === word) {
        // console.log("includes", "FOUND IN CONTENTS", contents);
        return options.fn(this);
      }
    }
    // console.log("includes", "NOT FOUND IN CONTENTS", contents);
    return options.inverse(this);
  });

  Handlebars.registerHelper('sum', function () {
    return Array.prototype.slice.call(arguments, 0, -1).reduce((acc, num) => acc += num);
  });

  Handlebars.registerHelper('localizekey', function (data, content, options) {
    console.log("localizekey", { data, content, options });
    const result = data[content] || "";
    return (game.i18n.localize(result));
  });

  Handlebars.registerHelper('for', function (from, to, incr, block) {
    var accum = '';
    for (var i = from; i < to; i += incr) {
      block.data.forindex = i;
      accum += block.fn(i);
    }
    return accum;
  });

  // Handlebars.registerHelper('length', function (aList) {
  //     return (aList.length || 0);
  // });

  /**
   * Does the object contains ALL of these list of objects
   * 
   */
  Handlebars.registerHelper('contains', function (data, content, options) {
    let bFound = false;
    let contents = undefined

    if (content.match("(\&\&)")) {
      contents = content.split("\&\&");
    } else {
      contents = [content];
    }
    for (let word of contents) {
      if (data === word) {
        bFound = true;
      } else {
        // missing a word, end and false
        bFound = false;
        break;
      }
    }

    if (bFound) {
      // console.log("includes", "FOUND ALL CONTENTS", contents);
      return options.fn(this);
    } else {
      // console.log("includes", "NOT FOUND IN CONTENTS", contents);
      return options.inverse(this);
    }
  });

  /**
   * Capitalize the first letter handlebars helper
   */
  Handlebars.registerHelper('capfirst', function (str) {
    if (typeof str !== "string") return '';
    return str.charAt(0).toUpperCase() + str.slice(1);
  });

  /**
   * Concat handlebars helper
   * 
   * {{#each data.abilities as |ability key|}}
   * <label>{{localize (concat "systemName.abilities." key)}}</label>
   * {{/each}}
   * 
   */
  Handlebars.registerHelper('concat', function () {
    var arg = Array.prototype.slice.call(arguments, 0);
    arg.pop();
    return arg.join('');
  });

  await preloadHandlebarsTemplates();
});


/**
 * Hook to set default values for new actors
 */

// //  preCreateActor doesn't work anymore in 0.8+, I moved to createActor
// Hooks.on("preCreateActor", (document, createData, options, userId) => {
//   console.log("osric.js preCreateActor createData", { document, createData, options, userId });
// if (createData.type === "character") {
//   console.log("osric.js", "createActor", "createData:PC");
//   mergeObject(createData,
//     {
//       "token.bar1": { "attribute": "attributes.hp" },           // Default Bar 1 to hp
//       "token.displayName": CONST.TOKEN_DISPLAY_MODES.ALWAYS,    // Default display name to be on always
//       "token.displayBars": CONST.TOKEN_DISPLAY_MODES.ALWAYS,    // Default display bars to be on always
//       "token.disposition": CONST.TOKEN_DISPOSITIONS.FRIENDLY,   // Default disposition to friendly
//       "token.name": createData.name                             // Set token name to actor name
//     });
//   // Default characters to HasVision = true and Link Data = true
//   createData.token.vision = true;
//   createData.token.actorLink = true;
// } else if (createData.type === "npc") {
//   // NPC settings
//   console.log("osric.js", "createActor", "createData:NPC");
//   mergeObject(createData,
//     {
//       "token.bar1": { "attribute": "attributes.hp" },                 // Default Bar 1 to hp
//       "token.displayName": CONST.TOKEN_DISPLAY_MODES.ALWAYS,          // Default display name to be on always for owner
//       "token.displayBars": CONST.TOKEN_DISPLAY_MODES.OWNER,           // Default display bars to be on always for owner
//       "token.disposition": CONST.TOKEN_DISPOSITIONS.HOSTILE,          // Default disposition to hostile
//       "token.name": createData.name                                   // Set token name to actor name
//     }, { insertValues: true });                                       // sometimes npcs dont have token.bar1, this makes sure it is created
// }

//   document.data.update(createData);
// });

/**
 * Hook to set defaults for new items
 * 
 */
Hooks.on("preCreateItem", (createData, options, userId) => {
  console.log("osric.js", "preCreateItem", { createData, options, userId });
  // switch (createData.type) {
  //   case 'weapon':
  //     createData.img = OSRIC.icons.general.combat.melee;
  //     break;
  //   case 'spell':
  //     createData.img = OSRIC.icons.general.combat.cast;
  //     break;

  //   default:
  //     break;
  // }

});

Hooks.on("preCreateToken", async function (token, tokenData, options) {
  console.log("Hooks:preCreateToken", { token, tokenData, options });

  console.log("Hooks:preCreateToken END");
});
/**
 * Hook to run when a token is created
 */
Hooks.on("createToken", async function (token, options, id) {

  console.log("Hooks:createToken", { token, options, id });

  // drop this here so we can back check token from actor.
  // token.actor.tokenId = token.id;
  await token.actor.update({ "data.tokenId": token.id });

  if (token.actor.type === 'npc') {
    _postNPCTokenCreate(token);
  }


  console.log("Hooks:createToken END", { token });
});

/**
 * hooks to add listeners for chat
 */
Hooks.on("renderChatLog", (app, html, data) => OSRICItem.chatListeners(html));
Hooks.on("renderChatPopout", (app, html, data) => OSRICItem.chatListeners(html));

// intercept messages and show/hide buttons based on owner/isGM
Hooks.on("renderChatMessage", (app, html, data) => {

  chatManager.setVisibilityChatActionButtons(app, html, data);

});

/**
 * 
 * Hook to capture socket requests to run action as GM
 * 
 */
Hooks.on("ready", async () => {

  game.socket.on('system.osric', (data) => {
    console.log("osric.js", "game.socket.on", { data });
    utilitiesManager.processGMCommand(data);
  });

  // Wait to register hotbar drop hook on ready so that modules could register earlier if they want to
  Hooks.on("hotbarDrop", (bar, data, slot) => macrosManager.createOSRICMacro(data, slot));

});

/**
 *  Hover over token hook
 */
// Hooks.on("hoverToken", async function(tokenData,onControl) {
//   // console.log("Hooks:hoverToken",{tokenData, onControl});
//   // token.actor.data.data.attributes.hp.value = 15;
//   // token.actor.data.data.attributes.hp.max = 15;

//   console.log("hoverToken:token",{tokenData});
// })

// /**
//  * Hook for macros on items
//  */
// Hooks.once("ready", async function () {
//   // Wait to register hotbar drop hook on ready so that modules could register earlier if they want to
//   Hooks.on("hotbarDrop", (bar, data, slot) => macrosManager.createOSRICMacro(data, slot));
// });

/**
 * Hook to reset any saveCache flags on new turn (clear them)
 * 
 */
Hooks.on("preUpdateCombat", (combat, data) => {
  // console.log("osric.js", "Hook: preUpdateCombat", { combat, data });
  combat.combatants.forEach(entry => {
    const token = canvas.tokens.get(entry.tokenId);
    // console.log("osric.js", "Hook: preUpdateCombat", { token });
    token?.document.unsetFlag("osric", "saveCache");
  });
});

/**
 * 
 * If needed you can manipulate data in updatedData before it's
 * sent to .update() and not trigger an additional derivedData() event
 * 
 */
Hooks.on("preUpdateActor", (actor, updatedData) => {
  console.log("osric.js", "Hook: preUpdateActor", { actor, updatedData });
  // if (updatedData.data.spellInfo) {
  //   console.log("osric.js", "Hook: preUpdateActor spellInfo", updatedData.data.spellInfo);
  //   const slotBundle = actor.buildSpellInfoBundle(updatedData);
  //   updatedData.data.spellInfo = slotBundle;
  // }

  // console.log("osric.js", "Hook: preUpdateActor __END");
});

Hooks.on("updateActiveEffect", (actor, updatedData) => {
  // console.log("osric.js", "Hook: updateActiveEffect", { actor, updatedData });

  // const slotBundle = actor.buildSpellInfoBundle(actor.data);
  // actor.update({ "data.spellInfo": slotBundle });

  // console.log("osric.js", "Hook: updateActiveEffect __END");
});

/**
 * Hook to capture the drop item on actor sheet
 * 
 */
Hooks.on("dropActorSheetData", async function (actor, actorSheet, item) {
  console.log("Hooks:dropActorSheetData", { actor, actorSheet, item });
  // {type: "Item", id: "38zdyoSjh5XAGnzA"}

  // const sourceItemId = item.id;
  // const sourceItem = game.items.get(sourceItemId);
  // console.log("osric.js", "Hook: dropActorSheetData sourceItem", sourceItem);
  // // Class item initiatites a level up to 1 process
  // if (sourceItem.type === 'class') {
  //   if (actor.sheet) {
  //     // const sourceClassItem = actor.items.get(newItem.id);
  //     actor.sheet._updateForLevelChange(sourceItem, true, true);
  //   }
  // }

});

/**
 * Do somethings when NPC token first placed.
 *  
 * Roll hp using static hp, hp calculation or hitdice
 * 
 * @param {Object} token NPC Token instance
 */
async function _postNPCTokenCreate(token) {

  console.log("_postNPCTokenCreate:token", { token });

  // wont run this if the npc token already has a .max value
  // if (!token.actor.data.data.attributes.hp.max) {
  const hitdice = String(token.actor.data.data.hitdice);
  const hpCalc = String(token.actor.data.data.hpCalculation);
  const hpStatic = parseInt(token.actor.data.data.attributes.hp.value);
  let formula = "";

  let hp = 0;
  if (hpStatic > 0) {
    // console.log("_postNPCTokenCreate:createToken:hpStatic", { hpStatic });
    hp = hpStatic;
  } else if (hpCalc.length > 0) {
    formula = hpCalc;
    // console.log("_postNPCTokenCreate:createToken:hpCalc", { formula });
  } else if (hitdice.length > 0) {
    const aHitDice = hitdice.match(/^(\d+)(.*)/);
    const sHitDice = aHitDice[1]
    const sRemaining = aHitDice[2];
    formula = sHitDice + "d8" + sRemaining;
    // console.log("_postNPCTokenCreate:createToken:hitdice", { aHitDice, sHitDice, sRemaining, formula });
  }

  // console.log("_postNPCTokenCreate:createToken:formula", { formula });

  if (!hpStatic) {
    const roll = await new Roll(formula).roll({ async: true });
    hp = roll.total;
  }
  // at least 1 hp
  hp = Math.max(hp, 1);

  // console.log("_postNPCTokenCreate:createToken:hp", { hp });

  const npcNumberedNames = game.settings.get("osric", "npcNumberedNames");
  let newName = ""
  if (npcNumberedNames) {
    // set NPC name # with random value so they can be called out
    const MaxRandom = 25;
    const npcTokens = token.collection.filter(function (mapObject) { return mapObject.actor.type === 'npc' });
    let randomRange = MaxRandom + npcTokens.length;
    let loops = 0;

    do {
      loops += 1;
      const nNumber = Math.floor(Math.random() * (randomRange + loops)) + 1;
      const sName = `${token.name} #${nNumber}`;
      const matchedNPCs = npcTokens.filter(function (npcToken) { return npcToken.name.toLowerCase() === sName.toLowerCase() });
      if (matchedNPCs.length < 1) {
        newName = sName;
      }
      if (loops > 100) {
        newName = `${token.name} #XXX`;
      }
    } while (newName == "");
  } else {
    newName = token.name;
  }

  // if we have a list of damage entries and nothing in actions, create some
  const damageList = token.actor.data.data.damage.match(/(\d+[\-dD]\d+([\-\+]\d+)?)/g);
  if ((!token.actor.data.data.actions || token.actor.data.data.actions.length < 1) && damageList.length) {
    createActionForNPCToken(token, damageList);
  }

  const updates = {
    "actorData.data.attributes.hp.value": hp,
    "actorData.data.attributes.hp.max": hp,
    "actorData.data.attributes.hp.min": 0,
    "name": newName
  };
  await token.update(updates);
  console.log("_postNPCTokenCreate:createToken:END 1");
}

/**
 * 
 * Create actions for token from damageList
 * 
 * @param {*} token  token object
 * @param {Array} damageList Array of damage strings ['1d6','1d4+2']
 *
 */
async function createActionForNPCToken(token, damageList) {
  console.log("createActionForNPCToken:START");
  let actionBundle = Object.values(duplicate(getProperty(token.actor, "data.data.actions") || []));

  // create "attack" action first, default to melee/str based
  let action = actionManager.createActionEntry(token.actor, actionBundle.length);
  action.name = 'Attack';
  action.type = 'melee';
  action.ability = 'none';
  action.abilityCheck.type = 'none';
  action.saveCheck.type = 'none'
  actionBundle.push(action);

  const _actionDamage = (dmg) => {
    console.log("createActionForNPCToken:dmg", dmg);
    let actionDamage = actionManager.createActionEntry(token.actor, actionBundle.length);
    let diceString = dmg.match(/^(\d+[\-]\d+$)/) || null;
    if (diceString) {
      diceString = diceFixer(diceString[0]);
    } else {
      diceString = dmg;
    }

    actionDamage.name = 'Attack';
    actionDamage.type = 'damage';
    actionDamage.ability = 'none';
    actionDamage.formula = diceString;
    actionDamage.abilityCheck.type = 'none';
    actionDamage.saveCheck.type = 'none'
    return actionDamage;
  };

  // create damage entries for each valid damage dice we find in string
  damageList.forEach(dmg => {
    actionBundle.push(_actionDamage(dmg));
  })

  token.update({ "actorData.data.actions": actionBundle });
  console.log("createActionForNPCToken:END");
}

/**
 * 
 * This takes a dice string like 2-5 and figures out a way 
 * to make it a dice roll (2d3-1, 1d4+1/etc)
 * 
 * @param {String} diceString 
 * @returns 
 */
function diceFixer(diceString) {
  let fixedRoll = "";
  const rollValues = diceString.match(/^(\d+)[\-](\d+)$/);
  let nCount = rollValues[1];
  let nSize = rollValues[2];
  if (nCount === 1) {
    fixedRoll = `${nCount}d${nSize}`
  } else {
    const nSizeAdjusted = Math.ceil(nSize / nCount);
    const nRemainder = nSize - (nSizeAdjusted * nCount);
    fixedRoll = `${nCount}d${nSizeAdjusted}` + (nRemainder > 0 ? "+" : "") + (nRemainder ?? `${nRemainder}`);
  }

  return fixedRoll;
}