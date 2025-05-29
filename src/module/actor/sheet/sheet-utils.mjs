import * as SheetEvents from './sheet-events.mjs';
import * as utilitiesManager from '../../utilities.js';
import * as dialogManager from '../../dialog.js';
import { ActorHelperUtils } from '../actor-helper-utils.mjs';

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
     * @param {Actor} actor - The actor to reconfigure saves for
     * @param {number} levelIndex - The level index to use
     * @param {Item} sourceClass - The class item to use
     * @returns {Promise} - The result of ActorHelperUtils.reconfigureSaves
     */ async _reconfigureSaves(actor, levelIndex, sourceClass) {
        return ActorHelperUtils.reconfigureSaves(actor, levelIndex, sourceClass);
    },
    /**
     * Add/remove abilities/skills (class.system.itemList items) on this class for this level
     * @param {Actor} actor - The actor to reconfigure academics for
     * @param {Item} source - The source item (class, race, or background)
     * @param {number} level - The current level
     * @param {boolean} showitems - Whether to show added items in a dialog
     * @returns {Promise} - The result of ActorHelperUtils.reconfigureAcademics
     */ async _reconfigureAcademics(actor, source, level, showitems = true) {
        return ActorHelperUtils.reconfigureAcademics(actor, source, level, showitems);
    },
    /**
     * Update abilities/skills for race and background items
     * @param {Actor} actor - The actor to update
     * @param {number} level - The current level
     * @returns {Promise} - The result of ActorHelperUtils.reconfigureRacialsAndBackground
     */ async reconfigureRacialsAndBackground(actor, level) {
        return ActorHelperUtils.reconfigureRacialsAndBackground(actor, level);
    },
    /**
     * Reconfigure attributes for class/level change
     * @param {Actor} actor - The actor to update
     * @returns {Promise} - The result of ActorHelperUtils.reconfigureAttributes
     */ async _reconfigureAttributes(actor) {
        return ActorHelperUtils.reconfigureAttributes(actor);
    },
    /**
     * Recalculate all spell slots and cast level
     * @param {Actor} actor - The actor to update
     * @returns {Promise} - The result of ActorHelperUtils.reconfigureSpellInfo
     */ async _reconfigureSpellInfo(actor) {
        return ActorHelperUtils.reconfigureSpellInfo(actor);
    },

    /**
     * Reconfigure psionic attributes for class/level change
     * @param {Actor} actor - The actor to update
     * @returns {Promise} - The result of ActorHelperUtils.reconfigurePsionics
     */
    async reconfigurePsionics(actor) {
        return ActorHelperUtils.reconfigurePsionics(actor);
    },
    /**
     * Controls to manage class on an actor-sheet (add/remove level).
     * @param {ARSActorSheetV2} sheet - The sheet instance.
     * @param {Event} event - The triggering event
     */

    async classControl(actor, event) {
        event.preventDefault();

        const element = event.currentTarget;
        const dataset = element.dataset;
        const actionToPerform = dataset.action;
        const itemId = element.closest('li')?.dataset.id || undefined;

        const sourceClass = actor.items.get(itemId);

        if (
            await dialogManager.confirm(`${actionToPerform === 'addlevel' ? 'Add' : 'Remove'} level for ${sourceClass.name} ? `)
        ) {
            switch (actionToPerform) {
                case 'addlevel':
                    await ActorHelperUtils.updateForLevelChange(actor, sourceClass, true);
                    break;
                case 'removelevel':
                    await ActorHelperUtils.updateForLevelChange(actor, sourceClass, false);
                    break;
                default:
                    ui.notifications.warn(`sheet-utils.js _classControl INVALID ACTION: ${actionToPerform}`);
                    console.log('sheet-utils.js _classControl INVALID ACTION', {
                        actionToPerform,
                        element,
                        dataset,
                    });
                    break;
            }
        } else {
            console.log('sheet-utils.js _classControl FALSE CONFIRM');
        }
    },
    /**
     * Add a level to a class.
     * @param {ARSActorSheetV2} sheet - The sheet instance
     * @param {Item} sourceClass - The class item to add a level to
     * @returns {Promise} - The result of ActorHelperUtils.updateForLevelChange
     */ addLevel(sheet, sourceClass) {
        return ActorHelperUtils.updateForLevelChange(sheet.actor, sourceClass, true);
    },

    /**
     * Remove a level from a class.
     * @param {ARSActorSheetV2} sheet - The sheet instance
     * @param {Item} sourceClass - The class item to remove a level from
     * @returns {Promise} - The result of ActorHelperUtils.updateForLevelChange
     */
    removeLevel(sheet, sourceClass) {
        return ActorHelperUtils.updateForLevelChange(sheet.actor, sourceClass, false);
    },

    /**
     * Update for class level change.
     * @param {ARSActorSheetV2} sheet - The sheet instance
     * @param {Item} sourceClass - The class item being changed
     * @param {boolean} levelup - Whether this is a level up (true) or level down (false)
     * @param {boolean} [processingDrop=false] - Whether we're processing a dropped class
     * @returns {Promise} - The result of ActorHelperUtils.updateForLevelChange
     */
    async updateForLevelChange(sheet, sourceClass, levelup, processingDrop = false) {
        return ActorHelperUtils.updateForLevelChange(sheet.actor, sourceClass, levelup, processingDrop);
    },





};
