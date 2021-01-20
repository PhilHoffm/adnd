import { OSRIC } from '../config.js';
import { onManageActiveEffect, prepareActiveEffectCategories } from "../effects.js";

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

    html.find(".damage-other-control").click(this._onDamageOtherControl.bind(this));

    // Roll handlers, click handlers, etc. would go here.
    html.find(".effect-control").click(ev => {
      if (this.item.isOwned) return ui.notifications.warn("Managing Active Effects within an Owned Item is not currently supported and will be added in a subsequent update.")
      onManageActiveEffect(ev, this.item)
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

}
