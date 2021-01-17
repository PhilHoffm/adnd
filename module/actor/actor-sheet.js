import { OSRIC } from '../config.js';
import * as dice from "../dice.js";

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

    // console.log("actor-sheet.js","getData","data",JSON.stringify(data));
    // console.log("actor-sheet.js","getData","this",JSON.stringify(this));

    // for (let attr of Object.values(data.data.attributes)) {
    //   attr.isCheckbox = attr.dtype === "Boolean";
    // }


    // ability labels
    for (let [key, abil] of Object.entries(data.data.abilities)) {
      abil.label = game.i18n.localize(data.config.abilitiesShort[key])
      abil.labelExtended = game.i18n.localize(data.config.abilities[key])
    }

    // ability fields like opendoors, spell failure
    this._buildAbilityFields(data);

    // save labels
    for (let [key, sav] of Object.entries(data.data.saves)) {
      sav.label = game.i18n.localize(data.config.saves[key])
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
   * 
   * @param {*} data 
   */
  _buildAbilityFields(data) {
    for (let [key, abl] of Object.entries(data.data.abilities)) {
      // console.log("key", key);
      // console.log("abl", JSON.stringify(abl));
      // console.log("abl.value", abl.value);
      // console.log("OSRIC.strengthTable[abl.value]", OSRIC.strengthTable[abl.value])
      switch (key) {
        case "str":
          abl.fields = {
            hit: {
              value: OSRIC.strengthTable[abl.value][0],
              label: OSRIC.strengthTable[0][0]
            },
            dmg: {
              value: OSRIC.strengthTable[abl.value][1],
              label: OSRIC.strengthTable[0][1]
            }
            ,
            allow: {
              value: OSRIC.strengthTable[abl.value][2],
              label: OSRIC.strengthTable[0][2]
            }
            ,
            press: {
              value: OSRIC.strengthTable[abl.value][3],
              label: OSRIC.strengthTable[0][3]
            }
            ,
            open: {
              value: OSRIC.strengthTable[abl.value][4],
              label: OSRIC.strengthTable[0][4]
            },
            bendbars: {
              value: OSRIC.strengthTable[abl.value][5],
              label: OSRIC.strengthTable[0][5]
            }
          };
          break;

        case "dex":
          abl.fields = {
            reaction: {
              value: OSRIC.dexterityTable[abl.value][0],
              label: OSRIC.dexterityTable[0][0]
            },
            missile: {
              value: OSRIC.dexterityTable[abl.value][1],
              label: OSRIC.dexterityTable[0][1]
            },
            defensive: {
              value: OSRIC.dexterityTable[abl.value][2],
              label: OSRIC.dexterityTable[0][2]
            }
          };
          break;

        case "con":
          abl.fields = {
            hp: {
              value: OSRIC.constitutionTable[abl.value][0],
              label: OSRIC.constitutionTable[0][0]
            },
            shock: {
              value: OSRIC.constitutionTable[abl.value][1],
              label: OSRIC.constitutionTable[0][1]
            },
            survival: {
              value: OSRIC.constitutionTable[abl.value][2],
              label: OSRIC.constitutionTable[0][2]
            },
            poison: {
              value: OSRIC.constitutionTable[abl.value][3],
              label: OSRIC.constitutionTable[0][3]
            },
            regen: {
              value: OSRIC.constitutionTable[abl.value][4],
              label: OSRIC.constitutionTable[0][4]
            }
          };
          break;

        case "int":
          abl.fields = {
            languages: {
              value: OSRIC.intelligenceTable[abl.value][0],
              label: OSRIC.intelligenceTable[0][0]
            },
            level: {
              value: OSRIC.intelligenceTable[abl.value][1],
              label: OSRIC.intelligenceTable[0][1]
            },
            chance: {
              value: OSRIC.intelligenceTable[abl.value][2],
              label: OSRIC.intelligenceTable[0][2]
            },
            max: {
              value: OSRIC.intelligenceTable[abl.value][3],
              label: OSRIC.intelligenceTable[0][3]
            },
            imm: {
              value: OSRIC.intelligenceTable[abl.value][4],
              label: OSRIC.intelligenceTable[0][4]
            }
          };
          break;

        case "wis":
          abl.fields = {
            magic: {
              value: OSRIC.wisdomTable[abl.value][0],
              label: OSRIC.wisdomTable[0][0]
            },
            bonus: {
              value: OSRIC.wisdomTable[abl.value][1],
              label: OSRIC.wisdomTable[0][1]
            },
            failure: {
              value: OSRIC.wisdomTable[abl.value][2],
              label: OSRIC.wisdomTable[0][2]
            },
            imm: {
              value: OSRIC.wisdomTable[abl.value][3],
              label: OSRIC.wisdomTable[0][3]
            }
          };
          break;

        case "cha":
          abl.fields = {
            max: {
              value: OSRIC.charismaTable[abl.value][0],
              label: OSRIC.charismaTable[0][0]
            },
            loyalty: {
              value: OSRIC.charismaTable[abl.value][1],
              label: OSRIC.charismaTable[0][1]
            },
            reaction: {
              value: OSRIC.charismaTable[abl.value][2],
              label: OSRIC.charismaTable[0][2]
            }
          };
          break;

        default:
          break;
      }
    }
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

    actorData.weapons = sheetData.items.filter(function (item) { return item.type === 'weapon' });
    actorData.skills = sheetData.items.filter(function (item) { return item.type === 'skill' });
    actorData.powers = sheetData.items.filter(function (item) { return item.type === 'power' });
    actorData.armors = sheetData.items.filter(function (item) { return item.type === 'armor' });
    actorData.containers = sheetData.items.filter(function (item) { return item.type === 'container' });
    actorData.kits = sheetData.items.filter(function (item) { return item.type === 'kit' });
    actorData.classes = sheetData.items.filter(function (item) { return item.type === 'class' });
    actorData.gear = sheetData.items.filter(function (item) { return item.type === 'item' });

    //TODO find a better way to do this
    // populate item.label to include count
    for (let [key, itm] of Object.entries(actorData.items)) {
      if (itm.data.quantity > 1) {
        itm.label = itm.name + " x" + itm.data.quantity;
      } else {
        itm.label = itm.name
      }
    }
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
      html.find('.chatCard-roll').click(this._itemChatRoll.bind(this));

      //html.find('.rollable .skill').click(dice.rollSave.bind(this));
      //html.find('.rollable .percentage').click(dice.rollSave.bind(this));
      //html.find('.rollable').click(this._onRoll.bind(this));

      new ContextMenu(html, ".weapon-card", this.itemContextMenu);
    }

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


  /**
   * Handle clickable rolls.
   * @param {Event} event   The originating click event
   * @private
   */
  async _itemChatRoll(event) {
    const itemID = event.currentTarget.closest(".item").dataset.id;
    const item = this.actor.getOwnedItem(itemID);
    item._chatRoll();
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
   * 
   * @param {*} event 
   */
  rollAttackFromItem(event) {

    console.log("actor-sheet.js", "rollAttackFromItem");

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
