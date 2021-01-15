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

    let cardData = {
      ...this.data,
      owner: this.actor.id
    };

    chatData.content = await renderTemplate(this.chatTemplate[this.type], cardData);

    //TODO check this for correctness later
    chatData.roll = true;

    return ChatMessage.create(chatData);


  }

  static chatAction(event) {
    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;

    console.log("chatAction", "ACTION:", dataset.action);
    switch (dataset.action) {

      case "attack-roll":
        break;

      case "healthchange-roll":
        break;

      default:
        break;
    }
  }
}

