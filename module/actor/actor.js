import { OSRIC } from '../config.js';
import * as effectManager from "../effects.js";
import * as action from "../apps/action.js";
/**
 * Extend the base Actor entity by defining a custom roll data structure which is ideal for the Simple system.
 * @extends {Actor}
 */
export class OSRICActor extends Actor {

  chatTemplate = {
    "action": "systems/osric/templates/parts/chat/chatCard-action.hbs"
  }

  /**
   * Augment the basic actor data with additional dynamic data.
   */
  prepareData() {
    super.prepareData();

    const actorData = this.data;
    const data = actorData.data;
    data.config = CONFIG.OSRIC;
    const flags = actorData.flags;


    // Make separate methods for each Actor type (character, npc, etc.) to keep
    // things organized.
    // if (actorData.type === 'character') this._prepareCharacterData(actorData);
    this._prepareCharacterData(actorData);
  }

  /**
   * Prepare Character type specific data
   */
  _prepareCharacterData(actorData) {
    const data = actorData.data;

    // actor.data.spellInfo.{arcane|divine}
    // this._prepareSpellSlots();

    // Make modifications to data here. For example:

  }

  /** @override */
  prepareDerivedData() {
    const actorData = this.data;
    const data = actorData.data;
    const isPC = (actorData.type === "character");

    console.log("actor.js", "prepareDerivedData======", "this", this)
    // console.log("actor.js", "prepareDerivedData", "actorData", actorData)
    // console.log("actor-sheet.js", "prepareDerivedData", "data", data)


    // @abilities.*, ability fields like opendoors, spell failure
    this._buildAbilityFields(data);

    // @mods.* values
    this._prepareMods(actorData);

    // @caster.levels.{arcane|divine} TOTAL (base+mods)
    this._prepareCasterLevels(actorData);

    // @resists, @immunities, @vulnerabilities
    this._prepareResists(actorData);

    action.buildActionGroups(this, this.data.data.actionList = {});

    // Prepare items.
    if (isPC) {
      this._prepareCharacterItems(actorData);
    } else {
      // TODO NPC specific prepare...
      this._prepareCharacterItems(actorData);
    }

    // setup Armor values based on worn/etc
    this._prepareArmorClass(actorData);

    // const test = game.combats;
    // console.log("actor.js", "prepareDerivedData======", "test", test)
    // set the defeated status indicator if hp below min
    // this.setDefeatedStatus(this.data.data.attributes.hp.value <= this.data.data.attributes.hp.min);
  }

  /**
  * 
  * @param {*} actorData 
  */
  _prepareCasterLevels(actorData) {

    // console.log("actor.js", "_prepareCasterLevels", "actorData", actorData);

    // build casting structure
    actorData.data.caster = {
      levels: {
        arcane: 0,
        divine: 0
      }
    }
    actorData.data.caster.levels.arcane = parseInt(
      actorData.data.spellInfo.level.arcane.value +
      actorData.data.mods.levels.arcane);

    actorData.data.caster.levels.divine = parseInt(
      actorData.data.spellInfo.level.divine.value +
      actorData.data.mods.levels.divine);

  }

