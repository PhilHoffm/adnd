// import { OSRIC } from '../config.js';
import * as diceManager from "../dice/dice.js";
// import * as utils from "../utils.js";
import { onManageActiveEffect, prepareActiveEffectCategories } from "../effect/effects.js";
import * as actionManager from "../apps/action.js";
import * as utilitiesManager from "../utilities.js";
import * as dialogManager from "../dialog.js";
import { OSRICDicer } from "../dice/dicer.js";
import * as debug from "../debug.js"

/**
 * Extend the basic ActorSheet with some very simple modifications
 * @extends {ActorSheet}
 */
export class OSRICActorSheet extends ActorSheet {
  constructor(...args) {
    super(...args);
    // for use later 
  }

  /** @override */
  static get defaultOptions() {
    return mergeObject(super.defaultOptions, {
      classes: ["osric", "sheet", "actor"],
      template: "systems/osric/templates/actor/character-sheet.hbs",
      actor: this.actor, // for actor access in character-sheet.hbs
      width: 550,
      height: 900,
      // height: "auto",
      tabs: [{ navSelector: ".sheet-tabs", contentSelector: ".sheet-body", initial: "main" }]
    });
  }

  /** @override */
  async getData() {

    const sheetData = super.getData();
    // console.log("actor-sheet.js getData", { baseData })

    const data = {
      isGM: game.user.isGM,
      isNPC: this.actor.type === "npc",
      isPC: this.actor.type === "character",
      cssClass: this.actor.owner ? "editable" : "locked",
      owner: this.actor.isOwner,
      editable: this.isEditable,
      config: CONFIG.OSRIC,
      const: CONST,
      game: game,

      actor: this.object,
      token: this.token,
      effects: this.actor.effects,
      items: this.actor.items,
      data: this.actor.data.data,
    };

    if (this.actor.isOwner) {
      // console.log("actor-sheet.js getData", { data })

      // Prepare active effects
      data.effects = prepareActiveEffectCategories(this.actor.effects);

      // this.actor._prepareSpellSlots();

      this._prepareAbilityAndSaveLabels(data);

      // build object for dropdown list in mem-slot/actions
      // this._prepareSpellsByLevel(data);
      // this._prepareMemorizationSlotData(data);

      // prep dynamic data for class details
      this._prepareClassData(data);

      this._prepareWeaponProficiencyIndicator(data);

      this._prepareMatrix(data);

      this._prepareMemorization(data)

    }

    // hack suggested by Mana to force sourceName initialization
    // otherwise it wont show up first time the sheet is brought up.
    const ps = [];
    for (const ae of this.actor.effects)
      ps.push(ae._getSourceName());
    await Promise.allSettled(ps);
    // sourceName correction

    await actionManager.populateFormulaEvals(this.actor, this.actor.data.data.actions);
    await this._prepareActionItems();

    // await this._prepareContainers();

    debug.log("actor-sheet.js getData", this)
    return data;
  }


  /** @override so we can drop coins */
  _onDrop(event) {
    const data = TextEditor.getDragEventData(event);
    const actor = this.actor;

    debug.log("actor-sheet.js _onDrop", { event, data })

    /**
     * A hook event that fires when some useful data is dropped onto an ActorSheet.
     * @function dropActorSheetData
     * @memberof hookEvents
     * @param {Actor} actor      The Actor
     * @param {ActorSheet} sheet The ActorSheet application
     * @param {object} data      The data that has been dropped onto the sheet
     */
    const allowed = Hooks.call("dropActorSheetData", actor, this, data);
    if (allowed === false) return;

    return this._handleOnDrop(event, data);
  }

  // handle the ondrop w/data
  _handleOnDrop(event, data) {
    // Handle different data types
    debug.log("actor-sheet.js _handleOnDrop", { event, data })
    switch (data.type) {
      case "ActiveEffect":
        return this._onDropActiveEffect(event, data);
      case "Actor":
        return this._onDropActor(event, data);
      case "Item":
        return this._onDropItem(event, data);
      case "Folder":
        return this._onDropFolder(event, data);
      case "Coin":
        return this._onDropCoin(event, data);
    }
  }

  /**
   * 
   * Custom drop to be able to drag/drop coins from loots
   * 
   * @param {*} event 
   * @param {*} data 
   */
  async _onDropCoin(event, data) {
    debug.log("actor-sheet.js _onDropCoin", { event, data })

    if (data.loot) {
      const currencyCount = parseInt(data.currencyCount);
      const currencyType = data.currencyType;
      const cointLabel =
        game.i18n.localize(game.osric.config.currency[currencyType])
      let lootCount = 0;
      if (currencyCount == 1) {
        lootCount = 1;
      } else {
        lootCount = await dialogManager.dialogQuantity(0, currencyCount, `Take how many ${cointLabel} coins (1-${currencyCount})?`, `Loot Coins`);
      }

      debug.log("actor-sheet.js _onDropCoin", { currencyCount, lootCount })

      if (lootCount) {
        const sourceToken = await fromUuid(data.actorUuid);
        const sourceActor = sourceToken.actor;
        debug.log("actor-sheet.js _onDropCoin", { sourceToken, sourceActor, currencyCount, currencyType, lootCount })

        // remove count from loot source
        const sourceCountRemaining = sourceActor.data.data.currency[currencyType] - lootCount;
        await utilitiesManager.runAsGM({
          sourceFunction: '_onDropCoin',
          operation: 'actorUpdate',
          user: game.user.id,
          targetTokenId: sourceToken.id,
          update: { [`data.currency.${currencyType}`]: sourceCountRemaining },
        });
        // add looted coins to actor
        const newTargetCount = parseInt(this.actor.data.data.currency[currencyType]) + parseInt(lootCount);
        this.actor.update({ [`data.currency.${currencyType}`]: newTargetCount });

        utilitiesManager.chatMessage(ChatMessage.getSpeaker({ actor: this.actor }), `Aquired Coin`, `${this.actor.name} looted ${lootCount} ${currencyType} from ${sourceToken.name}.`, 'icons/commodities/currency/coins-plain-stack-gold-yellow.webp')
      }
    }

    return null;
  }

  async _onDropActor(event, data) {
    if (data.type === 'Actor') {
      const actor = game.actors.get(data.id);
      if (actor.type === 'lootable') {
        await this.handleDroppedLootable(actor);
      }
    }

    return await super._onDropActor(event, data);
  }

  /** @override */
  /**
   * 
   * We override this so we can ask for quantity taken when "looting" body/chest/etc
   * 
   * @param {*} event 
   * @param {*} data 
   * @returns 
   */
  async _onDropItem(event, data) {
    debug.log("actor-sheet.js _onDropItem", { event, data });

    if (data.type === 'Item' && data.loot) {
      let count = data.data.data.quantity;
      // ask how many to take
      const lootCount = count == 1 ? 1 : await dialogManager.dialogQuantity(0, count,
        `Loot how many (0-${count})?`, `Looting ${data.data.name}`);
      if (lootCount) {
        // change the quantity of the item to the amount taken
        data.data.data.quantity = lootCount;
        // get actor/owner of item looted
        const sourceToken = await fromUuid(data.actorUuid);
        const sourceActor = sourceToken.actor;
        // item coming from actor
        if (sourceActor) {
          // get the original item
          const item = await sourceActor.getEmbeddedDocument("Item", data.itemId);
          let sourceItemCount = parseInt(item.data.data.quantity)
          let remainingQuantity = (sourceItemCount - lootCount)
          if (lootCount && sourceItemCount) {
            if (remainingQuantity <= 0) {
              utilitiesManager.runAsGM({
                operation: 'deleteEmbeddedDocuments',
                user: game.user.id,
                targetTokenId: sourceToken.id,
                targetItemId: data.itemId,
              });
            } else {
              // update the removed quantity
              utilitiesManager.runAsGM({
                operation: 'itemUpdate',
                user: game.user.id,
                targetTokenId: sourceToken.id,
                targetItemId: data.itemId,
                update: { 'data.quantity': remainingQuantity },
              });
            }
          }
        }
        // we let the default methods of putting the item on the actor from here
        // since we dont have the item yet we have to check if it's ID'd.
        const itemName = data.data.data.attributes.identified ?
          data.data.name : `${game.i18n.localize("OSRIC.unknown")} ${data.data.type}`;
        utilitiesManager.chatMessage(ChatMessage.getSpeaker({ actor: this.actor }), `Aquired Item`, `${this.actor.name} looted ${lootCount} ${itemName} from ${sourceToken.name}.`, data.data.img)

      }
    } // look for "bundle" items dropped on someone and place contents of item only
    else if (data.type === 'Item') {
      // const item = game.items.get(data.id);
      const item = await utilitiesManager.getItem(data.id);
      if (item && item.type === 'bundle') {
        await this.handleDroppedBundle(item);
        return null;
      }
    }

    // debug.log("actor-sheet.js _onDropItem _isFromSameActor", (await this._isFromSameActor(data)));

    return super._onDropItem(event, data);
  }

