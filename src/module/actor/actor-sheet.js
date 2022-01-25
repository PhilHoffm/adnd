// import { OSRIC } from '../config.js';
import * as diceManager from "../dice.js";
// import * as utils from "../utils.js";
import { onManageActiveEffect, prepareActiveEffectCategories } from "../effects.js";
import * as actionManager from "../apps/action.js";
/**
 * Extend the basic ActorSheet with some very simple modifications
 * @extends {ActorSheet}
 */
export class OSRICActorSheet extends ActorSheet {
  constructor(...args) {
    super(...args);
  }

  /** @override */
  static get defaultOptions() {
    return mergeObject(super.defaultOptions, {
      classes: ["osric", "sheet", "actor", "character"],
      template: "systems/osric/templates/actor/character-sheet.hbs",
      actor: this.actor, // for actor access in character-sheet.hbs
      width: 550,
      height: 900,
      tabs: [{ navSelector: ".sheet-tabs", contentSelector: ".sheet-body", initial: "main" }]
    });
  }


  /** @override */
  get template() {
    const path = "systems/osric/templates/actor";
    return `${path}/${this.actor.data.type}-sheet.hbs`;
  }

  /* -------------------------------------------- */

  /** @override */
  getData() {

    const baseData = super.getData();
    console.log("actor-sheet.js getData", { baseData })

    const sheetData = {
      isGM: game.user.isGM,
      owner: baseData.owner,
      editable: baseData.editable,
      actor: this.object,
      data: baseData.actor.data.data,
      items: baseData.items,
      effects: baseData.effects,
      config: CONFIG.OSRIC,
      const: CONST,
      isPC: (baseData.actor.data.type === "character"),
    };

    console.log("actor-sheet.js getData", { sheetData })

    // Prepare active effects
    sheetData.effects = prepareActiveEffectCategories(this.actor.effects);

    // console.log("actor-sheet.js getData this", this)
    // console.log("actor-sheet.js", "getData this.entity", this.entity);
    // console.log("actor-sheet.js getData baseData.actor", sheetData.actor);

    // this.actor._prepareSpellSlots();

    this._prepareAbilityAndSaveLabels(sheetData);

    // build object for dropdown list in mem-slot/actions
    this._prepareSpellsByLevel(sheetData);

    this._prepareMemorizationSlotData(sheetData);

    // prep dynamic data for class details
    this._prepareClassData(sheetData);


    return sheetData;
  }

  /**
   * 
   * Populate Ability score and Save labels
   * 
   * @param {*} sheetData 
   */
  _prepareAbilityAndSaveLabels(sheetData) {
    console.log("actor-sheet.js _prepareAbilityAndSaveLabels", "sheetData", sheetData)
    // ability labels
    for (let [key, abil] of Object.entries(sheetData.data.abilities)) {
      abil.label = game.i18n.localize(sheetData.config.abilitiesShort[key])
      abil.labelExtended = game.i18n.localize(sheetData.config.abilities[key])
    }

    // save labels
    for (let [key, sav] of Object.entries(sheetData.data.saves)) {
      console.log("_prepareAbilityAndSaveLabels key", key)
      console.log("_prepareAbilityAndSaveLabels sheetData.config.saves[key]", sheetData.config.saves[key])
      sav.label = game.i18n.localize(sheetData.config.saves[key])
    }
  }
  /**
   * 1# Set dynamic data for level/xp/xpneeded for display
   * 
   * 2# Calculate max hp from class(s)
   * 
   * @param {*} data 
   */
  _prepareClassData(sheetData) {
    console.log("actor-sheet.js _prepareClassData", "sheetData", sheetData)
    const activeClassCount = Object.values(sheetData.actor.data.activeClasses).length;
    if (activeClassCount) { // unless n/pc has a class we dont mess with this
      let className = "";
      let levelName = "";
      const hpMaxOrig = sheetData.data.attributes.hp.max;

      sheetData.data.attributes.hp.max = sheetData.data.attributes.hp.base || 0;
      sheetData.actor.data.classes.forEach((classEntry) => {
        className += (className.length ? `/${classEntry.name}` : classEntry.name);
        // console.log("actor-sheet.js _prepareClassData", "classEntry", classEntry);
        const maxLevel = classEntry.data.data.advancement.length ? classEntry.data.data.advancement[classEntry.data.data.advancement.length - 1].level : 0;
        levelName += (levelName.length ? `/${maxLevel}` : maxLevel);
        Object.values(classEntry.data.data.advancement).forEach((entry, index) => {
          console.log("actor-sheet.js _prepareClassData entry", entry);
          classEntry.classDetails = {
            "level": index + 1,
            "xp": classEntry.xp || 0,
            "neededxp": classEntry.data.data.ranks[index]?.xp || 0
          }
          const addHP = activeClassCount > 0 ? Math.ceil(entry.hp / activeClassCount) : entry.hp;
          sheetData.data.attributes.hp.max += addHP;
        });
      });

      // if hp.max changed adjust value for that change
      if (sheetData.data.attributes.hp.max > hpMaxOrig) {
        const diff = sheetData.data.attributes.hp.max - hpMaxOrig;
        if (diff != 0) {
          console.log("actor-sheet.js _prepareClassData diff", diff);
          console.log("actor-sheet.js _prepareClassData sheetData.data.attributes.hp.value", sheetData.data.attributes.hp.value);
          sheetData.data.attributes.hp.value += diff;
        }
        if (sheetData.data.attributes.hp.value > sheetData.data.attributes.hp.max) {
          sheetData.data.attributes.hp.value = sheetData.data.attributes.hp.max;
        }

      }

      sheetData.data.classname = `${className} ${levelName}`;
    }
  }

