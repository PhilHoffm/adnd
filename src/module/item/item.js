import { OSRIC } from '../config.js';
import * as actionManager from "../apps/action.js";
import * as diceManager from "../dice/dice.js";
import * as effectManager from "../effect/effects.js";
import * as utilitiesManager from "../utilities.js";
import * as action from "../apps/action.js";
import * as debug from "../debug.js"
import { OSRICDicer } from "../dice/dicer.js";

/**
 * Extend the basic Item with some very simple modifications.
 * @extends {Item}
 */
export class OSRICItem extends Item {

  chatTemplate = {
    // "armor": "systems/osric/templates/parts/chat/chatCard-armor.hbs",
    "skill": "systems/osric/templates/parts/chat/chatCard-skill.hbs",
    "weapon": "systems/osric/templates/parts/chat/chatCard-weapon.hbs",
    "spell": "systems/osric/templates/parts/chat/chatCard-spell.hbs",
    "action": "systems/osric/templates/parts/chat/chatCard-action.hbs",
    "potion": "systems/osric/templates/parts/chat/chatCard-action.hbs",
    // "power": "systems/osric/templates/parts/chat/chatCard-power.hbs"
  }


  /**
     * Augment the basic Item data model with additional dynamic data.
     */
  prepareData() {
    super.prepareData();
    // console.log("item.js prepareData ITEM ====> this", this);
    const data = this.data;
  }

  /** @override */
  prepareDerivedData() {
    new Promise((resolve, reject) => {
      super.prepareDerivedData();
      resolve();
    }).then(async () => {

      // for v10
      // this.nameRaw = this.name;
      // if (!this.isIdentified) {
      //   this.name = `${game.i18n.localize("OSRIC.unknown")} ${this.type}`;
      // }
      this.name = this.getName();
      
      // console.log("item.js prepareDerivedData this", duplicate(this));
      const itemData = this.data;

      // console.log("item.js prepareDerivedData itemData", itemData);
      action.prepareDerivedData(this);

      if (this.isOwned && itemData.data.quantity > 0 &&
        !game.osric.config.nonInventoryTypes.includes(this.type) &&
        (itemData.data.location.state === 'equipped' || itemData.data.location.state === 'carried')) {

        itemData.carriedweight = parseFloat((itemData.data.quantity * itemData.data.weight).toFixed(2));
      }
      if (this.isOwned) {
        this.ammo = await this.getAmmo();
      }
      // // console.log("item.js prepareDerivedData this.actor", this, this.actor);
      // if (this.actor?.data) action.populateFormulaEvals(this.actor, this.data.data.actions);

      this._prepareContains(this.data);
    })
  }

  /**
   * prepare contans list for contained items
   */
  async _prepareContains(data) {
    let contains = [];
    if (data.data.itemList.length) {
      for (const carried of data.data.itemList) {
        try {
          // const subItem = this.actor ? this.actor.items.get(carried.id) : game.items.get(carried.id);
          const subItem = this.actor ? this.actor.items.get(carried.id) : await utilitiesManager.getItem(carried.id);
          // debug.log("item.js _prepareContainers", carried.id, { subItem })
          if (subItem) {
            contains.push(subItem);
            subItem.containedIn = this;
          }
        } catch (err) {
          // error, this happens due to sequencing. game.items and 
          // this.actor.items don't exist during certain phases but eventually do.
        }

      }
    }

    this.contains = contains;
  }

  //getting to return item alias
  get alias() {
    return this.data.data.alias;
  }

  /**getter to determine if item is identified  */
  get isIdentified() {
    if (game.user.isGM) {
      return true;
    } else {
      const identified = this.data?.data?.attributes ? this.data.data.attributes.identified : true;
      return identified;
    }
  }
  get isIdentifiedRaw() {
    const identified = this.data?.data?.attributes ? this.data.data.attributes.identified : true;
    return identified;
  }
  get notIdentified() {
    return !this.isIdentified;
  }
  get isMagic() {
    return this.data?.data?.attributes ? this.data.data.attributes.magic : false;
  }
  get notMagic() {
    return this.data?.data?.attributes ? !this.data.data.attributes.magic : true;
  }
  // /** @override */
  // get name() {
  //   if (!game.osric.config.settings.identificationItem)
  //     return super.name();

