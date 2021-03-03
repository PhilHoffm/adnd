// Import Modules
import { OSRIC } from './config.js';
import { registerSystemSettings } from "./settings.js";

// Actor entries
import { OSRICActor } from "./actor/actor.js";
import { OSRICItem } from "./item/item.js";
import { OSRICCombat } from "./combat/combat.js";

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
    //    chat: chat,
    rollItemMacro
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
  CONFIG.Actor.entityClass = OSRICActor;
  CONFIG.Item.entityClass = OSRICItem;
  CONFIG.Combat.entityClass = OSRICCombat;


  // use my custom edit config
  // CONFIG.ActiveEffect.sheetClass = OSRICActiveEffectConfig;

  // Register System Settings
  registerSystemSettings();

  // Register sheet application classes
  Actors.unregisterSheet("core", ActorSheet);
  Actors.registerSheet("osric", OSRICActorSheet, { makeDefault: true });
  Items.unregisterSheet("core", ItemSheet);
  Items.registerSheet("osric", OSRICItemSheet, { makeDefault: true });

  // Items.unregisterSheet("core", ActiveEffectConfig);
  // Items.registerSheet("osric", OSRICActiveEffectConfig, { makeDefault: true });

  // If you need to add Handlebars helpers, here are a few useful examples:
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

  Handlebars.registerHelper('capfirst', function (str) {
    if (typeof str !== "string") return '';
    return str.charAt(0).toUpperCase() + str.slice(1);
  });

  preloadHandlebarsTemplates();
});

/**
 * Hook to set default values for new actors
 */
Hooks.on("preCreateActor", (createData) => {

  console.log("osric.js", "preCreateActor", "createData", createData);

  if (!createData.token) {
    if (createData.type === "character") {
      console.log("osric.js", "preCreateActor", "createData:PC");
      mergeObject(createData,
        {
          "token.bar1": { "attribute": "attributes.hp" },           // Default Bar 1 to hp
          "token.displayName": CONST.TOKEN_DISPLAY_MODES.ALWAYS,    // Default display name to be on always
          "token.displayBars": CONST.TOKEN_DISPLAY_MODES.ALWAYS,    // Default display bars to be on always
          "token.disposition": CONST.TOKEN_DISPOSITIONS.FRIENDLY,   // Default disposition to friendly
          "token.name": createData.name                             // Set token name to actor name
        })
      // Default characters to HasVision = true and Link Data = true
      createData.token.vision = true;
      createData.token.actorLink = true;
    } else {
      // NPC settings
      console.log("osric.js", "preCreateActor", "createData:NPC");
      mergeObject(createData,
        {
          "token.bar1": { "attribute": "attributes.hp" },                 // Default Bar 1 to hp
          "token.displayName": CONST.TOKEN_DISPLAY_MODES.ALWAYS,          // Default display name to be on always for owner
          "token.displayBars": CONST.TOKEN_DISPLAY_MODES.ALWAYS,          // Default display bars to be on always for owner
          "token.disposition": CONST.TOKEN_DISPOSITIONS.HOSTILE,          // Default disposition to hostile
          "token.name": createData.name                                   // Set token name to actor name
        })

    }
  }

  // Set custom default token
  // if (!createData.img)
  //   createData.img = "systems/tokens/unknown.png"
  // if (createData.type == "vehicle") {
  //   createData.img = "systems/tokens/vehicle.png"
  // }

})

/**
 * Hook to capture the drop item on actor sheet
 * 
 */
Hooks.on("dropActorSheetData", async function (actor, actorSheet, item) {
  console.log("Hooks:dropActorSheetData", { actor, actorSheet, item });
  // {type: "Item", id: "38zdyoSjh5XAGnzA"}
});

/**
 * Hook to run when a token is created
 */
Hooks.on("createToken", async function (scene, tokenData, flags, id) {

  console.log("Hooks:createToken", { scene, tokenData, flags, id });

  let token = new Token(tokenData);

  if (token.actor.data.type === 'npc') {
    _postNPCTokenCreate(token);
  }
})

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

/**
 * Hook for macros on items
 */
Hooks.once("ready", async function () {
  // Wait to register hotbar drop hook on ready so that modules could register earlier if they want to
  Hooks.on("hotbarDrop", (bar, data, slot) => createOSRICMacro(data, slot));
});

/**
 * Hook to reset any saveCache flags on new turn (clear them)
 * 
 */
Hooks.on("preUpdateCombat", (combat, data) => {
  // console.log("osric.js", "Hook: preUpdateCombat", { combat, data });
  combat.combatants.forEach(entry => {
    const token = canvas.tokens.get(entry.tokenId);
    // console.log("osric.js", "Hook: preUpdateCombat", { token });
    token?.unsetFlag("osric", "saveCache");
  });
});

/**
 * 
 * If needed you can manipulate data in updatedData before it's
 * sent to .update() and not trigger an additional derivedData() event
 * 
 */