  /**
   * 
   * We use this to add values that can easily be accessed from
   * handlebars to generate specific output in the spell/memorization
   * section
   * 
   * Currently we only care if the value is 1 (not enough) or 2 (to full)
   * 
   * @param {*} data 
   */
  _prepareMemorizationSlotData(data) {
    console.log("actor-sheet.js _prepareMemorizationSlotData", "data", data)

    data.data.memorizations = {};
    let hasSpellSlots = false;
    for (const spellType in data.actor.data.data.spellInfo.slots) {
      let bTypeHasSlots = false;
      // console.log("actor-sheet.js _prepareMemorizationSlotData type", { spellType });
      Object.values(data.actor.data.data.spellInfo.slots[spellType].value).forEach((slotCount, index) => {
        if (slotCount > 0) {
          hasSpellSlots = true;
          bTypeHasSlots = true;
        }

        // memSlots[spellType][level][index] = { name: item.name, level: level, img: item.img, cast: false, id: item.id };
        // populate prepSlots that don't exist so we have blanks to fill in character sheet

        if (slotCount < 1 || !data.data.spellInfo.memorization[spellType][index]) {
          data.data.spellInfo.memorization[spellType][index] = {};
        }

        let prepSlots = Object.values(data.data.spellInfo.memorization[spellType][index]).length || 0;
        if (prepSlots < slotCount) { // add blank slots that were added
          for (let i = prepSlots; i < slotCount; i++) {
            data.data.spellInfo.memorization[spellType][index][i] = {
              name: null,
              level: index,
            }
          }
        } else if (prepSlots > slotCount) { // remove slots that no longer exist
          for (let i = prepSlots; i > slotCount; i--) {
            delete data.data.spellInfo.memorization[spellType][index][Object.keys(data.data.spellInfo.memorization[spellType][index])[Object.keys(data.data.spellInfo.memorization[spellType][index]).length - 1]]
          }
        }

      });

      if (bTypeHasSlots) {
        data.data.memorizations[spellType] = {
          'memslots': data.data.spellInfo.memorization[spellType],
          'spellslots': data.actor.data.data.spellInfo.slots[spellType],
          'spellsByLevel': data.data.spellsByLevel[spellType],
        }
      }

    }

    // data.actor.data.data.spellInfo.memorization;

    data.actor.hasSpellSlots = hasSpellSlots;
  }

  /**
   * create drop down object for spell memorization for spells in inventory
   * 
   * spellsByLevel[arcane|divine][level][spellId] = spellName
   * 
   * @param {*} sheetData 
   */
  _prepareSpellsByLevel(sheetData) {
    sheetData.data.spellsByLevel = {};

    for (const typeOfSpell of ['arcane', 'divine']) {

      sheetData.data.spellsByLevel[typeOfSpell] = {};
      // check inventory for arcane spells for everyone
      if (typeOfSpell === 'arcane') {
        this.actor.data.spells.forEach(spell => {
          const spellType = spell.data.data.type.toLowerCase();
          //TODO check if the spell is "known" ?
          if (spellType) {
            const spellLevel = spell.data.data.level;
            const spellId = spell.id;
            if (this.actor.data.data.spellInfo.slots[spellType].value[spellLevel]) {
              if (!sheetData.data.spellsByLevel[spellType][spellLevel]) sheetData.data.spellsByLevel[spellType][spellLevel] = {};
              sheetData.data.spellsByLevel[spellType][spellLevel][spellId] = spell.name;
            }
          }
        });
      } // end was arcane

      // npcs get to see all spells (arcane and divine) on the system
      if (this.actor.type === 'npc' || typeOfSpell === 'divine') {
        // these look like: { id: element._id, level: element.data.level, name: element.name, spellType: element.data.type.toLowerCase() };
        game.osric.library.spells[typeOfSpell].all.forEach(spell => {
          const spellType = spell.spellType;
          //TODO check if the spell is "known" ?
          if (spellType) {
            const spellLevel = spell.level;
            const spellId = spell.id;

            if (this.actor.data.data.spellInfo.slots[spellType].value[spellLevel]) {
              if (!sheetData.data.spellsByLevel[spellType][spellLevel]) sheetData.data.spellsByLevel[spellType][spellLevel] = {};
              sheetData.data.spellsByLevel[spellType][spellLevel][spellId] = spell.name;
            }
          }
        });
      }

    } // end for

    // // arcane
    // sheetData.data.spellsByLevel['arcane'] = {};
    // this.actor.data.spells.forEach(spell => {
    //   const spellType = spell.data.data.type.toLowerCase();
    //   //TODO check if the spell is "known" ?
    //   if (spellType) {
    //     const spellLevel = spell.data.data.level;
    //     const spellId = spell.id;
    //     if (this.actor.data.data.spellInfo.slots[spellType].value[spellLevel]) {
    //       if (!sheetData.data.spellsByLevel[spellType][spellLevel]) sheetData.data.spellsByLevel[spellType][spellLevel] = {};
    //       sheetData.data.spellsByLevel[spellType][spellLevel][spellId] = spell.name;
    //     }
    //   }
    // });

    // // npcs get to see all spells on the system.
    // if (this.actor.type === 'npc') {
    //   // these look like: { id: element._id, level: element.data.level, name: element.name, spellType: element.data.type.toLowerCase() };
    //   game.osric.library.spells.arcane.all.forEach(spell => {
    //     const spellType = spell.spellType;
    //     //TODO check if the spell is "known" ?
    //     if (spellType) {
    //       const spellLevel = spell.level;
    //       const spellId = spell.id;

    //       if (this.actor.data.data.spellInfo.slots[spellType].value[spellLevel]) {
    //         if (!sheetData.data.spellsByLevel[spellType][spellLevel]) sheetData.data.spellsByLevel[spellType][spellLevel] = {};
    //         sheetData.data.spellsByLevel[spellType][spellLevel][spellId] = spell.name;
    //       }
    //     }
    //   });
    // }

    // console.log("actor-sheet.js _prepareSpellsToMem sheetData.data.spellsByLevel[arcane]1-->", sheetData.data.spellsByLevel['arcane']);

    // // Divine spells we get everything in the "world" and compendiums, they dont use books
    // sheetData.data.spellsByLevel['divine'] = {};
    // for (const spell of game.osric.library.spells.divine.all) {
    //   const spellType = spell.spellType;
    //   const spellLevel = spell.level;
    //   const spellId = spell.id;
    //   // if caster can mem this slot we store it.
    //   //TODO add way to filter only minor/major spheres the priest can mem
    //   if (this.actor.data.data.spellInfo.slots[spellType].value[spellLevel]) {
    //     if (!sheetData.data.spellsByLevel[spellType][spellLevel]) sheetData.data.spellsByLevel[spellType][spellLevel] = {};
    //     sheetData.data.spellsByLevel[spellType][spellLevel][spell.id] = spell.name;
    //   }
    // }

    console.log("actor-sheet.js _prepareSpellsToMem sheetData.data.spellsByLevel[arcane]2-->", sheetData.data.spellsByLevel['arcane']);
    console.log("actor-sheet.js _prepareSpellsToMem sheetData.data.spellsByLevel[divine]-->", sheetData.data.spellsByLevel['divine']);
  }


