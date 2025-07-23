/**
 * @file actor-sheet-npcv2.mjs
 * @description SheetV2 implementation for NPC actors in ARS for Foundry VTT v13+.
 * This sheet provides advanced rendering, tab, and part selection for NPCs, including support for lootable NPCs,
 * dynamic context, and modern event handling. Specialized logic is included for permission, lootable state, and
 * utility actions such as recalculating saves, THAC0, and spell list management.
 */
import { ARS } from '../config.js';
import * as utilitiesManager from '../utilities.js';
import * as actorUtilities from '../utilities/actor.mjs';
import * as dialogManager from '../dialog.js';
import { ARSAction, ARSActionGroup } from '../action/action.js';
import { ARSDice } from '../dice/dice.js';
import { isControlActive, isAltActive, isShiftActive } from '../utilities.js';
import * as debug from '../debug.js';
import { ARSActorSheetV2 } from './actor-sheetv2.mjs';
import { ActorHelperUtils } from './actor-helper-utils.mjs';

/**
 * SheetV2 version of the NPC actor sheet.
 * Handles permission, part selection, tab logic, and event binding for NPC actors, including lootable state.
 */
export class ARSNPCSheetV2 extends ARSActorSheetV2 {
    /**
     * Default options for the NPC sheet.
     * @type {object}
     */
    static DEFAULT_OPTIONS = {
        ...super.DEFAULT_OPTIONS,
        classes: ['npc-sheetv2'],
        window: {
            title: 'ARS.sheet.actor.npc',
            resizable: true,
            minimizable: true,
            contentClasses: ['npc-sheetv2-content'],
        },
        position: {
            // width: 'auto',
            width: 795,
            height: 'auto',
        },
        actions: {
            /**
             * Generates a random name for the NPC actor.
             * @param {Event} event
             * @param {HTMLElement} target
             * @returns {Promise<void>}
             */
            generateRandomName: (event, target) => {
                return ARSNPCSheetV2.#generateRandomName(event, target);
            },
        },
    };

    /**
     * Template parts for the NPC sheet, including lootable variants.
     * @type {object}
     */
    static PARTS = {
        ...super.PARTS,
        header: { template: 'systems/ars/templates/actor/npc-header-sheetv2.hbs' },
        identity: { template: 'systems/ars/templates/actor/npc-identity-sheetv2.hbs' },
        npcstatblock: { template: 'systems/ars/templates/actor/tabs/npc-statblocktab-sheetv2.hbs' },
        attributes: { template: 'systems/ars/templates/actor/tabs/npc-attributestab-sheetv2.hbs' },
        combat: { template: 'systems/ars/templates/actor/tabs/actor-combattab-sheetv2.hbs', scrollable: [''] },
        spells: { template: 'systems/ars/templates/actor/tabs/actor-spellstab-sheetv2.hbs', scrollable: [''] },
        psionics: { template: 'systems/ars/templates/actor/tabs/actor-psionicstab-sheetv2.hbs', scrollable: [''] },
        effects: { template: 'systems/ars/templates/actor/tabs/actor-effectstab-sheetv2.hbs', scrollable: [''] },
        items: { template: 'systems/ars/templates/actor/tabs/actor-itemstab-sheetv2.hbs', scrollable: [''] },
        proficiencies: {
            template: 'systems/ars/templates/actor/tabs/actor-proficienciestab-sheetv2.hbs',
            scrollable: [''],
        },
        details: { template: 'systems/ars/templates/actor/tabs/actor-detailstab-sheetv2.hbs', scrollable: [''] },
        description: {
            template: 'systems/ars/templates/actor/tabs/actor-descriptiontab-sheetv2.hbs',
            scrollable: [''],
        },
        buildtools: { template: 'systems/ars/templates/actor/tabs/npc-buildtab-sheetv2.hbs' },
        // lootable parts
        headerlootable: { template: 'systems/ars/templates/actor/lootable-header-sheetv2.hbs' },
        mainlootable: { template: 'systems/ars/templates/actor/lootable-main-sheetv2.hbs', scrollable: ['.scrollable'] },
        limited: { template: 'systems/ars/templates/actor/lootable-limited-sheetv2.hbs' },
        // end lootable parts
        footer: { template: 'systems/ars/templates/actor/actor-footer.hbs' },
    };

