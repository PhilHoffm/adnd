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
    }).then(() => {

      // for v10
      // this.nameRaw = this.name;
      // if (!this.isIdentified) {
      //   this.name = `${game.i18n.localize("OSRIC.unknown")} ${this.type}`;
      // }

      // console.log("item.js prepareDerivedData this", duplicate(this));
      const itemData = this.data;

      // console.log("item.js prepareDerivedData itemData", itemData);
      action.prepareDerivedData(this);

      if (this.isOwned && itemData.data.quantity > 0 &&
        !game.osric.config.nonInventoryTypes.includes(this.type) &&
        (itemData.data.location.state === 'equipped' || itemData.data.location.state === 'carried')) {

        itemData.carriedweight = parseFloat((itemData.data.quantity * itemData.data.weight).toFixed(2));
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
  /** @override */
  get name() {
    if (game.user.isGM)
      return super.name;
    if (['item', 'armor', 'container', 'potion', 'spell', 'weapon'].includes(this.type) && !this.isIdentified) {
      return `${game.i18n.localize("OSRIC.unknown")} ${this.type}`;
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
    // console.log("item.js _chatRoll");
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
 * Chat message helpers 
 * 
 * @param {*} html 
 */
  static chatListeners(html) {
    html.on('click', '.card-buttons button', this.chatAction.bind(this));
  }

  /**
   * 
   * This is the general function used when buttons are clicked in chat. Lots of various
   * options have to be accounted for.
   * 
   * @param {*} event 
   */
  static async chatAction(event) {
    console.log("item.js chatAction - START", [event]);
    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;

    const acLocation = element.closest('.card-buttons').querySelector('select[name="ac-location"]')?.value;
    const dmgAdjustment = element.closest('.card-buttons').querySelector('select[name="damage-adjustment"]')?.value;

    // get this chatCard ID incase we want to delete (used for undo buttons)
    const cmId = event.target.closest("[data-message-id]")?.dataset.messageId;

    // what command are we doing?
    const performAction = dataset.action;
    const parentDataset = element.parentNode.dataset;

    // options specific to buttons
    const closest = event.currentTarget.closest(".card-buttons");
    const bCastSpell = !closest.classList.contains("chatCard-action");

    // console.log("item.js chatAction bCast", { event, element, dataset, performAction, parentDataset, bCastSpell });
    // an "action" record
    const actionId = parentDataset.actionId;
    // source Actor and Token Id if avaliable
    const sourceActorId = parentDataset.sourceActorId;
    const sourceTokenId = parentDataset.sourceTokenId;
    // Target token id if avaliable
    const targetTokenId = parentDataset.targetTokenId;
    // effect id (used to find and undo an effect application)
    const effectId = parentDataset.effectId;
    // item (weapon or spell) record id
    const itemId = parentDataset.itemId;

    let sourceActor, sourceToken, targetToken, targetActor;

    if (sourceTokenId) {
      sourceToken = canvas.tokens.get(sourceTokenId) || null;
      sourceActor = sourceToken.actor;
    } else if (sourceActorId) {
      sourceActor = game.actors.get(sourceActorId) || null;
    }

    // console.log("item.js chatAction actors", { sourceActor, sourceToken });

    if (targetTokenId) {
      targetToken = canvas.tokens.get(targetTokenId) || null;
      targetActor = targetToken.actor;
    }

    // console.log("item.js chatAction datas", { sourceActor, sourceToken, targetToken, targetActor });


    if (!sourceActor) {
      return;
    }

    // these are values used for spells that are memorized
    const slotIndex = bCastSpell ? closest.dataset.index : undefined;
    const slotType = bCastSpell ? closest.dataset.type : undefined;
    const slotLevel = bCastSpell ? closest.dataset.level : undefined;

    let item = itemId ? sourceActor.items.get(itemId) : undefined;
    if (bCastSpell) {
      // if spell not in inventory check global list
      if (!item && slotType) {
        // item = await sourceActor._getSpellById(game.osric.library.spells[slotType].all, itemId);
        item = await utilitiesManager.getItem(itemId);
      }
    }

    // action item or from actor
    const sourceAction = (item ? actionManager.getAction(item, actionId) : actionManager.getAction(sourceActor, actionId));

    const dd = OSRICDicer.create(
      {
        event: event,
        sourceActor: sourceActor,
        sourceToken: sourceToken,
        targetToken: targetToken,
        sourceItem: item,
        sourceAction: sourceAction,
      },
      {
        isCastSpell: bCastSpell,
        acLocation: acLocation,
        dmgAdjustment: dmgAdjustment,

        slotIndex: slotIndex,
        slotType: slotType,
        slotLevel: slotLevel
      });

    debug.log("item.js OSRICDicer", { dd, performAction })
    switch (performAction) {

      case "action-attack-roll":
        diceManager.rollAttack(dd);
        break;

      case "action-damage-roll":
        diceManager.rollDamage(dd);
        break;

      case "action-heal-roll":
        dd.options.isDamage = false;
        diceManager.rollDamage(dd);
        break;

      case "action-effect-roll":
        if (sourceActor) {
          effectManager.applyEffect(sourceToken ? sourceToken.actor : sourceActor, sourceAction);
        } else {
          ui.notifications.error(`Action effects require sourceActor.`);
        }
        break;

      case "undo-action-effect":
        if (targetActor) {
          effectManager.undoEffect(targetActor, effectId);
          game.messages.get(cmId).delete();
        } else {
          ui.notifications.error(`Action requires a target.`);
        }
        break;

      case "undo-healthadjust":
        if (game.user.isGM) {
          const bDamage = (parentDataset.isDamage === 'true');
          const adjustment = parseInt(parentDataset.hpAdjustment);
          let hpPath = targetActor.data.data.attributes.hp;

          // console.log("item.js", "", "undo-healthadjust", { targetActor, bDamage, adjustment, hpPath });

          // if it was damage, then we heal, if it was heal, we damage
          const newValue = bDamage ? hpPath.value + adjustment : hpPath.value - adjustment;
          const nTargetHPResult = Math.clamped(newValue, hpPath.min, hpPath.max);

          // console.log("item.js", "", "undo-healthadjust", { newValue, nTargetHPResult });

          await utilitiesManager.setActorHealth(targetActor, nTargetHPResult);
          if (targetToken.hasActiveHUD) canvas.tokens.hud.render();
          ui.notifications.notify((bDamage ? "Restored" : "Removed") + ` ${adjustment} health on ${targetActor.name}.`, 'info');
          // delete the chatCard since we used undo button
          game.messages.get(cmId).delete();
        }
        break;

      case "attack-roll":
        diceManager.rollAttack(dd);
        break;

      case "healthchange-roll":
        diceManager.rollDamage(dd);
        break;

      case "cast-roll":
        diceManager.rollCast(dd);
        break;

      case "save-roll":
        diceManager.rollCastSave(dd);
        break;

      case "ability-roll":
        diceManager.rollCastAbility(dd);
        break;

      case "skill-roll":
        diceManager.rollSkillCheck(dd);
        break;

      case "use-roll":
        const itemUsed = await utilitiesManager.useActionCharge(dd.source, dd.item, dd.action);
        if (itemUsed) {
          utilitiesManager.chatMessage(ChatMessage.getSpeaker({ actor: dd.source }), `${dd.item.name}`, `${dd.source.name} used ${dd.item.name}`, dd.item.img)
        } else {
          utilitiesManager.chatMessage(ChatMessage.getSpeaker({ actor: dd.source }), `${dd.item.name}`, `${dd.source.name} tried to use <b>${dd.item.name}</b> but no more uses remain.`, dd.item.img)
        }
        break;

      default:
        debug.log("item.js chatAction unknown performAction", { performAction })
        break;
    }
  }

  /**
   * 
   * This runs a item in macro bar, looking for actions, skill item or memslots
   * 
   * @param {*} actor 
   */
  runMacro(actor, type, macroData) {
    debug.log("actor-sheet.js runMacro", { actor, type, macroData }, this);
    if (type === 'skill') {
      //TODO migrate to OSRICDicer style
      const dd = OSRICDicer.create(
        {
          sourceActor: actor,
          sourceItem: this,
        },
        {
        });
      diceManager.rollSkillCheck(dd);
    } else {
      // weapon
      let data = {
        item: this,
        sourceActor: actor,
        actions: this.data.data.actions,
      }

      if (type === 'memorization') {
        data.slotIndex = macroData.index;
        data.slotLevel = macroData.level;
        data.slotType = macroData.type;
      }

      // console.log("actor-sheet.js", "runMacro", "item=================>", this);
      this._chatRoll(data);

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

}