  /**@override */
  /**
   *
   * This handles item move/sorting as well as placing items in containers
   *
   * @param {*} event
   * @param {*} itemData
   * @returns
   */
  //TODO revisit this and split out container management?
  async _onSortItem(event, itemData) {
    debug.log("actor-sheet.js _onSortItem ", { event, itemData });

    // Get the drag source and its siblings
    const source = this.actor.items.get(itemData._id);
    // const siblings = this.actor.items.filter(i => {
    //   return (i.data.type === source.data.type) && (i.data._id !== source.data._id);
    // });
    const siblings = this.actor.items.filter(i => {
      return (i.data._id !== source.data._id);
    });
    // Get the drop target
    const dropTarget = event.target.closest("[data-item-id]");
    const targetId = dropTarget ? dropTarget.dataset.itemId : null;
    const target = siblings.find(s => s.data._id === targetId);

    debug.log("actor-sheet.js _onSortItem ", { dropTarget, targetId, target });

    // Ensure we are only sorting like-types
    // if (target && (source.data.type !== target.data.type)) return;

    if (!target) {
      // drag/drop outside of container removes item
      return this._removeItemFromContainer(source);
    } else if (target.type === 'container') {
      if (source.containedIn != null && source.containedIn.id == target.id) {
        debug.log("tried to drag item to container it was already in")
        return;
      }

      // TODO: Should find a better place for this method to live.
      function containsItem(currentItem, targetItem) {
        if (targetItem == null || currentItem == null) {
          return false;
        }

        if (targetItem.id === currentItem.id) {
          return true;
        }

        if (currentItem.contains != null) {
          return currentItem.contains.some(function (item) {
            return containsItem(item, targetItem);
          });
        }
      }

      // Don't allow someone to drop a container inside a container it contains
      if (containsItem(source, target)) {
        debug.log("prevented container from being placed in a container it contains");
        return;
      }

      this._removeItemFromContainer(source);

      const bundle = foundry.utils.deepClone(target.data.data.itemList) || [];
      debug.log("bundle", bundle);

      bundle.push(utilitiesManager.makeItemListRecord(source));
      source.containedIn = target;

      await source.update({
        'containedIn': target,
        'data.location.state': source.isEquipped ? 'carried' : source.data.data.location.state
      });
      await target.update({ 'data.itemList': bundle });

    } else if ((source.inContainer && target.inContainer != source.inContainer)) {
      // dropped on item that isnt in same container as source, remove us from this container
      this._removeItemFromContainer(source);
    }

    // else {
    //   // Perform the sort
    //   const sortUpdates = SortingHelpers.performIntegerSort(source, { target: target, siblings });
    //   const updateData = sortUpdates.map(u => {
    //     const update = u.update;
    //     update._id = u.target.data._id;
    //     return update;
    //   });
    //   // Perform the update
    //   return this.actor.updateEmbeddedDocuments("Item", updateData);
    // }

    if (target) {
      const sortUpdates = SortingHelpers.performIntegerSort(source, { target: target, siblings });
      const updateData = sortUpdates.map(u => {
        const update = u.update;
        update._id = u.target.data._id;
        return update;
      });
      // Perform the update
      return this.actor.updateEmbeddedDocuments("Item", updateData);
    }
    // end _onSortItem
  }

  /**
   * Remove a contained item from container
   *
   * @param {*} item
   */
  async _removeItemFromContainer(item) {
    if (item.inContainer && item.containedIn) {
      const containedIn = item.containedIn;
      const newBundle = containedIn.data.data.itemList.filter((sub) => { return sub.id != item.id });
      delete item.containedIn;
      await containedIn.update({ 'data.itemList': newBundle });
    }
  }

  //for  lootable sheet 
  get canLoot() {
    // add check to see if game.user has permissions?
    return this.actor.isLootable && !this.actor.isOwner;
  }

  get title() {
    if (this.canLoot) {
      const actorName = this.token?.name ?? this.actor.name;
      if (this.actor.isDead) {
        return `${actorName} [DEAD]`; // `;
      } else {
        return actorName;
      }
    }
    return super.title;
  }

  /* -------------------------------------------- */

  /**
   * 
   * Populate Ability score and Save labels
   * 
   * @param {*} data 
   */
  _prepareAbilityAndSaveLabels(data) {
    // console.log("actor-sheet.js _prepareAbilityAndSaveLabels", "data", data)
    // ability labels
    for (let [key, abil] of Object.entries(data.data.abilities)) {
      abil.label = game.i18n.localize(data.config.abilitiesShort[key])
      abil.labelExtended = game.i18n.localize(data.config.abilities[key])
    }

    // save labels
    for (let [key, sav] of Object.entries(data.data.saves)) {
      // console.log("_prepareAbilityAndSaveLabels key", key)
      // console.log("_prepareAbilityAndSaveLabels data.config.saves[key]", data.config.saves[key])
      sav.label = game.i18n.localize(data.config.saves[key])
    }
  }
  /**
   * 1# Set dynamic data for level/xp/xpneeded for display
   * 
   * 2# Calculate max hp from class(s)
   * 
   * @param {*} data 
   */
  _prepareClassData(data) {
    // console.log("actor-sheet.js _prepareClassData data", data)
    const activeClassCount = Object.values(data.actor.data.data.activeClasses).length;
    if (activeClassCount) { // unless n/pc has a class we dont mess with this
      // let className = "";
      // let levelName = "";
      const hpMaxOrig = data.data.attributes.hp.max;

      data.data.attributes.hp.max = data.data.attributes.hp.base || 0;
      data.actor.data.data.classes.forEach((classEntry) => {
        // className += (className.length ? `/${classEntry.name}` : classEntry.name);
        // console.log("actor-sheet.js _prepareClassData", "classEntry", classEntry);
        // const maxLevel = classEntry.data.data.advancement.length ? classEntry.data.data.advancement[classEntry.data.data.advancement.length - 1].level : 0;
        // levelName += (levelName.length ? `/${maxLevel}` : maxLevel);
        Object.values(classEntry.data.data.advancement).forEach((entry, index) => {
          // console.log("actor-sheet.js _prepareClassData entry", entry);
          classEntry.classDetails = {
            "level": index + 1,
            "xp": classEntry.xp || 0,
            "neededxp": classEntry.data.data.ranks[index]?.xp || 0
          }
          const addHP = activeClassCount > 0 ? Math.ceil(entry.hp / activeClassCount) : entry.hp;

          // calculate con bonus
          const conScore = data.data.abilities.con.value;
          const lastHDLevel = classEntry.data.data.features.lasthitdice;
          const conBonus = game.osric.config.constitutionTable[conScore][0][0];
          let conBonusWarrior = game.osric.config.constitutionTable[conScore][0][1];
          if (!conBonusWarrior) conBonusWarrior = conBonus;
          const hpBonus = classEntry.data.data.features.bonuscon ? conBonusWarrior : conBonus
          // console.log("actor-sheet.js _prepareClassData entry", { conScore, lastHDLevel, conBonus, conBonusWarrior, hpBonus });
          data.data.attributes.hp.max += (addHP + (Math.ceil(hpBonus / activeClassCount)));
        });
      });

      // if hp.max changed adjust value for that change
      if (data.data.attributes.hp.max > hpMaxOrig) {
        const diff = data.data.attributes.hp.max - hpMaxOrig;
        if (diff != 0) {
          data.data.attributes.hp.value += diff;
        }
      }
      // if current hp is greater than max now, adjust to current max.
      if (data.data.attributes.hp.value > data.data.attributes.hp.max) {
        data.data.attributes.hp.value = data.data.attributes.hp.max;
      }

      // data.data.classname = `${className} ${levelName}`;
    }


    data.data.backgroundname = this.actor.data.data.backgrounds.map(c => c.name).join("/");
    data.data.racename = this.actor.data.data.races.map(c => c.name).join("/");
    // set "class #level" name
    data.data.classname = this.actor.data.data.classes.map(c => {
      return [c.name, c.data.data.advancement.length].filterJoin(" ");
    }).join("/");
  }

