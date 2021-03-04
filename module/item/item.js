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
      sourceActor: data.sourceActor,
      sourceToken: data.sourceToken,
      owner: data.sourceActor.id,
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

    const closest = event.currentTarget.closest(".card-buttons");
    const bCastSpell = !closest.classList.contains("chatCard-action");

    console.log("item.js", "chatAction", { event, element, dataset, performAction, parentDataset });
    const actionId = parentDataset.actionId;
    // const sourceId = parentDataset.sourceId;
    // const targetId = parentDataset.targetId;
    const sourceActorId = parentDataset.sourceActorId;
    const sourceTokenId = parentDataset.sourceTokenId;
    // const targetActorId = parentDataset.targetActorId;
    const targetTokenId = parentDataset.targetTokenId;
    const effectId = parentDataset.effectId;
    const itemId = parentDataset.itemId;

    /**
     * We have to do some checking through here to make sure we use token.actor for npcs
     * and the actor for pcs. This is because of unlinked (npc) and linked (pc) tokens.
     * 
     * If you do not do this the actor (for npcs) will be the 
     * "world" npc and not the token on the map
     * 
     */
    let sourceActor = sourceActorId ? game.actors.get(sourceActorId) : undefined;
    const sourceToken = sourceTokenId ? canvas.tokens.get(sourceTokenId) : undefined;
    const targetToken = targetTokenId ? canvas.tokens.get(targetTokenId) : undefined;

    if ((!sourceActor && sourceToken) ||
      (sourceActor.data.type === 'npc' && sourceToken)) {
      sourceActor = sourceToken.actor;
    }

    // targets are always tokens!
    const targetActor = targetToken ? targetToken.actor : undefined;

    const item = itemId ? sourceActor.getOwnedItem(itemId) : undefined;

    let slotIndex, slotType, slotLevel;
    if (bCastSpell) {
      slotIndex = closest.dataset.index;
      slotType = closest.dataset.type;
      slotLevel = closest.dataset.level;
    }

    const sourceAction = (item ? action.getAction(item, actionId) : action.getAction(sourceActor, actionId));

    console.log("item.js", "chatAction", { item, sourceActor, targetActor, sourceToken, actionId, effectId })
    console.log("item.js", "chatAction", "ACTION:", performAction);

    switch (performAction) {

      case "action-attack-roll":
        diceManager.rollAttack(sourceActor, item, sourceAction);
        break;

      case "action-damage-roll":
        diceManager.rollDamage(sourceActor, item, sourceAction);
        break;

      case "action-heal-roll":
        diceManager.rollDamage(sourceActor, item, sourceAction);
        break;

      case "action-effect-roll":
        if (sourceActor) {
          effectManager.applyEffect(sourceActor, sourceAction);
        } else {
          ui.notifications.error(`Action effects require sourceActor.`);
        }
        break;

      case "undo-action-effect":
        if (targetActor) {
          effectManager.undoEffect(targetActor, effectId);
        } else {
          ui.notifications.error(`Action requires a target.`);
        }
        break;

      case "undo-healthadjust":
        if (game.user.isGM) {
          const bDamage = (parentDataset.isDamage === 'true');
          const adjustment = parseInt(parentDataset.hpAdjustment);
          let hpPath = targetActor.data.data.attributes.hp;
          console.log("item.js", "", "undo-healthadjust", { targetActor, bDamage, adjustment, hpPath });
          // if it was damage, then we heal, if it was heal, we damage
          const newValue = bDamage ? hpPath.value + adjustment : hpPath.value - adjustment;
          const nTargetHPResult = Math.clamped(newValue, hpPath.min, hpPath.max);
          console.log("item.js", "", "undo-healthadjust", { newValue, nTargetHPResult });
          await utilitiesManager.setActorHealth(targetActor, nTargetHPResult);
          if (targetToken.hasActiveHUD) canvas.tokens.hud.render();
          ui.notifications.error((bDamage ? "Restored" : "Removed") + ` ${adjustment} health on ${targetActor.name}.`);
        }
        break;

      case "attack-roll":
        diceManager.rollAttack(sourceActor, item);
        break;

      case "healthchange-roll":
        diceManager.rollDamage(sourceActor, item);
        break;

      //TODO revamp these functions to not require event and hand off all the needed data
      case "cast-roll":
        diceManager.rollCast(sourceActor, item, bCastSpell, slotIndex, slotType, slotLevel, sourceAction);
        break;

      case "save-roll":
        diceManager.rollCastSave(sourceActor, item, sourceAction);
        break;

      case "ability-roll":
        diceManager.rollCastAbility(sourceActor, item, sourceAction);
        break;

      default:
        break;
    }
  }


}