  // TODO implement this...
  /**
   * Used for added edit/delete context menu to items
   * 
   */
  itemContextMenu = [
    {
      name: "Edit",
      icon: '<i class="fas fa-edit"></i>',
      callback: element => {
        const item = this.actor.items.get(element[0].dataset.id);
        item.sheet.render(true);
      }
    },
    {
      name: "Delete",
      icon: '<i class="fas fa-trash"></i>',
      callback: element => {
        console.log("actor-sheet.js itemContextMenu", element)
        this.actor.deleteEmbeddedDocuments("Item", [element[0].dataset.id]);
      }
    }
  ]


  // _onMemorizationSelect(event) {
  //   console.log("actor-sheet.js _onMemorizationSelect this", this)
  //   console.log("actor-sheet.js _onMemorizationSelect", this.actor)
  //   this._prepareSpellsByLevel(this.actor.data);
  // }

  _onItemSummary(event) {
    // this is not implemented yet.

    // event.preventDefault();
    // let li = $(event.currentTarget).parents(".item");
    // let item = this.actor.items.get(li.data("id"));
    // let description = TextEditor.enrichHTML(item.data.data.description);

    // console.log("actor-sheet.js _onItemSummary", { event, li, item, description })
    // // Toggle summary
    // if (li.hasClass("expanded")) {
    //   let summary = li.parents(".item-entry").children(".item-summary");
    //   summary.slideUp(200, () => summary.remove());
    //   console.log("actor-sheet.js _onItemSummary summary", { summary })
    // } else {
    //   // Add item tags
    //   let div = $(
    //     `<div class="item-summary">${description}</div>`
    //   );
    //   li.parents(".item-entry").append(div.hide());
    //   div.slideDown(200);
    //   console.log("actor-sheet.js _onItemSummary summary", { div })
    // }
    // li.toggleClass("expanded");
  }

  _onCategory(event) {
    let items = $(event.currentTarget.parentElement.parentElement).children(
      ".item-list"
    );
    if (items.css("display") == "none") {
      let el = $(event.currentTarget).find(".fas.fa-caret-right");
      el.removeClass("fa-caret-right");
      el.addClass("fa-caret-down");
      items.slideDown(200);
    } else {
      let el = $(event.currentTarget).find(".fas.fa-caret-down");
      el.removeClass("fa-caret-down");
      el.addClass("fa-caret-right");
      items.slideUp(200);
    }
  }

  /** @override */
  activateListeners(html) {
    super.activateListeners(html);

    html.find(".item .item-name").click((event) => this._onItemSummary(event));
    html.find(".category .item-titles .item-caret").click((event) => this._onCategory(event));

    // html.find(".spell-block .memspell-select").click((event) => this._onMemorizationSelect(event));

    // Everything below here is only needed if the sheet is editable
    if (!this.options.editable) return;

    // owner specific listeners
    if (this.actor.isOwner) {
      // mouseover/out
      html.find('.reveal-hidden').on("mouseover mouseout", this._onToggleHidden.bind(this));


      // Add Inventory Item
      html.find('.item-create').click(this._onItemCreate.bind(this));

      // Update Inventory Item
      html.find('.item-edit').click(ev => {
        console.log("actor-sheet.js item-edit", "ev", ev);
        const li = $(ev.currentTarget).parents(".item");
        const item = this.actor.items.get(li.data("id"));
        if (!item) {
          ui.notifications.error(`Item cannot be found in inventory.`)
          return;
        }
        item.sheet.render(true);
      });

      html.find('.item-delete').click(event => this._confirmItemDelete(event));

      // Rollable abilities.
      html.find('.ability-check').click(diceManager.rollAbility.bind(this));
      html.find('.save-check').click(diceManager.rollSave.bind(this));
      html.find('.skill-check').click(this._rollSkillCheck.bind(this));

      // Roll handlers, click handlers, etc. would go here.
      html.find('.spellCard-roll').click(this._itemChatRoll.bind(this));
      html.find('.chatCard-roll').click(this._itemChatRoll.bind(this));
      // direct action roll
      html.find('.actionCard-roll').click(this._actionChatRoll.bind(this));

      // Active Effect management
      html.find(".effect-control").click(ev => onManageActiveEffect(ev, this.document));

      // memorization controls
      html.find('.memorization-controls').click(this.memorizationControl.bind(this));
      html.find('.memspell-select').change(this._onSelectedSpell.bind(this));
      // this is no longer used in favor of combo box selection
      // html.find('.memorization-slot-empty').on("drop", this._onDropSpell.bind(this));


      // management links for action data
      html.find('.action-controls').click(this._onManage_action.bind(this));

      // management of class options
      html.find('.class-controls').click(this._classControl.bind(this));

      html.find(".weapon-metal-controls").click(this._manageWeaponMetals.bind(this));

      html.find('.item-location-controls').click(this._itemLocationControls.bind(this));

      new ContextMenu(html, ".weapon-card", this.itemContextMenu);
    }

    // Item Dragging
    let handler = ev => this._onDragItemStart(ev);
    html.find('li.item').each((i, li) => {
      li.setAttribute("draggable", true);
      li.addEventListener("dragstart", handler, false);
    });

  }

  /* -------------------------------------------- */

  /**
   * When an item is dragged we populate data for the transfer
   * 
   * @param {*} event 
   */
  _onDragItemStart(event) {
    // let itemId = event.currentTarget.getAttribute("data-item-id");
    const element = event.currentTarget;
    const li = element.closest("li");
    const itemId = li.dataset.id;
    const type = li.dataset.type;

    // specific to memslots
    const controlType = li.dataset.controlType;
    const index = li.dataset.index;
    const level = li.dataset.level;

    console.log("actor-sheet.js _onDragItemStart", { element, li, itemId, type, controlType, index, level });

    if (controlType === 'memorization') {
      // ui.notifications.warn(`Memorization slots are not currently able to be set as macros.`);
      const item = duplicate(this.actor.getEmbeddedDocument("Item", itemId))
      event.dataTransfer.setData("text/plain", JSON.stringify({
        type: "Memorization",
        actorId: this.actor.id,
        data: {
          type: type,
          index: index,
          level: level,
          img: item.img,
          name: item.name,
        },
        root: event.currentTarget.getAttribute("root")
      }));
    } else {
      const item = duplicate(this.actor.getEmbeddedDocument("Item", itemId))
      event.dataTransfer.setData("text/plain", JSON.stringify({
        type: "Item",
        actorId: this.actor.id,
        data: item,
        root: event.currentTarget.getAttribute("root")
      }));
    }
  }


