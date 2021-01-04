import { OSRIC } from '../config.js';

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

    data.isPC = (this.actor.data.type === "character");

    //console.log("actor-sheet.js","getData","data",JSON.stringify(data));

    // for (let attr of Object.values(data.data.attributes)) {
    //   attr.isCheckbox = attr.dtype === "Boolean";
    // }

    for (let [key, abil] of Object.entries(data.data.abilities)){
      abil.label = game.i18n.localize(data.config.abilitiesShort[key])
      abil.labelExtended = game.i18n.localize(data.config.abilities[key])
    }

    // Prepare items.
    if (data.isPC) {
      this._prepareCharacterItems(data);
    } else {
      // TODO NPC specific prepare...
      this._prepareCharacterItems(data);
    }


    return data;
  }

/**
 * Organize and classify Items for Character sheets.
 *
 * @param {Object} actorData The actor to prepare.
 *
 * @return {undefined}
 */
  _prepareCharacterItems(sheetData) {
    const actorData = sheetData.actor;

    //console.log("actor-------------->",JSON.stringify(actorData));

    actorData.weapons = sheetData.items.filter(function (item) { return item.type === 'weapon'});
    actorData.skills = sheetData.items.filter(function (item) { return item.type === 'skill'});
    actorData.powers = sheetData.items.filter(function (item) { return item.type === 'power'});
    actorData.armors = sheetData.items.filter(function (item) { return item.type === 'armor'});
    actorData.containers = sheetData.items.filter(function (item) { return item.type === 'container'});
    actorData.kits = sheetData.items.filter(function (item) { return item.type === 'kit'});
    actorData.classes = sheetData.items.filter(function (item) { return item.type === 'class'});
    actorData.gear = sheetData.items.filter(function (item) { return item.type === 'item'});

    //TODO find a better way to do this
    // populate item.label to include count
    for (let [key, itm] of Object.entries(actorData.items)){
      if (itm.data.quantity > 1) {
        itm.label = itm.name + " x" + itm.data.quantity;
      } else {
        itm.label = itm.name
      }
    }
  }

  /** @override */
  activateListeners(html) {
    super.activateListeners(html);

    // Everything below here is only needed if the sheet is editable
    if (!this.options.editable) return;

    // Add Inventory Item
    html.find('.item-create').click(this._onItemCreate.bind(this));

    // Update Inventory Item
    html.find('.item-edit').click(ev => {
      const li = $(ev.currentTarget).parents(".item");
      const item = this.actor.getOwnedItem(li.data("itemId"));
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
    html.find('.rollable').click(this._onRoll.bind(this));

    // Drag events for macros.
    if (this.actor.owner) {
      let handler = ev => this._onDragStart(ev);
      // Find all items on the character sheet.
      html.find('li.item').each((i, li) => {
        // Ignore for the header row.
        if (li.classList.contains("item-header")) return;
        // Add draggable attribute and dragstart listener.
        li.setAttribute("draggable", true);
        li.addEventListener("dragstart", handler, false);
      });
    }    
  }

  /* -------------------------------------------- */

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
    return this.actor.createOwnedItem(itemData);
  }

  /**
   * Handle clickable rolls.
   * @param {Event} event   The originating click event
   * @private
   */
  _onRoll(event) {
    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;

//    console.log("element",JSON.stringify(element));
//    console.log("dataset",JSON.stringify(dataset));

    if (dataset.roll) {
      let roll = new Roll(dataset.roll, this.actor.data.data);
      let label = dataset.label ? `Rolling ${dataset.label}` : '';
      if (dataset.target) {
        label = label + " target " + dataset.target;
      }
      roll.roll().toMessage({
        speaker: ChatMessage.getSpeaker({ actor: this.actor }),
        flavor: label
      });
    }
  }

  /**
   * Confirm a click to delete item
   * @param {Event} event 
   */
  _confirmItemDelete(event) {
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
    this.actor.deleteOwnedItem(li.data("itemId"));
    li.slideUp(200, () => this.render(false));
  }

}

