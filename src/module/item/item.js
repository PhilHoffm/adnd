import * as actionManager from "../apps/action.js";
import * as diceManager from "../dice.js";
import * as effectManager from "../effects.js";
import * as utilitiesManager from "../utilities.js";
import * as action from "../apps/action.js";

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
    // console.log("item.js prepareData this", this);
    const data = this.data;
  }

  /** @override */
  prepareDerivedData() {
    super.prepareDerivedData();
    // console.log("item.js prepareDerivedData this", duplicate(this));
    const itemData = this.data;

    // console.log("item.js prepareDerivedData itemData", itemData);
    action.buildActionGroups(this, this.data.data.actionList = {});

    if (this.isOwned && itemData.data.quantity > 0 &&
      (itemData.data.location.state === 'equipped' || itemData.data.location.state === 'carried')) {

      itemData.carriedweight = parseFloat((itemData.data.quantity * itemData.data.weight).toFixed(2));
    }
  }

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

    console.log("items.js _chatRoll", { data });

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

    const templateType = data.type ? data.type : this.type;
    chatData.content = await renderTemplate(this.chatTemplate[templateType], cardData);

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
   * This is the general function used when buttons are clicked in chat. Lots of various
   * options have to be accounted for.
   * 
   * @param {*} event 
   */
  static async chatAction(event) {
    console.log("item.js chatAction - START");
    event.preventDefault();
    // get this chatCard ID incase we want to delete (used for undo buttons)
    const cmId = event.target.closest("[data-message-id]")?.dataset.messageId;

    const element = event.currentTarget;
    const dataset = element.dataset;
    // what command are we doing?
    const performAction = dataset.action;
    const parentDataset = element.parentNode.dataset;

    // options specific to buttons
    const closest = event.currentTarget.closest(".card-buttons");
    const bCastSpell = !closest.classList.contains("chatCard-action");

    console.log("item.js chatAction bCast", { event, element, dataset, performAction, parentDataset, bCastSpell });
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

    /**
     * We have to do some checking through here to make sure we use token.actor for npcs
     * and the actor for pcs. This is because of unlinked (npc) and linked (pc) tokens.
     * 
     * If you do not do this the actor (for npcs) it will be the 
     * "world" npc and not the token on the map
     * 
     */
    // let sourceActor = sourceActorId ? game.actors.get(sourceActorId) : undefined;
    // const sourceToken = sourceTokenId ? canvas.tokens.get(sourceTokenId) : undefined;
    // const targetToken = targetTokenId ? canvas.tokens.get(targetTokenId) : undefined;

    let sourceActor, sourceToken, targetToken, targetActor;

    if (sourceTokenId) {
      sourceToken = canvas.tokens.get(sourceTokenId) || null;
      sourceActor = sourceToken.actor;
    } else if (sourceActorId) {
      sourceActor = game.actors.get(sourceActorId) || null;
    }

    if (targetTokenId) {
      targetToken = canvas.tokens.get(targetTokenId) || null;
      targetActor = targetToken.actor;
    }

    console.log("item.js chatAction datas", { sourceActor, sourceToken, targetToken, targetActor });


    if (!sourceActor) {
      return;
    }

    // // if no source actor but source token or the source actor is npc
    // if ((!sourceActor && sourceToken) ||
    //   (sourceActor.data.type === 'npc' && sourceToken)) {
    //   sourceActor = sourceToken.actor;
    // }

    // console.log("item.js", "chatAction sourceToken actor 2", duplicate(sourceToken.actor))

    // targets are always tokens!
    // const targetActor = targetToken ? targetToken.actor : undefined;

    // these are values used for spells that are memorized
    const slotIndex = bCastSpell ? closest.dataset.index : undefined;
    const slotType = bCastSpell ? closest.dataset.type : undefined;
    const slotLevel = bCastSpell ? closest.dataset.level : undefined;

    let item = itemId ? sourceActor.items.get(itemId) : undefined;
    if (bCastSpell) {
      if (!item && slotType === 'divine') {
        item = sourceActor._getSpellById(game.osric.library.spells.divine.all, itemId);
      }
    }

    // action item or from actor
    const sourceAction = (item ? actionManager.getAction(item, actionId) : actionManager.getAction(sourceActor, actionId));

    console.log("item.js chatAction data listings", { item, sourceActor, targetActor, sourceToken, actionId, effectId })
    console.log("item.js chatAction ACTION:", performAction);

    switch (performAction) {

      case "action-attack-roll":
        diceManager.rollAttack(sourceActor, item, sourceAction);
        break;

      case "action-damage-roll":
        diceManager.rollDamage(sourceActor, item, sourceAction, bCastSpell, true);
        break;

      case "action-heal-roll":
        diceManager.rollDamage(sourceActor, item, sourceAction, bCastSpell, false);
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

          console.log("item.js", "", "undo-healthadjust", { targetActor, bDamage, adjustment, hpPath });

          // if it was damage, then we heal, if it was heal, we damage
          const newValue = bDamage ? hpPath.value + adjustment : hpPath.value - adjustment;
          const nTargetHPResult = Math.clamped(newValue, hpPath.min, hpPath.max);

          console.log("item.js", "", "undo-healthadjust", { newValue, nTargetHPResult });

          await utilitiesManager.setActorHealth(targetActor, nTargetHPResult);
          if (targetToken.hasActiveHUD) canvas.tokens.hud.render();
          ui.notifications.notify((bDamage ? "Restored" : "Removed") + ` ${adjustment} health on ${targetActor.name}.`, 'info');
          // delete the chatCard since we used undo button
          game.messages.get(cmId).delete();
        }
        break;

      case "attack-roll":
        diceManager.rollAttack(sourceActor, item);
        break;

      case "healthchange-roll":
        diceManager.rollDamage(sourceActor, item, sourceAction, bCastSpell);
        break;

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

  /**
   * 
   * This runs a item in macro bar, looking for actions, skill item or memslots
   * 
   * @param {*} actor 
   */
  runMacro(actor, type, macroData) {
    if (type === 'skill') {
      diceManager.rollSkillCheck(actor, this);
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
}