  /**
   * 
   * Create a "matrix" array for display in the actor-sheet
   * 
   * @param {*} data 
   */
  _prepareMatrix(data) {
    const thaco = parseInt(data.data.attributes.thaco.value);
    // debug.log("_prepareMatrix", { data, thaco })
    const hits = [];
    for (let i = 10; i > -11; i--) {
      hits.push({ ac: i, hit: thaco - i });
    }
    data.data.matrix = hits;
    // debug.log("_prepareMatrix", { hits })
  }

  /**
   * 
   * populate variables used to indicate proficiency
   * 
   * @param {*} data 
   */
  _prepareWeaponProficiencyIndicator(data) {

    let profWeapons = {};
    for (const profItem of data.data.proficiencies) {
      for (const weapon of Object.values(profItem.data.data.appliedto)) {
        profWeapons[weapon.id] = weapon.id;
      }
    } // end profs check
    for (const weap of data.data.weapons) {
      let prof = false;
      if (profWeapons[weap.id]) {
        weap.data.data.proficient = true;
      }
      weap.update({ 'data.proficient': prof });
    }

    // debug.log("actor-sheet.js _prepareWeaponProficiencyIndicator", [profWeapons, data])
  }

  /**
   * initialize the formula evaluations of actions on items held for QOL view
   */
  async _prepareActionItems() {
    for (const item of this.actor.items) {
      await actionManager.populateFormulaEvals(item, item.data.data.actions);
    }
  }


  /**
   * 
   * data for memslots we only need if we have a sheet populated
   * 
   * @param {*} data 
   */
  async _prepareMemorization(data) {
    for (const spellType of ['arcane', 'divine']) {
      if (data.data.memorizations[spellType]) {
        for (let level = 0; level < data.data.memorizations[spellType].memslots.length; level++) {
          for (let slot = 0; slot < Object.values(data.data.memorizations[spellType].memslots[level]).length; slot++) {
            const spellId = data.data.memorizations[spellType].memslots[level][slot].id;
            if (spellId) {
              let spellItem = this.actor.getEmbeddedDocument("Item", spellId)
              // if (!spellItem) spellItem = game.items.get(spellId);
              if (!spellItem) spellItem = await utilitiesManager.getItem(spellId);
              if (spellItem) data.data.memorizations[spellType].memslots[level][slot].spellItem = spellItem;
            }
          }
        }
      }
    }
  }

  // TODO implement this...
  /**
   * Used for added edit/delete context menu to items
   * 
   */
  itemContextMenu = [
    {
      name: "Edit",
      icon: '<i class="fas fa-edit"></i>',
      callback: element => {
        const item = this.actor.items.get(element[0].dataset.id);
        item.sheet.render(true);
      }
    },
    {
      name: "Delete",
      icon: '<i class="fas fa-trash"></i>',
      callback: element => {
        // console.log("actor-sheet.js itemContextMenu", element)
        this.actor.deleteEmbeddedDocuments("Item", [element[0].dataset.id]);
      }
    }
  ]


  _onItemSummary(event) {
    // TODO this is not implemented yet.

    // event.preventDefault();
    // let li = $(event.currentTarget).parents(".item");
    // let item = this.actor.items.get(li.data("id"));
    // let description = TextEditor.enrichHTML(item.data.data.description);

    // console.log("actor-sheet.js _onItemSummary", { event, li, item, description })
    // // Toggle summary
    // if (li.hasClass("expanded")) {
    //   let summary = li.parents(".item-entry").children(".item-summary");
    //   summary.slideUp(200, () => summary.remove());
    //   console.log("actor-sheet.js _onItemSummary summary", { summary })
    // } else {
    //   // Add item tags
    //   let div = $(
    //     `<div class="item-summary">${description}</div>`
    //   );
    //   li.parents(".item-entry").append(div.hide());
    //   div.slideDown(200);
    //   console.log("actor-sheet.js _onItemSummary summary", { div })
    // }
    // li.toggleClass("expanded");
  }

  /** @override */
  activateListeners(html) {
    super.activateListeners(html);

    // allow drag/drop of token from npc-sheet to link
    let _dragLinkHandler = event => {
      event.dataTransfer.setData("text/plain", JSON.stringify({
        type: 'Actor',
        pack: this.actor.pack,
        id: this.actor.id,
      }));
    };
    html.find('#drag-link').each((i, draglink) => {
      draglink.setAttribute("draggable", true);
      draglink.addEventListener("dragstart", _dragLinkHandler, false);
    });

    // Everything below here is only needed if the sheet is editable
    if (!this.options.editable && !this.actor.isLootable) return;

    // Item Dragging
    let _dragHandler = ev => this._onDragItemStart(ev);
    html.find('li.item').each((i, li) => {
      // debug.log("actor-sheet.js _dragHandler", [li])
      li.setAttribute("draggable", true);
      li.addEventListener("dragstart", _dragHandler, false);
    });
    html.find('li.coin-loot').each((i, li) => {
      // debug.log("actor-sheet.js _dragHandler", [li])
      li.setAttribute("draggable", true);
      li.addEventListener("dragstart", _dragHandler, false);
    });

    //moved to actor-sheet-lootable.js 
    // html.find("button.share-looted-coins").on("click", (async (event) => {
    //   debug.log("actor-sheet.js activateListeners button.share-looted-coins");
    //   if (await dialogManager.dialogConfirm()) {
    //     utilitiesManager.runAsGM({
    //       operation: 'partyShareLootedCoins',
    //       user: game.user.id,
    //       sourceTokenId: this.actor.token.id,
    //     });
    //   } else {
    //     debug.log("actor-sheet.js activateListeners FALSE CONFIRM");
    //   }
    // }));
    // html.find(".share-looted-coins").click(async (event) => {
    //   if (await dialogManager.dialogConfirm()) {
    //     utilitiesManager.runAsGM({
    //       operation: 'partyShareLootedCoins',
    //       user: game.user.id,
    //       sourceTokenId: this.actor.token.id,
    //     });
    //   } else {
    //     debug.log("actor-sheet.js activateListeners FALSE CONFIRM");
    //   }
    //   // game.party.shareLootedCoins(this.actor);
    // });

    // implement this for collapsable lists?
    // html.find(".category .item-titles .item-caret").click((event) => this._onCategory(event));

    // html.find(".spell-block .memspell-select").click((event) => this._onMemorizationSelect(event));

    // owner specific listeners
    if (this.actor.isOwner) {

      html.find(".actor-longrest").click(async (event) => {
        if (await dialogManager.dialogConfirm('Perform long rest?', 'Rest')) {
          this.actor.longRest();
        }
      });

      html.find(".roll-initiative").click((event) => this._initiativeRoll(event));

      //TODO switch to a non-jquery for all the event listeners at some point
      // html[0].querySelector(".item .item-name").addEventListener("click", event => this._onItemSummary(event));
      html.find(".item .item-name").click((event) => this._onItemSummary(event));

      html.find('button.apply-experience').on("click", this._applyExperience.bind(this));

      // mouseover/out
      html.find('.reveal-hidden').on("mouseover mouseout", this._onToggleHidden.bind(this));

      // Add Inventory Item
      html.find('.item-create').click(this._onItemCreate.bind(this));
      // click add for missing weapon prof in action tab
      html.find('.click-prof-missing').click(this._onMissingProficiency.bind(this));

      // Update Inventory Item
      html.find('.item-edit').click(ev => {
        const li = $(ev.currentTarget).parents(".item");
        // const item = this.actor.items.get(li.data("id"));
        const item = this.actor.getEmbeddedDocument("Item", li.data("id"));
        if (!item) {
          ui.notifications.error(`Item cannot be found in inventory.`)
          return;
        }
        item.sheet.render(true);
      });

      // item-view, used for pack items in memorization-slots
      html.find('.item-view').click(async (ev) => {
        const li = $(ev.currentTarget).parents(".item");
        const item = await utilitiesManager.getItem(li.data("id"));
        if (!item) {
          ui.notifications.error(`Item cannot be found in world inventory.`)
          return;
        }
        item.sheet.render(true);
      });

      html.find('.item-delete').click(event => this._confirmItemDelete(event));

      // Rollable abilities.
      html.find('.ability-check').click(diceManager.rollAbility.bind(this));
      html.find('.save-check').click(diceManager.rollSave.bind(this));
      // html.find('.skill-check').click(this._rollSkillCheck.bind(this));

      // Roll handlers, click handlers, etc. would go here.
      html.find('.spellCard-roll').click(this._itemChatRoll.bind(this));
      html.find('.chatCard-roll').click(this._itemChatRoll.bind(this));
      // direct action roll
      html.find('.actionCard-roll').click(this._actionChatRoll.bind(this));

      // Active Effect management
      //TODO switch to a non-jquery for all the event listeners at some point
      // html[0].querySelector(".effect-control").addEventListener("click", ev => onManageActiveEffect(ev, this.document));
      html.find(".effect-control").click(ev => onManageActiveEffect(ev, this.document));

      // memorization controls
      html.find('.memorization-controls').click(this.memorizationControl.bind(this));
      html.find('.memspell-select').change(this._onSelectedSpell.bind(this));
      // this is no longer used in favor of combo box selection
      // html.find('.memorization-slot-empty').on("drop", this._onDropSpell.bind(this));


      // management links for action data
      html.find('.action-controls').click(this._onManage_action.bind(this));

      // management of class options
      html.find('.class-control').click(this._classControl.bind(this));

      html.find(".weapon-metal-controls").click(this._manageWeaponMetals.bind(this));

      html.find('.item-location-controls').click(this._itemLocationControls.bind(this));
      html.find('.item-image').click(event => this.onItemImageClicked(event, html));

      new ContextMenu(html, ".weapon-card", this.itemContextMenu);

    } // end was owner


    // html.find('.memorization-spelllist-refresh').click(async (ev) => {
    //   if (game.user.isGM || this.actor.isOwner) {
    //     this._prepareSpellsByLevel(this.actor.data);
    //     this._prepareMemorizationSlotData(data);
    //   }
    // });


  }

