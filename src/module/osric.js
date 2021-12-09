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


// Hooks.on("createActor", async (actor, createData, options) => {
// console.log("osric.js", "createActor", "createData", { actor, createData, options });
// if (createData.type === "character") {
//   console.log("osric.js", "createActor", "createData:PC");
//   mergeObject(createData,
//     {
//       "token.bar1": { "attribute": "attributes.hp" },           // Default Bar 1 to hp
//       "token.displayName": CONST.TOKEN_DISPLAY_MODES.ALWAYS,    // Default display name to be on always
//       "token.displayBars": CONST.TOKEN_DISPLAY_MODES.ALWAYS,    // Default display bars to be on always
//       "token.disposition": CONST.TOKEN_DISPOSITIONS.FRIENDLY,   // Default disposition to friendly
//       "token.name": createData.name                             // Set token name to actor name
//     })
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
//     }, { insertValues: true })                                        // sometimes npcs dont have token.bar1, this makes sure it is created

// }
// await actor.update(createData);
// });


/**
 * Hook to set default values for new actors
 */

//  preCreateActor doesn't work anymore in 0.8+, I moved to createActor
Hooks.on("preCreateActor", (document, createData, options, userId) => {
  console.log("osric.js", "preCreateActor", "createData", { document, createData, options, userId });
  if (createData.type === "character") {
    console.log("osric.js", "createActor", "createData:PC");
    mergeObject(createData,
      {
        "token.bar1": { "attribute": "attributes.hp" },           // Default Bar 1 to hp
        "token.displayName": CONST.TOKEN_DISPLAY_MODES.ALWAYS,    // Default display name to be on always
        "token.displayBars": CONST.TOKEN_DISPLAY_MODES.ALWAYS,    // Default display bars to be on always
        "token.disposition": CONST.TOKEN_DISPOSITIONS.FRIENDLY,   // Default disposition to friendly
        "token.name": createData.name                             // Set token name to actor name
      });
    // Default characters to HasVision = true and Link Data = true
    createData.token.vision = true;
    createData.token.actorLink = true;
  } else if (createData.type === "npc") {
    // NPC settings
    console.log("osric.js", "createActor", "createData:NPC");
    mergeObject(createData,
      {
        "token.bar1": { "attribute": "attributes.hp" },                 // Default Bar 1 to hp
        "token.displayName": CONST.TOKEN_DISPLAY_MODES.ALWAYS,          // Default display name to be on always for owner
        "token.displayBars": CONST.TOKEN_DISPLAY_MODES.OWNER,           // Default display bars to be on always for owner
        "token.disposition": CONST.TOKEN_DISPOSITIONS.HOSTILE,          // Default disposition to hostile
        "token.name": createData.name                                   // Set token name to actor name
      }, { insertValues: true });                                       // sometimes npcs dont have token.bar1, this makes sure it is created
  }

  document.data.update(createData);
});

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
});
/**
 * Hook to run when a token is created
 */
Hooks.on("createToken", async function (token, tokenData, options) {

  console.log("Hooks:createToken", { token, tokenData, options });

  // let token = new Token(tokenData);
  // let actor = tokenData.actor;
  // let token = new TokenDocument(await tokenData.actor.getTokenData(), actor);

  // drop this here so we can back check token from actor.
  // token.actor.tokenId = token.id;
  await token.actor.update({ "data.tokenId": token.id });
  console.log("Hooks:createToken", { token });

  if (token.actor.data.type === 'npc') {
    _postNPCTokenCreate(token);
  }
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


// this is no longer a thing in Foundry itself.
// Hooks.on("createOwnedItem", (actor, newItem, options, sourceItemId) => {
//   console.log("osric.js", "Hook: createOwnedItem", { actor, newItem, options, sourceItemId });

//   const sourceItem = game.items.get(sourceItemId);

//   console.log("osric.js", "Hook: createOwnedItem sourceItem", sourceItem);

//   // Class item initiatites a level up to 1 process
//   if (newItem.type === 'class') {
//     if (actor.sheet) {
//       const sourceClassItem = actor.items.get(newItem.id);
//       actor.sheet._updateForLevelChange(sourceClassItem, true, true);
//     }
//   }

// });

// /* -------------------------------------------- */
// /*  Hotbar Macros                               */
// /* -------------------------------------------- */

// /**
//  * Create a Macro from an Item drop.
//  * Get an existing item macro if one exists, otherwise create a new one.
//  * @param {Object} data     The dropped data
//  * @param {number} slot     The hotbar slot to use
//  * @returns {Promise}
//  */
// async function createOSRICMacro(data, slot) {
//   if (data.type !== "Item") return;
//   if (!("data" in data)) return ui.notifications.warn("You can only create macro buttons for owned Items");
//   const item = data.data;

//   // Create the macro command
//   const command = `game.osric.rollItemMacro("${item.name}");`;
//   let macro = game.macros.entities.find(m => (m.name === item.name) && (m.command === command));
//   if (!macro) {
//     macro = await Macro.create({
//       name: item.name,
//       type: "script",
//       img: item.img,
//       command: command,
//       flags: { "osric.itemMacro": true }
//     });
//   }
//   game.user.assignHotbarMacro(macro, slot);
//   return false;
// }

// /**
//  * Create a Macro from an Item drop.
//  * Get an existing item macro if one exists, otherwise create a new one.
//  * @param {string} itemName
//  * @return {Promise}
//  */
// function rollItemMacro(itemName) {
//   console.log("osric.js", "rollItemMacro", "itemName", itemName)
//   const speaker = ChatMessage.getSpeaker();
//   let actor;
//   if (speaker.token) actor = game.actors.tokens[speaker.token];
//   if (!actor) actor = game.actors.get(speaker.actor);
//   const item = actor ? actor.items.find(i => i.name === itemName) : null;
//   if (!item) return ui.notifications.warn(`Your controlled Actor does not have an item named ${itemName}`);

//   // Trigger the item roll
//   return item.roll();
// }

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
    hp = hpStatic;
  } else if (hpCalc.length > 0) {
    formula = hpCalc;
    console.log("_postNPCTokenCreate:createToken:hpCalc", { formula });
  } else if (hitdice.length > 0) {
    const aHitDice = hitdice.match(/^(\d+)(.*)/);
    const sHitDice = aHitDice[1]
    const sRemaining = aHitDice[2];
    formula = sHitDice + "d8" + sRemaining;
    console.log("_postNPCTokenCreate:createToken:hitdice", { aHitDice, sHitDice, sRemaining, formula });
  }

  if (formula.length > 0) {
    const roll = await new Roll(formula).roll({ async: true });
    hp = roll.total;
  }
  // at least 1 hp
  hp = Math.max(hp, 1);

  console.log("_postNPCTokenCreate:createToken:hp", { hp });

  const updates = {
    "data.attributes.hp.value": hp,
    "data.attributes.hp.max": hp,
    "data.attributes.hp.min": 0,
    "data.tokenId": token.id
  };

  await token.actor.update(updates);
  console.log("_postNPCTokenCreate:createToken:DONE");
  console.log("_postNPCTokenCreate:createToken:END 1", duplicate(token));
  console.log("_postNPCTokenCreate:createToken:END 2", token);
  //TODO set name with #NUMBER that is unique

  // }


}