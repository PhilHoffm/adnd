import { OSRIC } from '../config.js';
import { onManageActiveEffect, prepareActiveEffectCategories } from "../effects.js";
// import * as utils from "../utils.js";
import { ActionSheet } from "../apps/action-sheet.js";

/**
 * Extend the basic ItemSheet with some very simple modifications
 * @extends {ItemSheet}
 */
export class OSRICItemSheet extends ItemSheet {

  /** @override */
  static get defaultOptions() {
    return mergeObject(super.defaultOptions, {
      classes: ["osric", "sheet", "item"],
      width: 520,
      height: 480,
      tabs: [{ navSelector: ".sheet-tabs", contentSelector: ".sheet-body", initial: "description" }]
    });
  }

  /** @override */
  get template() {
    const path = "systems/osric/templates/item";
    // Return a single sheet for all item types.
    //return `${path}/item-sheet.html`;
    // Alternatively, you could use the following return statement to do a
    // unique item sheet by type, like `weapon-sheet.html`.

    return `${path}/${this.item.data.type}-sheet.hbs`;
  }

  /* -------------------------------------------- */

  /** @override */
  getData() {
    const data = super.getData();

    data.config = CONFIG.OSRIC;

    // Prepare Active Effects
    data.effects = prepareActiveEffectCategories(this.entity.effects);

    return data;
  }

  /* -------------------------------------------- */

  /** @override */
  setPosition(options = {}) {
    const position = super.setPosition(options);
    const sheetBody = this.element.find(".sheet-body");
    const bodyHeight = position.height - 192;
    sheetBody.css("height", bodyHeight);
    return position;
  }

  /* -------------------------------------------- */

  /** @override */
  activateListeners(html) {
    super.activateListeners(html);

    // Everything below here is only needed if the sheet is editable
    if (!this.options.editable) return;

    //TODO replace individual commands with the _onManage_action()
    // action-sheet (contained on items/actors)
    // html.find(".action-create").click(event => utils.createActionIn(event, this.item));
    // html.find('.action-delete').click(event => utils.deleteActionIn(event, this.item));
    // // html.find('.action-edit').click(event => this.dialogActionSheet.bind(this));
    // html.find('.action-edit').click(utils._onActionEdit.bind(this));

    html.find('.action-controls').click(this._onManage_action.bind(this));

    // class-sheet
    html.find(".rank-controls").click(this.onManage_ClassRanks.bind(this));

    // skill-sheet
    html.find(".skill-groups-controls").click(this.onManage_SkillGroups.bind(this));
    // spell-sheet
    html.find(".item-properties-controls").click(this.onManage_ItemProperties.bind(this));

    // "other" damage for weapons/items
    html.find(".damage-other-control").click(this._onDamageOtherControl.bind(this));

    html.find('.reveal-hidden').on("mouseover mouseout", this._onToggleHidden.bind(this));

    // Roll handlers, click handlers, etc. would go here.
    html.find(".effect-control").click(ev => {
      if (this.item.isOwned) return ui.notifications.warn("Managing Active Effects within an Owned Item is not currently supported and will be added in a subsequent update.")
      onManageActiveEffect(ev, this.item)
    });

    this.form.ondrop = event => this._onDrop(event);
  }


  // // drop item on item to manage containers/spells/memorization/powers/actions in items?
  // async addAction(data) {
  //   let actions = this.getFlag("osric", "actions") || [];
  //   actions.push(data);
  //   await this.setFlag("osric", "actions", actions);

  //   // DEBUG OUTPUT
  //   // for (let action of this.data.flags.osric.actions) {
  //   //   console.log(`${action.name}: ${action.data.damage} damage with ${action.data.reach} reach`);
  //   // }
  // }


  //TODO drop item on item to manage containers/spells/memorization/powers/actions in items?
  /**
   * Capture ondrop event
   * 
   * @param {*} event 
   */
  async _onDrop(event) {
    event.preventDefault();
    event.stopPropagation();

    console.log("item-sheet.js", "_onDrop", "event", event);
    let data;
    try {
      data = JSON.parse(event.dataTransfer.getData('text/plain'));
      // if (data.type !== "Item" && data.type !== "Actor") return;
    }
    catch (err) {
      console.log("Drop error");
      console.log(event.dataTransfer.getData('text/plain'));
      console.log(err);
      return false;
    }

    let item = game.items.get(data.id);
    // await this.object.addAction(item.data);
    console.log("item-sheet.js", "_onDrop", "event.dataTransfer.getData('text/plain')", event.dataTransfer.getData('text/plain'))
    console.log("Drop completed");
    console.log(item.data)
    return false;
  }