  // _onCategory(event) {
  //   let items = $(event.currentTarget.parentElement.parentElement).children(
  //     ".item-list"
  //   );
  //   if (items.css("display") == "none") {
  //     let el = $(event.currentTarget).find(".fas.fa-caret-right");
  //     el.removeClass("fa-caret-right");
  //     el.addClass("fa-caret-down");
  //     items.slideDown(200);
  //   } else {
  //     let el = $(event.currentTarget).find(".fas.fa-caret-down");
  //     el.removeClass("fa-caret-down");
  //     el.addClass("fa-caret-right");
  //     items.slideUp(200);
  //   }
  // }

  /* -------------------------------------------- */

  /**
   * When an item is dragged we populate data for the transfer
   * 
   * @param {*} event 
   */
  async _onDragItemStart(event) {
    debug.log("actor-sheet.js _onDragItemStart", [event]);
    const rootAttr = event.currentTarget.getAttribute("root");
    const element = event.currentTarget;
    const li = element.closest("li");
    const itemId = li.dataset.id;
    const itemUuid = li.dataset.uuid;
    const type = li.dataset.type;
    const currencyType = li.dataset.currency;
    const currencyCount = li.dataset.count;
    const owned = ((li.dataset?.owned === 'true') || false);
    const loot = ((li.dataset?.loot === 'true') || false);

    // specific to memslots
    const controlType = li.dataset.controlType;
    const index = li.dataset.index;
    const level = li.dataset.level;

    debug.log("actor-sheet.js _onDragItemStart", { itemId, itemUuid, type, owned });

    if (controlType === 'memorization') {
      // ui.notifications.warn(`Memorization slots are not currently able to be set as macros.`);
      const itemSource = owned ? await this.actor.getEmbeddedDocument("Item", itemId) : await utilitiesManager.getItem(itemId);//await this.actor._getSpellById(game.osric.library.spells[type].all, itemId);
      const item = itemSource.toObject();

      event.dataTransfer.setData("text/plain", JSON.stringify({
        type: "Memorization",
        actorId: this.actor.id,
        data: {
          type: type,
          index: index,
          level: level,
          img: item.img,
          name: item.name,
        },
        root: rootAttr
      }));

    } else {
      debug.log("actor-sheet.js _onDragItemStart", { itemId });
      if (itemId) {
        const itemSource = this.actor.getEmbeddedDocument("Item", itemId);
        if (itemSource) {
          const droppedItem = itemSource.toObject();
          debug.log("actor-sheet.js droppedItem", { droppedItem })
          event.dataTransfer.setData("text/plain", JSON.stringify({
            type: "Item",
            id: itemSource.id,
            loot: loot,
            actorId: this.actor.id,
            actorUuid: this.actor.uuid,
            tokenId: this.actor?.token?.id,
            sceneId: this.actor?.token?.parent.documentName === 'Scene' ? this.actor.token.parent.id : '',
            data: droppedItem,
            itemUuid: itemSource.uuid,
            itemId: itemSource.id,
            root: rootAttr
          }));
        }
      } else if (currencyType && currencyCount) {
        event.dataTransfer.setData("text/plain", JSON.stringify({
          type: "Coin",
          loot: loot,
          actorId: this.actor.id,
          actorUuid: this.actor.uuid,
          tokenId: this.actor?.token?.id,
          sceneId: this.actor?.token?.parent?.documentName === 'Scene' ? this.actor.token.parent.id : '',
          currencyCount: currencyCount,
          currencyType: currencyType,
        }));
      }
    }
  }

  /**
   * 
   * Actor applies applyxp to classes
   * 
   * @param {*} event 
   */
  async _applyExperience(event) {
    const xpToApply = this.actor.data.data.applyxp;
    const xp = this.actor.data.data.xp;
    const classCount = this.actor.getActiveClassCount();
    if (xpToApply > 0 && classCount > 0) {
      const xpPerClass = Math.round(xpToApply / classCount);
      this.actor.data.data.classes.forEach((classEntry) => {
        // const classSource = this.items.get(classEntry.id);
        if (classEntry.data.data.active) {
          const xpBonus = classEntry.data.data.xpbonus;
          // calculate for bonus/penalty xp for this class
          const xpModifiedPerClass = xpBonus ? xpPerClass + Math.round(xpPerClass * (xpBonus * .01)) : xpPerClass;
          const newXPTotal = classEntry.data.data.xp + xpModifiedPerClass;
          classEntry.update({ 'data.xp': newXPTotal });
          let chatData = {
            content: `
                <div><h2>Applied Experience</h2></div>    
                <div>${this.actor.name} applied ${xpModifiedPerClass} experience to ${classEntry.name}</div>
            `,
            user: game.user.id,
            speaker: ChatMessage.getSpeaker({ actor: this.actor }),
            type: game.osric.const.CHAT_MESSAGE_TYPES.OTHER,
          };
          ChatMessage.create(chatData);

        }
      });
      // applyxp used, reset to 0
      this.actor.update({ 'data.applyxp': 0 });
    }
  }