  /**
     * Event triggered when a memorization spell slot drop down is selected
     * 
     * @param {*} event 
     */
  async _onSelectedSpell(event) {
    event.preventDefault()
    console.log("actor-sheet.js _onSelectedSpell", { event });

    const element = event.currentTarget;
    const li = element.closest("li");
    const dataset = li.dataset;
    const actor = this.actor;
    const spellId = element.value;
    // console.log("actor-sheet.js", "_onSelectedSpell", { event, element, dataset, spellId });

    const type = dataset.type;
    const level = dataset.level;
    const index = dataset.index; // use this to replace existing spell
    // console.log("actor-sheet.js", "_onSelectedSpell", { type, level, index });

    // get item id (spell) as item
    let campaignItem = false;
    let item = this.actor.getEmbeddedDocument("Item", spellId);
    // spell isnt local so we check the global list
    if (!item) {
      item = await this.actor._getSpellById(game.osric.library.spells[type].all, spellId);
      campaignItem = true;
    }


    if (!item) {
      ui.notifications.error(`Unable to find spell item.`);
      return;
    }
    // console.log("actor-sheet.js _onSelectedSpell", { item });

    let memSlots = foundry.utils.deepClone(actor.data.data.spellInfo.memorization);
    if (!memSlots[type][level]) memSlots[type][level] = new Array();

    memSlots[type][level][index] = { name: item.name, level: level, img: item.img, cast: false, id: item.id, owned: !campaignItem };

    await this.actor.update({ "data.spellInfo.memorization": memSlots })
  }
  /**
   * 
   * Remove, reset events for memorization slots
   * 
   * @param {*} event 
   */
  async memorizationControl(event) {

    // console.log("actor-sheet.js", "memorizationControl", this);

    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;
    const actionToPerform = dataset.action;
    const li = element.closest("li");
    const type = li.dataset.type;
    const index = li.dataset.index;
    const level = li.dataset.level || 0;

    console.log("actor-sheet.js", "memorizationControl", { element, dataset, li, level, index, type, actionToPerform });


    if (actionToPerform) {
      let memSlots = foundry.utils.deepClone(this.actor.data.data.spellInfo.memorization);
      switch (actionToPerform) {
        // case "create":
        //   memSlots[type][level].push({ name: 'empty slot', level: level, img: null, cast: false, id: null });
        //   break;

        // case "clear":
        //   memSlots[type][level][index] = { name: 'empty slot', level: level, img: null, cast: false, id: null };
        //   break;

        case "remove":
          memSlots[type][level][index] = {
            name: null,
            img: null,
            id: null,
            cast: false,
            level: level
          };
          break;

        case "toggle":
          memSlots[type][level][index].cast = !memSlots[type][level][index].cast;
          break;
      }
      await this.actor.update({ "data.spellInfo.memorization": memSlots })
    }
  }

  /**
   * 
   * Catch a dropped spell ontop of a memorization window to allow memorization
   * 
   * //TODO remove this? We use select method not - no longer used with combo box spell selection
   * 
   * @param {*} event 
   */
  async _onDropSpell(event) {
    event.preventDefault();
    event.stopPropagation();
    const element = event.currentTarget;
    const li = element.closest("li");
    // const dataset = element.dataset;
    const dataset = li.dataset;
    const actor = this.actor;


    console.log("actor-sheet.js", "_onDropSpell", { event, element, dataset });

    const type = dataset.type;
    const level = dataset.level;
    const index = dataset.index; // use this to replace existing spell
    console.log("actor-sheet.js _onDropSpell", { type, level, index });

    let data;
    try {
      data = JSON.parse(event.originalEvent.dataTransfer.getData('text/plain'));
      console.log("actor-sheet.js _onDropSpell", { data });
      if (data.type !== "Item") return;
    }
    catch (err) {
      console.log("Drop error");
      console.log(err);
      return false;
    }
    console.log("actor-sheet.js _onDropSpell", { data });

    const item = data.data;
    console.log("actor-sheet.js _onDropSpell", { item });

    const spellType = item.data.type.toLowerCase();
    if (item && parseInt(level) === item.data.level && spellType === type) {
      let memSlots = foundry.utils.deepClone(actor.data.data.spellInfo.memorization);
      console.log("actor-sheet.js _onDropSpell1", { memSlots });
      if (!memSlots[type][level]) memSlots[type][level] = new Array();
      memSlots[type][level][index] = { name: item.name, level: level, img: item.img, cast: false, id: item._id };
      console.log("actor-sheet.js _onDropSpell2", { memSlots });
      await this.actor.update({ "data.spellInfo.memorization": memSlots })
    } else if (item) {
      if (parseInt(level) != item.data.level) ui.notifications.error(`Level ${item.data.level} is not a valid spell level for this slot.`);
      if (spellType !== type) ui.notifications.error(`${spellType} is not a valid type for this slot.`);
    } else {
      console.log("actor-sheet.js _onDropSpell ERROR", { item, level, type });
    }

  }


  /**
   * Handle creating a new Owned Item for the actor using initial data defined in the HTML dataset
   * @param {Event} event   The originating click event
   * @private
   */
  _onItemCreate(event) {
    event.preventDefault();
    console.log("actor-sheet.js _onItemCreate event", event);
    const header = event.currentTarget;
    // Get the type of item to create.
    const type = header.dataset.type;
    // Grab any data associated with this control.
    const data = duplicate(header.dataset);
    // Initialize a default name.
    const name = `New ${type.capitalize()
      }`;
    //const bNPC = (this.actor.data.type === 'npc');

    //const name = game.i18n.format(OSRIC.NewItem, {itemType: type.capitalize()})
    // Prepare the item object.
    const itemData = {
      name: name,
      type: type,
      data: data
    };
    // Remove the type from the dataset since it's in the itemData.type prop.
    delete itemData.data["type"];
    console.log("actor-sheet.js _onItemCreate itemData", itemData);
    return this.actor.createEmbeddedDocuments("Item", [itemData]);
  }


  /**
   * Confirm a click to delete item
   * @param {Event} event 
   */
  _confirmItemDelete(event) {

    console.log("actor-sheet.js", "_confirmItemDelete");

    let d = new Dialog({
      title: game.i18n.localize('OSRIC.confirm'),
      content: game.i18n.localize('OSRIC.areyousure'),
      buttons: {
        yes: {
          icon: '<i class="fas fa-check"></i>',
          label: game.i18n.localize('OSRIC.yes'),
          callback: () => this._onItemDelete(event)
        },
        cancel: {
          icon: '<i class="fas fa-times"></i>',
          label: game.i18n.localize('OSRIC.cancel'),
        }
      },
      default: "cancel",
      //render: html => console.log("Register interactivity in the rendered dialog"),
      //close: html => console.log("This always is logged no matter which option is chosen")
    });
    d.render(true);
  }

