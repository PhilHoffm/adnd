import { OSRIC } from '../config.js';
import * as effectManager from "../effects.js";
import * as action from "../apps/action.js";
import * as diceManager from "../dice.js";
/**
 * Extend the base Actor entity by defining a custom roll data structure which is ideal for the Simple system.
 * @extends {Actor}
 */
export class OSRICActor extends Actor {

  /**
   * 
   * called before actor created
   * 
   * @param {*} data 
   * @param {*} options 
   * @param {*} user 
   */
  async _preCreate(data, options, user) {
    // do stuff to data, options, etc
    console.log("actor.js _preCreate", { data, options, user })
    await super._preCreate(data, options, user);

    let createData = {}

    if (!data.token) {
      if (data.type === "character") {
        console.log("actor.js _preCreate createData:PC");
        mergeObject(createData,
          {
            "token.bar1": { "attribute": "attributes.hp" },           // Default Bar 1 to hp
            "token.displayName": CONST.TOKEN_DISPLAY_MODES.ALWAYS,    // Default display name to be on always
            "token.displayBars": CONST.TOKEN_DISPLAY_MODES.ALWAYS,    // Default display bars to be on always
            "token.disposition": CONST.TOKEN_DISPOSITIONS.FRIENDLY,   // Default disposition to friendly
            "token.name": data.name,                                  // Set token name to actor name
          });
        // Default characters to HasVision = true and Link Data = true
        createData.token.vision = true;
        createData.token.actorLink = true;
      } else {
        // NPC settings
        console.log("actor.js _preCreate createData:NPC");
        mergeObject(createData,
          {
            "token.bar1": { "attribute": "attributes.hp" },                 // Default Bar 1 to hp
            "token.displayName": CONST.TOKEN_DISPLAY_MODES.ALWAYS,          // Default display name to be on always for owner
            "token.displayBars": CONST.TOKEN_DISPLAY_MODES.OWNER,           // Default display bars to be on always for owner
            "token.disposition": CONST.TOKEN_DISPOSITIONS.HOSTILE,          // Default disposition to hostile
            "token.name": data.name                                         // Set token name to actor name
          }, { insertValues: true });                                       // sometimes npcs dont have token.bar1, this makes sure it is created
      }
    } else {
      createData.token = data.token;
    }

    this.data.update(createData);

    console.log("actor.js _preCreate END", this);
  }