  /**
     * Event triggered when a memorization spell slot drop down is selected
     * 
     * @param {*} event 
     */
  async _onSelectedSpell(event) {
    event.preventDefault()
    // console.log("actor-sheet.js _onSelectedSpell", { event });

    const element = event.currentTarget;
    const li = element.closest("li");
    const dataset = li.dataset;
    const actor = this.actor;
    const spellId = element.value;
    debug.log("actor-sheet.js _onSelectedSpell", { event, element, dataset, spellId });

    const type = dataset.type;
    const level = dataset.level;
    const index = dataset.index; // use this to replace existing spell
    // console.log("actor-sheet.js", "_onSelectedSpell", { type, level, index });

    // get item id (spell) as item
    let campaignItem = false;
    let item = this.actor.getEmbeddedDocument("Item", spellId);
    // spell isnt local so we check the global list
    if (!item) {
      item = await utilitiesManager.getItem(spellId);// this.actor._getSpellById(game.osric.library.spells[type].all, spellId);
      campaignItem = true;
    }


    if (!item) {
      ui.notifications.error(`Unable to find spell item.`);
      return;
    }
    // console.log("actor-sheet.js _onSelectedSpell", { item });

    let memSlots = foundry.utils.deepClone(actor.data.data.spellInfo.memorization);
    if (!memSlots[type][level]) memSlots[type][level] = new Array();

    memSlots[type][level][index] = { name: item.name, level: level, img: item.img, cast: false, id: item.id, owned: item.isOwned };

    await this.actor.update({ "data.spellInfo.memorization": memSlots })
  }
  /**
   * 
   * Remove, reset events for memorization slots
   * 
   * @param {*} event 
   */
  async memorizationControl(event) {

    // console.log("actor-sheet.js", "memorizationControl", this);

    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;
    const actionToPerform = dataset.action;
    const li = element.closest("li");
    const type = li.dataset.type;
    const index = li.dataset.index;
    const level = li.dataset.level || 0;

    // console.log("actor-sheet.js", "memorizationControl", { element, dataset, li, level, index, type, actionToPerform });


    if (actionToPerform) {
      if (await dialogManager.dialogConfirm(`Are you sure you want to ${actionToPerform} this spell?`)) {
        let memSlots = foundry.utils.deepClone(this.actor.data.data.spellInfo.memorization);
        switch (actionToPerform) {
          case "remove":
            memSlots[type][level][index] = {
              name: null,
              img: null,
              id: null,
              cast: false,
              level: level
            };
            break;

          case "toggle":
            memSlots[type][level][index].cast = !memSlots[type][level][index].cast;
            break;
        }
        await this.actor.update({ "data.spellInfo.memorization": memSlots })
      }
    }
  }

  /**
   * 
   * Catch a dropped spell ontop of a memorization window to allow memorization
   * 
   * //TODO remove this? We use select method not - no longer used with combo box spell selection
   * 
   * @param {*} event 
   */
  async _onDropSpell(event) {
    event.preventDefault();
    event.stopPropagation();
    const element = event.currentTarget;
    const li = element.closest("li");
    // const dataset = element.dataset;
    const dataset = li.dataset;
    const actor = this.actor;

    const type = dataset.type;
    const level = dataset.level;
    const index = dataset.index; // use this to replace existing spell
    // console.log("actor-sheet.js _onDropSpell", { type, level, index });

    let data;
    try {
      data = JSON.parse(event.originalEvent.dataTransfer.getData('text/plain'));
      if (data.type !== "Item") return;
    }
    catch (err) {
      console.log(`onDropSpell error ${err}`);
      return false;
    }

    const item = data.data;

    const spellType = item.data.type.toLowerCase();
    if (item && parseInt(level) === item.data.level && spellType === type) {
      let memSlots = foundry.utils.deepClone(actor.data.data.spellInfo.memorization);
      if (!memSlots[type][level]) memSlots[type][level] = new Array();
      memSlots[type][level][index] = { name: item.name, level: level, img: item.img, cast: false, id: item._id };
      await this.actor.update({ "data.spellInfo.memorization": memSlots })
    } else if (item) {
      if (parseInt(level) != item.data.level) ui.notifications.error(`Level ${item.data.level} is not a valid spell level for this slot.`);
      if (spellType !== type) ui.notifications.error(`${spellType} is not a valid type for this slot.`);
    } else {
      console.log("actor-sheet.js _onDropSpell ERROR", { item, level, type });
    }

  }


  /**
   * Handle creating a new Owned Item for the actor using initial data defined in the HTML dataset
   * 
   * Used when they click the "new item" from inventory lists.
   * 
   * @param {Event} event   The originating click event
   * @private
   */
  async _onItemCreate(event) {
    event.preventDefault();
    // console.log("actor-sheet.js _onItemCreate event", event);
    const header = event.currentTarget;
    // Get the type of item to create.
    const type = header.dataset.type;
    // Initialize a default name.
    const name = `New ${type.capitalize()
      }`;
    //const bNPC = (this.actor.data.type === 'npc');

    debug.log("actor-sheet.js _onItemCreate event", { header, type });

    //const name = game.i18n.format(OSRIC.NewItem, {itemType: type.capitalize()})
    // Prepare the item object.
    const itemData = {
      name: name,
      type: type,
    };
    // console.log("actor-sheet.js _onItemCreate itemData", itemData);
    const items = await this.actor.createEmbeddedDocuments("Item", [itemData]);
    // open up the item when it's made
    items[0].sheet.render(true);
  }

  /**
   * 
   * one click add prof for weapon in actions tab w/o proficiency
   * 
   * @param {*} event 
   */
  async _onMissingProficiency(event) {
    event.preventDefault();
    const element = event.currentTarget;
    const li = element.closest("li");
    const itemId = li.dataset.id;
    const itemSource = this.actor.getEmbeddedDocument("Item", itemId);
    if (itemSource) {
      if (await dialogManager.dialogConfirm(`Create proficiency for ${itemSource.name}?`, 'Auto-Create Weapon Proficiency')) {
        let itemData = {
          name: itemSource.name,
          type: 'proficiency',
          // img: CONFIG.OSRIC.icons.general.proficiency.weapon,
          data: {
            cost: 1,
            appliedto: [{ id: itemSource.id }],
            description: `Auto-created for ${itemSource.name}`,
          }
        };
        this.actor.createEmbeddedDocuments("Item", [itemData], { renderSheet: true });
      }
    }
  }


  /**
   * Confirm a click to delete item
   * @param {Event} event 
   */
  async _confirmItemDelete(event) {
    // console.log("actor-sheet.js", "_confirmItemDelete");
    const li = $(event.currentTarget).parents(".item");
    const item = this.actor.getEmbeddedDocument("Item", li.data("id"))
    if (await dialogManager.dialogConfirm(`<b>Delete ${item.name} ${item?.data?.data?.itemList?.length ? ' (and its contents)' : ''}</b><p/>Are you sure?`, 'Confirm Delete')) {
      this.actor.deleteEmbeddedDocuments("Item", [li.data("id")]);
    }

    // let d = new Dialog({
    //   title: game.i18n.localize('OSRIC.confirm'),
    //   content: game.i18n.localize('OSRIC.areyousure'),
    //   buttons: {
    //     yes: {
    //       icon: '<i class="fas fa-check"></i>',
    //       label: game.i18n.localize('OSRIC.yes'),
    //       callback: () => this._onItemDelete(event)
    //     },
    //     cancel: {
    //       icon: '<i class="fas fa-times"></i>',
    //       label: game.i18n.localize('OSRIC.cancel'),
    //     }
    //   },
    //   default: "cancel",
    //   //render: html => console.log("Register interactivity in the rendered dialog"),
    //   //close: html => console.log("This always is logged no matter which option is chosen")
    // });
    // d.render(true);
  }

  /**
   * Handle deleting of items
   * @param {Event} event 
   */
  _onItemDelete(event) {
    const li = $(event.currentTarget).parents(".item");
    // console.log("actor-sheet.js _onItemDelete", { li });
    // console.log("actor-sheet.js _onItemDelete li.data(id)", li.data("id"));
    this.actor.deleteEmbeddedDocuments("Item", [li.data("id")]);
    li.slideUp(200, () => this.render(false));
  }

  async setItemLocationState(item, newState) {
    const locationState = game.osric.library.const.location;

    // If the item is a container, we need to set the state for everything under it too.
    if (item.contains) {
      // "Contained" items can't be equipped, so if that's the target state, make them carried instead.
      var containedItemState = newState == locationState.EQUIPPED ? locationState.CARRIED : newState;
      Promise.all(item.contains.map(i => this.setItemLocationState(i, containedItemState)));
    }

    await item.update({ 'data.location.state': newState });
  }


  /**
   * 
   * This is triggered when clicking the equip/carried/notcarried icon in inventory list
   * 
   * @param {*} event 
   */
  async _itemLocationControls(event) {
    // console.log("actor-sheet.js _itemLocationControls", { event });
    const li = $(event.currentTarget).parents(".item");
    const itemId = li.data("id");

    const item = this.actor.getEmbeddedDocument("Item", itemId)

    const carriedState = item.data.data.location.state;
    const locationState = game.osric.library.const.location;
    let newState = locationState.NOCARRIED;

    let containedItems = [];
    switch (carriedState) {

      case locationState.NOCARRIED:
        newState = locationState.CARRIED;
        break;

      case locationState.CARRIED:
        if (item.containedIn) {
          // cannot equip something in a bag
          newState = locationState.NOCARRIED;
        } else {
          newState = locationState.EQUIPPED;
        }
        break;
    }

    await this.setItemLocationState(item, newState);
    Hooks.call("updateItemLocationState", this.actor, item);
  }

