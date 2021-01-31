import { OSRIC } from '../config.js';
import * as effectManager from "../effects.js";
/**
 * Extend the base Actor entity by defining a custom roll data structure which is ideal for the Simple system.
 * @extends {Actor}
 */
export class OSRICActor extends Actor {



  /**
   * Augment the basic actor data with additional dynamic data.
   */
  prepareData() {
    super.prepareData();

    const actorData = this.data;
    const data = actorData.data;
    const flags = actorData.flags;

    // Make separate methods for each Actor type (character, npc, etc.) to keep
    // things organized.
    if (actorData.type === 'character') this._prepareCharacterData(actorData);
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

    console.log("actor.js", "prepareDerivedData", "this", this)
    console.log("actor.js", "prepareDerivedData", "actorData", actorData)
    // console.log("actor-sheet.js", "prepareDerivedData", "data", data)


    // @abilities.*, ability fields like opendoors, spell failure
    this._buildAbilityFields(data);

    // @mods.* values
    this._prepareMods(actorData);

    // Prepare items.
    if (isPC) {
      this._prepareCharacterItems(actorData);
    } else {
      // TODO NPC specific prepare...
      this._prepareCharacterItems(actorData);
    }

  }

  /**
   * 
   * @param {ActorData} data 
   */
  _prepareMods(data) {
    console.log("actor.js", "_prepareMods", "data", data)
    // so we can use '{min(10,@level.arcane)}d6' or + @mods.attack.melee
    // these will need to take into account str/dex, situational, effects/etc..
    // add data.level.{divine|arcane|highest}
    // add data.mods.attack.{melee|range|thrown}
    // add data.mods.damage.{melee|range|thrown}
    data.data.level = {};
    data.data.level.divine = 0;
    data.data.level.arcane = 0;
    data.data.level.highest = 0;

    data.data.mods = {};
    data.data.mods.attack = {};
    data.data.mods.damage = {};

    const activeEffectsList = data.effects.filter((effect) => { return !effect.disabled });
    // console.log("actor.js", "_prepareMods", "activeEffectsList", activeEffectsList)

    const attacksList = effectManager.getEffectsByChangesKey('ATTACK', activeEffectsList);
    const atkMod = effectManager.getEffectChangesValueTotal('ATTACK', attacksList);

    const damageList = effectManager.getEffectsByChangesKey('DAMAGE', activeEffectsList);
    const dmgMod = effectManager.getEffectChangesValueTotal('DAMAGE', damageList);

    const meleeAttacksList = effectManager.getEffectsByChangesKey('MELEEATTACK', activeEffectsList);
    const meleeAttackMod = effectManager.getEffectChangesValueTotal('MELEEATTACK', meleeAttacksList);

    const meleeDamageList = effectManager.getEffectsByChangesKey('MELEEDAMAGE', activeEffectsList);
    const meleeDamageMod = effectManager.getEffectChangesValueTotal('MELEEDAMAGE', meleeDamageList);

    const rangeAttacksList = effectManager.getEffectsByChangesKey('RANGEATTACK', activeEffectsList);
    const rangeAttackMod = effectManager.getEffectChangesValueTotal('RANGEATTACK', rangeAttacksList);

    const rangeDamageList = effectManager.getEffectsByChangesKey('RANGEDAMAGE', activeEffectsList);
    const rangeDamageMod = effectManager.getEffectChangesValueTotal('RANGEDAMAGE', rangeDamageList);

    // console.log("actor.js", "_prepareMods", "attacksList", attacksList)
    // console.log("actor.js", "_prepareMods", "atkMod", atkMod)
    // console.log("actor.js", "_prepareMods", "dmgMod", dmgMod)
    // console.log("actor.js", "_prepareMods", "meleeAttackMod", meleeAttackMod)
    // console.log("actor.js", "_prepareMods", "meleeDamageMod", meleeDamageMod)
    // console.log("actor.js", "_prepareMods", "rangeAttackMod", rangeAttackMod)
    // console.log("actor.js", "_prepareMods", "rangeDamageMod", rangeDamageMod)

    // melee
    data.data.mods.attack.melee = data.data.abilities.str.hit + atkMod + meleeAttackMod;
    data.data.mods.damage.melee = data.data.abilities.str.dmg + dmgMod + meleeDamageMod;
    // range
    data.data.mods.attack.range = data.data.abilities.dex.missile + atkMod + rangeAttackMod;
    data.data.mods.damage.range = dmgMod + rangeDamageMod;
    // thrown
    data.data.mods.attack.thrown = data.data.abilities.dex.missile + data.data.abilities.str.hit;
    data.data.mods.damage.thrown = data.data.abilities.str.dmg + dmgMod + meleeAttackMod;
  }

  /**
   * Organize and classify Items for Character sheets.
   *
   * @param {Object} actorData The actor to prepare.
   *
   * @return {undefined}
   */
  _prepareCharacterItems(data) {
    // console.log("actor-sheet.js", "_prepareCharacterItems", "data-->", data);

    data.weapons = data.items.filter(function (item) { return item.type === 'weapon' });
    data.skills = data.items.filter(function (item) { return item.type === 'skill' });
    data.powers = data.items.filter(function (item) { return item.type === 'power' });
    data.armors = data.items.filter(function (item) { return item.type === 'armor' });
    data.containers = data.items.filter(function (item) { return item.type === 'container' });
    data.kits = data.items.filter(function (item) { return item.type === 'kit' });
    data.classes = data.items.filter(function (item) { return item.type === 'class' });
    data.gear = data.items.filter(function (item) { return item.type === 'item' });

    data.resists = data.items.filter(function (item) { return item.type === 'resist' });

    //TODO find a better way to do this, should be in item-sheet prep? or at least actor-sheet
    // populate item.label to include count
    for (let [key, itm] of Object.entries(data.items)) {
      if (itm.data.quantity > 1) {
        itm.label = itm.name + " x" + itm.data.quantity;
      } else {
        itm.label = itm.name
      }
    }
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

}