  _prepareArmorClass(actorData) {
    console.log("actor.js", "_prepareArmorClass", actorData);

    actorData.armorClass = {};

    let bestArmor = actorData.data.attributes.ac.value;
    let bestArmorMod = 0;
    let shieldArmor = 0;
    let ringArmor = 0;
    let cloakArmor = 0;
    let otherArmor = 0;
    actorData.armors.forEach((item) => {
      console.log("actor.js", "_prepareArmorClass", "item", item);
      switch (item.data.protection.type) {
        case "armor":
          if (item.data.protection.ac < bestArmor) {
            bestArmor = item.data.protection.ac;
            bestArmorMod = item.data.protection.modifier;
          }
          break;

        case "shield":
          shieldArmor += item.data.protection.modifier;
          break;

        case "ring":
          ringArmor += item.data.protection.modifier;
          break;

        case "cloak":
          cloakArmor += item.data.protection.modifier;
          break;

        default:
          otherArmor += item.data.protection.modifier;
          break;
      }

    });

    const activeEffectsList = actorData.effects.filter((effect) => { return !effect.disabled });

    const baseEffectList = effectManager.getEffectsByChangesKey(`ARMORBASE`, activeEffectsList);
    const baseValue = effectManager.evaluateFormulaValue(effectManager.getEffectChangesValueTotal(`ARMORBASE`, baseEffectList));

    const acModEffectList = effectManager.getEffectsByChangesKey(`AC`, activeEffectsList);
    const acModValue = effectManager.evaluateFormulaValue(effectManager.getEffectChangesValueTotal(`AC`, acModEffectList));

    //TODO implement armor for melee/range attacks
    const meleeEffectList = effectManager.getEffectsByChangesKey(`ARMORBASEMELEE`, activeEffectsList);
    const meleeValue = effectManager.evaluateFormulaValue(effectManager.getEffectChangesValueTotal(`ARMORBASEMELEE`, meleeEffectList));

    const rangeEffectList = effectManager.getEffectsByChangesKey(`ARMORBASERANGE`, activeEffectsList);
    const rangeValue = effectManager.evaluateFormulaValue(effectManager.getEffectChangesValueTotal(`ARMORBASERANGE`, rangeEffectList));

    console.log("actor.js", "_prepareArmorClass", baseEffectList, baseValue);
    if (baseEffectList.length && baseValue < bestArmor) {
      bestArmor = baseValue;
    }

    actorData.armorClass.armor = bestArmor - bestArmorMod;
    actorData.armorClass.shield = -(shieldArmor);
    actorData.armorClass.ring = -(ringArmor);
    actorData.armorClass.cloak = -(cloakArmor);
    actorData.armorClass.other = -(otherArmor);
    actorData.armorClass.dex = actorData.data.abilities.dex.defensive;
    actorData.armorClass.modEffects = -(acModValue);

    //TODO adjust for magic rings/cloaks and magic armor/etc (some items dont work with others)

    // complete AC with everything
    actorData.armorClass.normal =
      actorData.armorClass.armor +
      actorData.armorClass.shield +
      actorData.armorClass.ring +
      actorData.armorClass.cloak +
      actorData.armorClass.modEffects +
      actorData.armorClass.other +
      actorData.armorClass.dex;

    // remove shield
    actorData.armorClass.shieldless =
      actorData.armorClass.armor +
      actorData.armorClass.ring +
      actorData.armorClass.cloak +
      actorData.armorClass.modEffects +
      actorData.armorClass.other +
      actorData.armorClass.dex;

    // remove dex/shield
    actorData.armorClass.rear =
      actorData.armorClass.armor +
      actorData.armorClass.ring +
      actorData.armorClass.cloak +
      actorData.armorClass.modEffects +
      actorData.armorClass.other;

    // ignore armor base AC but keep mods
    actorData.armorClass.touch =
      actorData.data.attributes.ac.value +
      actorData.armorClass.shield +
      actorData.armorClass.ring +
      actorData.armorClass.cloak +
      actorData.armorClass.modEffects +
      actorData.armorClass.other +
      actorData.armorClass.dex - bestArmorMod;

    actorData.armorClass.nodex =
      actorData.armorClass.armor +
      actorData.armorClass.shield +
      actorData.armorClass.ring +
      actorData.armorClass.cloak +
      actorData.armorClass.modEffects +
      actorData.armorClass.other;

  }
  // /**
  //  * Calculate total spell slots for each level that can be memorized
  //  * 
  //  * @param {Object} ActorData 
  //  */
  // _prepareSpellSlots(actorData) {

  //   // console.log("actor.js", "_prepareSpellSlots", "actorData", actorData);
  //   const slotBundle = this.buildSpellInfoBundle();
  //   console.log("actor.js", "_prepareSpellSlots", "slotBundle", slotBundle);
  //   // actorData.data.spellInfo = slotBundle;
  //   this.data.data.spellInfo = slotBundle;
  //   console.log("actor.js", "_prepareSpellSlots _END", "this.data.data", this.data.data);
  // }


