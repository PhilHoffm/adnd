import * as dialogManager from '../../dialog.js';
import * as utilitiesManager from '../../utilities.js';
import { isControlActive } from '../../utilities.js';

/**
 * Spell and memorization logic for ARSActorSheetV2 and descendants.
 */
export const SpellHelpers = {
    /**
     * Register spell-related event handlers
     * @param {ARSActorSheetV2} sheet - The sheet instance
     * @param {HTMLElement} rootElement - The sheet's root element
     */
    registerSpellHandlers(sheet, rootElement) {
        // Map of spell-related selector and handler pairs
        const spellControls = [
            { selector: '.create-action-lists', handler: (event) => this.createNPCActionList(sheet, event) },
            { selector: '.create-spell-lists', handler: (event) => this.createNPCSpellList(sheet, event) },
            { selector: '.memorized-spellbook', handler: (event) => this.buildSpellbookFromActor(sheet, event) },
            {
                selector: '.memslot-random-populate-control',
                handler: (event) => this.randomSpellListPopulation(event, sheet.actor),
            },
        ];

        // Register all spell-related event listeners
        spellControls.forEach((control) => {
            rootElement.querySelectorAll(control.selector).forEach((button) => {
                button.addEventListener('click', control.handler);
            });
        });
    },
    /**
     * Randomly choose a spell list for memorization.
     * @param {Actor} actor
     * @returns {Array} spellList
     */
    randomlyChooseSpellList(actor) {
        const MAX_SPELL_LEVELS = { arcane: 9, divine: 7 };

        const getAllSpellsForLevel = (spellType, level) => {
            const allSpells = game.ars.library.packs.items.filter((item) => item.type == 'spell');
            return allSpells.filter((item) => item.system?.type.toLowerCase() == spellType && item.system?.level == level);
        };

        const getRandomizedSpells = (spells, maxSlots) => {
            return spells.sort(() => 0.5 - Math.random()).slice(0, maxSlots);
        };

        const spellList = ['arcane', 'divine']
            .flatMap((spellType) => {
                const maxLevel = MAX_SPELL_LEVELS[spellType];
                return Array.from({ length: maxLevel + 1 }, (_, level) => {
                    const maxSlots = actor.system?.spellInfo?.slots?.[spellType]?.value?.[level] ?? 0;
                    if (!maxSlots) return []; // Skip if no slots are available

                    const spellsAvailable = getAllSpellsForLevel(spellType, level);
                    return getRandomizedSpells(spellsAvailable, maxSlots);
                });
            })
            .flat();

        return spellList;
    },

    /**
     * Attempt to memorize spells in list to empty slots
     * @param {Actor} actor
     * @param {Array} spellList
     * @param {Boolean} replaceAll
     */
    memorizeSpells(actor, spellList, replaceAll = false) {
        if (!spellList) {
            ui.notifications.error('No spells in list.');
            return;
        } else {
            function clearMemorization(bundle, spellType, max = 9) {
                for (let i = 0; i <= max; i++) {
                    if (bundle.memorization[spellType].hasOwnProperty(i)) {
                        for (let ii = 0; ii <= max; ii++) {
                            if (bundle.memorization[spellType][i].hasOwnProperty(ii)) {
                                bundle.memorization[spellType][i][ii] = { name: null, id: null, uuid: null };
                            }
                        }
                    }
                }
            }
            const spellInfoBundle = foundry.utils.duplicate(actor.system.spellInfo);
            if (replaceAll) {
                clearMemorization(spellInfoBundle, 'arcane', 9);
                clearMemorization(spellInfoBundle, 'divine', 7);
            }
            spellList.forEach((spell) => {
                const spellLevel = parseInt(spell.system.level);
                const spellType = spell.system.type.toLowerCase();
                // Ensure spell type exists in memorization structure
                if (!spellInfoBundle.memorization[spellType]) {
                    spellInfoBundle.memorization[spellType] = {};
                }
                if (!spellInfoBundle.memorization[spellType][spellLevel]) {
                    spellInfoBundle.memorization[spellType][spellLevel] = {};
                }
                let emptySlotFound = false;
                for (const [index, slot] of Object.entries(spellInfoBundle.memorization[spellType][spellLevel])) {
                    if (slot.name === null || slot.id === null) {
                        spellInfoBundle.memorization[spellType][spellLevel][index] = {
                            name: spell.name,
                            img: spell.img,
                            id: spell.id,
                            uuid: spell.uuid,
                            cast: false,
                            level: spell.system.level,
                            owned: spell.isOwned,
                            spellItem: spell.toObject(),
                        };
                        emptySlotFound = true;
                        break;
                    }
                }
                // Log warning if no empty slot was found
                if (!emptySlotFound) {
                    ui.notifications.warn(`No empty slot found for ${spell.name} (${spellType} level ${spellLevel})`);
                }
            });
            actor.update({ 'system.spellInfo': spellInfoBundle });
        }
    },

    /**
     * Handles the random spell list population button click.
     * @param {Event} event
     * @param {Actor} actor
     */
    randomSpellListPopulation(event, actor) {
        event.preventDefault();
        const spellList = SpellHelpers.randomlyChooseSpellList(actor);
        const controlSelected = isControlActive();
        if (spellList.length) {
            SpellHelpers.memorizeSpells(actor, spellList, controlSelected);
        } else {
            ui.notifications.warn('No suitable spells found for memorization');
            return;
        }
        ui.notifications.notify(`Random Memorization choices made for ${controlSelected ? 'all' : 'open'} slots.`);
    },

    /**
     * Sync owned spells click event
     * @param {*} event
     * @param {Actor} actor
     */
    async onSyncSpells(event, actor) {
        event.stopImmediatePropagation();
        const areYouSure = await dialogManager.confirm(
            'Are you sure you want to synchronize spells with source versions?',
            'Synchronize Spells'
        );
        if (areYouSure) {
            utilitiesManager.updateActorSpellsFromSources(actor);
        }
    },

    /**
     * Sync owned powers click event
     * @param {*} event
     * @param {Actor} actor
     */
    async onSyncPowers(event, actor) {
        event.stopImmediatePropagation();
        const areYouSure = await dialogManager.confirm(
            'Are you sure you want to synchronize powers with source versions?',
            'Synchronize Powers'
        );
        if (areYouSure) {
            utilitiesManager.updateActorPowersFromSources(actor);
        }
    },
};