  /**
   * Handle deleting of items
   * @param {Event} event 
   */
  _onItemDelete(event) {
    const li = $(event.currentTarget).parents(".item");
    console.log("actor-sheet.js _onItemDelete", { li });
    console.log("actor-sheet.js _onItemDelete li.data(id)", li.data("id"));
    this.actor.deleteEmbeddedDocuments("Item", [li.data("id")]);
    li.slideUp(200, () => this.render(false));
  }

  _itemLocationControls(event) {
    // console.log("actor-sheet.js _itemLocationControls", { event });
    const li = $(event.currentTarget).parents(".item");
    const itemId = li.data("id");

    const item = this.actor.getEmbeddedDocument("Item", itemId)

    const carriedState = item.data.data.location.state;
    const locationState = game.osric.library.const.location;
    let newState = locationState.NOCARRIED;
    if (carriedState === locationState.NOCARRIED) {
      newState = locationState.CARRIED;
    } else if (carriedState === locationState.CARRIED) {
      newState = locationState.EQUIPPED;
    }

    item.update({ 'data.location.state': newState });
  }

  /**
   * 
   * Add/remove weapon-metals entries on npcs (silver/iron/cold-iron)
   * 
   * @param {*} event 
   */
  async _manageWeaponMetals(event) {
    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;
    const li = element.closest("li");
    const index = li.dataset.index;
    const action = dataset.action;

    const metalBundle = foundry.utils.deepClone(Object.values(this.actor.data.data.resistances.weapon.metals) || []);
    switch (action) {
      case 'create':
        metalBundle.push({
          type: 'Silver',
          protection: 'full',
        });
        await this.actor.update({ 'data.resistances.weapon.metals': metalBundle });
        break;

      case 'remove':
        metalBundle.splice(index, 1);
        await this.actor.update({ 'data.resistances.weapon.metals': metalBundle });
        break;
    }

  }

  async _actionChatRoll(event) {
    const actionGroup = event.currentTarget.closest("li.action-header").dataset.actionGroup;
    // console.log("actor-sheet.js _actionChatRoll", { event, actionGroup });
    // console.log("actor-sheet.js _actionChatRoll event.currentTarget.dataset", event.currentTarget.dataset);
    const itemId = event.currentTarget.dataset.sourceitemId;
    let item;
    if (itemId) {
      item = this.actor.getEmbeddedDocument("Item", itemId);
    }
    // console.log("actor-sheet.js _actionChatRoll itemId", itemId);
    // console.log("actor-sheet.js _actionChatRoll this", this);
    // console.log("actor-sheet.js _actionChatRoll this.actor", this.actor);

    let data = undefined;
    if (actionGroup) {
      data = {
        actionGroup: actionGroup,
        type: 'action',
        item: item,
      }
    }

    const actionSource = item ? item : this.actor;

    // console.log("actor-sheet.js _actionChatRoll item", item);
    // console.log("actor-sheet.js _actionChatRoll actionSource", actionSource);
    this.actor._chatRoll(data, actionSource);
  }

  /**
   * Handle clickable rolls.
   * @param {Event} event   The originating click event
   * @private
   */
  async _itemChatRoll(event) {
    console.log("actor-sheet.js _itemChatRoll event", event);
    const itemID = event.currentTarget.closest(".item").dataset.id;
    const itemIdPath = event.currentTarget.closest(".item");
    let slotIndex, slotType, slotLevel = undefined;
    if (event.currentTarget.closest(".memorization-slot")) {
      slotIndex = event.currentTarget.closest(".memorization-slot").dataset.index || undefined;
      slotType = event.currentTarget.closest(".memorization-slot").dataset.type || undefined;
      slotLevel = event.currentTarget.closest(".memorization-slot").dataset.level || undefined;
    }
    let data = undefined;
    // console.log("actor-sheet.js _itemChatRoll itemIdPath", itemIdPath);
    // console.log("actor-sheet.js _itemChatRoll this", this);
    // console.log("actor-sheet.js _itemChatRoll this.actor", this.actor);
    // console.log("actor-sheet.js _itemChatRoll itemID", itemID);
    // console.log("actor-sheet.js", "_itemChatRoll", "memorizationslots", { event, slotIndex, slotType, slotLevel });

    let item = this.actor.items.get(itemID);

    if (slotType) {
      // if spell not in inventory, check global
      if (!item) {
        item = await this.actor._getSpellById(game.osric.library.spells[slotType].all, itemID);
      }

      if (!item) {
        ui.notifications.error(`Spell item is no longer present in this slot.`, { permanent: true });
        return;
      } else {
        data = {
          slotIndex: slotIndex,
          slotType: slotType,
          slotLevel: slotLevel,
          item: item,
          sourceActor: this.actor,
          sourceToken: this.token,
          actions: item.data.data.actions
        }
      }
    } else {
      data = {
        item: item,
        sourceActor: this.actor,
        sourceToken: this.token,
        actions: this.actor.data.data.actions
      }
    }

    // console.log("actor-sheet.js", "_itemChatRoll", "item=================>", item);
    item._chatRoll(data);
  }

  /**
   * Toggle hidden controls on mouseover event.
   * 
   * @param {Event} event 
   */
  _onToggleHidden(event) {
    const hidden = event.currentTarget.getElementsByClassName('item-control');
    $.each(hidden, function (index, value) {
      $(value).toggleClass('hidden');
    });
  }


  /**
   * This manages the events tied to action edit/add/remove/etc
   * 
   * @param {*} event 
   */
  async _onManage_action(event) {
    console.log("actor-sheet.js _onManage_action", { event });

    event.preventDefault();
    const element = event.currentTarget;
    // const item = this.object;
    const dataset = element.dataset;
    const actionToPerform = dataset.action;
    const li = element.closest("li");
    const index = li.dataset.id;
    const itemId = li.dataset.sourceitemId;

    // couldn't figure out how to just get the damn one from nearest so just added the thing on li.
    // const sdfsdf = event.offsetParent.querySelector("li.actionCard-roll");
    // const a123 = event.currentTarget.closest("li.actionCard-roll").dataset.sourceitemId;
    // const abc123 = element.closest("div[data-sourceitem-id]");

    const actionGroup = li.dataset.actionGroup || "";

    let item = this.actor.getEmbeddedDocument("Item", itemId);

    // console.log("actor-sheet.js _onManage_action", { itemId });
    let sourceObject = item ? item : this.actor;

    return actionManager.onManage_action(sourceObject, index, actionToPerform, actionGroup);
  }