  // //TODO move memslot management to utils code?
  // /**
  //  * Return the number of "type" "level" spell slots that exist
  //  * 
  //  * @param {Object} actorData 
  //  * @param {String} type 
  //  * @param {Number} level 
  //  */
  // getTotalMemslotsForLevel(memSlots, type, level) {
  //   // console.log("actor.js", "getTotalMemslotsForLevel", { memSlots, type, level });
  //   let count = 0;
  //   // let memSlots = this.getMemorizations(type);
  //   // let memSlots = actor.getFlag("osric", type) || [];
  //   memSlots[type].forEach((slot) => {
  //     // console.log("actor.js", "getTotalMemslotsForLevel", { slot });
  //     if (slot.level == level) {
  //       count++;
  //     }
  //   });

  //   // console.log("actor.js", "getTotalMemslotsForLevel", { count });
  //   return count;
  // }
  /**
   * Add a memorization slot of "type" and "level"
   * 
   * @param {Object} actorData 
   * @param {String} type 
   * @param {Number} level 
   * @param {Number} totalCount of slots you should have when done
   */
  // addMemslotForLevel(memSlots, type, level, totalCount) {
  //   //let memSlots = actorData.getFlag("osric", type) || [];
  //   // console.log("actor.js", "addMemslotForLevel", { type, level });
  //   // let memSlots = this.getMemorizations(type);
  //   // console.log("actor.js", "addMemslotForLevel", { memSlots });
  //   let slotCount = this.getTotalMemslotsForLevel(memSlots, type, level);
  //   while (slotCount < totalCount) {
  //     // console.log("actor.js", "addMemslotForLevel ADDING SLOT", slotCount);
  //     memSlots[type].push({ name: 'empty slot', level: level, img: null, cast: false, id: null });
  //     slotCount++;
  //   }
  //   memSlots[type].sort((a, b) => (a.level > b.level) ? 1 : -1);
  //   //await actorData.setFlag("osric", type, memSlots);
  //   // this.setMemorizations(type, memSlots);
  //   // console.log("actor.js", "addMemslotForLevel", { memSlots });
  //   return memSlots;
  // }
  /**
   * Remove first mem slot of "type" and "level"
   * 
   * @param {Object} actorData 
   * @param {String} type 
   * @param {Number} level 
   */

  // removeMemslotForLevel(memSlots, type, level, howMany) {
  //   // console.log("actor.js", "removeMemslotForLevel", { memSlots, type, level, howMany });
  //   let deleted = 0;
  //   while (memSlots[type].length && deleted < howMany) {
  //     memSlots[type].forEach((slot, index) => {
  //       if (slot.level == level && deleted < howMany) {
  //         memSlots[type].splice(index, 1);
  //         deleted++;
  //       }
  //     });
  //   }
  //   memSlots[type].sort((a, b) => (a.level > b.level) ? 1 : -1);
  //   // await actorData.setFlag("osric", type, memSlots);
  //   // this.setMemorizations(type, memSlots);
  //   // console.log("actor.js", "removeMemslotForLevel", { memSlots });
  //   return memSlots;
  // }


  // /**
  //  * 
  //  * @param {Number} slotIndex 
  //  * @param {String} slotType arcaneSlots or divineSlots
  //  * @param {Boolean} bValue  Set true or false
  //  */
  // async memslotSetUse(slotType, slotLevel, slotIndex, bValue) {
  //   // let memorizationSlots = this.getMemorizations(slotType);
  //   // memorizationSlots[slotIndex].cast = bValue;
  //   // this.setMemorizations(slotType, memorizationSlots);

  //   let memSlots = duplicate(this.actor.data.data.spellInfo.memorization);
  //   memSlots[slotType][slotLevel][slotIndex].cast = bValue;
  //   await this.update({ "data.spellInfo.memorization": memSlots })
  // }