    /**
     * Tab configuration for the NPC sheet.
     * @type {object}
     */
    static TABS = {
        ...super.TABS,
        primary: {
            tabs: [
                {
                    id: 'npcstatblock',
                    icon: 'fa-solid fa-spaghetti-monster-flying',
                    label: 'ARS.sheet.actor.npc',
                    tooltip: 'ARS.sheet.actor.tooltip.npc',
                },
                {
                    id: 'attributes',
                    icon: 'fas fa-dumbbell',
                    label: 'ARS.sheet.actor.attributes',
                    tooltip: 'ARS.sheet.actor.tooltip.attributes',
                },
                {
                    id: 'combat',
                    icon: 'fas fa-swords',
                    label: 'ARS.sheet.actor.combat',
                    tooltip: 'ARS.sheet.actor.tooltip.combat',
                },
                {
                    id: 'spells',
                    icon: 'fas fa-book-reader',
                    label: 'ARS.sheet.actor.spells',
                    tooltip: 'ARS.sheet.actor.tooltip.spells',
                },
                {
                    id: 'psionics',
                    icon: 'fas fa-file-alt',
                    label: 'ARS.sheet.actor.psionics',
                    tooltip: 'ARS.sheet.actor.tooltip.psionics',
                },
                {
                    id: 'effects',
                    icon: 'fas fa-bolt',
                    label: 'ARS.sheet.actor.effects',
                    tooltip: 'ARS.sheet.actor.tooltip.effects',
                },
                {
                    id: 'items',
                    icon: 'fas fa-treasure-chest',
                    label: 'ARS.sheet.actor.items',
                    tooltip: 'ARS.sheet.actor.tooltip.items',
                },
                {
                    id: 'proficiencies',
                    icon: 'fas fa-fist-raised',
                    label: 'ARS.sheet.actor.skills',
                    tooltip: 'ARS.sheet.actor.tooltip.proficiencies',
                },
                {
                    id: 'details',
                    icon: 'fas fa-cog',
                    label: 'ARS.sheet.actor.details',
                    tooltip: 'ARS.sheet.actor.tooltip.details',
                },
                {
                    id: 'description',
                    icon: 'fas fa-feather',
                    label: 'ARS.sheet.actor.description',
                    tooltip: 'ARS.sheet.actor.tooltip.description',
                },
                {
                    id: 'buildtools',
                    icon: 'fas fa-tools',
                    label: 'ARS.sheet.actor.buildtools',
                    tooltip: 'ARS.sheet.actor.tooltip.buildtools',
                },
            ],
            initial: 'npcstatblock',
        },
    };

    /** @inheritdoc */
    _configureRenderParts(options) {
        const parts = super._configureRenderParts(options);
        if (!game.user.isGM && this.canLoot) {
            const { headerlootable, mainlootable, footer } = parts;
            return { headerlootable, mainlootable, footer };
        } else if (!game.user.isGM && !this.canLoot) {
            const { limited, footer } = parts;
            return { limited, footer };
        }
        if (game.user.isGM) {
            // dropping the limited part for GM view
            const gmParts = { ...parts };
            delete gmParts.limited;
            delete gmParts.headerlootable;
            delete gmParts.mainlootable;
            return gmParts;
        }

        return parts;
    }

    /**
     * Prepares tab configuration, dropping tabs for non-GMs looting an NPC.
     * @param {string} group
     * @returns {object}
     */
    _prepareTabs(group) {
        const tabs = super._prepareTabs(group);

        if (group === 'primary') {
            //
        }
        // drop tabs if this is a player looting a npc
        if (!game.user.isGM && this.canLoot) {
            return {};
        }

        return tabs;
    }

    /**
     * Prepares context data for rendering the sheet.
     * Adds lootable and dead state to context.
     * @param {object} options
     * @returns {Promise<object>}
     */
    async _prepareContext(options) {
        const sheetData = await super._prepareContext(options);
        // Add any additional context data here as needed
        return {
            ...sheetData,
            isLootable: this.actor.isLootable,
            // canLoot: this.canLoot,
            isDead: this.actor.isDead,
        };
    }

