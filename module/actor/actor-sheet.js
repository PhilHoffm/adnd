import { OSRIC } from '../config.js';
import * as dice from "../dice.js";
// import * as utils from "../utils.js";
import { onManageActiveEffect, prepareActiveEffectCategories } from "../effects.js";
import * as action from "../apps/action.js";
/**
 * Extend the basic ActorSheet with some very simple modifications
 * @extends {ActorSheet}
 */
export class OSRICActorSheet extends ActorSheet {

  /** @override */
  static get defaultOptions() {
    return mergeObject(super.defaultOptions, {
      classes: ["osric", "sheet", "actor"],
      template: "systems/osric/templates/actor/actor-sheet.hbs",
      width: 600,
      height: 600,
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
    const data = super.getData();
    data.dtypes = ["String", "Number", "Boolean"];
    data.config = CONFIG.OSRIC;
    data.const = CONST;
    data.isPC = (this.actor.data.type === "character");

    console.log("actor-sheet.js", "getData()", "data", data);

    // ability labels
    for (let [key, abil] of Object.entries(data.data.abilities)) {
      abil.label = game.i18n.localize(data.config.abilitiesShort[key])
      abil.labelExtended = game.i18n.localize(data.config.abilities[key])
    }

    // save labels
    for (let [key, sav] of Object.entries(data.data.saves)) {
      sav.label = game.i18n.localize(data.config.saves[key])
    }

    // Prepare active effects
    // console.log("actor-sheet.js", "getData this.entity", this.entity);
    // console.log("actor-sheet.js", "getData data.entity", data.entity);
    data.effects = prepareActiveEffectCategories(this.entity.effects);

    console.log("actor-sheet.js", "getData", "this", this)

    return data;
  }

  // TODO implement this...
  /**
   * Used for added edit/delete context menu to items
   * 
   */
  itemContextMenu = [
    {
      name: "Edit",
      //icon: '<i class="fa-edit"></i>',
      icon: '<i class="fas fa-edit"></i>',
      callback: element => {
        const item = this.actor.getOwnedItem(element[0].dataset.id);
        item.sheet.render(true);
      }
    },
    {
      name: "Delete",
      icon: '<i class="fas fa-trash"></i>',
      //      icon: '<i class=fa-trash"></i>',
      callback: element => {
        this.actor.deleteOwnedItem(element[0].dataset.id);
      }
    }
  ]

  /** @override */
  activateListeners(html) {
    super.activateListeners(html);

    // Everything below here is only needed if the sheet is editable
    if (!this.options.editable) return;

    // owner specific listeners
    if (this.actor.owner) {
      // mouseover/out
      html.find('.reveal-hidden').on("mouseover mouseout", this._onToggleHidden.bind(this));


      // Add Inventory Item
      html.find('.item-create').click(this._onItemCreate.bind(this));

      // Update Inventory Item
      html.find('.item-edit').click(ev => {
        const li = $(ev.currentTarget).parents(".item");
        const item = this.actor.getOwnedItem(li.data("id"));
        item.sheet.render(true);
      });

      // Delete Inventory Item
      // html.find('.item-delete').click(ev => {
      //   const li = $(ev.currentTarget).parents(".item");
      //   this.actor.deleteOwnedItem(li.data("itemId"));
      //   li.slideUp(200, () => this.render(false));
      // });

      html.find('.item-delete').click(event => this._confirmItemDelete(event));

      // Rollable abilities.
      html.find('.ability-check').click(dice.rollAbility.bind(this));
      html.find('.save-check').click(dice.rollSave.bind(this));
      html.find('.attack-roll').click(this.rollAttackFromItem.bind(this));
      html.find('.healthchange-roll').click(this.rollDamageFromItem.bind(this));

      // Roll handlers, click handlers, etc. would go here.
      html.find('.spellCard-roll').click(this._itemChatRoll.bind(this));
      html.find('.chatCard-roll').click(this._itemChatRoll.bind(this));

      html.find('.actionCard-roll').click(this._actionChatRoll.bind(this));

      //html.find('.rollable .skill').click(dice.rollSave.bind(this));
      //html.find('.rollable .percentage').click(dice.rollSave.bind(this));
      //html.find('.rollable').click(this._onRoll.bind(this));

      // Active Effect management
      html.find(".effect-control").click(ev => onManageActiveEffect(ev, this.entity));

      html.find('.memorization-controls').click(this.memorizationControl.bind(this));

      html.find('.memorization-slot').on("drop", this._onDropSpell.bind(this));

      html.find('.action-controls').click(this._onManage_action.bind(this));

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

    const item = duplicate(this.actor.getEmbeddedEntity("OwnedItem", itemId))
    event.dataTransfer.setData("text/plain", JSON.stringify({
      type: "Item",
      actorId: this.actor._id,
      data: item,
      root: event.currentTarget.getAttribute("root")
    }));
  }


  /**
   * Capture when owned spell that is dropped on memorization slot
   * @param {*} event 
   */
  async _onDropSpell(event) {
    event.preventDefault();
    event.stopPropagation();
    const element = event.currentTarget;
    const dataset = element.dataset;

    // console.log("actor-sheet.js", "_onDropSpell", { event, element, dataset });

    const type = dataset.type;
    const level = dataset.level;
    const index = dataset.index;

    // console.log("actor-sheet.js", "_onDropSpell", { type, level, index });

    let data;
    try {
      data = JSON.parse(event.originalEvent.dataTransfer.getData('text/plain'));
      // console.log("actor-sheet.js", "_onDropSpell", { data });
      if (data.type !== "Item") return;
    }
    catch (err) {
      console.log("Drop error");
      console.log(err);
      return false;
    }
    // console.log("actor-sheet.js", "_onDropSpell", { data });

    const item = data.data;
    // console.log("actor-sheet.js", "_onDropSpell", { item });

    if (item && parseInt(level) === item.data.level && `${item.data.type.toLowerCase()}Slots` === type) {
      let memSlots = this.actor.getMemorizations(type);
      memSlots[index] = ({ name: item.name, level: level, img: item.img, cast: false, id: item._id });
      await this.actor.setFlag("osric", type, memSlots);
    } else {
      console.log("actor-sheet.js", "_onDropSpell", "ERROR", { item, level, type });
    }
  }

  /**
   * Handle creating a new Owned Item for the actor using initial data defined in the HTML dataset
   * @param {Event} event   The originating click event
   * @private
   */
  _onItemCreate(event) {
    event.preventDefault();
    const header = event.currentTarget;
    // Get the type of item to create.
    const type = header.dataset.type;
    // Grab any data associated with this control.
    const data = duplicate(header.dataset);
    // Initialize a default name.
    const name = `New ${type.capitalize()}`;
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

    // Finally, create the item!
    // if (bNPC) {
    //   return this.actor.createOwnedItem(itemData, {});
    // } else {
    //   return this.actor.createOwnedItem(itemData);
    // }
    return this.actor.createOwnedItem(itemData);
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
    this.actor.deleteOwnedItem(li.data("id"));
    li.slideUp(200, () => this.render(false));
  }


  async _actionChatRoll(event) {
    console.log("actor-sheet.js", "_actionChatRoll", "event", event);
    const actionGroup = event.currentTarget.closest("li.action-header").dataset.actionGroup;
    // console.log("actor-sheet.js", "_actionChatRoll", "actionGroup", actionGroup);
    // console.log("actor-sheet.js", "_actionChatRoll", "this", this);
    // console.log("actor-sheet.js", "_actionChatRoll", "this.actor", this.actor);

    let data = undefined;
    if (actionGroup) {
      data = {
        actionGroup: actionGroup,
        type: 'action'
      }
    }

    this.actor._chatRoll(data);
  }

  /**
   * Handle clickable rolls.
   * @param {Event} event   The originating click event
   * @private
   */
  async _itemChatRoll(event) {
    const itemID = event.currentTarget.closest(".item").dataset.id;
    let slotIndex, slotType, slotLevel = undefined;
    if (event.currentTarget.closest(".memorization-slot")) {
      slotIndex = event.currentTarget.closest(".memorization-slot").dataset.index || undefined;
      slotType = event.currentTarget.closest(".memorization-slot").dataset.type || undefined;
      slotLevel = event.currentTarget.closest(".memorization-slot").dataset.level || undefined;
    }
    let data = undefined;
    console.log("actor-sheet.js", "_itemChatRoll", "this", this);
    console.log("actor-sheet.js", "_itemChatRoll", "this.actor", this.actor);
    console.log("actor-sheet.js", "_itemChatRoll", "event", event);
    console.log("actor-sheet.js", "_itemChatRoll", "memorizationslots", { slotIndex, slotType, slotLevel });

    const item = this.actor.getOwnedItem(itemID);

    if (slotType) {
      data = {
        slotIndex: slotIndex,
        slotType: slotType,
        slotLevel: slotLevel,
        item: item,
        actor: this.actor,
        token: this.actor.token,
        actions: item.data.data.actions
      }
    } else {
      data = {
        item: item,
        actor: this.actor,
        token: this.actor.token,
        actions: this.actor.data.data.actions
      }
    }

    console.log("actor-sheet.js", "_itemChatRoll", "item=================>", item);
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
   * Manage memorization slots
   * 
   * @param {*} event 
   */
  async memorizationControl(event) {

    // console.log("actor-sheet.js", "memorizationControl");

    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;
    const actionToPerform = dataset.action;
    const li = element.closest("li");
    const type = li.dataset.type;
    const index = li.dataset.index;
    const level = li.dataset.level || 0;

    // console.log("actor-sheet.js", "memorizationControl", "element", element);
    // console.log("actor-sheet.js", "memorizationControl", "dataset", dataset);
    // console.log("actor-sheet.js", "memorizationControl", "li.dataset", li.dataset);
    // console.log("actor-sheet.js", "memorizationControl", "level", level);
    // console.log("actor-sheet.js", "memorizationControl", "index", index);

    if (actionToPerform) {
      // let memorizationSlots = this.actor.getFlag("osric", type) || [];
      let memorizationSlots = this.actor.getMemorizations(type);
      switch (actionToPerform) {
        case "create":
          memorizationSlots.push({ name: 'empty slot', level: level, img: null, cast: false, id: null });
          break;

        case "clear":
          memorizationSlots[index] = { name: 'empty slot', level: level, img: null, cast: false, id: null };
          break;

        case "remove":
          memorizationSlots.splice(index, 1);
          break;

        case "toggle":
          memorizationSlots[index].cast = !memorizationSlots[index].cast;
          break;
      }
      // await this.actor.setFlag("osric", type, memorizationSlots);
      await this.actor.setMemorizations(type, memorizationSlots);
    }

  }

  /**
   * This manages the events tied to action edit/add/remove/etc
   * 
   * @param {*} event 
   */
  async _onManage_action(event) {
    console.log("actor-sheet.js", "_onManage_action");

    event.preventDefault();
    const element = event.currentTarget;
    // const item = this.object;
    const dataset = element.dataset;
    const actionToPerform = dataset.action;
    const li = element.closest("li");
    const index = li.dataset.id;
    const actionGroup = li.dataset.actionGroup || "";

    return action.onManage_action(this.actor, index, actionToPerform, actionGroup);
  }

  /**
   * 
   * @param {*} event 
   */
  rollAttackFromItem(event) {

    console.log("actor-sheet.js", "rollAttackFromItem");

    console.log("actor-sheet.js", "rollAttackFromItem", { event });
    console.log("actor-sheet.js", "rollAttackFromItem", this);

    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;
    let sourceActor = this.actor;
    let sourceItem = this.actor.getOwnedItem(dataset.id);

    return dice.rollAttack(dataset, sourceActor, sourceItem);
  }

  /**
   * 
   * @param {*} event 
   */
  rollDamageFromItem(event) {

    console.log("actor-sheet.js", "rollDamageFromItem");

    console.log("actor-sheet.js", "thisrollDamageFromItem", "this", this);

    event.preventDefault();
    let sourceActor = this.actor;
    const element = event.currentTarget;
    const dataset = element.dataset;
    let sourceItem = sourceActor.getOwnedItem(dataset.id);

    return dice.rollDamage(dataset, sourceActor, sourceItem);
  }


}