  /**
   * 
   * This is triggered when clicking an item image
   * 
   * @param {*} event 
   */
  async onItemImageClicked(event, html) {
    let parentData = event.currentTarget.parentElement.dataset;
    if (parentData.type == "container") {
      const itemContainer = this.actor.getEmbeddedDocument("Item", parentData.id);
      const hiddenState = itemContainer.getFlag("osric", 'display.collapsedState') || 'block';
      const newState = hiddenState === 'none' ? 'block' : 'none';
      itemContainer.setFlag("osric", 'display.collapsedState', newState);
      // html.find(`.in-container[data-container-id='${parentData.id}']`).toggle();
      // debug.log("actor-sheet.js onItemImageClicked", { itemContainer, hiddenState, newState, parentData }, parentData.id)
    }
  }

  /**
   * 
   * Add/remove weapon-metals entries on npcs (silver/iron/cold-iron)
   * 
   * @param {*} event 
   */
  async _manageWeaponMetals(event) {
    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;
    const action = dataset.action;

    const metalBundle = foundry.utils.deepClone(Object.values(this.actor.data.data.resistances.weapon.metals) || []);
    switch (action) {
      case 'create':
        metalBundle.push({
          type: 'Silver',
          protection: 'full',
        });
        await this.actor.update({ 'data.resistances.weapon.metals': metalBundle });
        break;

      case 'remove':
        const li = element.closest("li");
        const index = li.dataset.index;
        metalBundle.splice(index, 1);
        await this.actor.update({ 'data.resistances.weapon.metals': metalBundle });
        break;
    }

  }

  /**
   * 
   * Clicking a use action button from Actions tab to generate chatCard with options
   * 
   * @param {*} event 
   */
  async _actionChatRoll(event) {
    debug.log("actor-sheet.js _actionChatRoll", { event });

    // debug.log("actor-sheet.js _actionChatRoll this", this)
    const actionGroup = event.currentTarget.closest("li.action-header").dataset.actionGroup;
    const li = event.currentTarget.closest("li");
    const itemId = li.dataset.sourceitemId;

    // debug.log("actor-sheet.js _actionChatRoll", { li, actionGroup }, li.dataset);

    let item;
    if (itemId) {
      item = this.actor.getEmbeddedDocument("Item", itemId);
    }

    let data = undefined;
    if (actionGroup) {
      data = {
        actionGroup: actionGroup,
        type: 'action',
        item: item,
      }
    }

    const actionSource = item ? item : this.actor;

    // console.log("actor-sheet.js _actionChatRoll item", item);
    // console.log("actor-sheet.js _actionChatRoll actionSource", actionSource);
    this.actor._chatRoll(data, actionSource);
  }


  /**
   * Handle clickable items (spell slots or weapons) from Actions tab on npc/character sheet
   * 
   * @param {Event} event   The originating click event
   * @private
   */
  async _itemChatRoll(event) {
    debug.log("actor-sheet.js _itemChatRoll", event);

    const itemID = event.currentTarget.closest(".item").dataset.id;
    const itemIdPath = event.currentTarget.closest(".item");
    let slotIndex, slotType, slotLevel = undefined;

    if (event.currentTarget.closest(".memorization-slot")) {
      slotIndex = event.currentTarget.closest(".memorization-slot").dataset.index || undefined;
      slotType = event.currentTarget.closest(".memorization-slot").dataset.type || undefined;
      slotLevel = event.currentTarget.closest(".memorization-slot").dataset.level || undefined;
    }

    let data = undefined;
    let item = this.actor.items.get(itemID);

    if (slotType) {
      // if spell not in inventory, check global
      if (!item) {
        // item = await this.actor._getSpellById(game.osric.library.spells[slotType].all, itemID);
        item = await utilitiesManager.getItem(itemID);
      }

      if (!item) {
        ui.notifications.error(`Spell item is no longer present in this slot.`, { permanent: true });
        return;
      } else {
        data = {
          event: event,
          slotIndex: slotIndex,
          slotType: slotType,
          slotLevel: slotLevel,
          item: item,
          sourceActor: this.actor,
          sourceToken: this.token,
          actions: item.data.data.actions
        }
      }
    } else {
      data = {
        event: event,
        item: item,
        sourceActor: this.actor,
        sourceToken: this.token,
        actions: this.actor.data.data.actions
      }
    }

    // console.log("actor-sheet.js _itemChatRoll", { item });
    if (item.type === 'weapon') {
      // dialog for weapon use
      this.actor._makeAttackWithItem(event, item);
    } else {
      // chatCard for actions/etc
      item._chatRoll(data);
    }

  }

  /**
   * Toggle hidden controls on mouseover event.
   * 
   * @param {Event} event 
   */
  _onToggleHidden(event) {
    const li = event.currentTarget.closest("li");
    let hidden = event.currentTarget.getElementsByClassName('item-control');
    if (!hidden.length) {
      // we look for li's parent and then from there look for item-control otherwise
      hidden = li.parentNode.getElementsByClassName('item-control');
    }
    $.each(hidden, function (index, value) {
      $(value).toggleClass('hidden');
    });
  }


  /**
   * This manages the events tied to action edit/add/remove/etc
   * 
   * @param {*} event 
   */
  async _onManage_action(event) {
    // console.log("actor-sheet.js _onManage_action", { event });

    event.preventDefault();
    const element = event.currentTarget;
    // const item = this.object;
    const dataset = element.dataset;
    const actionToPerform = dataset.action;
    const li = element.closest("li");
    let index = 0;
    let itemId;
    let actionGroup;
    if (li) {
      index = li.dataset.id;
      itemId = li.dataset.sourceitemId;
      actionGroup = li.dataset.actionGroup || "";
    }
    let item = itemId ? this.actor.getEmbeddedDocument("Item", itemId) : undefined;
    let sourceObject = item ? item : this.actor;
    return actionManager.onManage_action(sourceObject, index, actionToPerform, actionGroup);
  }

  /**
   * 
   * controls to manage class on an actor-sheet
   * 
   * @param {*} event 
   */
  async _classControl(event) {
    // debug.log("actor-sheet.js _classControl", { event })
    event.preventDefault();

    const element = event.currentTarget;
    const dataset = element.dataset;
    const actionToPerform = dataset.action;
    const itemId = element.closest("li")?.dataset.id || undefined;
    const actor = this.actor;

    // const itemId = element.closest("li")?.dataset.id || undefined;
    const sourceClass = this.actor.items.get(itemId);
    // console.log("actor-sheet.js _classControl", { event, element, actionToPerform, itemId, actor, sourceClass });

    if (await dialogManager.dialogConfirm(`${(actionToPerform === 'addlevel' ? 'Add' : 'Remove')} level for ${sourceClass.name} ? `)) {

      debug.log("actor-sheet.js _classControl dialogConfirm", { actionToPerform })
      switch (actionToPerform) {

        case "addlevel":
          this._addLevel(sourceClass);
          break;

        case "removelevel":
          this._removeLevel(sourceClass);
          break;

        default:
          ui.notifications.warn(`actor-sheet.js _classControl INVALID ACTION: ${actionToPerform}`)
          debug.log("actor-sheet.js _classControl INVALID ACTION", { actionToPerform, element, dataset })
          break;

      }

    } else {
      debug.log("actor-sheet.js _classControl FALSE CONFIRM");
    }
  }

  async _addLevel(sourceClass) {
    // console.log("actor-sheet.js _addLevel", sourceClass);
    this._updateForLevelChange(sourceClass, true);
  }

  async _removeLevel(sourceClass) {
    // console.log("actor-sheet.js _removeLevel", sourceClass);
    this._updateForLevelChange(sourceClass, false);
  }