    /**
     * Binds event listeners and handles post-render logic for the NPC sheet.
     * @param {object} context
     * @param {object} options
     * @returns {Promise<void>}
     */
    async _onRender(context, options) {
        await super._onRender(context, options);
        const rootElement = this.element;

        if (this.actor.isOwner) {
            rootElement.querySelectorAll('.saves-recalculate').forEach((element) => {
                element.addEventListener('click', (event) => this._recalculateSaves(event));
            });

            rootElement.querySelectorAll('.npc-thaco-calculate').forEach((element) => {
                element.addEventListener('click', (event) => this._calculateTHACO(event));
            });

            rootElement.querySelectorAll('.createspelllist-button').forEach((element) => {
                element.addEventListener('click', (event) => this._createNPCSpellList(event));
            });

            rootElement.querySelectorAll('.createactions-button').forEach((element) => {
                element.addEventListener('click', (event) => this._createNPCActionList(event));
            });

            rootElement.querySelectorAll('.build-spellbook-from-memorized').forEach((element) => {
                element.addEventListener('click', (event) => {
                    actorUtilities.buildSpellbookFromActorMemorizations(this.actor);
                });
            });
        }
    }

    /**
     * Recalculates an NPC actor's saving throw values based on their effective Hit Dice.
     * @param {Event} event - The triggering event object
     * @returns {Promise<void>}
     * @private
     */
    async _recalculateSaves(event) {
        const hdValue = this.actor.effectiveHD;
        if (isControlActive() || (await dialogManager.confirm(`Set saves for effective HD${hdValue}?`, 'Recalculate Saves'))) {
            this.actor.recalculateSaves();
        } else {
            console.log('actor-sheet-npcv2.mjs _recalculateSaves FALSE CONFIRM');
        }
    }

    /**
     * Calculates and updates the NPC actor's THAC0 (To Hit Armor Class 0) value based on their effective Hit Dice.
     * @param {Event} event - The triggering event object
     * @returns {Promise<void>}
     * @private
     */
    async _calculateTHACO(event) {
        let hdValue = this.actor.effectiveHD;
        const tableSize = Object.keys(ARS.thaco.monster).length;
        if (hdValue > tableSize - 1) {
            hdValue = tableSize - 1;
        }
        const newThaco = Number(ARS.thaco.monster[hdValue] ?? 20); // Default to 20 if not found
        if (
            isControlActive() ||
            (await dialogManager.confirm(`Set To Hit AC 0 for effective HD${hdValue}?`, 'Calculate Attack'))
        ) {
            this.actor.update({ 'system.attributes.thaco.value': newThaco });
        } else {
            console.log('actor-sheet-npcv2.mjs _calculateTHACO FALSE CONFIRM');
        }
    }