  // /**
  //  * Open the ActionSheet window to edit a record 
  //  * 
  //  * @param {*} event 
  //  */
  // _onActionEdit(event) {
  //   event.preventDefault();
  //   const actionId = event.currentTarget.dataset.id;
  //   new ActionSheet(this.item, { actionId: actionId }).render(true);
  // }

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
   * Add/remove additional damage formula/types
   * 
   * @param {*} event 
   */
  _onDamageOtherControl(event) {
    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;

    // console.log("_onDamageOtherControl", "event", event);
    // console.log("_onDamageOtherControl", "element", element);
    // console.log("_onDamageOtherControl", "dataset", dataset);


    if (element.classList.contains("add-damage")) {
      let otherdmg = duplicate(this.item.data.data.damage.otherdmg);
      otherdmg = Object.values(otherdmg);

      // console.log("_onDamageOtherControl", "add-damage otherdmg", otherdmg);

      let newDMG = {};
      newDMG.type = "slashing";
      newDMG.formula = "1d4";
      otherdmg.push(newDMG);

      this.item.update({
        "data.damage.otherdmg": otherdmg
      });

    }

    if (element.classList.contains("delete-damage")) {
      let index = Number(dataset.index);
      console.log("_onDamageOtherControl", "index", index);

      let otherdmg = duplicate(this.item.data.data.damage.otherdmg);
      otherdmg = Object.values(otherdmg);

      // console.log("_onDamageOtherControl", "delete-damage otherdmg", otherdmg);
      // console.log("_onDamageOtherControl", "delete-damage typeof otherdmg", typeof otherdmg);

      otherdmg.splice(index, 1);
      this.item.update({
        "data.damage.otherdmg": otherdmg,
      });

    }
  }

  /**
   * Manage properties on Item
   * 
   * @param {*} event 
   */
  async onManage_ItemProperties(event) {
    const element = event.currentTarget;
    const item = this.object;
    const dataset = element.dataset;
    const actionToPerform = dataset.action;
    const index = dataset.index;

    console.log("action-sheet.js", "onManage_ItemProperties", "item", item);

    switch (actionToPerform) {
      case "add":
        if (item.data.data.property) {
          let property = getProperty(item, "data.data.property");
          let attributesBundle = getProperty(item, "data.data.attributes");
          if (!attributesBundle.properties.includes(property)) {
            attributesBundle.properties.push(property);
            property = ""
            await item.update({ "data.property": property });
            await item.update({ "data.attributes": attributesBundle });
          } else {
            property = ""
            await item.update({ "data.property": property });
          }
        }
        break

      case "remove":
        let deleteBundle = getProperty(item, "data.data.attributes.properties");
        deleteBundle.splice(index, 1);
        await item.update({ "data.attributes.properties": deleteBundle });
        break

      default:
        console.log("action-sheet.js", "onManage_ItemProperties", "UNKNOWN actionToPerform", actionToPerform);
        break

    }
  }

  /**
   * Manage skill groups array
   * 
   * @param {*} event 
   */
  async onManage_SkillGroups(event) {
    event.preventDefault();
    const element = event.currentTarget;
    const item = this.object;
    const dataset = element.dataset;
    const actionToPerform = dataset.action;
    const index = dataset.index;

    console.log("action-sheet.js", "onManage_SkillGroups", "item", item);

    switch (actionToPerform) {
      case "add":
        if (item.data.data.features.group) {
          let featureBundle = getProperty(item, "data.data.features");
          featureBundle.groups.push(featureBundle.group);
          featureBundle.group = "";
          await item.update({ "data.features": featureBundle });
        }
        break

      case "remove":
        let deleteBundle = getProperty(item, "data.data.features");
        deleteBundle.groups.splice(index, 1);
        await item.update({ "data.features": deleteBundle });
        this.render();
        break

      default:
        break

    }
  }