  /**
   * 
   * Process a click on a skill to make a skill check
   * 
   * @param {*} event 
   * @returns 
   */
  _rollSkillCheck(event) {
    event.preventDefault();
    const element = event.currentTarget;
    const itemId = element.closest("li")?.dataset.id || undefined;
    console.log("actor-sheet.js", "_rollSkillCheck", { event, element, itemId });
    if (itemId) {
      const actor = this.actor;
      const sourceItem = this.actor.items.get(itemId);
      return diceManager.rollSkillCheck(actor, sourceItem);
    }
  }

  /**
   * 
   * controls to manage class on an actor-sheet
   * 
   * @param {*} event 
   */
  async _classControl(event) {
    event.preventDefault();
    const element = event.currentTarget;
    const actionToPerform = event.target.parentNode.dataset.action;
    const itemId = element.closest("li")?.dataset.id || undefined;
    const actor = this.actor;

    // const itemId = element.closest("li")?.dataset.id || undefined;
    const sourceClass = this.actor.items.get(itemId);
    console.log("actor-sheet.js _classControl", { event, element, actionToPerform, itemId, actor, sourceClass });

    switch (actionToPerform) {

      case "addlevel":
        this._addLevel(sourceClass);
        break;

      case "removelevel":
        this._removeLevel(sourceClass);
        break;

    }
  }

  async _addLevel(sourceClass) {
    console.log("actor-sheet.js _addLevel", sourceClass);
    this._updateForLevelChange(sourceClass, true);
  }

  async _removeLevel(sourceClass) {
    console.log("actor-sheet.js _removeLevel", sourceClass);
    this._updateForLevelChange(sourceClass, false);
  }

  async _updateForLevelChange(sourceClass, levelup, processingDrop = false) {
    console.log("actor-sheet.js _updateForLevelChange", duplicate(sourceClass), levelup);

    // console.log("actor-sheet.js", "_updateForLevelChange actor", this.actor);

    // the actors data
    let dataBundle = foundry.utils.deepClone(this.actor.data.data);
    // the advancement records from all level ups
    let advancementBundle = Object.values(foundry.utils.deepClone(sourceClass.data.data.advancement));
    // the record we store on the class item to track what happened in this level
    let advancement = levelup ? {} : advancementBundle[advancementBundle.length - 1];

    const maxLevel = Object.values(sourceClass.data.data.ranks).length;
    const currentLevel = advancementBundle.length;

    if (levelup && (currentLevel >= maxLevel)) {
      ui.notifications.error(`Already highest level in "${sourceClass.name}".`);
    } else if (!levelup && currentLevel <= 1) {
      ui.notifications.error(`Already lowest level in "${sourceClass.name}".`);
    } else {
      // dataBundle, advancementBundle, advancement =
      //   this._reconfigureHealth(sourceClass, dataBundle, advancementBundle, advancement, levelup);
      await this._configureHealth(sourceClass, dataBundle, advancementBundle, advancement, levelup, processingDrop);
      // console.log("actor-sheet.js", "_updateForLevelChange dataBundle=--", duplicate(dataBundle));

      // set level to the new level or previous level depending on levelup
      const level = levelup ? advancement.level : (advancementBundle[advancementBundle.length - 2].level || 1);

      const levelIndex = level - 1;

      // update for classes data
      await this._updateFromClasses(levelIndex, sourceClass, dataBundle, advancement);

      // pop last entry in advancement records if removing level
      if (!levelup) {
        advancementBundle.pop();
      } else {
        advancementBundle.push(advancement);
      }

      // console.log("actor-sheet.js", "_updateForLevelChange advancementBundle", advancementBundle);
      // console.log("actor-sheet.js", "_updateForLevelChange advancement", advancement);
      await sourceClass.update({ "data.advancement": advancementBundle });
    }
  }

  /**
   * 
   * Update various features/attributes for class/level change
   * 
   * @param {*} levelIndex 
   * @param {*} sourceClass 
   * @param {*} dataBundle 
   * @param {*} advancement 
   */
  async _updateFromClasses(levelIndex, sourceClass, dataBundle, advancement) {

    // dataBundle = this._reconfigureAbilities(sourceClass, dataBundle, levelIndex);
    // dataBundle = this._reconfigureActions(sourceClass, dataBundle, levelIndex);
    // dataBundle = this._reconfigureAttributes(dataBundle, levelIndex);
    // dataBundle = this._reconfigureSaves(dataBundle, levelIndex);
    // dataBundle = this._reconfigureSpellInfo(dataBundle, levelIndex);
    // dataBundle = this._reconfigureSkills(sourceClass, dataBundle, levelIndex, advancement);
    // dataBundle = this._reconfigurePowers(sourceClass, dataBundle, levelIndex, advancement);

    this._reconfigureAbilities(sourceClass, dataBundle, levelIndex);
    this._reconfigureActions(sourceClass, dataBundle, levelIndex);
    this._reconfigureAttributes(dataBundle, levelIndex);
    this._reconfigureSaves(dataBundle, levelIndex);
    this._reconfigureSpellInfo(dataBundle, levelIndex);
    this._reconfigureSkills(sourceClass, dataBundle, levelIndex, advancement);
    this._reconfigurePowers(sourceClass, dataBundle, levelIndex, advancement);

    // console.log("actor-sheet.js", "_updateFromClasses dataBundle--->", duplicate(dataBundle));
    await this.actor.update({ "data": dataBundle });
  }

