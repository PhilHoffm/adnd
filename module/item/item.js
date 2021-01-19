import * as dice from "../dice.js";
/**
 * Extend the basic Item with some very simple modifications.
 * @extends {Item}
 */
export class OSRICItem extends Item {

  chatTemplate = {
    "armor": "systems/osric/templates/parts/chatCard-armor.hbs",
    "skill": "systems/osric/templates/parts/chatCard-skill.hbs",
    "weapon": "systems/osric/templates/parts/chatCard-weapon.hbs",
    "power": "systems/osric/templates/parts/chatCard-power.hbs"
  }

  /**
   * Augment the basic Item data model with additional dynamic data.
   */
  prepareData() {
    super.prepareData();

    // Get the Item's data
    const itemData = this.data;
    const actorData = this.actor ? this.actor.data : {};
    const data = itemData.data;

    // console.log("item.js", "prepareData", "data.damage.otherdmg", data.damage.otherdmg)
    // if (data.damage.otherdmg && typeof data.damage.otherdmg === 'object') {
    //   console.log("item.js", "prepareData", "typeof data.damage.otherdmg", typeof data.damage.otherdmg)
    //   let otherdmg = duplicate(data.damage.otherdmg);
    //   otherdmg = Object.values(otherdmg);
    // }

  }


  /**
   * Chat message helpers 
   * 
   * @param {*} html 
   */
  static chatListeners(html) {
    html.on('click', '.card-buttons button', this.chatAction.bind(this));
    //html.on('click', '.card-buttons button', dice.rollAttack.bind(this));
  }

  async _chatRoll() {
    let chatData = {
      user: game.user._id,
      speaker: ChatMessage.getSpeaker()
    };

    // console.log("_chatRoll", " ...this.data", this.data)
    // console.log("_chatRoll", " this", this)

    let cardData = {
      ...this.data,
      item: this.data,
      actor: this.actor,
      owner: this.actor.id
    };

    chatData.content = await renderTemplate(this.chatTemplate[this.type], cardData);

    //TODO check this for correctness later
    chatData.roll = true;
    return ChatMessage.create(chatData);
  }

  /**
   * 
   * @param {*} event 
   */
  static chatAction(event) {
    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;

    //console.log("chatAction", "element", element);

    console.log("chatAction", "dataset.actorId", dataset.actorId);
    console.log("chatAction", "dataset.itemId", dataset.itemId);

    let actor = game.actors.get(dataset.actorId);
    //console.log("chatAction", "actor", actor)

    let item = actor.getOwnedItem(dataset.itemId);
    //console.log("chatAction", "item", item)


    console.log("chatAction", "ACTION:", dataset.action);
    switch (dataset.action) {

      case "attack-roll":
        dice.rollAttack(dataset, actor, item);
        break;

      case "healthchange-roll":
        dice.rollDamage(dataset, actor, item);
        break;

      default:
        break;
    }
  }


}