  // /**
  //  * 
  //  * @param {String} slotType  arcaneSlots or divineSlots
  //  * @param {Number} slotIndex 
  //  * 
  //  */
  // isMemslotUsed(slotType, slotLevel, slotIndex) {
  //   // // let memorizationSlots = this.getFlag("osric", slotType) || [];
  //   // let memorizationSlots = this.getMemorizations(slotType);
  //   // return (memorizationSlots[slotIndex].cast);
  //   const spellUsed = this.data.data.spellInfo.memorization[slotType][slotLevel][slotIndex].cast || false;
  //   return spellUsed;
  // }

  // /**
  //  * 
  //  * Set the memorization data for type
  //  * 
  //  * @param {String} slotType arcaneSlots or divineSlots
  //  * @param {Object} data Array of data objects 
  //  */
  // async setMemorizations(slotType, data = {}) {
  //   console.log("actor.js", "setMemorizations", { slotType, data });
  //   console.log("actor.js", "setMemorizations", "this", this);
  //   // const mem = duplicate(this.data.memorizations) || [];
  //   let memSlots = duplicate(getProperty(this, `data.data.spellInfo.memorization`));
  //   // console.log("actor.js", "setMemorizations", { memSlots });
  //   memSlots[slotType] = data;
  //   await this.update({ "data.spellInfo.memorization": memSlots });
  //   // console.log("actor.js", "setMemorizations", { memSlots });
  // }

  // /**
  //  * Get the memorizations array for "arcane" or "divine"
  //  * 
  //  * @param {String} type 
  //  */
  // getMemorizations(slotType) {
  //   console.log("actor.js", "getMemorizations", { slotType });
  //   console.log("actor.js", "getMemorizations", "this", this);
  //   const memSlots = duplicate(getProperty(this, `data.data.spellInfo.memorization.${slotType}`) || []);
  //   console.log("actor.js", "getMemorizations RETURNING:", { memSlots });
  //   return memSlots;
  // }


  // buildSpellInfoBundle() {
  //   let slotBundle = duplicate(this.data.data.spellInfo);
  //   console.log("actor.js", "buildSpellInfoBundle", { slotBundle });
  //   console.log("actor.js", "buildSpellInfoBundle", Object.values(slotBundle.arcane.value));
  //   let slotType = 'arcaneSlots';
  //   // slotBundle = mergeObject(updatedData.data.spellInfo, slotBundle, { overwrite: false });
  //   Object.values(slotBundle.arcane.value).forEach((value, index) => {
  //     const totalSlots = value;
  //     const totalMemSlots = this.getTotalMemslotsForLevel(slotBundle.memorization, slotType, index);

  //     console.log("actor.js", "buildSpellInfoBundle arcane", { slotType, totalSlots, totalMemSlots });

  //     // determine if we need to add/remove slots
  //     if (totalMemSlots < totalSlots) {
  //       slotBundle.memorization = this.addMemslotForLevel(slotBundle.memorization, slotType, index, totalSlots);
  //     } else if (totalMemSlots > totalSlots) {
  //       const removeCount = totalMemSlots - totalSlots;
  //       slotBundle.memorization = this.removeMemslotForLevel(slotBundle.memorization, slotType, index, removeCount);
  //     }
  //   });

  //   slotType = 'divineSlots';
  //   Object.values(slotBundle.divine.value).forEach((value, index) => {
  //     const totalSlots = value;
  //     const totalMemSlots = this.getTotalMemslotsForLevel(slotBundle.memorization, slotType, index);

  //     console.log("actor.js", "buildSpellInfoBundle divine", { slotType, totalSlots, totalMemSlots });

  //     // determine if we need to add/remove slots
  //     if (totalMemSlots < totalSlots) {
  //       slotBundle.memorization = this.addMemslotForLevel(slotBundle.memorization, slotType, index, totalSlots);
  //     } else if (totalMemSlots > totalSlots) {
  //       slotBundle.memorization = this.removeMemslotForLevel(slotBundle.memorization, slotType, index, Math.min(1, (totalMemSlots - totalSlots)));
  //     }
  //   });

  //   return slotBundle;
  // }

