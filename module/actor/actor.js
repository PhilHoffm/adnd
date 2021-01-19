import { OSRIC } from '../config.js';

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

    // console.log("actor-sheet.js", "prepareDerivedData", "this", this)
    // console.log("actor-sheet.js", "prepareDerivedData", "actorData", actorData)
    // console.log("actor-sheet.js", "prepareDerivedData", "data", data)

    // ability fields like opendoors, spell failure
    this._buildAbilityFields(data);

    // Prepare items.
    if (data.isPC) {
      this._prepareCharacterItems(actorData);
    } else {
      // TODO NPC specific prepare...
      this._prepareCharacterItems(actorData);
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
   * Organize and classify Items for Character sheets.
   *
   * @param {Object} actorData The actor to prepare.
   *
   * @return {undefined}
   */
  _prepareCharacterItems(data) {
    //console.log("actor-sheet.js", "_prepareCharacterItems", "data-->", data);

    data.weapons = data.items.filter(function (item) { return item.type === 'weapon' });
    data.skills = data.items.filter(function (item) { return item.type === 'skill' });
    data.powers = data.items.filter(function (item) { return item.type === 'power' });
    data.armors = data.items.filter(function (item) { return item.type === 'armor' });
    data.containers = data.items.filter(function (item) { return item.type === 'container' });
    data.kits = data.items.filter(function (item) { return item.type === 'kit' });
    data.classes = data.items.filter(function (item) { return item.type === 'class' });
    data.gear = data.items.filter(function (item) { return item.type === 'item' });

    data.resists = data.items.filter(function (item) { return item.type === 'resist' });

    //TODO find a better way to do this
    // populate item.label to include count
    for (let [key, itm] of Object.entries(data.items)) {
      if (itm.data.quantity > 1) {
        itm.label = itm.name + " x" + itm.data.quantity;
      } else {
        itm.label = itm.name
      }
    }
  }




}