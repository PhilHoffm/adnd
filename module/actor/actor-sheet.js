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
      tabs: [{ navSelector: ".sheet-tabs", contentSelector: ".sheet-body", initial: "description" }]
    });
  }

  /* -------------------------------------------- */

  /** @override */
  getData() {
    const data = super.getData();
    data.dtypes = ["String", "Number", "Boolean"];
    data.config = CONFIG.OSRIC;

    for (let attr of Object.values(data.data.attributes)) {
      attr.isCheckbox = attr.dtype === "Boolean";
    }

    for (let [key, abil] of Object.entries(data.data.abilities)){
      abil.label = game.i18n.localize(data.config.abilitiesShort[key])
      abil.labelExtended = game.i18n.localize(data.config.abilities[key])
    }

    // Prepare items.
    if (this.actor.data.type == 'character') {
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

    //console.log("items",JSON.stringify(actorData.items));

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

    // const gear = [];
    // const classType = [];
    // const kitType = [];
    // const skillType = [];
    // const weaponType = [];
    // const powerType = {
    //   0: [],
    //   1: [],
    //   2: [],
    //   3: [],
    //   4: [],
    //   5: [],
    //   6: [],
    //   7: [],
    //   8: [],
    //   9: []
    // };

    // // Iterate through items, allocating to containers
    // // let totalWeight = 0;
    // for (let i of sheetData.items) {
    //   let item = i.data;
    //   i.img = i.img || DEFAULT_TOKEN;

      
    //   if (i.type === 'class') {
    //     classType.push(i);
    //   }
    //   else if (i.type === 'kit') {
    //     kitType.push(i);
    //   }
    //   else if (i.type === 'skill') {
    //     skillType.push(i);
    //   }
    //   // else if (i.type === 'weapon') {
    //   //   weaponType.push(i);
    //   // }
    //   // Append to spells.
    //   else if (i.type === 'power') {
    //     if (i.data.spellLevel != undefined) {
    //       powerType[i.data.spellLevel].push(i);
    //     }
    //   } else {
    //     gear.push(i);
    //   }
    // }

    // // Assign and return
    // actorData.gear = gear;
    // actorData.classType = classType;
    // actorData.kitType = kitType;
    // actorData.skillType = skillType;
    // actorData.weaponType = weaponType;
    // actorData.powerType = powerType;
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
    html.find('.item-delete').click(ev => {
      const li = $(ev.currentTarget).parents(".item");
      this.actor.deleteOwnedItem(li.data("itemId"));
      li.slideUp(200, () => this.render(false));
    });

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

}