  /**
   * 
   * @param {ActorData} data 
   */
  _prepareMods(data) {
    // console.log("actor.js", "_prepareMods", "data", data)

    // so we can use '(min(10,@level.arcane))d6' or + @mods.attack.melee
    // these will need to take into account str/dex, situational, effects/etc..
    // add data.level.{divine|arcane|highest}
    // add data.mods.attack.{melee|range|thrown}
    // add data.mods.damage.{melee|range|thrown}
    data.data.mods = {};
    data.data.mods.attack = {};
    data.data.mods.damage = {};
    data.data.mods.levels = {};

    const activeEffectsList = data.effects.filter((effect) => { return !effect.disabled });
    // console.log("actor.js", "_prepareMods", "activeEffectsList", activeEffectsList)

    const attacksList = effectManager.getEffectsByChangesKey('ATTACK', activeEffectsList);
    const atkMod = effectManager.getEffectChangesValueTotal('ATTACK', attacksList);

    const damageList = effectManager.getEffectsByChangesKey('DAMAGE', activeEffectsList);
    const dmgMod = effectManager.getEffectChangesValueTotal('DAMAGE', damageList);

    const meleeAttacksList = effectManager.getEffectsByChangesKey('ATTACKMELEE', activeEffectsList);
    const meleeAttackMod = effectManager.getEffectChangesValueTotal('ATTACKMELEE', meleeAttacksList);

    const meleeDamageList = effectManager.getEffectsByChangesKey('DAMAGEMELEE', activeEffectsList);
    const meleeDamageMod = effectManager.getEffectChangesValueTotal('DAMAGEMELEE', meleeDamageList);

    const rangeAttacksList = effectManager.getEffectsByChangesKey('ATTACKRANGE', activeEffectsList);
    const rangeAttackMod = effectManager.getEffectChangesValueTotal('ATTACKRANGE', rangeAttacksList);

    const rangeDamageList = effectManager.getEffectsByChangesKey('DAMAGERANGE', activeEffectsList);
    const rangeDamageMod = effectManager.getEffectChangesValueTotal('DAMAGERANGE', rangeDamageList);

    // melee
    data.data.mods.attack.melee = atkMod + meleeAttackMod;
    data.data.mods.damage.melee = dmgMod + meleeDamageMod;
    // range
    data.data.mods.attack.range = atkMod + rangeAttackMod;
    data.data.mods.damage.range = dmgMod + rangeDamageMod;
    // thrown
    data.data.mods.attack.thrown = dmgMod;
    data.data.mods.damage.thrown = dmgMod;

    // level
    const levelList = effectManager.getEffectsByChangesKey('LEVEL', activeEffectsList);
    const levelMod = effectManager.getEffectChangesValueTotal('LEVEL', levelList);

    data.data.mods.levels.level = levelMod;
    // arcane level
    const arcaneLevelList = effectManager.getEffectsByChangesKey('LEVELARCANE', activeEffectsList);
    const arcaneLevelMod = effectManager.getEffectChangesValueTotal('LEVELARCANE', arcaneLevelList);

    data.data.mods.levels.arcane = levelMod + arcaneLevelMod;
    // divine level
    const divineLevelList = effectManager.getEffectsByChangesKey('LEVELDIVINE', activeEffectsList);
    const divineLevelMod = effectManager.getEffectChangesValueTotal('LEVELDIVINE', divineLevelList);

    data.data.mods.levels.divine = levelMod + divineLevelMod;

    // turn, this boosts the effect TURN ability
    const turnList = effectManager.getEffectsByChangesKey('TURNRANK', activeEffectsList);
    const turnMod = effectManager.getEffectChangesValueTotal('TURNRANK', turnList);

    data.data.mods.levels.turnrank = turnMod;

    // console.log("actor.js", "_prepareMods", "attacksList", attacksList)
    // console.log("actor.js", "_prepareMods", "atkMod", atkMod)
    // console.log("actor.js", "_prepareMods", "dmgMod", dmgMod)
    // console.log("actor.js", "_prepareMods", "meleeAttackMod", meleeAttackMod)
    // console.log("actor.js", "_prepareMods", "meleeDamageMod", meleeDamageMod)
    // console.log("actor.js", "_prepareMods", "rangeAttackMod", rangeAttackMod)
    // console.log("actor.js", "_prepareMods", "rangeDamageMod", rangeDamageMod)
  }


