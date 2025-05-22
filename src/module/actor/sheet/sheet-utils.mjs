import * as SheetEvents from './sheet-events.mjs';
import * as utilitiesManager from '../../utilities.js';
import * as dialogManager from '../../dialog.js';

/**
 * Utility helpers for ARSActorSheetV2 and descendants.
 */
export const SheetUtils = {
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

    /**
     * Register search and filtering functionality for items lists
     * @param {ARSActorSheetV2} sheet - The sheet instance
     * @param {HTMLElement} rootElement - The sheet's rendered HTML element
     */
    registerSearchFilters(sheet, rootElement) {
        // Find all search inputs
        const searchInputs = rootElement.querySelectorAll('.item-search-input');

        searchInputs.forEach((input) => {
            // Find the target container for this search input
            const targetSelector = input.dataset.target;
            if (!targetSelector) return;

            const targetContainer = rootElement.querySelector(targetSelector);
            if (!targetContainer) return;

            // Add event listeners
            input.addEventListener('keyup', (event) => {
                this._handleSearch(event, targetContainer);
            });

            input.addEventListener('search', (event) => {
                this._handleSearch(event, targetContainer);
            });

            // Add clear button functionality if present
            const clearButton = input.nextElementSibling?.classList.contains('item-search-clear')
                ? input.nextElementSibling
                : null;

            if (clearButton) {
                clearButton.addEventListener('click', () => {
                    input.value = '';
                    input.dispatchEvent(new Event('search'));
                });
            }
        });

        // Filter dropdowns
        const filterSelects = rootElement.querySelectorAll('.item-filter-select');

        filterSelects.forEach((select) => {
            const targetSelector = select.dataset.target;
            if (!targetSelector) return;

            const targetContainer = rootElement.querySelector(targetSelector);
            if (!targetContainer) return;

            select.addEventListener('change', (event) => {
                this._handleFilter(event, targetContainer);
            });
        });
    },

    /**
     * Handle search input events for item lists
     * @param {Event} event - The search input event
     * @param {HTMLElement} container - The container with items to filter
     * @private
     */
    _handleSearch(event, container) {
        const searchTerm = event.target.value.toLowerCase();
        const items = container.querySelectorAll('.item');

        items.forEach((item) => {
            const name = item.querySelector('.item-name')?.textContent.toLowerCase() || '';
            const description = item.querySelector('.item-description')?.textContent.toLowerCase() || '';
            const type = item.getAttribute('data-item-type')?.toLowerCase() || '';

            const isMatch = name.includes(searchTerm) || description.includes(searchTerm) || type.includes(searchTerm);

            item.style.display = isMatch ? 'flex' : 'none';
        });
    },

    /**
     * Handle filter dropdown events
     * @param {Event} event - The triggering event
     * @param {HTMLElement} container - The container with items to filter
     * @private
     */
    _handleFilter(event, container) {
        const filterValue = event.target.value;
        const items = container.querySelectorAll('.item');

        if (filterValue === 'all') {
            items.forEach((item) => (item.style.display = 'flex'));
            return;
        }

        items.forEach((item) => {
            const itemType = item.dataset.itemType;
            const visible = itemType === filterValue;
            item.style.display = visible ? 'flex' : 'none';
        });
    },

    /**
     * Attach drag handlers to inventory items
     * @param {ARSActorSheetV2} sheet - The sheet instance
     * @param {HTMLElement} rootElement - The sheet's rendered HTML element
     */
    attachDragHandlers(sheet, rootElement) {
        // Find all draggable item elements
        const draggableItems = rootElement.querySelectorAll('.item-draggable');

        draggableItems.forEach((item) => {
            item.setAttribute('draggable', true);

            // Add event listener for dragstart
            item.addEventListener('dragstart', (event) => {
                sheet._onDragStart(event, item);
            });
        });
    },

    /**
     * Reconfigure saves for class add/level changes
     */
    async reconfigureSaves(actor, levelIndex, sourceClass) {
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

        actor.classes.forEach((classEntry) => {
            let currentLevelIndex = levelIndex;
            if (classEntry !== sourceClass) {
                currentLevelIndex = actor.getClassLevel(classEntry) - 1;
            }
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

        const saveBundle = foundry.utils.deepClone(actor.system.saves);
        for (let [key, cSaveType] of Object.entries(saveBundle)) {
            saveBundle[key].value = saves[key].value;
        }
        await actor.update({ 'system.saves': saveBundle });
    },

    /**
     * Add/remove abilities/skills (class.system.itemList items) on this class for this level
     */
    async reconfigureAcademics(actor, source, level, showitems = true) {
        const addAbilities = [];
        const addAbilitiesIds = [];
        const removeAbilityIds = [];
        for (const subItem of source.system.itemList) {
            const subItemLevel = Number.isNaN(parseInt(subItem.level)) ? 0 : parseInt(subItem.level);
            const subItemSkillTarget = parseInt(subItem.skilltarget) || 0;
            const subItemProfCost = parseInt(subItem.cost) || 0;
            if (!subItem.id && subItem.uuid) subItem.id = subItem.uuid.split('.').pop();
            let abilityItem = actor.getEmbeddedDocument('Item', subItem.id);
            if (abilityItem && subItemLevel > level) {
                removeAbilityIds.push(subItem.id);
            } else if (!abilityItem && (!subItemLevel || subItemLevel <= level)) {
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
        try {
            if (addAbilities.length) {
                await actor.createEmbeddedDocuments('Item', addAbilities, { keepId: true });
                if (showitems)
                    await dialogManager.showItems(
                        actor,
                        addAbilitiesIds,
                        `Added the following`,
                        `Items Added (Advancement Change)`
                    );
            }
            if (removeAbilityIds.length) {
                await actor.deleteEmbeddedDocuments('Item', removeAbilityIds);
                await dialogManager.showItems(
                    actor,
                    removeAbilityIds,
                    `Removed the following`,
                    `Items Removed (Advancement Change)`
                );
            }
        } catch (error) {
            console.error('Error managing embedded documents:', error);
            ui.notifications.error('Failed to update character abilities');
        }
    },

    /**
     * Update abilities/skills for race and background items
     */
    async reconfigureRacialsAndBackground(actor, level) {
        for (const background of actor.backgrounds) {
            await this.reconfigureAcademics(actor, background, level);
        }
        for (const race of actor.races) {
            await this.reconfigureAcademics(actor, race, level);
        }
    },

    /**
     * Reconfigure attributes for class/level change
     */
    async reconfigureAttributes(actor) {
        let ac = 10;
        let move = 0;
        let thaco = 20;

        actor.classes.forEach((classEntry) => {
            const advancement = classEntry.system?.advancement || [];
            const maxLevelIndex = advancement.length - 1;
            const index = maxLevelIndex < 0 ? 0 : maxLevelIndex;
            const currentRanks = Object.values(classEntry.system.ranks);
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
     */
    async reconfigureSpellInfo(actor) {
        let dataBundle = foundry.utils.deepClone(actor.system.spellInfo);

        for (const spellType of ['arcane', 'divine']) {
            dataBundle.level[spellType].value = 0;
            Object.values(dataBundle.slots[spellType].value).forEach((value, spellLevel) => {
                dataBundle.slots[spellType].value[spellLevel] = 0;
            });
        }

        for (const classEntry of actor.classes) {
            const currentRanks = Object.values(classEntry.system.ranks);
            const maxLevelIndex = classEntry.system.advancement.length - 1;
            if (maxLevelIndex >= 0) {
                for (const spellType of ['arcane', 'divine']) {
                    if (dataBundle.level[spellType].value < currentRanks[maxLevelIndex].casterlevel[spellType]) {
                        dataBundle.level[spellType].value = currentRanks[maxLevelIndex].casterlevel[spellType];
                    }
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
     * Controls to manage class on an actor-sheet (add/remove level).
     * @param {ARSActorSheetV2} sheet - The sheet instance.
     * @param {Event} event
     */
    async classControl(sheet, event) {
        event.preventDefault();

        const element = event.currentTarget;
        const dataset = element.dataset;
        const actionToPerform = dataset.action;
        const itemId = element.closest('li')?.dataset.id || undefined;
        const actor = sheet.actor;

        const sourceClass = actor.items.get(itemId);

        if (
            await dialogManager.confirm(`${actionToPerform === 'addlevel' ? 'Add' : 'Remove'} level for ${sourceClass.name} ? `)
        ) {
            switch (actionToPerform) {
                case 'addlevel':
                    await SheetUtils.addLevel(sheet, sourceClass);
                    break;
                case 'removelevel':
                    await SheetUtils.removeLevel(sheet, sourceClass);
                    break;
                default:
                    ui.notifications.warn(`actor-sheet.js _classControl INVALID ACTION: ${actionToPerform}`);
                    console.log('actor-sheet.js _classControl INVALID ACTION', {
                        actionToPerform,
                        element,
                        dataset,
                    });
                    break;
            }
        } else {
            console.log('actor-sheet.js _classControl FALSE CONFIRM');
        }
    },

    /**
     * Add a level to a class.
     * @param {ARSActorSheetV2} sheet
     * @param {Item} sourceClass
     */
    addLevel(sheet, sourceClass) {
        // Delegate to SheetEvents implementation
        return SheetEvents.addLevel(sheet, sourceClass);
    },

    /**
     * Remove a level from a class.
     * @param {ARSActorSheetV2} sheet
     * @param {Item} sourceClass
     */
    removeLevel(sheet, sourceClass) {
        // Delegate to SheetEvents implementation
        return SheetEvents.removeLevel(sheet, sourceClass);
    },

    /**
     * Update for class level change.
     * @param {ARSActorSheetV2} sheet
     * @param {Item} sourceClass
     * @param {boolean} levelup
     * @param {boolean} [processingDrop=false]
     */
    async updateForLevelChange(sheet, sourceClass, levelup, processingDrop = false) {
        // Delegate to SheetEvents implementation
        return SheetEvents.updateForLevelChange(sheet, sourceClass, levelup, processingDrop);
    },
};