  /**
   * 
   * Configure health for level change
   * 
   * @param {*} sourceClass 
   * @param {*} dataBundle 
   * @param {*} advancementBundle 
   * @param {*} advancement 
   * @param {*} levelup 
   * @returns 
   */
  async _configureHealth(sourceClass, dataBundle, advancementBundle, advancement, levelup, processingDrop) {
    const currentRanks = Object.values(sourceClass.data.data.ranks);
    if (levelup) {
      advancement.level = advancementBundle.length + 1;
      let activeClassCount = Object.values(this.actor.data.activeClasses).length;
      const deactiveClassCount = Object.values(this.actor.data.deactiveClasses).length;

      console.log("actor-sheet.js", "_configureHealth", activeClassCount, deactiveClassCount);

      // if we're processing a class add from a new drag/dropped, we add 1 to the list.
      activeClassCount += processingDrop ? 1 : 0;

      if (advancement.level > 1 &&
        deactiveClassCount > 0 && this.getMaxDeactiveLevel() > advancement.level) {
        // this is a dual class character that has not made it past previous class
        // so they do not get HD rolled
        advancement.hp = 0;
      } else {
        // if 1st level and more than 1 active class, and no deactive classes,
        // we must recalculate hit points for multiclassing
        // if (advancement.level === 1 && activeClassCount > 1 && !deactiveClassCount) {
        //   this._reconfigureMulticlassHealth(sourceClass, dataBundle);
        // }
        const levelIndex = advancement.level - 1;

        const hpFormula = currentRanks[levelIndex].hdformula;
        const roll = await new Roll(String(hpFormula), this.actor.data.data).roll({ async: true });
        let speaker = ChatMessage.getSpeaker({ actor: this.actor });
        // we calculate hp based on number classes/etc in _prepareClassData using the advancement[] array
        // const addHP = activeClassCount > 0 ? Math.ceil(roll.total / activeClassCount) : roll.total;
        const addHP = roll.total;
        console.log("actor-sheet.js", "_configureHealth addHp=--", { addHP });

        const label = `Rolled ${addHP} hitpoints for ${sourceClass.name}`;
        roll.toMessage({ speaker: speaker, flavor: label }, {});

        // calculate hp on character in _prepareClassData 
        // dataBundle.attributes.hp.max += addHP;
        // dataBundle.attributes.hp.value = dataBundle.attributes.hp.max;

        // update item advancement records
        advancement.hp = addHP;
      }
    } else {
      if (advancementBundle.length) {
        const previousHP = advancementBundle[advancementBundle.length - 1].hp;
        dataBundle.attributes.hp.max -= previousHP;
        if (dataBundle.attributes.hp.value > dataBundle.attributes.hp.max) {
          dataBundle.attributes.hp.value = dataBundle.attributes.hp.max;
        }
      }
    }

    // console.log("actor-sheet.js", "_configureHealth dataBundle=--", duplicate(dataBundle));
    return dataBundle, advancementBundle, advancement;
  }


  // as we calculate hp now in _prepareClassData we dont need this.

  // /**
  //  * 
  //  * IF multi-class character and level 1 we have to re-roll 
  //  * previous classes if adding another one.
  //  * 
  //  * @param {*} sourceClass 
  //  * @param {*} dataBundle 
  //  * @returns 
  //  */
  // async _reconfigureMulticlassHealth(sourceClass, dataBundle) {
  //   console.log("actor-sheet.js", "_reconfigureMulticlassHealth", { sourceClass, dataBundle });
  //   const currentRanks = Object.values(sourceClass.data.data.ranks);
  //   const activeClassCount = Object.values(this.actor.data.classes).length + 1; // we're adding a class, so add 1
  //   // reset health to zero, multi-classing (more than 1 class, and level 1)
  //   dataBundle.attributes.hp.max = 0;
  //   dataBundle.attributes.hp.value = 0;

  //   // go through previous classes and reset health rolls since we're multiclass
  //   this.actor.data.classes.forEach(async (classEntry) => {
  //     if (classEntry.id !== sourceClass.id) {
  //       const otherClassSource = this.actor.items.get(classEntry.id);
  //       let thisAdvancementBundle = Object.values(duplicate(otherClassSource.data.data.advancement));
  //       // console.log("actor-sheet.js", "_reconfigureMulticlassHealth --2", duplicate(thisAdvancementBundle[0].hp));
  //       const previousHP = thisAdvancementBundle[0].hp || 1;
  //       let addHP = Math.ceil(previousHP / activeClassCount);
  //       console.log("actor-sheet.js", "_reconfigureMulticlassHealth reset health for class to", addHP, " from ", previousHP);
  //       dataBundle.attributes.hp.max += addHP;
  //       dataBundle.attributes.hp.value = dataBundle.attributes.hp.max;
  //       // set new hp
  //       thisAdvancementBundle[0].hp = addHP;
  //       console.log("actor-sheet.js", "_reconfigureMulticlassHealth", { classEntry, thisAdvancementBundle });
  //       await otherClassSource.update({ "data.advancement": thisAdvancementBundle });
  //     }
  //   });
  //   return dataBundle;
  // }

  /**
   * 
   * Reconfigure saves for class add/level changes
   * 
   * @param {*} dataBundle actor.data.data
   * @param {*} levelIndex the index of the level to configure for (level-1)
   * @returns 
   */
  _reconfigureSaves(dataBundle, levelIndex) {
    const actor = this.actor;
    let saves = {
      "paralyzation": {
        "value": 20
      },
      "poison": {
        "value": 20
      },
      "death": {
        "value": 20
      },
      "rod": {
        "value": 20
      },
      "staff": {
        "value": 20
      },
      "wand": {
        "value": 20
      },
      "petrification": {
        "value": 20
      },
      "polymorph": {
        "value": 20
      },
      "breath": {
        "value": 20
      },
      "spell": {
        "value": 20
      }
    };

    // check all active classes for save values for this level
    actor.data.classes.forEach((classEntry) => {
      console.log("", "_reconfigureSaves classEntry", classEntry);
      for (let [key, saveType] of Object.entries(saves)) {
        console.log("", "_reconfigureSaves saveType", saveType, key);
        const currentRanks = Object.values(classEntry.data.data.ranks);
        if (levelIndex <= currentRanks.length - 1) {
          const classSaveValue = currentRanks[levelIndex][key];
          console.log("", "_reconfigureSaves classSaveValue", classSaveValue);
          if (saveType.value > classSaveValue) {
            saves[key].value = classSaveValue;
          }
        }
      };
    });

    console.log("", "_reconfigureSaves saves", saves);

    // set new save values on character
    for (let [key, cSaveType] of Object.entries(dataBundle.saves)) {
      console.log("", "_reconfigureSaves cSaveType", cSaveType, key);
      dataBundle.saves[key].value = saves[key].value;
    };

    return dataBundle;
  }

  //TODO _reconfigureActions, this has been moved to the ability (or feature?) item type
  /**
   * 
   * 
   * 
   * @param {*} sourceClass 
   * @param {*} dataBundle 
   * @param {*} levelIndex 
   * @returns 
   */
  _reconfigureActions(sourceClass, dataBundle, levelIndex) {
    const actor = this.actor;
    return dataBundle;
  }