  /**
   * Populate resists for actor from effects on actor
   * 
   * @param {Object} ActorData 
   * 
   */
  _prepareResists(data) {
    const activeEffectsList = data.effects.filter((effect) => { return !effect.disabled });
    const resistList = effectManager.getEffectsByChangesKey('RESIST', activeEffectsList);
    const resists = this._resistHelper(resistList);
    // console.log("actor.js", "_prepareResists", "resists-->", resists);
    data.resists = resists;

    const immuneList = effectManager.getEffectsByChangesKey('IMMUNE', activeEffectsList);
    const immunities = this._resistHelper(immuneList);
    // console.log("actor.js", "_prepareResists", "immunities-->", immunities);
    data.immunities = immunities;

    const vulnerableList = effectManager.getEffectsByChangesKey('VULNERABLE', activeEffectsList);
    const vulnerabilities = this._resistHelper(vulnerableList);
    // console.log("actor.js", "_prepareResists", "vulnerabilities-->", vulnerabilities);
    data.vulnerabilities = vulnerabilities;
  }

  /**
   * Returns a structured resist, resist of amount or resist per dice
   * 
   * @param {List of effects} list 
   * 
   * @return the resists structure objects
   * 
   */
  _resistHelper(list) {
    let resists = {};

    list.forEach(element => {
      element.changes.forEach(chg => {
        const params = chg.value.split(" ");
        switch (params.length) {
          case 1:
            if (!resists[params[0]]) {
              resists[params[0]] = {
                'simple': true
              }
            }
            break

          case 2:
            if (!resists[params[0]] && params[1]) {
              resists[params[0]] = {
                'hasAmount': true,
                'value': chg.value,
                'amount': params[1]
              };
            } else if (params[1]) {
              const newAmount = params[1];
              resists[params[0]].amount += " + " + newAmount;
            }
            break

          case 3:
            if (!resists[params[0]] && params[1].toUpperCase() === 'PERDICE' && params[2]) {
              resists[params[0]] = {
                'perDice': true,
                'value': chg.value,
                'amount': params[2]
              };
            } else if (params[1].toUpperCase() === 'PERDICE' && params[2]) {
              const newPerDice = params[2];
              resists[params[0]].amount += " + " + newPerDice;
            }
            break

          default:
            console.log("Invalid value parameters on resist for " + element.label);
            break
        }
      });
    });

    return resists;
  }

  /**
   * Organize and classify Items for Character sheets.
   *
   * @param {Object} actorData The actor to prepare.
   *
   * @return {undefined}
   */
  _prepareCharacterItems(data) {
    // console.log("actor.js", "_prepareCharacterItems", "data-->", data);

    data.weapons = data.items.filter(function (item) { return item.type === 'weapon' });
    data.skills = data.items.filter(function (item) { return item.type === 'skill' });
    data.spells = data.items.filter(function (item) { return item.type === 'spell' });
    data.armors = data.items.filter(function (item) { return item.type === 'armor' });
    data.containers = data.items.filter(function (item) { return item.type === 'container' });
    data.kits = data.items.filter(function (item) { return item.type === 'kit' });
    data.classes = data.items.filter(function (item) { return item.type === 'class' });
    data.gear = data.items.filter(function (item) { return item.type === 'item' });

    // data.memorizationSlots = this.getFlag("osric", "memorizationSlots") || [];

    // data.resists = data.items.filter(function (item) { return item.type === 'resist' });

    //TODO find a better way to do this, should be in item-sheet prep? or at least actor-sheet
    // populate item.label to include count
    // for (let [key, itm] of Object.entries(data.items)) {
    //   if (itm.data.quantity > 1) {
    //     itm.label = itm.name + " x" + itm.data.quantity;
    //   } else {
    //     itm.label = itm.name
    //   }
    // }
  }