  /**
   * manage create/remove of class ranks
   * 
   * @param {*} event 
   */
  async onManage_ClassRanks(event) {
    event.preventDefault();
    const element = event.currentTarget;
    const item = this.object;
    const dataset = element.dataset;
    const li = element.closest("li");
    const actionToPerform = dataset.action;
    const index = li.dataset.index;

    // console.log("action-sheet.js", "onManage_ClassRanks", "item", item);
    // console.log("action-sheet.js", "onManage_ClassRanks", "event", event);
    // console.log("action-sheet.js", "onManage_ClassRanks", "element", element);
    // console.log("action-sheet.js", "onManage_ClassRanks", "dataset", dataset);
    // console.log("action-sheet.js", "onManage_ClassRanks", "li", li);
    // console.log("action-sheet.js", "onManage_ClassRanks", "actionToPerform", actionToPerform);
    // console.log("action-sheet.js", "onManage_ClassRanks", "index", index);

    switch (actionToPerform) {
      case "create":
        let rankBundle = duplicate(getProperty(item, "data.data.ranks") || []);
        rankBundle = Object.values(rankBundle);

        let newRank = undefined;
        if (rankBundle.length) {
          // use previous level rank as a copy for next rank
          const previousRank = rankBundle.length - 1;
          newRank = duplicate(rankBundle[previousRank]);
          newRank.level = rankBundle[previousRank].level + 1;
          newRank.xp = 0;
          newRank.arcaneLevel = rankBundle[previousRank].arcaneLevel > 0 ? rankBundle[previousRank].arcaneLevel + 1 : 0;
          newRank.divineLevel = rankBundle[previousRank].divineLevel > 0 ? rankBundle[previousRank].divineLevel + 1 : 0;
          newRank.title = "";
        } else {
          newRank = duplicate(game.system.template.Item['rank']);
          if (newRank.templates instanceof Array) {
            newRank.templates.forEach((t) => {
              newRank = mergeObject(newRank, game.system.template.Item.templates[t]);
            });
          }

          if (!newRank._id) {
            newRank._id = randomID(16);
          }
          if (!newRank.id) {
            newRank.id = newRank._id;
          }
          delete newRank.templates;
        }

        rankBundle.push(newRank);
        // console.log("action-sheet.js", "onManage_ActionEffects", "rankBundle", rankBundle);
        await item.update({ "data.ranks": rankBundle });
        break

      case "remove":
        let deleteBundle = duplicate(getProperty(item, "data.data.ranks") || []);
        deleteBundle = Object.values(deleteBundle);
        deleteBundle.splice(index, 1);
        await item.update({ "data.ranks": deleteBundle });
        break

      default:
        break

    }
  }


  // async dialogActionSheet(event) {
  //   event.preventDefault();
  //   const actionId = event.currentTarget.dataset.id;
  //   // console.log("item-sheet.js", "dialogActionSheet", "actionId", actionId);

  //   let dataUpdate = duplicate(this.item.data.data.actions);
  //   console.log("item-sheet.js", "dialogActionSheet", "dataUpdate", dataUpdate);

  //   // const action = getActionIn(this.item, actionId);
  //   // console.log("item-sheet.js", "dialogActionSheet", "action", action);

  //   // let configuration = await ActionSheet.create(this.item, action, actionId);
  //   let configuration = await ActionSheet.create(this.item, dataUpdate[actionId], actionId);
  //   console.log("item-sheet.js", "dialogActionSheet", "configuration", configuration);
  //   if (configuration) {
  //     // let updateList = []
  //     for (const [key, value] of Object.entries(configuration)) {
  //       setProperty(dataUpdate[actionId], key, value);
  //       // this.item.update({ [`data.actions[${actionId}].${key}`]: value });
  //     }
  //     // now set all the changes just made on the item.
  //     this.item.update({ "data.actions": dataUpdate });
  //   }
  // }


  // /**
  //  * Handle creating a new Owned Item for the actor using initial data defined in the HTML dataset
  //  * @param {Event} event   The originating click event
  //  * @private
  //  */
  // _onItemCreate(event) {
  //   event.preventDefault();
  //   console.log("item------<this<<<<", this.item)
  //   const header = event.currentTarget;
  //   // Get the type of item to create.
  //   const type = header.dataset.type;
  //   // Grab any data associated with this control.
  //   const data = duplicate(header.dataset);
  //   // Initialize a default name.
  //   const name = `New ${type.capitalize()}`;
  //   //const bNPC = (this.actor.data.type === 'npc');