  //TODO _reconfigureAbilities
  /**
   * 
   * Manage ability score changes??
   * 
   * @param {*} sourceClass 
   * @param {*} dataBundle 
   * @param {*} levelIndex 
   * @returns 
   */
  _reconfigureAbilities(sourceClass, dataBundle, levelIndex) {
    const actor = this.actor;
    return dataBundle;
  }

  //TODO deal with skills added for this level.
  /**
   * 
   * Manage skil items added for this level
   * 
   * @param {*} sourceClass 
   * @param {*} dataBundle 
   * @param {*} levelIndex 
   * @param {*} advancement 
   */
  _reconfigureSkills(sourceClass, dataBundle, levelIndex, advancement) {
    // each skill added will be in the advancement for the level as
    // advancement.skill[] = skillId
  }

  //TODO deal with power/spells/actions added for this level
  /**
   * 
   * Manage power/spells/actions through "ability" item
   * 
   * @param {*} sourceClass 
   * @param {*} dataBundle 
   * @param {*} levelIndex 
   * @param {*} advancement 
   */
  _reconfigurePowers(sourceClass, dataBundle, levelIndex, advancement) {
    // each power added will be in the advancement for the level as
    // advancement.ability[] = abilityId
  }


  /**
   * 
   * Reconfigure attributes for class/level change
   * 
   * @param {*} dataBundle 
   * @param {*} levelIndex 
   * @returns 
   */
  _reconfigureAttributes(dataBundle, levelIndex) {
    const actor = this.actor;
    let ac = 10;
    let move = 12;
    let thaco = 20;

    actor.data.classes.forEach((classEntry) => {
      const currentRanks = Object.values(classEntry.data.data.ranks);
      if (levelIndex <= currentRanks.length - 1) {
        if (currentRanks[levelIndex].baseAC < ac) ac = currentRanks[levelIndex].baseAC;
        if (currentRanks[levelIndex].thaco < thaco) thaco = currentRanks[levelIndex].thaco;
        if (currentRanks[levelIndex].baseMove > move) move = currentRanks[levelIndex].baseMove;
      }
    });

    dataBundle.attributes.ac.value = ac;
    dataBundle.attributes.thaco.value = thaco;
    dataBundle.attributes.movement.value = move;

    return dataBundle;
  }

  /**
   * Recalculate all spell slots and cast level
   * 
   * @param {*} dataBundle actor.data.data
   * @param {*} levelIndex the index of the level to configure for (level-1)
   * @returns 
   */
  _reconfigureSpellInfo(dataBundle, levelIndex) {
    console.log("actor-sheet.js _reconfigureSpellInfo", { dataBundle, levelIndex });

    for (const spellType of ['arcane', 'divine']) {
      // set spell cast level to 0
      dataBundle.spellInfo.level[spellType].value = 0;
      // iterate over each level of spell reset to 0
      Object.values(dataBundle.spellInfo.slots[spellType].value).forEach((value, spellLevel) => {
        dataBundle.spellInfo.slots[spellType].value[spellLevel] = 0;
      });
    }

    // go through each class and add in spell slots for levelIndex
    this.actor.data.classes.forEach((classEntry) => {
      const currentRanks = Object.values(classEntry.data.data.ranks);
      if (levelIndex <= currentRanks.length - 1) {

        for (const spellType of ['arcane', 'divine']) {
          // set "effective cast level"
          if (dataBundle.spellInfo.level[spellType].value < currentRanks[levelIndex].casterlevel[spellType]) {
            dataBundle.spellInfo.level[spellType].value = currentRanks[levelIndex].casterlevel[spellType];
          }

          // iterate over each level of spell and add slots in total
          Object.values(dataBundle.spellInfo.slots[spellType].value).forEach((value, spellLevel) => {
            dataBundle.spellInfo.slots[spellType].value[spellLevel] += currentRanks[levelIndex][spellType][spellLevel];
          });
        }

        // // set "effective cast level"
        // if (dataBundle.spellInfo.level.arcane.value < currentRanks[levelIndex].arcaneLevel) {
        //   dataBundle.spellInfo.level.arcane.value = currentRanks[levelIndex].arcaneLevel;
        // }

        // if (dataBundle.spellInfo.level.divine.value < currentRanks[levelIndex].divineLevel) {
        //   dataBundle.spellInfo.level.divine.value = currentRanks[levelIndex].divineLevel;
        // }

        // // iterate over each level of spell and add slots in total
        // Object.values(dataBundle.spellInfo.slots.divine.value).forEach((value, spellLevel) => {
        //   dataBundle.spellInfo.slots.divine.value[spellLevel] += currentRanks[levelIndex].divine[spellLevel];
        // });
        // Object.values(dataBundle.spellInfo.slots.arcane.value).forEach((value, spellLevel) => {
        //   dataBundle.spellInfo.slots.arcane.value[spellLevel] += currentRanks[levelIndex].arcane[spellLevel];
        // });

      }
    });

    return dataBundle;
  }

  /**
   * 
   * @returns max level of and classes
   */
  getMaxLevel() {
    let maxLevel = 1;
    this.actor.data.classes.forEach((classEntry) => {
      const classSource = this.actor.items.get(classEntry.id);
      const advBundle = Object.values(classSource.data.data.advancement);
      if (advBundle.length > maxLevel) maxLevel = advBundle.length;
    });

    return maxLevel;
  }

  /**
   * 
   * @returns max level for active class
   */
  getMaxActiveLevel() {
    let maxLevel = 1;
    this.actor.data.classes.forEach((classEntry) => {
      const classSource = this.actor.items.get(classEntry.id);
      const advBundle = Object.values(classSource.data.data.advancement);
      if (classSource.active && advBundle.length > maxLevel) maxLevel = advBundle.length;
    });

    return maxLevel;
  }

  /**
   * 
   * @returns max level for deactive class
   */
  getMaxDeactiveLevel() {
    let maxLevel = 1;
    this.actor.data.classes.forEach((classEntry) => {
      const classSource = this.actor.items.get(classEntry.id);
      const advBundle = Object.values(classSource.data.data.advancement);
      if (!classSource.active && advBundle.length > maxLevel) maxLevel = advBundle.length;
    });

    return maxLevel;
  }

}

// export class OSRICActorSheetAlternate extends OSRICActorSheet {
//   /** @override */
//   getData() {
//     const data = super.getData();
//     data.config.alt_charsheet = false;
//     return data;
//   }
// }

