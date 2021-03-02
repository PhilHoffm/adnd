import * as action from "../apps/action.js";
import * as diceManager from "../dice.js";
import * as effectManager from "../effects.js";
import * as utilitiesManager from "../utilities.js";

/**
 * Extend the basic Item with some very simple modifications.
 * @extends {Item}
 */
export class OSRICItem extends Item {

  chatTemplate = {
    "armor": "systems/osric/templates/parts/chat/chatCard-armor.hbs",
    "skill": "systems/osric/templates/parts/chat/chatCard-skill.hbs",
    "weapon": "systems/osric/templates/parts/chat/chatCard-weapon.hbs",
    "spell": "systems/osric/templates/parts/chat/chatCard-spell.hbs",
    "action": "systems/osric/templates/parts/chat/chatCard-action.hbs",
    "power": "systems/osric/templates/parts/chat/chatCard-power.hbs"
  }

  /**
   * Augment the basic Item data model with additional dynamic data.
   */
  prepareData() {
    super.prepareData();
    console.log("item.js", "prepareData");
    // Get the Item's data
    // const itemData = this.data;
    // const actorData = this.actor ? this.actor.data : {};
    const data = this.data;

    data.config = CONFIG.OSRIC;

    // console.log("item.js", "prepareData", "data.damage.otherdmg", data.damage.otherdmg)
    // if (data.damage.otherdmg && typeof data.damage.otherdmg === 'object') {
    //   console.log("item.js", "prepareData", "typeof data.damage.otherdmg", typeof data.damage.otherdmg)
    //   let otherdmg = duplicate(data.damage.otherdmg);
    //   otherdmg = Object.values(otherdmg);
    // }
  }

  /**
   * Send data from chat click roll to a chatCard template
   * 
   * @param {*} data 
   */
  async _chatRoll(data = {}) {
    console.log("item.js", "_chatRoll");
    let chatData = {
      user: game.user._id,
      speaker: ChatMessage.getSpeaker()
    };

    console.log("items.js", "_chatRoll", { data });

    // console.log("items.js", "_chatRoll", " ...this.data", this.data)
    // console.log("items.js", "_chatRoll", " this.actor", this.actor)

    let cardData = {
      ...this.data,
      item: data.item,
      actor: data.actor,
      source: data.source,
      owner: data.actor.id,
      actions: data.actions,
      ...data
    };

    chatData.content = await renderTemplate(this.chatTemplate[this.type], cardData);

    //TODO check this for correctness later
    chatData.roll = true;
    return ChatMessage.create(chatData);
  }

  /**
 * Chat message helpers 
 * 
 * @param {*} html 
 */
  static chatListeners(html) {
    html.on('click', '.card-buttons button', this.chatAction.bind(this));
    //html.on('click', '.card-buttons button', diceManager.rollAttack.bind(this));
  }

  /**
   * 
   * @param {*} event 
   */
  static async chatAction(event) {
    console.log("item.js", "chatAction");
    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;
    const performAction = dataset.action;
    const parentDataset = element.parentNode.dataset;

    console.log("item.js", "chatAction", { event, element, dataset, performAction, parentDataset });
    const actionId = parentDataset.actionId;
    const sourceId = parentDataset.sourceId;
    const targetId = parentDataset.targetId;
    const effectId = parentDataset.effectId;
    const itemId = parentDataset.itemId;

    // let actor = game.actors.get(parentDataset.actorId);
    let source = canvas.tokens.get(sourceId);

    let item = itemId ? source.actor.getOwnedItem(itemId) : undefined;

    let target;
    if (targetId) {
      target = canvas.tokens.get(targetId);
      console.log("item.js", "chatAction target:", target);
    }

    console.log("item.js", "chatAction", { item, source, actionId, effectId })
    console.log("item.js", "chatAction", "ACTION:", performAction);
    switch (performAction) {

      case "action-attack-roll":
        const actionAttack = item ? action.getAction(item, actionId) : action.getAction(source.actor, actionId);
        diceManager.rollAttack(source.actor, item, actionAttack);
        break;

      case "action-damage-roll":
        const actionDamage = item ? action.getAction(item, actionId) : action.getAction(source.actor, actionId);
        diceManager.rollDamage(source.actor, item, actionDamage);
        break;

      case "action-heal-roll":
        const actionHeal = item ? action.getAction(item, actionId) : action.getAction(source.actor, actionId);
        diceManager.rollDamage(source.actor, item, actionHeal);
        break;

      case "action-effect-roll":
        const actionEffect = item ? action.getAction(item, actionId) : action.getAction(source.actor, actionId);
        effectManager.applyEffect(source, actionEffect);
        break;

      case "undo-action-effect":
        effectManager.undoEffect(target, effectId);
        break;

      case "undo-healthadjust":
        console.log("item.js", "", "undo-healthadjust");
        if (game.user.isGM) {
          const bDamage = parentDataset.isDamage;
          const adjustment = parentDataset.hpAdjustment;
          let hpPath = target.actor.data.data.attributes.hp;
          let nTargetHPResult = hpPath.value;
          // if it was damage, then we heal, if it was heal, we damage
          if (!bDamage) {
            nTargetHPResult = Math.clamped((hpPath.value - adjustment),
              hpPath.min, hpPath.max);
          } else {
            nTargetHPResult = Math.clamped((hpPath.value + adjustment),
              hpPath.min, hpPath.max);
          }
          console.log("item.js", "", "undo-healthadjust", { target, bDamage, adjustment, hpPath, nTargetHPResult });
          utilitiesManager.setActorHealth(target, nTargetHPResult);
          ui.notifications.error((bDamage ? "Restored" : "Removed") + ` ${adjustment} health on ${target.name}.`);
        }
        break;

      case "attack-roll":
        diceManager.rollAttack(source.actor, item);
        break;

      case "healthchange-roll":
        diceManager.rollDamage(source.actor, item);
        break;

      case "cast-roll":
        diceManager.rollCast(event, source.actor, item);
        break;

      case "save-roll":
        diceManager.rollCastSave(event, source.actor, item);
        break;

      case "ability-roll":
        diceManager.rollCastAbility(event, source.actor, item);
        break;

      default:
        break;
    }
  }


}