  //   if (game.user.isGM)
  //     return `${super.name}`;
  //   if (['item', 'armor', 'container', 'potion', 'spell', 'weapon'].includes(this.type) && !this.isIdentified) {
  //     return this.alias ? this.alias : `${game.i18n.localize("OSRIC.unknown")} ${this.type}`;
  //   }
  //   return super.name;
  // }

  /**
   * 
   * Wrapper for old getting for item.name
   * 
   * @returns 
   */
  getName() {
    if (!game.osric.config.settings.identificationItem)
      return super.name;

    if (game.user.isGM)
      return `${super.name}`;
    if (['item', 'armor', 'container', 'potion', 'spell', 'weapon'].includes(this.type) && !this.isIdentified) {
      return this.alias ? this.alias : `${game.i18n.localize("OSRIC.unknown")} ${this.type}`;
    }
    return super.name;
  }

  get nameRaw() {
    return super.name;
  }

  /**
   * inContainer getter
   */
  get inContainer() {
    if (this.containedIn)
      return true;

    return false;
  }

  //getter to return if this is ammo
  get isAmmo() {
    if (['ammunition'].includes(this.data.data?.attributes?.type.toLowerCase()) ||
      ['ammunition'].includes(this.data.data?.attributes?.subtype.toLowerCase())) {
      return true;
    }
    return false;
  }
  get notAmmo() {
    return !this.isAmmo;
  }

  //getter for css used for items
  get css() {
    return [
      !this.isIdentifiedRaw && game.user.isGM ? "gm-unidentified" : '',
      this.isMagic && this.isIdentified ? "magic" : '',
    ].filterJoin(" ");
  }
  /**
   * is this item equpped?
   */
  get isEquipped() {
    return (this.isOwned && this.data.data.location?.state === 'equipped');
  }
  async _preCreate(data, options, user) {
    // do stuff to data, options, etc
    // console.log("item.js _preCreate", { data, options, user })
    await super._preCreate(data, options, user);
  }

  // _onCreate(data, options, userId) {
  //   console.log("item.js _onCreate", { data, options, userId });
  //   const item = super._onCreate(data, options, userId);
  //   console.log("item.js _onCreate", { item });
  // }

  /**
   * Send data from chat click roll to a chatCard template
   * 
   * @param {*} data 
   */
  async _chatRoll(data = {}) {
    console.log("item.js _chatRoll");
    let chatData = {
      user: game.user.id,
      speaker: ChatMessage.getSpeaker()
    };

    // debug.log("item.js _chatRoll", { data });

    await actionManager.populateFormulaEvals(data.sourceActor, data.actions);

    const rAG = this.data.data.actionList[this.data.data.actions[0]?.name];
    let cardData = {
      config: OSRIC,
      ...this.data,
      item: data.item,
      sourceActor: data.sourceActor,
      sourceToken: data.sourceToken,
      owner: data.sourceActor.id,
      actions: data.actions,
      actionGroupData: rAG,
      ...data
    };

    const templateType = data.type ? data.type : this.type;
    chatData.content = await renderTemplate(this.chatTemplate[templateType], cardData);

    return ChatMessage.create(chatData);
  }

  /**
  * 
  * This runs a item in macro bar, looking for actions, skill item or memslots
  * 
  * @param {*} actor 
  */
  async runMacro(actor, type, macroData) {
    debug.log("item.js runMacro", { actor, type, macroData }, this);

    const data = {
      item: this,
      sourceActor: actor,
      actions: this.data.data.actions
    }

    switch (type) {
      case 'skill':
        const dd = OSRICDicer.create(
          {
            sourceActor: actor,
            sourceItem: this,
          },
          {
          });
        diceManager.rollSkillCheck(dd);
        break;

      case 'weapon':
        actor._makeAttackWithItem(null, this);
        break;

      case 'memorization':
        data.slotIndex = macroData.index;
        data.slotLevel = macroData.level;
        data.slotType = macroData.type;
        this._chatRoll(data);
        break;

      default:
        ui.notifications.error(`Unknown macro type ${type}`)
        break;
    }

  }