Hooks.on("preUpdateActor", (actor, updatedData) => {
  // console.log("osric.js", "Hook: preUpdateActor", { actor, updatedData });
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

// /**
//  * Sort initiative lowest to highest
//  * 
//  * @param {Token} a 
//  * @param {Token} b 
//  */
// function sortCombatants(a, b) {
//   // return ((a.initiative > b.initiative) ? 1 : -1);
//   const ia = Number.isNumeric(a.initiative) ? a.initiative : 9999;
//   const ib = Number.isNumeric(b.initiative) ? b.initiative : 9999;
//   // just changed from ib - ia to ia-ib to get ascending sort
//   let ci = ia - ib;
//   if (ci !== 0) return ci;
//   let [an, bn] = [a.token?.name || "", b.token?.name || ""];
//   let cn = an.localeCompare(bn);
//   if (cn !== 0) return cn;
//   return a.tokenId - b.tokenId;
// }

// /**
//  * @override to force rolling initiative each round in combat.*
//  * 
//  */
// async function nextRound() {
//   console.log("osric.js", "nextRound", this);
//   let turn = 0;
//   if (this.settings.skipDefeated) {
//     turn = this.turns.findIndex(t => {
//       return !(t.defeated ||
//         t.actor?.effects.find(e => e.getFlag("core", "statusId") === CONFIG.Combat.defeatedStatusId));
//     });
//     if (turn === -1) {
//       ui.notifications.warn(game.i18n.localize("COMBAT.NoneRemaining"));
//       turn = 0;
//     }
//   }
//   let advanceTime = Math.max(this.turns.length - this.data.turn, 1) * CONFIG.time.turnTime;
//   advanceTime += CONFIG.time.roundTime;

//   //TODO check for systemsetting that doesn't want to re-roll each round?
//   const combatantIds = this.combatants.reduce((arr, c) => {
//     // filter just NPCs?
//     if (!c.actor.hasPlayerOwner) {
//       arr.push(c._id);
//     } else {
//       //TODO reset PC initiative to 0?
//       // setDefeatedStatus(c);
//       // c.initiative = 0;
//     }
//     return arr;
//   }, []);

//   await this.rollInitiative(combatantIds, { messageOptions: { rollMode: 'blindroll' } });
//   // end reroll section

//   return this.update({ round: this.round + 1, turn: turn }, { advanceTime });
// }

// /**
//  * Toggle the defeated status of a token
//  * 
//  * @param {*} c 
//  */
// async function setDefeatedStatus(c, bStatus = false) {
//   await game.combat.updateCombatant({ _id: c._id, defeated: bStatus });
//   const token = canvas.tokens.get(c.tokenId);
//   if (!token) return;

//   // Push the defeated status to the token
//   let status = CONFIG.statusEffects.find(e => e.id === CONFIG.Combat.defeatedStatusId);
//   let effect = token.actor && status ? status : CONFIG.controlIcons.defeated;
//   await token.toggleEffect(effect, { overlay: true, active: bStatus });
// }

/* -------------------------------------------- */
/*  Hotbar Macros                               */
/* -------------------------------------------- */

/**
 * Create a Macro from an Item drop.
 * Get an existing item macro if one exists, otherwise create a new one.
 * @param {Object} data     The dropped data
 * @param {number} slot     The hotbar slot to use
 * @returns {Promise}
 */
async function createOSRICMacro(data, slot) {
  if (data.type !== "Item") return;
  if (!("data" in data)) return ui.notifications.warn("You can only create macro buttons for owned Items");
  const item = data.data;

  // Create the macro command
  const command = `game.boilerplate.rollItemMacro("${item.name}");`;
  let macro = game.macros.entities.find(m => (m.name === item.name) && (m.command === command));
  if (!macro) {
    macro = await Macro.create({
      name: item.name,
      type: "script",
      img: item.img,
      command: command,
      flags: { "boilerplate.itemMacro": true }
    });
  }
  game.user.assignHotbarMacro(macro, slot);
  return false;
}

/**
 * Create a Macro from an Item drop.
 * Get an existing item macro if one exists, otherwise create a new one.
 * @param {string} itemName
 * @return {Promise}
 */
function rollItemMacro(itemName) {
  console.log("osric.js", "rollItemMacro", "itemName", itemName)
  const speaker = ChatMessage.getSpeaker();
  let actor;
  if (speaker.token) actor = game.actors.tokens[speaker.token];
  if (!actor) actor = game.actors.get(speaker.actor);
  const item = actor ? actor.items.find(i => i.name === itemName) : null;
  if (!item) return ui.notifications.warn(`Your controlled Actor does not have an item named ${itemName}`);

  // Trigger the item roll
  return item.roll();
}

async function preloadHandlebarsTemplates() {
  const templatePaths = [
    "systems/osric/templates/parts/ability-block.hbs",
    "systems/osric/templates/parts/save-block.hbs",
    "systems/osric/templates/parts/gearlist-block.hbs",
    "systems/osric/templates/parts/weaponlist-block.hbs",
    "systems/osric/templates/parts/skilllist-block.hbs",
    "systems/osric/templates/parts/memorization-block.hbs",
    "systems/osric/templates/parts/active-effects.hbs",
    "systems/osric/templates/parts/classlist-block.hbs",
    "systems/osric/templates/parts/actions-block.hbs",
    "systems/osric/templates/parts/chat/chatCard-actions-block.hbs"
  ];

  return loadTemplates(templatePaths);
}

/**
 * Do somethings when NPC token first placed.
 *  
 * Roll hp using static hp, hp calculation or hitdice
 * 
 * @param {Object} token NPC Token instance
 */
function _postNPCTokenCreate(token) {

  console.log("_postNPCTokenCreate:token", { token });

  // wont run this if the npc token already has a .max value
  if (token.actor.data.data.attributes.hp.max === 0) {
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
      hp = new Roll(formula).roll().total;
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

    token.actor.update(updates);
    //TODO set name with #NUMBER that is unique
  }


}