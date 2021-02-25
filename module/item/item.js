import * as action from "../apps/action.js";
import * as dice from "../dice.js";
import * as effectManager from "../effects.js";
/**
 * Extend the basic Item with some very simple modifications.
 * @extends {Item}
 */
export class OSRICItem extends Item {

  chatTemplate = {
    "armor": "systems/osric/templates/parts/chatCard-armor.hbs",
    "skill": "systems/osric/templates/parts/chatCard-skill.hbs",
    "weapon": "systems/osric/templates/parts/chatCard-weapon.hbs",
    "spell": "systems/osric/templates/parts/chatCard-spell.hbs",
    "action": "systems/osric/templates/parts/chatCard-action.hbs",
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
      owner: data.actor.id,
      actions: data.actions,
      token: data.actor.token,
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
    //html.on('click', '.card-buttons button', dice.rollAttack.bind(this));
  }

  /**
   * 
   * @param {*} event 
   */
  static async chatAction(event) {
    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;
    const performAction = dataset.action;
    const parentDataset = element.parentNode.dataset;

    console.log("item.js", "chatAction", { event, element, dataset, performAction, parentDataset });
    const actionId = parentDataset.actionId;
    const effectId = parentDataset.effectId;

    let actor = game.actors.get(parentDataset.actorId);

    const bIsPC = actor.hasPlayerOwner;
    // linked actors work fine, npcs are not linked so we do this
    if (!bIsPC) {
      const tokenId = parentDataset.tokenId;
      actor = game.actors.tokens[tokenId];
    }
    let item = parentDataset.itemId ? actor.getOwnedItem(parentDataset.itemId) : undefined;

    let target;
    if (parentDataset.targetId) {
      target = game.actors.get(parentDataset.targetId);
      if (!target || !target.hasPlayerOwner) {
        target = game.actors.tokens[parentDataset.targetId];
      }
    }

    const targets = game.user.targets || undefined; // these are "targeted"
    // const targetsByTokenID = targets.map(a => a.id);
    let targetsByTokenID = [];
    targets.forEach(element => {
      console.log("item.js", "chatAction", "forEach:", element);
      targetsByTokenID.push(element.id);
    });

    console.log("item.js", "chatAction", { item, actor, actionId, effectId, targets, targetsByTokenID })

    console.log("item.js", "chatAction", "ACTION:", performAction);
    switch (performAction) {

      case "action-attack-roll":
        const actionAttack = item ? action.getAction(item, actionId) : action.getAction(actor, actionId);
        dice.rollAttack(actor, item, actionAttack);
        break;

      case "action-damage-roll":
        const actionDamage = item ? action.getAction(item, actionId) : action.getAction(actor, actionId);
        dice.rollDamage(actor, item, actionDamage);
        break;

      case "action-heal-roll":
        const actionHeal = item ? action.getAction(item, actionId) : action.getAction(actor, actionId);
        dice.rollDamage(actor, item, actionHeal);
        break;

      case "action-effect-roll":
        const actionEffect = item ? action.getAction(item, actionId) : action.getAction(actor, actionId);
        if (game.user.isGM) {
          effectManager.applyEffect(actor, actionEffect, targetsByTokenID);
        } else {
          // Emit a socket event
          game.socket.emit('system.osric', {
            operation: 'applyEffect',
            user: game.user.id,
            actor: actor,
            actionEffect: actionEffect,
            targetsByID: targetsByTokenID
          });
        }
        break;

      case "undo-action-effect":
        effectManager.undoEffect(target, effectId);
        break;

      case "attack-roll":
        dice.rollAttack(actor, item);
        break;

      case "healthchange-roll":
        dice.rollDamage(actor, item);
        break;

      case "cast-roll":
        dice.rollCast(event, actor, item);
        break;

      case "save-roll":
        dice.rollCastSave(event, actor, item);
        break;

      case "ability-roll":
        dice.rollCastAbility(event, actor, item);
        break;

      default:
        break;
    }
  }

  // getContainerContent(itemId) {
  //   return this.items.get(itemId);
  // }

  // async deleteContainerContent(data) {
  //   let embeddedName = "ContainerContent";
  //   const user = game.user;
  //   const options = { noHook: false };

  //   // Iterate over data to create
  //   data = data instanceof Array ? data : [data];
  //   const ids = new Set(data);

  //   // Iterate over elements of the collection
  //   const inventory = duplicate(getProperty(this.data, "data.inventoryItems") || []).filter((d) => {
  //     if (!ids.has(d._id)) return true;

  //     // Call pre-update hooks to ensure the update is allowed to proceed
  //     if (!options.noHook) {
  //       const allowed = Hooks.call(`preDelete${embeddedName}`, this, d, options, user._id);
  //       if (allowed === false) {
  //         console.debug(`${vtt} | ${embeddedName} update prevented by preUpdate hook`);
  //         return true;
  //       }
  //     }

  //     // Remove entity from collection
  //     return false;
  //   }, []);

  //   // Trigger the Socket workflow
  //   await this.update({ "data.inventoryItems": inventory });
  // }

