import { OSRIC } from '../config.js';
import * as action from "../apps/action.js";
import * as utilitiesManager from "../utilities.js";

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
  }

  /** @override */
  prepareDerivedData() {
    super.prepareDerivedData();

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
    // console.log("actor.js _prepareArmorClass start", duplicate(actorData));
    console.log("actor.js _prepareArmorClass armors==============", actorData.armors);

    actorData.armorClass = {};

    let bestArmor = actorData.data.attributes.ac.value;
    let bestArmorMod = 0;
    let shieldArmor = 0;
    let ringArmor = 0;
    let cloakArmor = 0;
    let otherArmor = 0;
    // actorData.armors.forEach((item) => {
    for (const item of actorData.armors) {
      if (item.data.data.location.state === 'equipped') {
        console.log("actor.js _prepareArmorClass item", item);
        switch (item.data.data.protection.type) {
          case "armor":
            if (item.data.data.protection.ac < bestArmor) {
              bestArmor = parseInt(item.data.data.protection.ac);
              bestArmorMod = parseInt(item.data.data.protection.modifier);
            }
            break;

          case "shield":
            shieldArmor += parseInt(item.data.data.protection.ac) + parseInt(item.data.data.protection.modifier);
            break;

          case "ring":
            ringArmor += parseInt(item.data.data.protection.modifier);
            break;

          case "cloak":
            cloakArmor += parseInt(item.data.data.protection.modifier);
            break;

          default:
            otherArmor += parseInt(item.data.data.protection.modifier);
            break;
        }
      } // is equipped?
    }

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
    actorData.armorClass.dex = parseInt(actorData.data.abilities.dex.defensive);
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
     * 
     * data.mods.ac.rear.value
     * data.mods.ac.rear.ranged
     * data.mods.ac.rear.melee
     * data.mods.ac.front.value
     * data.mods.ac.front.ranged
     * data.mods.ac.front.melee
     * 
     * let armorFront = parseInt(actorData.data.mods.ac.front.value || 0);
     * let armorRear  = parseInt(actorData.data.mods.ac.rear.value || 0);
     * 
     * let armorMeleeFront = parseInt(actorData.data.mods.ac.front.melee || 0);
     * let armorMeleeRear  = parseInt(actorData.data.mods.ac.rear.ranged || 0);
     * 
     * let armorRangedFront = parseInt(actorData.data.mods.ac.front.melee || 0);
     * let armorRangedRear  = parseInt(actorData.data.mods.ac.rear.ranged || 0);
     * 
     */
    // melee/ranged specific AC fields
    let armorMeleeBase = bestArmor;
    let armorRangedBase = bestArmor;
    let armorMeleeMod = 0;
    let armorRangedMod = 0;
    if (actorData.data.mods?.ac?.ranged?.base) {
      const modValue = parseInt(actorData.data.mods.ac.ranged.base || bestArmor);
      if (modValue < armorRangedBase) armorRangedBase = modValue;
    }
    if (actorData.data.mods?.ac?.melee?.base) {
      const modValue = parseInt(actorData.data.mods.ac.melee.base || bestArmor);
      if (modValue < armorMeleeBase) armorMeleeBase = modValue;
    }

    if (actorData.data.mods?.ac?.ranged?.value) {
      const modValue = parseInt(actorData.data.mods.ac.ranged.value || 0);
      armorRangedMod = -(modValue);
    }
    if (actorData.data.mods?.ac?.melee?.value) {
      const modValue = parseInt(actorData.data.mods.ac.melee.value || 0);
      armorMeleeMod = -(modValue);
    }

    let armorFront = actorData.data.mods?.ac?.front?.value ? parseInt(actorData.data.mods.ac.front.value || 0) : 0;
    let armorRear = actorData.data.mods?.ac?.rear?.value ? parseInt(actorData.data.mods.ac.rear.value) : 0;

    let armorMeleeFront = actorData.data.mods?.ac?.front?.melee ? parseInt(actorData.data.mods.ac.front.melee) : 0;
    let armorMeleeRear = actorData.data.mods?.ac?.rear?.ranged ? parseInt(actorData.data.mods.ac.rear.ranged) : 0;

    let armorRangedFront = actorData.data.mods?.ac?.front?.melee ? parseInt(actorData.data.mods.ac.front.melee) : 0;
    let armorRangedRear = actorData.data.mods?.ac?.rear?.ranged ? parseInt(actorData.data.mods.ac.rear.ranged) : 0;

    //TODO adjust for magic rings/cloaks and magic armor/etc (some items dont work with others)

    // complete AC with everything
    actorData.armorClass.normal =
      actorData.armorClass.armor +
      actorData.armorClass.shield +
      actorData.armorClass.ring +
      actorData.armorClass.cloak +
      actorData.armorClass.modEffects +
      actorData.armorClass.other +
      armorFront + armorRear +
      actorData.armorClass.dex;

    // remove shield
    actorData.armorClass.shieldless =
      actorData.armorClass.armor +
      actorData.armorClass.ring +
      actorData.armorClass.cloak +
      actorData.armorClass.modEffects +
      actorData.armorClass.other +
      armorRear +
      actorData.armorClass.dex;

    // remove dex/shield
    actorData.armorClass.rear =
      actorData.armorClass.armor +
      actorData.armorClass.ring +
      actorData.armorClass.cloak +
      actorData.armorClass.modEffects +
      armorRear +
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
      armorFront + armorRear +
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
      armorRangedFront + armorRangedRear +
      actorData.armorClass.dex;

    actorData.armorClass.acrangedfront =
      armorRangedBase +
      armorRangedMod +
      actorData.armorClass.shield +
      actorData.armorClass.ring +
      actorData.armorClass.cloak +
      actorData.armorClass.modEffects +
      actorData.armorClass.other +
      armorRangedFront + armorRangedRear +
      actorData.armorClass.dex;

    actorData.armorClass.acrangedrear =
      armorRangedBase +
      armorRangedMod +
      actorData.armorClass.ring +
      actorData.armorClass.cloak +
      actorData.armorClass.modEffects +
      actorData.armorClass.other +
      armorRangedRear;

    // melee specific AC
    actorData.armorClass.armormelee =
      armorMeleeBase +
      armorMeleeMod +
      actorData.armorClass.shield +
      actorData.armorClass.ring +
      actorData.armorClass.cloak +
      actorData.armorClass.modEffects +
      actorData.armorClass.other +
      armorMeleeFront + armorMeleeRear +
      actorData.armorClass.dex;

    actorData.armorClass.armormeleefront =
      armorMeleeBase +
      armorMeleeMod +
      actorData.armorClass.shield +
      actorData.armorClass.ring +
      actorData.armorClass.cloak +
      actorData.armorClass.modEffects +
      actorData.armorClass.other +
      armorMeleeFront +
      actorData.armorClass.dex;

    actorData.armorClass.armormeleerear =
      armorMeleeBase +
      armorMeleeMod +
      actorData.armorClass.shield +
      actorData.armorClass.ring +
      actorData.armorClass.cloak +
      actorData.armorClass.modEffects +
      actorData.armorClass.other +
      armorMeleeRear;
    // actorData.armorClass.dex;

    console.log("actor.js _prepareArmorClass", actorData);
    // console.log("actor.js _prepareArmorClass end", duplicate(actorData));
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
    //     paralyzation:0,
    //     poison: 0,
    //     death:0,
    //     rod:0,
    //     staff:0,
    //     wand:0,
    //     petrification: 0,
    //     polymorph:0,
    //     breath:0,
    //     spell:0,
    //  },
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
   * Organize and classify Items for Character sheets.
   *
   * @param {Object} actorData The actor to prepare.
   *
   * @return {undefined}
   */
  _prepareCharacterItems(data) {
    console.log("actor.js", "_prepareCharacterItems", "data-->", data);

    data.weapons = data.items.filter(function (item) { return item.type === 'weapon' });

    data.potions = data.items.filter(function (item) { return item.type === 'potion' });

    data.skills = data.items.filter(function (item) { return (item.type === 'skill' || item.type === 'ability') });

    data.spells = data.items.filter(function (item) { return item.type === 'spell' });

    data.armors = data.items.filter(function (item) { return game.osric.config.itemProtectionTypes.includes(item.type) });

    data.containers = data.items.filter(function (item) { return item.type === 'container' });

    data.kits = data.items.filter(function (item) { return item.type === 'kit' });

    data.classes = data.items.filter(function (item) { return item.type === 'class' });

    data.abilities = data.items.filter(function (item) { return item.type === 'ability' });

    data.activeClasses = data.items.filter(function (item) { return item.type === 'class' && item.data.data.active });
    data.deactiveClasses = data.items.filter(function (item) { return item.type === 'class' && !item.data.data.active });

    // data.gear = data.items.filter(function (item) { return item.type === 'item' });
    data.gear = data.items.filter(function (item) { return game.osric.config.itemGearTypes.includes(item.type) });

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
        item.type !== 'class'
    });

    data.inventory.sort(utilitiesManager.sortByRecordName);

    // for now we're excluding spells, we'll need to sort out how to do scrolls if we want to use them like that
    data.actionInventory = data.items.filter(function (item) { return item.type !== 'spell' });
    data.actionInventory.sort(utilitiesManager.sortByRecordName);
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
  async _chatRoll(data = {}, actionSource = this) {
    let chatData = {
      user: game.user.id,
      speaker: ChatMessage.getSpeaker()
    };

    console.log("actor.js _chatRoll this ", this);
    console.log("actor.js _chatRoll actionSource ", actionSource);
    console.log("actor.js _chatRoll", { data });

    const token = this.getToken();

    let cardData = {
      ...this.data,
      item: data.item,
      sourceActor: this,
      sourceToken: token,
      owner: this.id,
      actions: actionSource.data.data.actionList[data.actionGroup],
      ...data
    };

    chatData.content = await renderTemplate(this.chatTemplate[data.type], cardData);

    //TODO check this for correctness later
    chatData.roll = true;
    return ChatMessage.create(chatData);
  }


  /**
  * 
  * @override We override to remove sub-items also
  * 
  * @param {String} embeddedName The name of the embedded Document type
  * @param {Array.<string>} ids An array of string ids for each Document to be deleted
  * @param {{}} contextopt  Additional context which customizes the deletion workflow
  * @returns 
  */
  async deleteEmbeddedDocuments(embeddedName, ids, contextopt) {
    // console.log("actor.js deleteEmbeddedDocuments 1", { embeddedName, ids, contextopt });
    if (embeddedName === 'Item') {
      for (const itemId of ids) {
        const source = this.items.get(itemId);
        if (source && source.data.data?.itemList && source.data.data.itemList.length) {
          this.deleteEmbeddedDocuments("Item", source.data.data.itemList);
        }
      }
    }
    return super.deleteEmbeddedDocuments(embeddedName, ids, contextopt);
  }

  /**
   * 
   * Override to create itemList sub-items
   * 
   * @param {String} embeddedName The name of the embedded Document type
   * @param {Array.<object>} data An array of data objects used to create multiple documents
   * @param {DocumentModificationContext} contextopt Additional context which customizes the creation workflow
   */
  async createEmbeddedDocuments(embeddedName, data, contextopt) {
    console.log("actor.js createEmbeddedDocuments 1", { embeddedName, data, contextopt });
    if (embeddedName === 'Item') {
      // console.log("actor.js createEmbeddedDocuments checking for sub-items");
      for (const source of data) {
        // console.log("actor.js createEmbeddedDocuments source", source);

        // set quantity to 1 if it's set to 0
        if (!source.data.quantity) source.data.quantity = 1;
        // set default equip state

        switch (source.type) {
          case 'armor':
          case 'weapon':
            source.data.location.state = game.osric.library.const.location.EQUIPPED;
            break;
          default:
            source.data.location.state = game.osric.library.const.location.CARRIED;
            break;
        }

        // check for sub-items and add them
        if (source && source.data?.itemList && source.data.itemList.length) {
          const itemList = [];
          for (const subItemId of source.data.itemList) {
            const newSubItem = game.items.get(subItemId);
            if (newSubItem) {
              const newItemData = foundry.utils.deepClone(newSubItem.toObject());
              if (newItemData) {
                itemList.push(newItemData);
              }
            }
          }
          if (itemList.length) {
            const newList = await this.createEmbeddedDocuments("Item", itemList, { keepId: true });
            // console.log("actor.js createEmbeddedDocuments newList", { newList });
          }
        }
      }
    }
    console.log("actor.js createEmbeddedDocuments processing super");
    return super.createEmbeddedDocuments(embeddedName, data, contextopt);
  }


  /**
   * 
   * Used for spells stored on server as world or in pack.
   * 
   * @param {*} list 
   * @param {*} id 
   * @returns 
   */
  _getSpellById(list, id) {
    let spellItem;

    for (const spell of list) {
      if (spell.id === id) {
        spellItem = spell;
        break;
      }
    }

    return spellItem;
  }

}