  /**
     * This populates the ability fields for the sheet display and
     * it also populates values that can be used for modifiers such as 
     * @abilities.str.dmg 
     * 
     * @param {*} data 
     */
  _buildAbilityFields(data) {
    // console.log('actor-sheet.js', "_buildAbilityFields", "data", data);
    for (let [key, abl] of Object.entries(data.abilities)) {
      // console.log("OSRIC.strengthTable[abl.value]", OSRIC.strengthTable[abl.value])
      switch (key) {
        case "str":
          abl.fields = {
            hit: {
              value: OSRIC.strengthTable[abl.value][0],
              label: OSRIC.strengthTable[0][0]
            },
            dmg: {
              value: OSRIC.strengthTable[abl.value][1],
              label: OSRIC.strengthTable[0][1]
            }
            ,
            allow: {
              value: OSRIC.strengthTable[abl.value][2],
              label: OSRIC.strengthTable[0][2]
            }
            ,
            press: {
              value: OSRIC.strengthTable[abl.value][3],
              label: OSRIC.strengthTable[0][3]
            }
            ,
            open: {
              value: OSRIC.strengthTable[abl.value][4],
              label: OSRIC.strengthTable[0][4]
            },
            bendbars: {
              value: OSRIC.strengthTable[abl.value][5],
              label: OSRIC.strengthTable[0][5]
            }
          };
          abl.hit = OSRIC.strengthTable[abl.value][0];
          abl.dmg = OSRIC.strengthTable[abl.value][1];
          abl.allow = OSRIC.strengthTable[abl.value][2];
          abl.press = OSRIC.strengthTable[abl.value][3];
          abl.open = OSRIC.strengthTable[abl.value][4];
          abl.bendbars = OSRIC.strengthTable[abl.value][5];
          break;

        case "dex":
          abl.fields = {
            reaction: {
              value: OSRIC.dexterityTable[abl.value][0],
              label: OSRIC.dexterityTable[0][0]
            },
            missile: {
              value: OSRIC.dexterityTable[abl.value][1],
              label: OSRIC.dexterityTable[0][1]
            },
            defensive: {
              value: OSRIC.dexterityTable[abl.value][2],
              label: OSRIC.dexterityTable[0][2]
            }
          };
          abl.reaction = OSRIC.dexterityTable[abl.value][0],
            abl.missile = OSRIC.dexterityTable[abl.value][1];
          abl.defensive = OSRIC.dexterityTable[abl.value][2];
          break;

        case "con":
          abl.fields = {
            hp: {
              value: OSRIC.constitutionTable[abl.value][0],
              label: OSRIC.constitutionTable[0][0]
            },
            shock: {
              value: OSRIC.constitutionTable[abl.value][1],
              label: OSRIC.constitutionTable[0][1]
            },
            survival: {
              value: OSRIC.constitutionTable[abl.value][2],
              label: OSRIC.constitutionTable[0][2]
            },
            poison: {
              value: OSRIC.constitutionTable[abl.value][3],
              label: OSRIC.constitutionTable[0][3]
            },
            regen: {
              value: OSRIC.constitutionTable[abl.value][4],
              label: OSRIC.constitutionTable[0][4]
            }
          };
          abl.hp = OSRIC.constitutionTable[abl.value][0];
          abl.shock = OSRIC.constitutionTable[abl.value][1];
          abl.survival = OSRIC.constitutionTable[abl.value][2];
          abl.poison = OSRIC.constitutionTable[abl.value][3];
          abl.regen = OSRIC.constitutionTable[abl.value][4];
          break;

        case "int":
          abl.fields = {
            languages: {
              value: OSRIC.intelligenceTable[abl.value][0],
              label: OSRIC.intelligenceTable[0][0]
            },
            level: {
              value: OSRIC.intelligenceTable[abl.value][1],
              label: OSRIC.intelligenceTable[0][1]
            },
            chance: {
              value: OSRIC.intelligenceTable[abl.value][2],
              label: OSRIC.intelligenceTable[0][2]
            },
            max: {
              value: OSRIC.intelligenceTable[abl.value][3],
              label: OSRIC.intelligenceTable[0][3]
            },
            imm: {
              value: OSRIC.intelligenceTable[abl.value][4],
              label: OSRIC.intelligenceTable[0][4]
            }
          };
          abl.languages = OSRIC.intelligenceTable[abl.value][0];
          abl.level = OSRIC.intelligenceTable[abl.value][1];
          abl.chance = OSRIC.intelligenceTable[abl.value][2];
          abl.max = OSRIC.intelligenceTable[abl.value][3];
          abl.imm = OSRIC.intelligenceTable[abl.value][4];
          break;

        case "wis":
          abl.fields = {
            magic: {
              value: OSRIC.wisdomTable[abl.value][0],
              label: OSRIC.wisdomTable[0][0]
            },
            bonus: {
              value: OSRIC.wisdomTable[abl.value][1],
              label: OSRIC.wisdomTable[0][1]
            },
            failure: {
              value: OSRIC.wisdomTable[abl.value][2],
              label: OSRIC.wisdomTable[0][2]
            },
            imm: {
              value: OSRIC.wisdomTable[abl.value][3],
              label: OSRIC.wisdomTable[0][3]
            }
          };
          abl.magic = OSRIC.wisdomTable[abl.value][0];
          abl.bonus = OSRIC.wisdomTable[abl.value][1];
          abl.failure = OSRIC.wisdomTable[abl.value][2];
          abl.imm = OSRIC.wisdomTable[abl.value][3];
          break;

        case "cha":
          abl.fields = {
            max: {
              value: OSRIC.charismaTable[abl.value][0],
              label: OSRIC.charismaTable[0][0]
            },
            loyalty: {
              value: OSRIC.charismaTable[abl.value][1],
              label: OSRIC.charismaTable[0][1]
            },
            reaction: {
              value: OSRIC.charismaTable[abl.value][2],
              label: OSRIC.charismaTable[0][2]
            }
          };
          abl.max = OSRIC.charismaTable[abl.value][0];
          abl.loyalty = OSRIC.charismaTable[abl.value][1];
          abl.reaction = OSRIC.charismaTable[abl.value][2];
          break;

        default:
          break;
      }
    }

  }