    /**
     * Randomly chooses a list of spells for the NPC to memorize.
     * @returns {Array} spellList
     */
    _randomlyChooseSpellList() {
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
                    const maxSlots = this.actor.system?.spellInfo?.slots?.[spellType]?.value?.[level] ?? 0;
                    if (!maxSlots) return []; // Skip if no slots are available

                    const spellsAvailable = getAllSpellsForLevel(spellType, level);
                    return getRandomizedSpells(spellsAvailable, maxSlots);
                });
            })
            .flat();

        return spellList;
    }

    /**
     * Attempt to memorize spells in list to empty slots.
     * @param {Array} spellList - Array of spells to memorize
     * @param {Boolean} replaceAll - Replace all spell slots with spellList
     */
    _memorizeSpells(spellList, replaceAll = false) {
        if (!spellList) {
            ui.notifications.error('actor.js:_memorizeSpell() No spells in list.');
        } else {
            function clearMemorization(bundle, spellType, max = 9) {
                for (let i = 0; i <= max; i++) {
                    // Check if the property exists before attempting to modify it
                    if (bundle.memorization[spellType].hasOwnProperty(i)) {
                        for (let ii = 0; ii <= max; ii++) {
                            if (bundle.memorization[spellType][i].hasOwnProperty(ii)) {
                                bundle.memorization[spellType][i][ii] = { name: null, id: null, uuid: null };
                            }
                        }
                    }
                }
            }
            const spellInfoBundle = foundry.utils.duplicate(this.actor.system.spellInfo);
            if (replaceAll) {
                clearMemorization(spellInfoBundle, 'arcane', 9);
                clearMemorization(spellInfoBundle, 'divine', 7);
            }
            spellList.forEach((spell) => {
                const spellLevel = parseInt(spell.system.level);
                const spellType = spell.system.type.toLowerCase();
                // Ensure the memorization structure for this type and level exists
                if (!spellInfoBundle.memorization[spellType][spellLevel]) {
                    spellInfoBundle.memorization[spellType][spellLevel] = {};
                }

                // Attempt to find an empty memorization slot
                let emptySlotFound = false;
                for (const [index, slot] of Object.entries(spellInfoBundle.memorization[spellType][spellLevel])) {
                    if (slot.name === null || slot.id === null) {
                        // Fill the empty slot with the current spell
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
                        break; // Exit the loop once an empty slot is filled
                    }
                }
            });
            this.actor.update({ 'system.spellInfo': spellInfoBundle });
        }
    }
    /**
     * Populates spell slots/memorization with spells from a list of spells.
     * @param {Event} event
     */
    async _createNPCSpellList(event) {
        {
            /**
             *  Helper function to return list of spell items found for spellType
             *
             * @param {*} spellNameList comma,separated,list,of,spells
             * @param {*} spellType  arcane or divine
             * @returns
             */
            function helperFindSpells(spellNameList, spellType = 'arcane') {
                const spellList = spellNameList.split(/,|;/).map((text) => text.toLowerCase().trim());
                const foundSpells = [];
                const missingSpells = [];
                if (spellList) {
                    /**
                     * helper function
                     *
                     * Process spell names to expand duplicates.
                     * If a spell name contains (#) or (x#), it removes the (#)/(x#) part
                     * and adds additional entries for each of those numbers minus one.
                     *
                     * @param {string[]} spellNames - The array of spell names to process.
                     * @returns {string[]} The expanded and processed array of spell names.
                     */
                    function expandSpellNames(spellNames) {
                        const expandedSpells = [];

                        const regex = /(?:\((?:x)?(\d+)\)|x(\d+))$/;

                        for (const spell of spellNames) {
                            const match = spell.match(regex);

                            if (match) {
                                const number = parseInt(match[1] || match[2], 10); // Extract the number from group 1 or group 2.
                                const baseName = spell.replace(regex, '').trim(); // Remove the (#), (x#), or x# part.

                                // Add the base spell name to the list.
                                expandedSpells.push(baseName);

                                // Add additional entries based on the number.
                                for (let i = 1; i < number; i++) {
                                    expandedSpells.push(baseName);
                                }
                            } else {
                                // If no match, just add the original spell name.
                                expandedSpells.push(spell);
                            }
                        }

                        return expandedSpells;
                    }

                    // adjust list for (x#) or x#
                    const expandedSpellList = expandSpellNames(spellList);

                    for (const spellName of expandedSpellList) {
                        //manually search so we can test spell items and spellType
                        let found = game.items.find(
                            (entry) =>
                                entry.type === 'spell' &&
                                entry.name.toLowerCase() === spellName.toLowerCase() &&
                                entry.system.type.toLowerCase() === spellType
                        );
                        if (!found) {
                            found = game.ars.library.packs.items.find(
                                (entry) =>
                                    entry.type === 'spell' &&
                                    entry.name.toLowerCase() === spellName.toLowerCase() &&
                                    entry.system.type.toLowerCase() === spellType
                            );
                        }
                        if (found) foundSpells.push(found);
                        else missingSpells.push(spellName);
                    }
                }
                return [foundSpells, missingSpells];
            }

            //
            // event.preventDefault();
            // const inputFields = event.currentTarget.parentElement.closest('.createspelllist-control');
            // const spellNames = {
            //     arcane: inputFields.querySelector('.arcaneSpellList')?.value,
            //     divine: inputFields.querySelector('.divineSpellList')?.value,
            // };

            // Prompt user for spell lists using DialogV2
            const spellLists = await foundry.applications.api.DialogV2.prompt({
                window: { title: 'Create NPC Spell List' },
                content: `
        <div style="display: flex; flex-direction: column; gap: 1rem;">
            <div>
                <label for="arcaneSpells"><strong>Arcane Spells</strong></label>
                <input type="text" name="arcaneSpells" id="arcaneSpells" style="width: 100%" 
                       placeholder="spell name, another spell, third spell (x2)"/>
                <small>Enter comma-separated spell names. Use (x2) or x2 for duplicates.</small>
            </div>
            <div>
                <label for="divineSpells"><strong>Divine Spells</strong></label>
                <input type="text" name="divineSpells" id="divineSpells" style="width: 100%" 
                       placeholder="heal, cure light wounds, bless (3)"/>
                <small>Enter comma-separated spell names. Use (x3) or x3 for duplicates.</small>
            </div>
        </div>
    `,
                ok: {
                    label: 'Create Spell List',
                    callback: (event, button, dialog) => {
                        const arcane = dialog.element.querySelector("input[name='arcaneSpells']").value.trim();
                        const divine = dialog.element.querySelector("input[name='divineSpells']").value.trim();
                        return { arcane, divine };
                    },
                },
                cancel: {
                    label: 'Cancel',
                },
                rejectClose: false,
            });

            // Exit if user cancelled
            if (!spellLists) return;

            const spellNames = {
                arcane: spellLists.arcane,
                divine: spellLists.divine,
            };

            // get spellInfo on this actor to modify.
            const spellInfo = foundry.utils.duplicate(this.actor.system.spellInfo);
            // Iterating over the spellNames object to call helperFindSpells for each spell type
            Object.entries(spellNames).forEach(([spellType, spellNameList]) => {
                if (!spellNameList) return;

                const [foundList, missingList] = helperFindSpells(spellNameList, spellType);
                if (missingList.length) {
                    ui.notifications.error(`Could not find ${spellType} spells ${missingList.join(',')}`);
                }
                if (foundList.length) {
                    foundList.forEach((spell) => {
                        const spellLevel = parseInt(spell.system.level);
                        // Ensure the memorization structure for this type and level exists
                        if (!spellInfo.memorization[spellType][spellLevel]) {
                            spellInfo.memorization[spellType][spellLevel] = {};
                        }

                        // Attempt to find an empty memorization slot
                        let emptySlotFound = false;
                        for (const [index, slot] of Object.entries(spellInfo.memorization[spellType][spellLevel])) {
                            if (slot.name === null || slot.id === null) {
                                // Fill the empty slot with the current spell
                                spellInfo.memorization[spellType][spellLevel][index] = {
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
                                break; // Exit the loop once an empty slot is filled
                            }
                        }

                        // If no empty slot is found, add a new one
                        if (!emptySlotFound) {
                            const newSlotIndex = Object.keys(spellInfo.memorization[spellType][spellLevel]).length;
                            spellInfo.memorization[spellType][spellLevel][`${newSlotIndex}`] = {
                                name: spell.name,
                                img: spell.img,
                                id: spell.id,
                                uuid: spell.uuid,
                                cast: false,
                                level: spell.system.level,
                                owned: spell.isOwned,
                                spellItem: spell.toObject(),
                            };
                            // Ensure the slots for this spell level exist and increment the slot count
                            if (!spellInfo.slots[spellType].value[spellLevel]) {
                                spellInfo.slots[spellType].value[spellLevel] = 1;
                            } else {
                                spellInfo.slots[spellType].value[spellLevel]++;
                            }
                        }
                    });
                }
            });
            // apply changes to user
            this.actor.update({ 'system.spellInfo': spellInfo });
        }
    }

    /**
     * Replicates a list of spells as actions to the actor.
     * @param {Event} event
     */
    async _createNPCActionList(event) {
        {
            /**
             *  Helper function to return list of spell items found for spellType
             *
             * @param {*} spellNameList comma,separated,list,of,spells
             * @param {*} spellType  arcane or divine
             * @returns
             */
            // console.log('_createNPCActionList======>', { event });
            function helperFindSpells(spellNameList, spellType = 'arcane') {
                const spellList = spellNameList.split(/,|;/).map((text) => text.toLowerCase().trim());
                const foundSpells = [];
                const missingSpells = [];
                if (spellList) {
                    for (const spellName of spellList) {
                        //manually search so we can test spell items and spellType
                        let found = game.items.find(
                            (entry) =>
                                entry.type === 'spell' &&
                                entry.name.toLowerCase() === spellName &&
                                entry.system.type.toLowerCase() === spellType
                        );
                        if (!found) {
                            found = game.ars.library.packs.items.find(
                                (entry) =>
                                    entry.type === 'spell' &&
                                    entry.name.toLowerCase() === spellName &&
                                    entry.system.type.toLowerCase() === spellType
                            );
                        }
                        if (found) foundSpells.push(found);
                        else missingSpells.push(spellName);
                    }
                }
                return [foundSpells, missingSpells];
            }

            // event.preventDefault();
            // const inputFields = event.currentTarget.parentElement.closest('.createactionlist-control');
            // const spellType = inputFields.querySelector('.customSpellType')?.value;
            // const spellNameList = inputFields.querySelector('.customSpellList')?.value;

            // Prompt user for spell type and spell list using DialogV2
            const spellData = await foundry.applications.api.DialogV2.prompt({
                window: { title: 'Create NPC Action List' },
                content: `
        <div style="display: flex; flex-direction: column; gap: 1rem;">
            <div>
                <label for="spellType"><strong>Spell Type</strong></label>
                <select name="spellType" id="spellType" style="width: 100%;">
                    <option value="arcane">Arcane</option>
                    <option value="divine">Divine</option>
                </select>
            </div>
            <div>
                <label for="spellList"><strong>Spell List</strong></label>
                <input type="text" name="spellList" id="spellList" style="width: 100%" 
                       placeholder="spell name, another spell, third spell"/>
                <small>Enter comma-separated spell names.</small>
            </div>
        </div>
    `,
                ok: {
                    label: 'Create Action List',
                    callback: (event, button, dialog) => {
                        const spellType = dialog.element.querySelector("select[name='spellType']").value;
                        const spellNameList = dialog.element.querySelector("input[name='spellList']").value.trim();
                        return { spellType, spellNameList };
                    },
                },
                cancel: {
                    label: 'Cancel',
                },
                rejectClose: false,
            });

            // Exit if user cancelled
            if (!spellData) return;

            const { spellType, spellNameList } = spellData;

            // Iterating over the spellNames object to call helperFindSpells for each spell type
            if (spellNameList) {
                const [foundList, missingList] = helperFindSpells(spellNameList, spellType.toLowerCase());
                if (missingList.length) {
                    ui.notifications.error(`Could not find ${spellType} spell ${missingList.join(',')}`);
                }

                if (foundList.length) {
                    for (const spell of foundList) {
                        console.log(`Adding ${spell.name} as action to ${this.actor.name}`, { spell });
                        // copy all actionGroups on this item.
                        for (const actionGroup of spell.actionGroups.values()) {
                            ARSActionGroup.copyActionGroup(actionGroup, this.actor);
                        }
                        await ARSActionGroup.saveAll(this.actor);
                    }
                }
            }
        }
    }

    /**
     * Generates a random name for an NPC actor when triggered from the character sheet.
     * @private
     * @static
     * @async
     * @param {Event} event - The triggering click event
     * @param {HTMLElement} target - The target element that was clicked (the random name button)
     * @returns {Promise<void>}
     */
    static #generateRandomName = async (event, target) => {
        console.log('ARSNPCSheetV2: Generating random name for actor', { event, target });
        const header = target.closest('header');
        const tokenUuid = header.getAttribute('data-token-uuid');
        const actorUuid = header.getAttribute('data-actor-uuid');
        const actor = await fromUuid(actorUuid);

        actorUtilities.generateRandomName(actor, tokenUuid);
    };
}
