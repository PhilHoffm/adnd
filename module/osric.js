// Import Modules
import { OSRICActor } from "./actor/actor.js";
import { OSRICActorSheet } from "./actor/actor-sheet.js";
import { OSRICItem } from "./item/item.js";
import { OSRICItemSheet } from "./item/item-sheet.js";

Hooks.once('init', async function() {

  game.osric = {
    OSRICActor,
    OSRICItem
  };

  /**
   * Set an initiative formula for the system
   * @type {String}
   */
  CONFIG.Combat.initiative = {
    formula: "1d20",
    decimals: 2
  };

  // Define custom Entity classes
  CONFIG.Actor.entityClass = OSRICActor;
  CONFIG.Item.entityClass = OSRICItem;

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
});