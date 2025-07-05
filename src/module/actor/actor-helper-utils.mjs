import { ARS } from '../config.js';
import { ARSDice } from '../dice/dice.js';
import { onManageActiveEffect, prepareActiveEffectCategories } from '../effect/effects.js';
import * as utilitiesManager from '../utilities.js';
import { isControlActive, isAltActive, isShiftActive } from '../utilities.js';
import * as dialogManager from '../dialog.js';
import * as debug from '../debug.js';
import { ARSPsionics } from '../psionics/psionics.js';

export const ActorHelperUtils = {
    /**
     * Public API methods (these are the ones called from outside)
     */

    // Public method for updateFromClasses
    async updateFromClasses(actor, level, levelIndex, sourceClass) {
        return await this._updateFromClasses(actor, level, levelIndex, sourceClass);
    },

    // Public method for configureHealth
    async configureHealth(actor, sourceClass, advancementBundle, advancement, levelup, processingDrop) {
        return await this._configureHealth(actor, sourceClass, advancementBundle, advancement, levelup, processingDrop);
    },

    // Public method for reconfigureSaves
    async reconfigureSaves(actor, levelIndex, sourceClass) {
        return await this._reconfigureSaves(actor, levelIndex, sourceClass);
    },

    // Public method for reconfigureAcademics
    async reconfigureAcademics(actor, source, level, showitems = true) {
        return await this._reconfigureAcademics(actor, source, level, showitems);
    },

    // Public method for reconfigureRacialsAndBackground
    async reconfigureRacialsAndBackground(actor, level) {
        return await this._reconfigureRacialsAndBackground(actor, level);
    },

    // Public method for reconfigureAttributes
    async reconfigureAttributes(actor) {
        return await this._reconfigureAttributes(actor);
    },

    // Public method for reconfigureSpellInfo
    async reconfigureSpellInfo(actor) {
        return await this._reconfigureSpellInfo(actor);
    },

    // Public method for reconfigurePsionics
    async reconfigurePsionics(actor) {
        return await this._reconfigurePsionics(actor);
    },

    // Public method for updateForLevelChange
    async updateForLevelChange(actor, sourceClass, levelup, processingDrop = false) {
        return await this._updateForLevelChange(actor, sourceClass, levelup, processingDrop);
    },

    /**
     * Private implementation methods (with leading underscores)
     */

    /**
     * Update various features/attributes for class/level change
     *
     * @param {Actor} actor The actor to update
     * @param {number} level The new level
     * @param {number} levelIndex The index of the level (level - 1)
     * @param {Item} sourceClass The class item that is being changed
     */
    async _updateFromClasses(actor, level, levelIndex, sourceClass) {
        await this._reconfigureAcademics(actor, sourceClass, level);
        await this._reconfigureRacialsAndBackground(actor, level);
        await this._reconfigureSaves(actor, levelIndex, sourceClass);
        await this._reconfigureAttributes(actor);
        await this._reconfigureSpellInfo(actor);
        await this._reconfigurePsionics(actor); // #psionic - progression for psp, disciplines, devotions and sciences
    },

    /**
     * Configure health for level change
     *
     * @param {Actor} actor The actor to update
     * @param {Item} sourceClass The class item being changed
     * @param {Array} advancementBundle The advancement bundle from the class
     * @param {Object} advancement The advancement object for this level
     * @param {boolean} levelup Whether this is a level up (true) or level down (false)
     * @param {boolean} processingDrop Whether we're processing a dropped class
     */
    async _configureHealth(actor, sourceClass, advancementBundle, advancement, levelup, processingDrop) {
        const currentRanks = Object.values(sourceClass.system.ranks);
        if (levelup) {
            let activeClassCount = Object.values(actor.activeClasses).length;
            const deactiveClassCount = Object.values(actor.deactiveClasses).length;

            // if we're processing a class add from a new drag/dropped, we add 1 to the list.
            activeClassCount += processingDrop ? 1 : 0;

            const maxInactiveLevel = actor.getMaxInactive();

            if (advancement.level >= 1 && deactiveClassCount > 0 && maxInactiveLevel >= advancement.level) {
                // this is a dual class character that has not made it past previous class
                // so they do not get HD rolled
                advancement.hp = 0;
            } else {
                const levelIndex = advancement.level - 1;

                const hpFormula = currentRanks[levelIndex].hdformula;
                const roll = await new Roll(String(hpFormula), actor.getRollData()).evaluate();
                let speaker = ChatMessage.getSpeaker({ actor });
                // we calculate hp based on number classes/etc in _prepareClassData using the advancement[] array
                const addHP = roll.total;

                const label = `Rolled ${addHP} hitpoints for ${sourceClass.name}`;
                roll.toMessage({ speaker, flavor: label }, {});

                // calculate hp on character in _prepareClassData
                // update item advancement records
                advancement.hp = addHP;
            }
        } else {
            if (advancementBundle.length) {
                const previousHP = advancementBundle[advancementBundle.length - 1].hp;
                // Fix: Calculate new HP values properly without modifying actor data directly
                const currentMaxHP = actor.system.attributes.hp.max;
                let newMaxHP = currentMaxHP - previousHP;
                let newValueHP = actor.system.attributes.hp.value;

                if (newValueHP > newMaxHP) {
                    newValueHP = newMaxHP;
                }

                const updates = {
                    'system.attributes.hp.max': newMaxHP,
                    'system.attributes.hp.value': newValueHP,
                };
                await actor.update(updates);
            }
        }
    },

    /**
     * Reconfigure saves for class add/level changes
     *
     * @param {Actor} actor The actor to update
     * @param {number} levelIndex The index of the level to configure for (level-1)
     * @param {Item} sourceClass The class being changed
     */
    async _reconfigureSaves(actor, levelIndex, sourceClass) {
        let saves = {
            paralyzation: { value: 20 },
            poison: { value: 20 },
            death: { value: 20 },
            rod: { value: 20 },
            staff: { value: 20 },
            wand: { value: 20 },
            petrification: { value: 20 },
            polymorph: { value: 20 },
            breath: { value: 20 },
            spell: { value: 20 },
        };

        // check all active classes for save values for this level
        actor.classes.forEach((classEntry) => {
            let currentLevelIndex = levelIndex;
            if (classEntry != sourceClass) {
                currentLevelIndex = actor.getClassLevel(classEntry) - 1;
            }
            console.log('actor.js _reconfigureSaves', {
                currentLevelIndex,
                classEntry,
            });
            for (let [key, saveType] of Object.entries(saves)) {
                const currentRanks = Object.values(classEntry.system.ranks);
                if (currentLevelIndex >= 0 && currentLevelIndex <= currentRanks.length - 1) {
                    const classSaveValue = currentRanks[currentLevelIndex][key];
                    if (saveType.value > classSaveValue) {
                        saves[key].value = classSaveValue;
                    }
                }
            }
        });

        // set new save values on character
        const saveBundle = foundry.utils.deepClone(actor.system.saves);
        for (let [key, cSaveType] of Object.entries(saveBundle)) {
            saveBundle[key].value = saves[key].value;
        }
        await actor.update({ 'system.saves': saveBundle });
    },

    /**
     * Add/remove abilities/skills (class.system.itemList items) on this class for this level
     * Supports adding and removing if the levels change.
     *
     * @param {Actor} actor The actor to update
     * @param {Item} source The class/race/background being configured
     * @param {number} level The current level
     * @param {boolean} showitems Whether to show dialog with items created
     */
    async _reconfigureAcademics(actor, source, level, showitems = true) {
        const addAbilities = [];
        const addAbilitiesIds = [];
        const removeAbilityIds = [];

        // check itemList on the class object to see if we have a skill/ability to add/remove at this level
        console.log('actor-helper-utils.mjs _reconfigureAcademics source.system.itemList=', source.system.itemList);
        for (const subItem of source.system.itemList) {
            const subItemLevel = parseInt(subItem.level) || 0;
            const subItemSkillTarget = parseInt(subItem.skilltarget) || 0;
            const subItemProfCost = parseInt(subItem.cost) || 0;
            if (!subItem.id && subItem.uuid) subItem.id = subItem.uuid.split('.').pop();
            let abilityItem = actor.getEmbeddedDocument('Item', subItem.id);
            // we have ability and yet we're to low for it now
            if (abilityItem && subItemLevel > level) {
                removeAbilityIds.push(subItem.id);
                // dont have ability but we can use it
            } else if (!abilityItem && (!subItemLevel || subItemLevel <= level)) {
                // get the source of the item
                let newAbility = await utilitiesManager.getItem(subItem.id);

                if (newAbility) {
                    const newAbilityData = foundry.utils.deepClone(newAbility.toObject());
                    if (newAbility.type == 'skill' && subItemSkillTarget) {
                        newAbilityData.system.features.target = subItemSkillTarget;
                        if (!isNaN(subItemProfCost)) newAbilityData.system.features.cost = subItemProfCost;
                    }
                    if (subItemProfCost > -1) {
                        switch (newAbility.type) {
                            case 'skill':
                                newAbilityData.system.features.cost = subItemProfCost;
                                break;
                            case 'proficiency':
                                newAbilityData.system.proficiencies.cost = subItemProfCost;
                                break;
                        }
                    }
                    newAbilityData.system.sourceUuid = newAbility.uuid;
                    addAbilities.push(newAbilityData);
                    addAbilitiesIds.push(newAbility.id);
                }
            }
        }

        if (source.type === 'race') {
            const raceSize = source.system.attributes.size;
            await actor.update({ 'system.attributes.size': raceSize });
        }

        // add any abilities missing
        if (addAbilities.length) {
            await actor.createEmbeddedDocuments('Item', addAbilities, {
                keepId: true,
            });
            if (showitems)
                await dialogManager.showItems(
                    actor,
                    addAbilitiesIds,
                    `Added the following`,
                    `Items Added (Advancement Change)`
                );
        }
        // remove any abilities we dont have
        if (removeAbilityIds.length) {
            await actor.deleteEmbeddedDocuments('Item', removeAbilityIds);
            await dialogManager.showItems(actor, removeAbilityIds, `Removed the following`, `Items Added (Advancement Change)`);
        }
    },

    /**
     * Update abilities/skills for race and background items
     *
     * @param {Actor} actor The actor to update
     * @param {number} level The current level
     */
    async _reconfigureRacialsAndBackground(actor, level) {
        for (const background of actor.backgrounds) {
            await this._reconfigureAcademics(actor, background, level);
        }

        for (const race of actor.races) {
            await this._reconfigureAcademics(actor, race, level);
        }
    },

    /**
     * Reconfigure attributes for class/level change
     *
     * @param {Actor} actor The actor to update
     */
    async _reconfigureAttributes(actor) {
        let ac = 10;
        let move = 0;
        let thaco = 20;

        actor.classes.forEach((classEntry) => {
            const currentRanks = Object.values(classEntry.system.ranks);
            const maxLevelIndex = classEntry.system.advancement.length - 1;
            const index = maxLevelIndex < 0 ? 0 : maxLevelIndex;
            if (currentRanks[index]?.ac !== undefined && currentRanks[index]?.ac !== null && currentRanks[index].ac < ac)
                ac = currentRanks[index].ac;
            if (
                currentRanks[index]?.thaco !== undefined &&
                currentRanks[index]?.thaco !== null &&
                currentRanks[index].thaco < thaco
            )
                thaco = currentRanks[index].thaco;
            if (
                currentRanks[index]?.move !== undefined &&
                currentRanks[index]?.move !== null &&
                currentRanks[index].move > move
            )
                move = currentRanks[index].move;
        });

        const updates = {
            'system.attributes.ac.value': ac,
            'system.attributes.thaco.value': thaco,
            'system.attributes.movement.value': move,
        };

        await actor.update(updates);
    },

    /**
     * Recalculate all spell slots and cast level
     *
     * @param {Actor} actor The actor to update
     */
    async _reconfigureSpellInfo(actor) {
        let dataBundle = foundry.utils.deepClone(actor.system.spellInfo);

        for (const spellType of ['arcane', 'divine']) {
            // set spell cast level to 0
            dataBundle.level[spellType].value = 0;
            // iterate over each level of spell reset to 0

            Object.values(dataBundle.slots[spellType].value).forEach((value, spellLevel) => {
                dataBundle.slots[spellType].value[spellLevel] = 0;
            });
        }

        // go through each class and add in spell slots for levelIndex
        for (const classEntry of actor.classes) {
            const currentRanks = Object.values(classEntry.system.ranks);
            const maxLevelIndex = classEntry.system.advancement.length - 1;
            if (maxLevelIndex >= 0) {
                for (const spellType of ['arcane', 'divine']) {
                    // set "effective cast level"
                    if (dataBundle.level[spellType].value < currentRanks[maxLevelIndex].casterlevel[spellType]) {
                        dataBundle.level[spellType].value = currentRanks[maxLevelIndex].casterlevel[spellType];
                    }

                    // iterate over each level of spell and add slots in total
                    for (
                        let spellLevel = 0;
                        spellLevel < Object.values(dataBundle.slots[spellType].value).length;
                        spellLevel++
                    ) {
                        dataBundle.slots[spellType].value[spellLevel] += currentRanks[maxLevelIndex][spellType][spellLevel];
                    }
                }
            }
        }

        await actor.update({ 'system.spellInfo': dataBundle });
    },

    /**
     * Reconfigure psionic attributes for class/level change
     *
     * @param {Actor} actor The actor to update
     */
    async _reconfigurePsionics(actor) {
        // #psionic
        let curPSP = actor.system.psionics.psp.base || 0;
        let curPSP_Atk = actor.system.psionics.pspattack.base || 0;
        let curPSP_Def = actor.system.psionics.pspdefense.base || 0;
        let newPSP = 0;
        let disciplines = 0;
        let sciences = 0;
        let devotions = 0;
        let defenseModes = 0;
        let isPsionic = false;
        const usePsionicsV1 = game.settings.get('ars', 'usePsionicsV1');

        // Iterate through the actor's classes
        for (const classEntry of actor.classes) {
            const ranks = foundry.utils.deepClone(classEntry.system.ranks);
            const maxLevelIndex = classEntry.system.advancement.length - 1;
            const index = Math.max(0, maxLevelIndex);
            const curRank = ranks[index];
            isPsionic = classEntry.system.isPsionic;

            if (!isPsionic) continue;

            const generateStartingPSP = ranks[0]?.psionic?.psp === 0;
            const resetPSP = curRank?.psionic?.psp !== 0;

            disciplines += Number(curRank?.psionic?.disciplines || 0);
            sciences += Number(curRank?.psionic?.sciences || 0);
            devotions += Number(curRank?.psionic?.devotions || 0);
            defenseModes += Number(curRank?.psionic?.defenseModes || 0);

            if (resetPSP) {
                curPSP = curRank?.psionic?.psp || curPSP;
            } else {
                // 1e
                if (usePsionicsV1) {
                    const psiStrength = generateStartingPSP
                        ? (await ARSPsionics.generatePsionicStrength(actor)).psionicStrength
                        : curPSP_Atk;
                    curPSP_Atk = psiStrength;
                    curPSP_Def = psiStrength;
                }
                // 2e
                else {
                    newPSP = generateStartingPSP
                        ? ARSPsionics.getInherentPotential(actor)
                        : ARSPsionics.gainPSPsOnLevelUp(actor);
                    curPSP += newPSP;
                }
            }

            ranks[index].psionic.psp = usePsionicsV1 ? curPSP_Atk : curPSP;
            await classEntry.update({ 'system.ranks': ranks });
        }

        // Update actor's psionic data
        await actor.update({
            'system.psionics.isPsionic': isPsionic,
            'system.psionics.psp.base': curPSP,
            'system.psionics.psp.value': curPSP,
            'system.psionics.pspattack.base': curPSP_Atk,
            'system.psionics.pspattack.value': curPSP_Atk,
            'system.psionics.pspdefense.base': curPSP_Def,
            'system.psionics.pspdefense.value': curPSP_Def,
            'system.psionics.disciplines': disciplines,
            'system.psionics.sciences': sciences,
            'system.psionics.devotions': devotions,
            'system.psionics.defenseModes': defenseModes,
        });
    },

    /**
     * Handle level change for a class, including advancement records and health configuration
     *
     * @param {Actor} actor The actor to update
     * @param {Item} sourceClass The class item being changed
     * @param {boolean} levelup Whether this is a level up (true) or level down (false)
     * @param {boolean} processingDrop Whether we're processing a dropped class
     */
    async _updateForLevelChange(actor, sourceClass, levelup, processingDrop = false) {
        // the advancement records from all level ups
        let advancementBundle = Object.values(foundry.utils.deepClone(sourceClass.system.advancement));
        // the record we store on the class item to track what happened in this level
        let advancement = levelup ? {} : advancementBundle[advancementBundle.length - 1];
        const level = levelup ? advancementBundle.length + 1 : advancementBundle.length - 1 || 1;
        const levelIndex = level - 1;
        advancement.level = level;

        const maxLevel = Object.values(sourceClass.system.ranks).length;
        const currentLevel = advancementBundle.length;

        if (levelup && currentLevel >= maxLevel) {
            ui.notifications.error(`Already highest level in "${sourceClass.name}".`);
        } else if (!levelup && currentLevel <= 1) {
            ui.notifications.error(`Already lowest level in "${sourceClass.name}".`);
        } else {
            await this._configureHealth(actor, sourceClass, advancementBundle, advancement, levelup, processingDrop);

            // pop last entry in advancement records if removing level
            if (!levelup) {
                advancementBundle.pop();
            } else {
                advancementBundle.push(advancement);
            }
            //this needs to be updated before updateFromClasses is run
            await sourceClass.update({
                'system.advancement': advancementBundle,
            });

            // update for classes data
            await this._updateFromClasses(actor, level, levelIndex, sourceClass);
        }
    },

    /**
     * Disable any fields that are overridden by active effects and display an informative tooltip.
     * @param {HTMLElement} rootElement  The sheet's rendered HTML element.
     * @param {Actor} actor  The actor instance.
     */
    disableOverriddenFields(rootElement, actor) {
        for (const [key, value] of Object.entries(foundry.utils.flattenObject(actor.overrides))) {
            const controls = rootElement.querySelectorAll(`input[name="${key}"], select[name="${key}"]`);
            controls.forEach((control) => {
                control.classList.add('glow-box');
                control.disabled = true;
                control.setAttribute('data-tooltip', 'ARS.ActiveEffectOverrideWarning');
            });
        }
    },

    async cloneTokenToOther(actor) {
        const newType = actor.type === 'character' ? 'npc' : 'character';
        if (
            await dialogManager.confirm(
                `Are you sure you want to create a ${newType} clone of ${actor.name}?`,
                'Clone Conversion'
            )
        ) {
            const actorData = actor.toObject();
            actorData.type = newType;
            actorData.name = actor.name + ` (${newType})`;
            actorData.folder = undefined;
            return Actor.create(
                { ...actorData },
                {
                    renderSheet: true,
                }
            );
        }
    },
};
