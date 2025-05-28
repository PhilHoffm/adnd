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
        // Map of spell-related selector, event type, and handler pairs
        const spellControls = [
            {
                selector: '.create-action-lists',
                eventType: 'click',
                handler: (event) => this.createNPCActionList(sheet, event),
            },
            { selector: '.create-spell-lists', eventType: 'click', handler: (event) => this.createNPCSpellList(sheet, event) },
            {
                selector: '.memorized-spellbook',
                eventType: 'click',
                handler: (event) => this.buildSpellbookFromActor(sheet, event),
            },
            {
                selector: '.memslot-random-populate-control',
                eventType: 'click',
                handler: (event) => this.randomSpellListPopulation(event, sheet.actor),
            },
            { selector: '.sync-owned-powers', eventType: 'click', handler: (event) => this.onSyncPowers(event, sheet.actor) },
            { selector: '.sync-owned-spells', eventType: 'click', handler: (event) => this.onSyncSpells(event, sheet.actor) },
            { selector: '.spellCard-roll', eventType: 'click', handler: (event) => this.handleSpellCardRoll(sheet, event) },
            { selector: '.btn-learn-magic', eventType: 'click', handler: (event) => this.handleLearnMagic(sheet, event) },
            {
                selector: '.memorization-controls',
                eventType: 'click',
                handler: (event) => this.handleMemorizationControls(sheet, event),
            },
            { selector: '.memspell-select', eventType: 'change', handler: (event) => this.handleOnSelectedSpell(sheet, event) },
        ];

        // Register all spell-related event listeners
        spellControls.forEach((control) => {
            const eventType = control.eventType || 'click'; // Default to 'click' if not specified
            rootElement.querySelectorAll(control.selector).forEach((element) => {
                element.addEventListener(eventType, control.handler);
            });
        });
    },

    /**
     * Handle spell card roll events
     * @param {ARSActorSheetV2} sheet - The sheet instance
     * @param {Event} event - The triggering event
     */
    async handleSpellCardRoll(sheet, event) {
        event.preventDefault();
        const itemID = event.currentTarget.closest('.item').dataset.id;
        let slotIndex,
            slotType,
            slotLevel,
            slotCast = undefined;

        if (event.currentTarget.closest('.memorization-slot')) {
            slotIndex = event.currentTarget.closest('.memorization-slot').dataset.index;
            slotType = event.currentTarget.closest('.memorization-slot').dataset.type;
            slotLevel = event.currentTarget.closest('.memorization-slot').dataset.level;
            slotCast = true;
        }

        let data = undefined;
        let item = sheet.actor.items.get(itemID);

        if (slotType) {
            if (!item) {
                item = await utilitiesManager.getItem(itemID);
            }
            if (!item) {
                ui.notifications.error(`Spell item is no longer present in this slot.`);
                return;
            } else {
                data = {
                    event: event,
                    slotIndex: slotIndex,
                    slotType: slotType,
                    slotLevel: slotLevel,
                    slotCast: slotCast,
                    item: item,
                    sourceActor: sheet.actor,
                    sourceToken: sheet.token,
                };
            }
        } else {
            data = {
                event: event,
                item: item,
                sourceActor: sheet.actor,
                sourceToken: sheet.token,
            };
        }

        try {
            if (!item) {
                ui.notifications.error('Item not found');
                return;
            }

            const rolledInitiative = await utilitiesManager.rollInitiativeWithSpeed(sheet.actor, item);
            if (!rolledInitiative) {
                await item._chatRoll(data);
            }
        } catch (error) {
            console.error('Error in handleSpellCardRoll:', error);
            ui.notifications.error('Failed to process spell roll');
        }
    },

    /**
     * Handle learn magic button events
     * @param {ARSActorSheetV2} sheet - The sheet instance
     * @param {Event} event - The triggering event
     */
    async handleLearnMagic(sheet, event) {
        event.stopImmediatePropagation();

        const element = event.currentTarget;
        const li = element.closest('li');
        const itemId = li.dataset.id;
        const rollFormula = 'd100';
        const rollType = 'descending';
        const targetValue = sheet.actor.system.abilities.int.chance;
        const item = await sheet.actor.getEmbeddedDocument('Item', itemId);

        if (!item) {
            ui.notifications.error('Item not found');
            return;
        }

        // Implement learn magic logic
        // This would be expanded with the actual implementation
    },

    /**
     * Handle memorization control events
     * @param {ARSActorSheetV2} sheet - The sheet instance
     * @param {Event} event - The triggering event
     */
    async handleMemorizationControls(sheet, event) {
        event.preventDefault();
        const element = event.currentTarget;
        const dataset = element.dataset;
        const actionToPerform = dataset.action;
        const li = element.closest('li');
        const type = li.dataset.type;
        const index = li.dataset.index;
        const level = li.dataset.level || 0;

        if (actionToPerform) {
            let memSlots = foundry.utils.deepClone(sheet.actor.system.spellInfo.memorization);
            let confirmed = false;
            confirmed = await dialogManager.confirm(`Are you sure you want to ${actionToPerform} this spell?`);
            switch (actionToPerform) {
                case 'remove':
                    memSlots[type][level][index] = {
                        name: null,
                        img: null,
                        id: null,
                        uuid: null,
                        cast: false,
                        level: level,
                    };
                    break;
                case 'toggle':
                    memSlots[type][level][index].cast = !memSlots[type][level][index].cast;
                    break;
            }
            if (confirmed)
                await sheet.actor.update({
                    'system.spellInfo.memorization': memSlots,
                });
        }
    },

    /**
     * Handles the selection of a spell from a dropdown to place it in a memorization slot
     *
     * This function processes spell selection events from the actor sheet's spell interface.
     * When a user selects a spell from a dropdown menu, this handler retrieves the spell
     * data and assigns it to the appropriate memorization slot in the actor's data structure.
     *
     * @async
     * @param {ARSActorSheetV2} sheet - The actor sheet instance triggering the event
     * @param {Event} event - The DOM event from the spell selection dropdown
     * @returns {Promise<void>} - Resolves when the spell memorization has been updated
     *
     * @throws {Error} - Displays UI notifications for various error conditions
     *
     * @example
     * // Typically called as an event handler:
     * element.addEventListener('change', (event) => SpellHelpers.handleOnSelectedSpell(this, event));
     */
    async handleOnSelectedSpell(sheet, event) {
        event.preventDefault();
        const element = event.currentTarget;
        const li = element.closest('li');
        if (!li) {
            ui.notifications.error('Cannot find parent list item');
            return;
        }

        const dataset = li.dataset;
        const actor = sheet.actor;
        const spellId = element.value;
        if (!spellId) {
            ui.notifications.error('No spell selected');
            return;
        }

        const type = dataset.type;
        const level = dataset.level;
        const index = dataset.index;

        if (!type || !level || !index) {
            ui.notifications.error('Missing required spell data');
            return;
        }

        let campaignItem = false;
        let item = sheet.actor.getEmbeddedDocument('Item', spellId);
        if (!item) {
            item = await utilitiesManager.getItem(spellId);
            campaignItem = true;
        }
        if (!item) {
            ui.notifications.error(`Unable to find spell item.`);
            return;
        }

        let memSlots = foundry.utils.deepClone(actor.system.spellInfo.memorization);
        if (!memSlots[type][level]) memSlots[type][level] = new Array();

        memSlots[type][level][index] = {
            name: item.name,
            level: level,
            img: item.img,
            cast: false,
            id: item.id,
            uuid: item.uuid,
            owned: item.isOwned,
            spellItem: item.toObject(),
        };

        await sheet.actor.update({ 'system.spellInfo.memorization': memSlots });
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