  async _preUpdate(changed, options, user) {
    // do stuff to changed, options, etc
    console.log("actor.js", "_preUpdate", { changed, options, user })
    await super._preUpdate(changed, options, user);
  }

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
    data.config = OSRIC;
    const flags = actorData.flags;
    this._prepareCharacterData(actorData);
  }

  /**
   * Prepare Character type specific data
   */
  _prepareCharacterData(actorData) {
    const data = actorData.data;
    // Make modifications to data here. For example:

  }

  /** @override */
  prepareDerivedData() {
    const actorData = this.data;
    const data = actorData.data;
    const isPC = (actorData.type === "character");

    console.log("actor.js", "prepareDerivedData======", "this", this)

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

      // this._prepareClassLevels(actorData);
    } else {
      // TODO NPC specific prepare...
      this._prepareCharacterItems(actorData);
    }

    //-- build selection lists for 

    // setup Armor values based on worn/etc
    this._prepareArmorClass(actorData);
  }

  /**
   * 
   * If the actor hp is at min or lower, mark them defeated
   * 
   * @param {*} actorData 
   */
  // async setDefeatedStatus(actorData) {
  //   console.log("actor.js", "_prepareStatusMarkers", { actorData })
  //   console.log("actor.js", "_prepareStatusMarkers", canvas);
  //   const myTokenId = actorData.data.tokenId;
  //   const actorsToken = myTokenId ? canvas?.tokens.get(myTokenId) : undefined;

  //   if (actorsToken) {
  //     const defeated = actorData.data.attributes.hp.value <= actorData.data.attributes.hp.min;
  //     if (defeated) {
  //       const status = CONFIG.statusEffects.find(e => e.id === CONFIG.Combat.defeatedStatusId);
  //       const effect = actorsToken.actor && status ? status : CONFIG.controlIcons.defeated;
  //       await actorsToken.toggleEffect(effect, { overlay: true, active: defeated });
  //     }
  //   }
  // }
  /**
  * 
  * @param {*} actorData 
  */
  _prepareCasterLevels(actorData) {

    console.log("actor.js", "_prepareCasterLevels======", "actorData", actorData)
    // console.log("actor.js", "_prepareCasterLevels", "actorData", actorData);

    // build casting structure
    actorData.data.caster = {
      levels: {
        arcane: 0,
        divine: 0
      }
    }
    actorData.data.caster.levels.arcane = parseInt(actorData.data.spellInfo.level.arcane.value + parseInt(actorData.data.mods?.levels?.arcane || 0));
    actorData.data.caster.levels.divine = parseInt(actorData.data.spellInfo.level.divine.value + parseInt(actorData.data.mods?.levels?.divine || 0));

  }

  _prepareArmorClass(actorData) {
    console.log("actor.js _prepareArmorClass start", duplicate(actorData));


    actorData.armorClass = {};

    let bestArmor = actorData.data.attributes.ac.value;
    let bestArmorMod = 0;
    let shieldArmor = 0;
    let ringArmor = 0;
    let cloakArmor = 0;
    let otherArmor = 0;
    actorData.armors.forEach((item) => {
      console.log("actor.js _prepareArmorClass item", item);
      switch (item.data.data.protection.type) {
        case "armor":
          if (item.data.data.protection.ac < bestArmor) {
            bestArmor = item.data.data.protection.ac;
            bestArmorMod = item.data.data.protection.modifier;
          }
          break;

        case "shield":
          shieldArmor += item.data.data.protection.modifier;
          break;

        case "ring":
          ringArmor += item.data.data.protection.modifier;
          break;

        case "cloak":
          cloakArmor += item.data.data.protection.modifier;
          break;

        default:
          otherArmor += item.data.data.protection.modifier;
          break;
      }

    });

    // const activeEffectsList = actorData.effects.filter((effect) => { return !effect.disabled });

    // const baseEffectList = effectManager.getEffectsByChangesKey(`ARMORBASE`, activeEffectsList);
    // // need await? can't use it without breaking prepareDerivedData().
    // const baseValue = effectManager.evaluateFormulaValue(effectManager.getEffectChangesValueTotal(`ARMORBASE`, baseEffectList)) || 10;

    // const acModEffectList = effectManager.getEffectsByChangesKey(`AC`, activeEffectsList);
    // const acModValue = effectManager.evaluateFormulaValue(effectManager.getEffectChangesValueTotal(`AC`, acModEffectList)) || 0;

    // console.log("actor.js", "_prepareArmorClass baseValue and acModValue", baseValue, acModValue);

    // TODO implement armor for melee/range attacks
    // const meleeEffectList = effectManager.getEffectsByChangesKey(`ARMORBASEMELEE`, activeEffectsList);
    // const meleeValue = effectManager.evaluateFormulaValue(effectManager.getEffectChangesValueTotal(`ARMORBASEMELEE`, meleeEffectList));

    // const rangeEffectList = effectManager.getEffectsByChangesKey(`ARMORBASERANGE`, activeEffectsList);
    // const rangeValue = effectManager.evaluateFormulaValue(effectManager.getEffectChangesValueTotal(`ARMORBASERANGE`, rangeEffectList));

    // const meleeArmorEffectList = effectManager.getEffectsByChangesKey(`ARMORMELEE`, activeEffectsList);
    // const meleeArmorValue = effectManager.evaluateFormulaValue(effectManager.getEffectChangesValueTotal(`ARMORMELEE`, meleeArmorEffectList));

    // const rangeArmorEffectList = effectManager.getEffectsByChangesKey(`ARMORRANGE`, activeEffectsList);
    // const rangeArmorValue = effectManager.evaluateFormulaValue(effectManager.getEffectChangesValueTotal(`ARMORRANGE`, rangeArmorEffectList));


    // console.log("actor.js", "_prepareArmorClass baseEffectList", baseEffectList, baseValue);
    // if (baseEffectList.length && baseValue < bestArmor) {
    //   bestArmor = baseValue;
    // }


    /**
     * ActiveEffect
     * 
     * data.mods.ac.value 
     * data.mods.ac.base (use lowest)
     */
    if (actorData.data.mods?.ac?.base) {
      const modBase = parseInt(actorData.data.mods.ac?.base);
      if (modBase < bestArmor) bestArmor = modBase;
    }

    actorData.armorClass.armor = bestArmor - bestArmorMod;
    actorData.armorClass.shield = -(shieldArmor);
    actorData.armorClass.ring = -(ringArmor);
    actorData.armorClass.cloak = -(cloakArmor);
    actorData.armorClass.other = -(otherArmor);
    actorData.armorClass.dex = actorData.data.abilities.dex.defensive;
    // we flip values in AC fields so AC: 1 is good, AC: -4 would be bad 
    // so things like shield +1 with AC: 1 make sense to people
    actorData.armorClass.modEffects = -(parseInt(actorData.data.mods?.ac?.value || 0));


    /**
     * ActiveEffect
     * 
     * data.mods.ac.melee.value
     * data.mods.ac.ranged.value
     * data.mods.ac.melee.base (use lowest)
     * data.mods.ac.ranged.base (use lowest)
     */
    // melee/ranged specific AC fields
    let armorMeleeBase = bestArmor;
    let armorRangedBase = bestArmor;
    let armorMeleeMod = 0;
    let armorRangedMod = 0;
    if (actorData.data.mods?.acbaseranged) {
      const modBaseValue = parseInt(actorData.data.mods.ac.ranged.base || bestArmor);
      if (modValue < armorRangedBase) armorRangedBase = modBaseValue;
    }
    if (actorData.data.mods?.acbasemelee) {
      const modBaseValue = parseInt(actorData.data.mods.ac.melee.base || bestArmor);
      if (modValue < armorMeleeBase) armorMeleeBase = modBaseValue;
    }

    if (actorData.data.mods?.acranged) {
      const modValue = parseInt(actorData.data.mods.ac.ranged.value || 0);
      armorRangedMod = -(modValue);
    }
    if (actorData.data.mods?.acmelee) {
      const modValue = parseInt(actorData.data.mods.ac.melee.value || 0);
      armorMeleeMod = -(modValue);
    }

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

    // ignore dex
    actorData.armorClass.nodex =
      actorData.armorClass.armor +
      actorData.armorClass.shield +
      actorData.armorClass.ring +
      actorData.armorClass.cloak +
      actorData.armorClass.modEffects +
      actorData.armorClass.other;

    // ranged specific AC
    actorData.armorClass.acranged =
      armorRangedBase +
      armorRangedMod +
      actorData.armorClass.shield +
      actorData.armorClass.ring +
      actorData.armorClass.cloak +
      actorData.armorClass.modEffects +
      actorData.armorClass.other +
      actorData.armorClass.dex;

    // melee specific AC
    actorData.armorClass.armormelee =
      armorMeleeBase +
      armorMeleeMod +
      actorData.armorClass.shield +
      actorData.armorClass.ring +
      actorData.armorClass.cloak +
      actorData.armorClass.modEffects +
      actorData.armorClass.other +
      actorData.armorClass.dex;

    console.log("actor.js _prepareArmorClass end", duplicate(actorData));
  }

  /**
   * 
   * @param {ActorData} data 
   */
  _prepareMods(data) {
    // console.log("actor.js _prepareMods======", "data", data)

    // so we can use '(min(10,@level.arcane))d6' or + @mods.attack.melee
    // these will need to take into account str/dex, situational, effects/etc..
    // data.data.mods = {
    //   ac: {
    //     value: 0,
    //     base: 10,
    //     shield: 0,
    //   },
    //   attack: {
    //     melee: 0,
    //     ranged: 0,
    //     thrown: 0,
    //   },
    //   damage: {
    //     melee: 0,
    //     ranged: 0,
    //   },
    //   saves: {
    //     all: 0,
    //     ppd: 0,
    //     rsw: 0,
    //     spell: 0,
    //     breath: 0,
    //   },
    //   checks: {
    //     all: 0,
    //   },
    //   levels: {
    //     divine: 0,
    //     arcane: 0,
    //     turnrank: 0
    //   },
    //   turnrank: {
    //   },
    // };


    // add data.level.{divine|arcane|highest}
    // add data.mods.attack.{melee|ranged|thrown}
    // add data.mods.damage.{melee|ranged|thrown}
    // data.data.mods.attack = {};
    // data.data.mods.damage = {};
    // data.data.mods.levels = {};

    // data.data.mods.saves = {}; // need to add SAVE effect 
    // data.data.mods.checks = {}; // need to add CHECK effect 



    // const activeEffectsList = data.effects.filter((effect) => { return !effect.disabled });
    // console.log("actor.js", "_prepareMods", "activeEffectsList", activeEffectsList)

    // const attacksList = effectManager.getEffectsByChangesKey('ATTACK', activeEffectsList);
    // const atkMod = effectManager.getEffectChangesValueTotal('ATTACK', attacksList);

    // const damageList = effectManager.getEffectsByChangesKey('DAMAGE', activeEffectsList);
    // const dmgMod = effectManager.getEffectChangesValueTotal('DAMAGE', damageList);

    // const meleeAttacksList = effectManager.getEffectsByChangesKey('ATTACKMELEE', activeEffectsList);
    // const meleeAttackMod = effectManager.getEffectChangesValueTotal('ATTACKMELEE', meleeAttacksList);

    // const meleeDamageList = effectManager.getEffectsByChangesKey('DAMAGEMELEE', activeEffectsList);
    // const meleeDamageMod = effectManager.getEffectChangesValueTotal('DAMAGEMELEE', meleeDamageList);

    // const rangeAttacksList = effectManager.getEffectsByChangesKey('ATTACKRANGE', activeEffectsList);
    // const rangeAttackMod = effectManager.getEffectChangesValueTotal('ATTACKRANGE', rangeAttacksList);

    // const rangeDamageList = effectManager.getEffectsByChangesKey('DAMAGERANGE', activeEffectsList);
    // const rangeDamageMod = effectManager.getEffectChangesValueTotal('DAMAGERANGE', rangeDamageList);

    // // melee
    // data.data.mods.attack.melee = (atkMod + meleeAttackMod) || 0;
    // data.data.mods.damage.melee = (dmgMod + meleeDamageMod) || 0;
    // // range
    // data.data.mods.attack.range = (atkMod + rangeAttackMod) || 0;
    // data.data.mods.damage.range = (dmgMod + rangeDamageMod) || 0;
    // // thrown
    // data.data.mods.attack.thrown = (dmgMod) || 0;
    // data.data.mods.damage.thrown = (dmgMod) || 0;

    // // level
    // const levelList = effectManager.getEffectsByChangesKey('LEVEL', activeEffectsList);
    // const levelMod = effectManager.getEffectChangesValueTotal('LEVEL', levelList);

    // data.data.mods.levels.level = levelMod || 0;
    // // arcane level
    // const arcaneLevelList = effectManager.getEffectsByChangesKey('LEVELARCANE', activeEffectsList);
    // const arcaneLevelMod = effectManager.getEffectChangesValueTotal('LEVELARCANE', arcaneLevelList);

    // data.data.mods.levels.arcane = (levelMod + arcaneLevelMod) || 0;
    // // divine level
    // const divineLevelList = effectManager.getEffectsByChangesKey('LEVELDIVINE', activeEffectsList);
    // const divineLevelMod = effectManager.getEffectChangesValueTotal('LEVELDIVINE', divineLevelList);

    // data.data.mods.levels.divine = (levelMod + divineLevelMod) || 0;

    // // turn, this boosts the effect TURN ability
    // const turnList = effectManager.getEffectsByChangesKey('TURNRANK', activeEffectsList);
    // const turnMod = effectManager.getEffectChangesValueTotal('TURNRANK', turnList);

    // data.data.mods.levels.turnrank = turnMod || 0;

  }


  /**
   * Populate resists for actor from effects on actor
   * 
   * @param {Object} ActorData 
   * 
   */
  _prepareResists(data) {
    console.log("actor.js _prepareResists====== data", data)

    // const _resistHelper = (list) => {
    //   let res = [];
    //   list.forEach(element => {
    //     element.changes.forEach(chg => {
    //       if (chg.value) {
    //         const value = chg.value.trim();
    //         res[value.toLowerCase()] = true;
    //       }
    //     });
    //   });
    //   return res;
    // };

    // // populate simple resists by effects "RESIST: FIRE"
    // const activeEffectsList = this.data.effects.filter((effect) => { return !effect.disabled });
    // const resistList = effectManager.getEffectsByChangesKey('RESIST', activeEffectsList);
    // data.simpleResists = _resistHelper(resistList);

    // // populate simple resists by effects "IMMUNE: FIRE"
    // const immunitiesList = effectManager.getEffectsByChangesKey('IMMUNE', activeEffectsList);
    // data.simpleImmunities = _resistHelper(immunitiesList);

    // // populate simple resists by effects "VULN: FIRE"
    // const vulnList = effectManager.getEffectsByChangesKey('VULN', activeEffectsList);
    // data.simpleVulnerabilities = _resistHelper(vulnList);



    // for perdice/amount resistance we use ActiveEffects
    // data.resistance.perdice.fire 2 (each die of fire damage -2)
    // let resistance = {
    //   perdice: {
    //     fire: 0,
    //     cold: 0,
    //   },
    // }
    // console.log("actor.js _prepareResists====== resistance", resistance)
  }

  /**
   * Organize and classify Items for Character sheets.
   *
   * @param {Object} actorData The actor to prepare.
   *
   * @return {undefined}
   */
  _prepareCharacterItems(data) {
    console.log("actor.js", "_prepareCharacterItems", "data-->", data);

    data.weapons = data.items.filter(function (item) { return item.type === 'weapon' });
    data.skills = data.items.filter(function (item) { return item.type === 'skill' });
    data.spells = data.items.filter(function (item) { return item.type === 'spell' });
    data.armors = data.items.filter(function (item) { return item.type === 'armor' });
    data.containers = data.items.filter(function (item) { return item.type === 'container' });
    data.kits = data.items.filter(function (item) { return item.type === 'kit' });
    data.classes = data.items.filter(function (item) { return item.type === 'class' });
    data.abilityList = data.items.filter(function (item) { return item.type === 'ability' });
    data.activeClasses = data.items.filter(function (item) { return item.type === 'class' && item.data.data.active });
    data.deactiveClasses = data.items.filter(function (item) { return item.type === 'class' && !item.data.data.active });

    // data.gear = data.items.filter(function (item) { return item.type === 'item' });
    // this is for test period, I want all items in gear to check various things
    data.gear = data.items.filter(function (item) { return item });

    // find a race item and set it to the details.race
    data.race = data.items.filter(function (item) { return item.type === 'race' });
    // console.log("actor.js", "_prepareCharacterItems", "data.race -->", data.race);
    // console.log("actor.js", "_prepareCharacterItems", "data -->", data);
    // console.log("actor.js", "_prepareCharacterItems", "data.race.length -->", data.race.length);
    if (data.race.length) {
      data.data.details.race = data.race[0];
    }

    data.inventory = data.items.filter(function (item) {
      return item.type !== 'kit' &&
        item.type !== 'skill' &&
        item.type !== 'ability' &&
        item.type !== 'class' &&
        item.type !== 'spell'
    });

  }

  //TODO Explore derived data for class/level management?
  /**
   * 
   * Derived data for class/levels
   * 
   * This doesn't appear to be doable. Various values need to be updated that 
   * cause derived data updates to run which causes infinite loops.
   * 
   * @param {*} actorData 
   */
  // _prepareClassLevels(actorData) {
  //   console.log("actor.js", "_prepareClassLevels", "actorData", actorData);

  //   actorData.classes.forEach((classEntry) => {
  //     console.log("actor.js", "_prepareClassLevels", "classEntry", classEntry);
  //     classEntry.data.advancement.forEach((advancementEntry) => {
  //       console.log("actor.js", "_prepareClassLevels", "advancementEntry", advancementEntry);
  //     });
  //   });
  // }

  /**
     * This populates the ability fields for the sheet display and
     * it also populates values that can be used for modifiers such as 
     * @abilities.str.dmg 
     * 
     * @param {*} data 
     */
  _buildAbilityFields(data) {
    // console.log('actor-sheet.js', "_buildAbilityFields", "data", data);
    console.log("actor.js _buildAbilityFields======", "data", data)

    for (let [key, abl] of Object.entries(data.abilities)) {
      // console.log("OSRIC.strengthTable[abl.value]", OSRIC.strengthTable[abl.value])
      // console.log("actor.js _buildAbilityFields key/abl", { key, abl })
      switch (key) {
        case "str":
          let strValue = abl.value;
          if (abl.value === 18 && abl.percent > 0) {
            if (abl.percent >= 100) {
              strValue = 100;
            } else if (abl.percent >= 99) {
              strValue = 99;
            } else if (abl.percent >= 90) {
              strValue = 90;
            } else if (abl.percent >= 75) {
              strValue = 75;
            } else {
              strValue = 50;
            }
          }
          abl.fields = {
            hit: {
              value: OSRIC.strengthTable[strValue][0],
              label: OSRIC.strengthTable[0][0]
            },
            dmg: {
              value: OSRIC.strengthTable[strValue][1],
              label: OSRIC.strengthTable[0][1]
            }
            ,
            allow: {
              value: OSRIC.strengthTable[strValue][2],
              label: OSRIC.strengthTable[0][2]
            }
            ,
            press: {
              value: OSRIC.strengthTable[strValue][3],
              label: OSRIC.strengthTable[0][3]
            }
            ,
            open: {
              value: OSRIC.strengthTable[strValue][4],
              label: OSRIC.strengthTable[0][4]
            },
            bendbars: {
              value: OSRIC.strengthTable[strValue][5],
              label: OSRIC.strengthTable[0][5]
            }
          };
          abl.hit = OSRIC.strengthTable[strValue][0];
          abl.dmg = OSRIC.strengthTable[strValue][1];
          abl.allow = OSRIC.strengthTable[strValue][2];
          abl.press = OSRIC.strengthTable[strValue][3];
          abl.open = OSRIC.strengthTable[strValue][4];
          abl.bendbars = OSRIC.strengthTable[strValue][5];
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
      user: game.user.id,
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
  //     await game.combat.updateCombatant({ _id: this.id, defeated: bStatus });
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

  // _addEffect() {

  // }

  /**
   * @override We override to remove sub-items also
   * 
   * Delete an owned item by its id. This redirects its arguments to the deleteEmbeddedEntity method.
   * @see {Entity#deleteEmbeddedEntity}
   *
   * @param {string} itemId       The ID of the item to delete
   * @param {Object} options      Item deletion options
   * @return {Promise.<Object>}   A Promise resolving to the deleted Owned Item data
   */
  async deleteOwnedItem(itemId, options = {}) {
    // we check to see if the item has sub-items and if so delete them
    const source = this.items.get(itemId);
    // console.log("actor.js", "deleteOwnedItem source", { source });
    if (source && source.data.data.itemList && source.data.data.itemList.length) {
      console.log("actor.js", "deleteOwnedItem", { source });
      source.data.data.itemList.forEach((subItemId) => {
        this.deleteEmbeddedDocuments("Item", [subItemId]);
      })
    }

    return this.deleteEmbeddedEntity("Item", [itemId], options);
  }


}