  /**
   * return the token for this actor
   */
  getToken() {
    return this.hasPlayerOwner ? this.getActiveTokens(true)[0] : this.token;
  }

  /**
   * return the tokenid for this actor 
   */
  getTokenId() {
    return this.getToken().id;
  }

  /**
   * 
   * _chatRoll: create chatCard for action/item/etc
   * 
   * @param {*} data 
   */
  async _chatRoll(data = {}) {
    let chatData = {
      user: game.user._id,
      speaker: ChatMessage.getSpeaker()
    };

    console.log("actor.js", "_chatRoll", " this ", this);
    console.log("actor.js", "_chatRoll", { data });

    const token = this.getToken();

    let cardData = {
      ...this.data,
      sourceActor: this,
      sourceToken: token,
      owner: this.id,
      actions: this.data.data.actionList[data.actionGroup],
      ...data
    };

    chatData.content = await renderTemplate(this.chatTemplate[data.type], cardData);

    //TODO check this for correctness later
    chatData.roll = true;
    return ChatMessage.create(chatData);
  }


  /**
   * Toggle the defeated status of a token
   * 
   * @param {*} c 
   */
  // async setDefeatedStatus(bStatus = true) {
  //   console.log("", "setDefeatedStatus", "game", game)
  //   try {
  //     await game.combat.updateCombatant({ _id: this._id, defeated: bStatus });
  //     const token = canvas.tokens.get(this.tokenId);
  //     console.log("", "setDefeatedStatus", "TRY1", token)
  //     console.log("", "setDefeatedStatus", "TRY2", this)
  //     if (!token) return;

  //     // Push the defeated status to the token
  //     let status = CONFIG.statusEffects.find(e => e.id === CONFIG.Combat.defeatedStatusId);
  //     let effect = token.actor && status ? status : CONFIG.controlIcons.defeated;
  //     await token.toggleEffect(effect, { overlay: true, active: bStatus });
  //   } catch (error) {
  //     // do nothing..
  //     console.log("", "setDefeatedStatus", "failed game", game)
  //   }

  // }

  _addEffect() {

  }
}