  async _updateForLevelChange(sourceClass, levelup, processingDrop = false) {
    // the advancement records from all level ups
    let advancementBundle = Object.values(foundry.utils.deepClone(sourceClass.data.data.advancement));
    // the record we store on the class item to track what happened in this level
    let advancement = levelup ? {} : advancementBundle[advancementBundle.length - 1];
    const level = levelup ? advancementBundle.length + 1 : (advancementBundle[advancementBundle.length - 2].level || 1);
    const levelIndex = level - 1;
    advancement.level = level;

    const maxLevel = Object.values(sourceClass.data.data.ranks).length;
    const currentLevel = advancementBundle.length;

    if (levelup && (currentLevel >= maxLevel)) {
      ui.notifications.error(`Already highest level in "${sourceClass.name}".`);
    } else if (!levelup && currentLevel <= 1) {
      ui.notifications.error(`Already lowest level in "${sourceClass.name}".`);
    } else {
      // dataBundle, advancementBundle, advancement =
      //   this._reconfigureHealth(sourceClass, dataBundle, advancementBundle, advancement, levelup);
      await this._configureHealth(sourceClass, advancementBundle, advancement, levelup, processingDrop);
      // console.log("actor-sheet.js", "_updateForLevelChange dataBundle=--", duplicate(dataBundle));

      // set level to the new level or previous level depending on levelup
      // const level = levelup ? advancement.level : (advancementBundle[advancementBundle.length - 2].level || 1);
      // const levelIndex = level - 1;

      // pop last entry in advancement records if removing level
      if (!levelup) {
        advancementBundle.pop();
      } else {
        advancementBundle.push(advancement);
      }
      //this needs to be updated before updateFromClasses is run
      await sourceClass.update({ "data.advancement": advancementBundle });

      // update for classes data
      await this._updateFromClasses(level, levelIndex, sourceClass);
    }
  }

  /**
   * 
   * Update various features/attributes for class/level change
   * 
   * @param {*} levelIndex 
   * @param {*} sourceClass 
   * @param {*} dataBundle 
   * @param {*} advancement 
   */
  async _updateFromClasses(level, levelIndex, sourceClass, dataBundle) {

    this._reconfigureAcademics(sourceClass, level);
    this._reconfigureRacialsAndBackground(sourceClass, level);
    this._reconfigureSaves(levelIndex);
    // this needs to be updated before spells are reconfigured.
    // await this.actor.update({ "data": dataBundle });

    this._reconfigureAttributes();
    this._reconfigureSpellInfo();
  }

  /**
   * 
   * Configure health for level change
   * 
   * @param {*} sourceClass 
   * @param {*} advancementBundle 
   * @param {*} advancement 
   * @param {*} levelup 
   * @returns 
   */
  async _configureHealth(sourceClass, advancementBundle, advancement, levelup, processingDrop) {
    const currentRanks = Object.values(sourceClass.data.data.ranks);
    if (levelup) {
      // advancement.level = advancementBundle.length + 1;
      let activeClassCount = Object.values(this.actor.data.data.activeClasses).length;
      const deactiveClassCount = Object.values(this.actor.data.data.deactiveClasses).length;

      // console.log("actor-sheet.js _configureHealth", activeClassCount, deactiveClassCount);

      // if we're processing a class add from a new drag/dropped, we add 1 to the list.
      activeClassCount += processingDrop ? 1 : 0;

      if (advancement.level > 1 &&
        deactiveClassCount > 0 && this.actor.getMaxDeactiveLevel() > advancement.level) {
        // this is a dual class character that has not made it past previous class
        // so they do not get HD rolled
        advancement.hp = 0;
      } else {
        // if 1st level and more than 1 active class, and no deactive classes,
        // we must recalculate hit points for multiclassing
        // if (advancement.level === 1 && activeClassCount > 1 && !deactiveClassCount) {
        //   this._reconfigureMulticlassHealth(sourceClass, dataBundle);
        // }
        const levelIndex = advancement.level - 1;

        const hpFormula = currentRanks[levelIndex].hdformula;
        const roll = await new Roll(String(hpFormula), this.actor.getRollData()).roll({ async: true });
        let speaker = ChatMessage.getSpeaker({ actor: this.actor });
        // we calculate hp based on number classes/etc in _prepareClassData using the advancement[] array
        // const addHP = activeClassCount > 0 ? Math.ceil(roll.total / activeClassCount) : roll.total;
        const addHP = roll.total;
        // console.log("actor-sheet.js", "_configureHealth addHp=--", { addHP });

        const label = `Rolled ${addHP} hitpoints for ${sourceClass.name}`;
        roll.toMessage({ speaker: speaker, flavor: label }, {});

        // calculate hp on character in _prepareClassData 
        // dataBundle.attributes.hp.max += addHP;
        // dataBundle.attributes.hp.value = dataBundle.attributes.hp.max;

        // update item advancement records
        advancement.hp = addHP;
      }
    } else {
      if (advancementBundle.length) {
        const previousHP = advancementBundle[advancementBundle.length - 1].hp;
        let newMaxHP = this.actor.data.data.attributes.hp.max -= previousHP;
        let newValueHP = this.actor.data.data.attributes.hp.value;
        // dataBundle.attributes.hp.max -= previousHP;
        if (this.actor.data.data.attributes.hp.value > newMaxHP) {
          newValueHP = newMaxHP;
        }
        const updates = {
          'data.attributes.hp.max': newMaxHP,
          'data.attributes.hp.value': newValueHP,
        }
        this.actor.update(updates);
      }
    }

    // console.log("actor-sheet.js", "_configureHealth dataBundle=--", duplicate(dataBundle));
  }


  // as we calculate hp now in _prepareClassData we dont need this.

  // /**
  //  * 
  //  * IF multi-class character and level 1 we have to re-roll 
  //  * previous classes if adding another one.
  //  * 
  //  * @param {*} sourceClass 
  //  * @param {*} dataBundle 
  //  * @returns 
  //  */
  // async _reconfigureMulticlassHealth(sourceClass, dataBundle) {
  //   console.log("actor-sheet.js", "_reconfigureMulticlassHealth", { sourceClass, dataBundle });
  //   const currentRanks = Object.values(sourceClass.data.data.ranks);
  //   const activeClassCount = Object.values(this.actor.data.classes).length + 1; // we're adding a class, so add 1
  //   // reset health to zero, multi-classing (more than 1 class, and level 1)
  //   dataBundle.attributes.hp.max = 0;
  //   dataBundle.attributes.hp.value = 0;

  //   // go through previous classes and reset health rolls since we're multiclass
  //   this.actor.data.classes.forEach(async (classEntry) => {
  //     if (classEntry.id !== sourceClass.id) {
  //       const otherClassSource = this.actor.items.get(classEntry.id);
  //       let thisAdvancementBundle = Object.values(duplicate(otherClassSource.data.data.advancement));
  //       // console.log("actor-sheet.js", "_reconfigureMulticlassHealth --2", duplicate(thisAdvancementBundle[0].hp));
  //       const previousHP = thisAdvancementBundle[0].hp || 1;
  //       let addHP = Math.ceil(previousHP / activeClassCount);
  //       console.log("actor-sheet.js", "_reconfigureMulticlassHealth reset health for class to", addHP, " from ", previousHP);
  //       dataBundle.attributes.hp.max += addHP;
  //       dataBundle.attributes.hp.value = dataBundle.attributes.hp.max;
  //       // set new hp
  //       thisAdvancementBundle[0].hp = addHP;
  //       console.log("actor-sheet.js", "_reconfigureMulticlassHealth", { classEntry, thisAdvancementBundle });
  //       await otherClassSource.update({ "data.advancement": thisAdvancementBundle });
  //     }
  //   });
  //   return dataBundle;
  // }

  /**
   * 
   * Reconfigure saves for class add/level changes
   * 
   * @param {*} levelIndex the index of the level to configure for (level-1)
   * @returns 
   */
  _reconfigureSaves(levelIndex) {
    let saves = {
      "paralyzation": {
        "value": 20
      },
      "poison": {
        "value": 20
      },
      "death": {
        "value": 20
      },
      "rod": {
        "value": 20
      },
      "staff": {
        "value": 20
      },
      "wand": {
        "value": 20
      },
      "petrification": {
        "value": 20
      },
      "polymorph": {
        "value": 20
      },
      "breath": {
        "value": 20
      },
      "spell": {
        "value": 20
      }
    };

    // check all active classes for save values for this level
    this.actor.data.data.classes.forEach((classEntry) => {
      for (let [key, saveType] of Object.entries(saves)) {
        const currentRanks = Object.values(classEntry.data.data.ranks);
        if (levelIndex <= currentRanks.length - 1) {
          const classSaveValue = currentRanks[levelIndex][key];
          if (saveType.value > classSaveValue) {
            saves[key].value = classSaveValue;
          }
        }
      };
    });

    // set new save values on character
    const saveBundle = foundry.utils.deepClone(this.actor.data.data.saves);
    for (let [key, cSaveType] of Object.entries(saveBundle)) {
      saveBundle[key].value = saves[key].value;
    };
    this.actor.update({ 'data.saves': saveBundle });
  }