  // async updateContainerContents(data) {
  //   let embeddedName = "ContainerContent";
  //   const user = game.user;
  //   const options = { diff: true };

  //   // Structure the update data
  //   const pending = new Map();
  //   data = data instanceof Array ? data : [data];
  //   for (let d of data) {
  //     if (!d._id) throw new Error("You must provide an id for every Embedded Entity in an update operation");
  //     pending.set(d._id, d);
  //   }

  //   // Difference each update against existing data
  //   const updates = this.items.reduce((arr, d) => {
  //     if (!pending.has(d._id)) return arr;
  //     let update = pending.get(d._id);

  //     // Diff the update against current data
  //     if (options.diff) {
  //       update = diffObject(d, expandObject(update));
  //       if (isObjectEmpty(update)) return arr;
  //       update["_id"] = d._id;
  //     }

  //     // Call pre-update hooks to ensure the update is allowed to proceed
  //     if (!options.noHook) {
  //       const allowed = Hooks.call(`preUpdate${embeddedName}`, this, d, update, options, user._id);
  //       if (allowed === false) {
  //         console.debug(`${vtt} | ${embeddedName} update prevented by preUpdate hook`);
  //         return arr;
  //       }
  //     }

  //     // Stage the update
  //     arr.push(update);
  //     return arr;
  //   }, []);
  //   if (!updates.length) return [];
  //   let inventory = duplicate(this.data.data.inventoryItems).map((o) => {
  //     for (let u of updates) {
  //       if (u._id === o._id) return mergeObject(o, u);
  //     }
  //     return o;
  //   });

  //   // Filter items with duplicate _id
  //   {
  //     let ids = [];
  //     inventory = inventory.filter((i) => {
  //       if (ids.includes(i._id)) return false;
  //       ids.push(i._id);
  //       return true;
  //     });
  //   }

  //   await this.update({ "data.inventoryItems": inventory });
  // }

  // async createContainerContent(data, options = { raw: false }) {
  //   let embeddedName = "ContainerContent";
  //   const user = game.user;
  //   const itemOptions = { temporary: false, renderSheet: false };

  //   // Iterate over data to create
  //   data = data instanceof Array ? data : [data];
  //   if (!(itemOptions.temporary || itemOptions.noHook)) {
  //     for (let d of data) {
  //       const allowed = Hooks.call(`preCreate${embeddedName}`, this, d, itemOptions, user._id);
  //       if (allowed === false) {
  //         console.debug(`${vtt} | ${embeddedName} creation prevented by preCreate hook`);
  //         return null;
  //       }
  //     }
  //   }

  //   // Trigger the Socket workflow
  //   let inventory = duplicate(getProperty(this.data, "data.inventoryItems") || []);
  //   const items = data.map((o) => {
  //     if (!options.raw) {
  //       let template = duplicate(game.system.template.Item[o.type]);
  //       if (template.templates instanceof Array) {
  //         template.templates.forEach((t) => {
  //           template = mergeObject(template, game.system.template.Item.templates[t]);
  //         });
  //       }
  //       delete template.templates;

  //       o.data = mergeObject(template, o.data || {});
  //     }

  //     if (!o._id) o._id = randomID(16);
  //     return o;
  //   });
  //   inventory.push(...items);

  //   // Filter items with duplicate _id
  //   {
  //     let ids = [];
  //     inventory = inventory.filter((i) => {
  //       if (ids.includes(i._id)) return false;
  //       ids.push(i._id);
  //       return true;
  //     });
  //   }

  //   await this.update({ "data.inventoryItems": inventory });
  // }


  // _onItemCreate(event) {
  //   event.preventDefault();
  //   const header = event.currentTarget;
  //   const type = header.dataset.type;
  //   const typeName = header.dataset.typeName || header.dataset.type;
  //   const itemData = {
  //     name: `New ${typeName.capitalize()}`,
  //     type: type,
  //     data: duplicate(header.dataset),
  //   };
  //   delete itemData.data["type"];
  //   return this.item.createContainerContent(itemData);
  // }

  // _onItemEdit(event) {
  //   event.preventDefault();
  //   const li = event.currentTarget.closest(".item");
  //   const item = this.item.getContainerContent(li.dataset.itemId);
  //   item.sheet.render(true);
  // }

  // _onItemDelete(event) {
  //   event.preventDefault();

  //   const button = event.currentTarget;
  //   if (button.disabled) return;

  //   const li = event.currentTarget.closest(".item");
  //   if (keyboard.isDown("Shift")) {
  //     this.item.deleteContainerContent(li.dataset.itemId);
  //   } else {
  //     button.disabled = true;

  //     const msg = `<p>${game.i18n.localize("PF1.DeleteItemConfirmation")}</p>`;
  //     Dialog.confirm({
  //       title: game.i18n.localize("PF1.DeleteItem"),
  //       content: msg,
  //       yes: () => {
  //         this.item.deleteContainerContent(li.dataset.itemId);
  //         button.disabled = false;
  //       },
  //       no: () => (button.disabled = false),
  //     });
  //   }
  // }


}