  //   //const name = game.i18n.format(OSRIC.NewItem, {itemType: type.capitalize()})
  //   // Prepare the item object.
  //   const itemData = {
  //     name: name,
  //     type: type,
  //     data: data
  //   };
  //   // Remove the type from the dataset since it's in the itemData.type prop.
  //   delete itemData.data["type"];

  //   // Finally, create the item!
  //   // if (bNPC) {
  //   //   return this.actor.createOwnedItem(itemData, {});
  //   // } else {
  //   //   return this.actor.createOwnedItem(itemData);
  //   // }
  //   return this.item.createOwned(itemData);
  // }


  // /**
  //  * Confirm a click to delete item
  //  * @param {Event} event 
  //  */
  // _confirmItemDelete(event) {

  //   console.log("actor-sheet.js", "_confirmItemDelete");

  //   let d = new Dialog({
  //     title: game.i18n.localize('OSRIC.confirm'),
  //     content: game.i18n.localize('OSRIC.areyousure'),
  //     buttons: {
  //       yes: {
  //         icon: '<i class="fas fa-check"></i>',
  //         label: game.i18n.localize('OSRIC.yes'),
  //         callback: () => this._onItemDelete(event)
  //       },
  //       cancel: {
  //         icon: '<i class="fas fa-times"></i>',
  //         label: game.i18n.localize('OSRIC.cancel'),
  //       }
  //     },
  //     default: "cancel",
  //     //render: html => console.log("Register interactivity in the rendered dialog"),
  //     //close: html => console.log("This always is logged no matter which option is chosen")
  //   });
  //   d.render(true);
  // }

  // /**
  //  * Handle deleting of items
  //  * @param {Event} event 
  //  */
  // _onItemDelete(event) {
  //   const li = $(event.currentTarget).parents(".item");
  //   this.actor.deleteOwnedItem(li.data("id"));
  //   li.slideUp(200, () => this.render(false));
  // }

  _getActions() {
    let actionBundle = duplicate(getProperty(this.item, "data.data.actions") || []);
    return Object.values(actionBundle);
  }

  async _setActions(actionBundle) {
    await this.item.update({ "data.actions": actionBundle });
  }

  async _onManage_action(event) {
    console.log("item-sheet.js", "_onManage_action");

    event.preventDefault();
    const element = event.currentTarget;
    const item = this.object;
    const dataset = element.dataset;
    const actionToPerform = dataset.action;
    const li = element.closest("li");
    const index = li.dataset.id;

    let actionBundle = await this._getActions();

    // console.log("item-sheet.js", "_onManage_action", { item, dataset, actionToPerform, index, actionBundle });

    switch (actionToPerform) {
      case "create":
        let action = duplicate(game.system.template.Item['action']);
        if (action.templates instanceof Array) {
          action.templates.forEach((t) => {
            action = mergeObject(action, game.system.template.Item.templates[t]);
          });
        }

        // add save and ability check templates into action as well, will be action[x].save/action[x].abilityCheck
        action = mergeObject(action, game.system.template.Item['saveCheck']);
        action = mergeObject(action, game.system.template.Item['abilityCheck']);
        if (!action._id) {
          action._id = randomID(16);
        }
        if (!action.id) {
          action.id = action._id;
        }
        delete action.templates;

        actionBundle.push(action);
        break;

      case "moveup":
        if (index > 0) {
          actionBundle.splice(index - 1, 0, actionBundle.splice(index, 1)[0]);
        }
        break;

      case "movedown":
        if (index < actionBundle.length - 1) {
          actionBundle.splice(index + 1, 0, actionBundle.splice(index, 1)[0]);
        }
        break;

      case "edit":
        new ActionSheet(this.item, { actionId: index }).render(true);
        break;

      case "delete":
        actionBundle.splice(index, 1);
        break;
    }

    if (actionToPerform !== 'edit') {
      await this._setActions(actionBundle);
    }
  }
}