  /**
   * 
   * Some after create things to adjust for specific items.
   * 
   */
  postCreateItem() {
    let updates = {};
    debug.log("item.js postCreateItem")
    if (this.isOwned) {
      // set quantity to 1 if it's set to 0
      // console.log("item.js postCreateItem", this);
      if (!this.data.data.quantity) {
        updates['data.quantity'] = 1;
      }
      // look for inventory items, set default equip state
      if (!game.osric.config.nonInventoryTypes.includes(this.data.type)) {
        switch (this.data.type) {
          case 'armor':
          case 'weapon':
            updates['data.location.state'] = game.osric.library.const.location.EQUIPPED;
            break;
          default:
            updates['data.location.state'] = game.osric.library.const.location.CARRIED;
            break;
        }
      }

      if (['background', 'race'].includes(this.data.type)) {
        this.actor.sheet._reconfigureAcademics(this, this.actor.getMaxLevel());
      }
      console.log(`${this.actor.name} added ${this.name} to inventory.`);
    }

    // set a defailt icon when first made
    if (!this.img || this.img === 'icons/svg/item-bag.svg') updates['img'] = CONFIG.OSRIC.icons.general.items[this.data.type];
    // console.log("item.js postCreateItem ", { updates });
    this.update(updates);
  }

  /**
   * 
   * Return ammo
   * 
   * @param {Boolean} (optional) If set, only return ammo if it's a valid weapon type
   * 
   * @returns Item
   */
  async getAmmo(ammoIsWeapon = false) {
    let ammo = null;
    if (this.isOwned && this.actor && this.type === 'weapon') {
      const ammoId = this.data.data?.resource?.itemId;
      if (ammoId) {
        ammo = await this.actor.getEmbeddedDocument("Item", ammoId);
        // only return ammo if it's a weapon if ammoIsWeapon
        if (ammo && ammo.type !== 'weapon' && ammoIsWeapon) ammo = null;
      }
    }
    return ammo;
  }

  /**
   * 
   * Creates a small text block (html) for this item, typically weapons
   * 
   * @returns 
   */
  async getStatBlock() {
    //TODO make this look pretty, add image?
    let statblock = `<div style="text-align:center;border: 2px groove grey"><b>${this.name}</b>`;
    const ammo = await this.getAmmo(true);
    const item = ammo ? ammo : this;
    if (item?.data?.data?.attack?.type && item.isIdentified) {
      statblock += ` #ATK <b>${item.data.data.attack.perRound}</b> SPD <b>${this.data.data.attack.speed}</b>`

      switch (item.data.data.attack.type) {
        case 'ranged':
          statblock += ` RNG <b>${item.data.data.attack.range.short}/${item.data.data.attack.range.medium}/${item.data.data.attack.range.long}</b>`;
          break;

        default:
          break;
      }
    }

    statblock += '</div>';
    return statblock;
  }

  /**
   * 
   * Returns enables/!suppressed but NOT transfered effects
   * 
   * We ONLY want effects that are marked "!transfer to actor" meaning
   * they only work when the weapon is used during an attack/damage roll
   * 
   * @param {*} sourceItem Item this is from? (or not)
   * @returns {Array}
   */
  getItemUseOnlyEffects() {
    const activeEffects = [];
    console.log("item.js getItemUseOnlyEffects", this)
    for (const effect of this.effects) {
      console.log("item.js getItemUseOnlyEffects", { effect })
      if (!effect.data.disabled && !effect.isSuppressed && !effect.data.transfer
        // && ((effect.data.origin === this.uuid) || effect.data.origin === this.uuid)
        // TODO: consider this?
        // itemSource effect or effect directly on actor
        // && ((sourceItem && effect.data.origin === sourceItem.uuid) || effect.data.origin === this.uuid)
      ) {
        activeEffects.push(effect);
      }
    }
    return activeEffects;
  }

}//


