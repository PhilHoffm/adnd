// Import Modules
import { OSRIC } from './config.js';
import { registerSystemSettings } from "./settings.js";

// Actor entries
import { OSRICActor } from "./actor/actor.js";
import { OSRICItem } from "./item/item.js";

// Applications
import { OSRICActorSheet } from "./actor/actor-sheet.js";
import { OSRICItemSheet } from "./item/item-sheet.js";

// Import Helpers
// import * as chat from "./chat.js";
import * as dice from "./dice.js";

Hooks.once('init', async function() {

  console.log("osric | Initializing OSRIC System");

  // DEBUG hooks
  //CONFIG.debug.hooks = true;

  game.osric = {
    OSRICActor,
    OSRICItem,
    config: OSRIC,
    dice: dice,
//    chat: chat,
    rollItemMacro
  };

  CONFIG.OSRIC = OSRIC;  

  /**
   * Set an initiative formula for the system
   * @type {String}
   */
  CONFIG.Combat.initiative = {
    formula: "1d10",
    decimals: 2
  };

  // Define custom Entity classes
  CONFIG.Actor.entityClass = OSRICActor;
  CONFIG.Item.entityClass = OSRICItem;

  // Register System Settings
  registerSystemSettings();

  // Register sheet application classes
  Actors.unregisterSheet("core", ActorSheet);
  Actors.registerSheet("osric", OSRICActorSheet, { makeDefault: true });
  Items.unregisterSheet("core", ItemSheet);
  Items.registerSheet("osric", OSRICItemSheet, { makeDefault: true });

  // If you need to add Handlebars helpers, here are a few useful examples:
  Handlebars.registerHelper('concat', function() {
    var outStr = '';
    for (var arg in arguments) {
      if (typeof arguments[arg] != 'object') {
        outStr += arguments[arg];
      }
    }
    return outStr;
  });

  Handlebars.registerHelper('toLowerCase', function(str) {
    return str.toLowerCase();
  });

  preloadHandlebarsTemplates();
});

/**
 * Hook to run when a token is created
 * Roll hp using static hp, hp calculation or hitdice
 */
Hooks.on("createToken", async function(scene,tokenData,flags,id) {
  console.log("Hooks:createToken",{scene, tokenData, flags , id});

  let token = new Token(tokenData);
  if (token.actor.data.type === 'npc') {
    //console.log("Hooks:createToken:token",{token});
    const hitdice  = String(token.actor.data.data.hitdice);
    const hpCalc   = String(token.actor.data.data.hpCalculation);
    const hpStatic = parseInt(token.actor.data.data.attributes.hp.value);
    let formula = "";
    // console.log("Hooks:createToken:hitdice",{hitdice});
    // console.log("Hooks:createToken:hpStatic",{hpStatic});

    let hp = 0;
    if (hpStatic > 0) {
      hp = hpStatic;
    } else if (hpCalc.length > 0) {
      formula=hpCalc;
      console.log("Hooks:createToken:hpCalc",{formula});
    } else if (hitdice.length > 0) {
      const aHitDice = hitdice.match(/^(\d+)(.*)/);
      const sHitDice = aHitDice[1]
      const sRemaining = aHitDice [2];
      formula =  sHitDice+"d8"+sRemaining;
      console.log("Hooks:createToken:hitdice",{aHitDice,sHitDice,sRemaining,formula});
    } 

    if (formula.length > 0 ) {
      const roll = new Roll(formula);
      roll.evaluate();
      hp = roll.total;
    }
    console.log("Hooks:createToken:hp",{hp});
    token.actor.data.data.attributes.hp.value = hp;
    token.actor.data.data.attributes.hp.max   = hp;

  }
})

/**
 *  Hover over token hook
 */
// Hooks.on("hoverToken", async function(tokenData,onControl) {
//   // console.log("Hooks:hoverToken",{tokenData, onControl});
//   // token.actor.data.data.attributes.hp.value = 15;
//   // token.actor.data.data.attributes.hp.max = 15;
// })

/**
 * Hook for macros on items
 */
Hooks.once("ready", async function() {
  // Wait to register hotbar drop hook on ready so that modules could register earlier if they want to
  Hooks.on("hotbarDrop", (bar, data, slot) => createOSRICMacro(data, slot));
});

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
    "systems/osric/templates/parts/skilllist-block.hbs",
    "systems/osric/templates/parts/powerlist-block.hbs",
  ];

  return loadTemplates(templatePaths);
}