  /**
   * 
   * Add/remove abilities/skills (class.data.data.itemList items) on this class for this level
   * 
   * Supports adding and removing if the levels change.
   * 
   * @param {*} sourceClass 
   * @param {*} dataBundle 
   * @param {*} levelIndex 
   * @returns 
   */
  async _reconfigureAcademics(source, level) {
    const actor = this.actor;
    debug.log("actor-sheet.js _reconfigureAcademics", { source, level, actor })
    // console.log("actor-sheet.js _reconfigureAcademics", { source, level })
    const addAbilities = [];
    const addAbilitiesIds = [];
    const removeAbilityIds = [];
    // check itemList on the class object to see if we have a skill/ability to add/remove at this level
    for (const subItem of source.data.data.itemList) {
      // debug.log("actor-sheet.js _reconfigureAcademics", { subItem })
      let abilityItem = this.actor.getEmbeddedDocument("Item", subItem.id);
      // debug.log("actor-sheet.js _reconfigureAcademics", { abilityItem })
      // we have ability and yet we're to low for it now
      if (abilityItem && subItem.level > level) {
        removeAbilityIds.push(subItem.id);
        // dont have ability but we can use it
      } else if (!abilityItem && (!subItem.level || subItem.level <= level)) {
        // const newAbility = game.items.get(subItem.id);
        // let newAbility = await utilitiesManager.getItem(subItem.id);
        // if (!newAbility) newAbility = await fromUuid(subItem.uuid);
        // get the source of the item
        // let newAbility = await fromUuid(subItem.uuid);
        let newAbility = await utilitiesManager.getItem(subItem.id);

        // class items do not have their sub-items added until proper level.
        // if (!newAbility && source.type === 'class') newAbility = await utilitiesManager.getItem(subItem.id);

        // debug.log("actor-sheet.js _reconfigureAcademics", { newAbility })
        if (newAbility) {
          const newAbilityData = foundry.utils.deepClone(newAbility.toObject());
          addAbilities.push(newAbilityData);
          addAbilitiesIds.push(newAbility.id);
        }
      }
    }

    // debug.log("actor-sheet.js _reconfigureAcademics", { addAbilities, removeAbilityIds })
    // add any abilities missing
    if (addAbilities.length) {
      this.actor.createEmbeddedDocuments("Item", addAbilities, { keepId: true });
      await dialogManager.dialogShowItems(null, addAbilitiesIds, `Added the following`, `Items Added`)
    }
    // remove any abilities we dont have
    if (removeAbilityIds.length) {
      this.actor.deleteEmbeddedDocuments("Item", removeAbilityIds);
      await dialogManager.dialogShowItems(null, removeAbilityIds, `Removed the following`, `Items Added`)
    }
  }

  /**
   * 
   * Update abilities/skills for race and background items
   * 
   * @param {*} level 
   */
  _reconfigureRacialsAndBackground(level) {

    for (const background of this.actor.data.data.backgrounds) {
      this._reconfigureAcademics(background, level);
    }

    for (const race of this.actor.data.data.races) {
      this._reconfigureAcademics(race, level);
    }
  }

  /**
   * 
   * Reconfigure attributes for class/level change
   * 
   * @param {*} dataBundle 
   * @param {*} levelIndex 
   * @returns 
   */
  async _reconfigureAttributes() {
    let ac = 10;
    let move = 0;
    let thaco = 20;

    this.actor.data.data.classes.forEach((classEntry) => {
      const currentRanks = Object.values(classEntry.data.data.ranks);
      const maxLevelIndex = classEntry.data.data.advancement.length - 1;
      if (maxLevelIndex >= 0) {
        if (currentRanks[maxLevelIndex].baseAC < ac) ac = currentRanks[maxLevelIndex].baseAC;
        if (currentRanks[maxLevelIndex].thaco < thaco) thaco = currentRanks[maxLevelIndex].thaco;
        if (currentRanks[maxLevelIndex].baseMove > move) move = currentRanks[maxLevelIndex].baseMove;
      }
    });

    // dataBundle.attributes.ac.value = ac;
    // dataBundle.attributes.thaco.value = thaco;
    // dataBundle.attributes.movement.value = move;

    const updates = {
      'data.attributes.ac.value': ac,
      'data.attributes.thaco.value': thaco,
      'data.attributes.movement.value': move,
    }

    await this.actor.update(updates);
  }

  /**
   * Recalculate all spell slots and cast level
   * 
   */
  async _reconfigureSpellInfo() {
    // console.log("actor-sheet.js _reconfigureSpellInfo", { dataBundle, levelIndex });
    let dataBundle = foundry.utils.deepClone(this.actor.data.data.spellInfo);
    for (const spellType of ['arcane', 'divine']) {
      // set spell cast level to 0
      dataBundle.level[spellType].value = 0;
      // iterate over each level of spell reset to 0

      Object.values(dataBundle.slots[spellType].value).forEach((value, spellLevel) => {
        dataBundle.slots[spellType].value[spellLevel] = 0;
      });
    }

    // go through each class and add in spell slots for levelIndex
    // this.actor.data.classes.forEach((classEntry) => {
    for (const classEntry of this.actor.data.data.classes) {
      const currentRanks = Object.values(classEntry.data.data.ranks);
      const maxLevelIndex = classEntry.data.data.advancement.length - 1;
      // if (levelIndex <= currentRanks.length - 1) {
      if (maxLevelIndex >= 0) {
        for (const spellType of ['arcane', 'divine']) {
          // set "effective cast level"
          if (dataBundle.level[spellType].value < currentRanks[maxLevelIndex].casterlevel[spellType]) {
            dataBundle.level[spellType].value = currentRanks[maxLevelIndex].casterlevel[spellType];
          }

          // iterate over each level of spell and add slots in total
          // Object.values(dataBundle.slots[spellType].value).forEach((value, spellLevel) => {
          // for (const fuckoff of Object.values(dataBundle.slots[spellType].value)((value, spellLevel) => {
          for (let spellLevel = 0; spellLevel < Object.values(dataBundle.slots[spellType].value).length; spellLevel++) {
            dataBundle.slots[spellType].value[spellLevel] += currentRanks[maxLevelIndex][spellType][spellLevel];
          }

        }
      }

    }

    await this.actor.update({ "data.spellInfo": dataBundle });
  }

  async handleDroppedBundle(bundle) {
    await this.handleCurrencyCopy(bundle.data.data.currency);
    let itemList = bundle.data.data.itemList;
    if (itemList.length) {
      let itemsData = await Promise.all(itemList.map(async (i) => {
        return {
          item: await utilitiesManager.getItem(i.id),
          quantity: i.count
        }
      }));
      itemsData = itemsData.filter(i => i.item); // remove undefined/null
      await this.handleItemsCopy(itemsData);
    }
  }

  async handleDroppedLootable(lootable) {
    await this.handleCurrencyCopy(lootable.data.data.currency);
    let itemsData = lootable.data.data.inventory.map(i => {
      return {
        item: i,
        quantity: i.data.data.quantity
      }
    });
    await this.handleItemsCopy(itemsData);
  }

  async handleItemsCopy(itemsData) {
    const createSubItems = [];
    if (itemsData.length) {
      itemsData.map(i => {
        const newItemData = foundry.utils.deepClone(i.item.toObject());
        // set the number of items
        newItemData.data.quantity = parseInt(i.quantity);
        if (newItemData) createSubItems.push(newItemData);
      });

      if (createSubItems.length) {
        await this.actor.createEmbeddedDocuments("Item", createSubItems);
      }
    }
  }

  async handleCurrencyCopy(currency) {
    Object.keys(currency).forEach(coin => {
      if (currency[coin] > 0) {
        let currentCoin = parseInt(this.actor.data.data.currency[coin]);
        if (isNaN(currentCoin)) {
          currentCoin = 0;
        }
        this.actor.update({ [`data.currency.${coin}`]: (currentCoin + parseInt(currency[coin])) });
      }
    });
  }

} // end actor-sheet
