import { ARS } from '../config.js';
import * as utilitiesManager from '../utilities.js';
import * as dialogManager from '../dialog.js';
import { ARSDice } from '../dice/dice.js';
import { isControlActive, isAltActive, isShiftActive } from '../utilities.js';
import * as debug from '../debug.js';
import { ARSActorSheetV2 } from './actor-sheetv2.mjs';
import { ActorHelperUtils } from './actor-helper-utils.mjs';

export class ARSNPCSheetV2 extends ARSActorSheetV2 {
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
            // width: 625,
            // height: 1035,
            width: 'auto',
            height: 'auto',
        },
        actions: {
            generateRandomName: (event, target) => {
                return ARSNPCSheetV2.#generateRandomName(event, target);
            },
        },
    };

    static PARTS = {
        ...super.PARTS,
        header: { template: 'systems/ars/templates/actor/npc-header-sheetv2.hbs' },
        identity: { template: 'systems/ars/templates/actor/npc-identity-sheetv2.hbs' },
        npcstatblock: { template: 'systems/ars/templates/actor/tabs/npc-statblocktab-sheetv2.hbs' },
        attributes: { template: 'systems/ars/templates/actor/tabs/npc-attributestab-sheetv2.hbs' },

        // main: { template: 'systems/ars/templates/actor/tabs/actor-maintab-sheetv2.hbs', scrollable: ['.scrollable'] },
        combat: { template: 'systems/ars/templates/actor/tabs/actor-combattab-sheetv2.hbs', scrollable: ['.scrollable'] },
        spells: { template: 'systems/ars/templates/actor/tabs/actor-spellstab-sheetv2.hbs', scrollable: ['.scrollable'] },
        psionics: { template: 'systems/ars/templates/actor/tabs/actor-psionicstab-sheetv2.hbs', scrollable: ['.scrollable'] },
        effects: { template: 'systems/ars/templates/actor/tabs/actor-effectstab-sheetv2.hbs', scrollable: ['.scrollable'] },
        items: { template: 'systems/ars/templates/actor/tabs/actor-itemstab-sheetv2.hbs', scrollable: ['.scrollable'] },
        proficiencies: {
            template: 'systems/ars/templates/actor/tabs/actor-proficienciestab-sheetv2.hbs',
            scrollable: ['.scrollable'],
        },
        details: { template: 'systems/ars/templates/actor/tabs/actor-detailstab-sheetv2.hbs', scrollable: ['.scrollable'] },
        description: {
            template: 'systems/ars/templates/actor/tabs/actor-descriptiontab-sheetv2.hbs',
            scrollable: ['.scrollable'],
        },

        buildtools: { template: 'systems/ars/templates/actor/tabs/npc-buildtab-sheetv2.hbs' },

        footer: { template: 'systems/ars/templates/actor/actor-footer.hbs' },

        // body: { template: this.getTemplate() },
        // loot: { template: 'systems/ars/templates/actor/npc-loot-sheet.hbs' },
        // limited: { template: 'systems/ars/templates/actor/npc-limited-sheet.hbs' },
    };

    /** @override */
    static TABS = {
        ...super.TABS,
        primary: {
            tabs: [
                {
                    id: 'npcstatblock',
                    icon: 'fas fa-dragon',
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

    // get title() {
    //     if (this.canLoot) {
    //         const actorName = this.token?.name ?? this.actor.name;
    //         if (this.actor.isDead) {
    //             return `${actorName} [DEAD]`;
    //         } else {
    //             return actorName;
    //         }
    //     }
    //     return super.title;
    // }

    // get canLoot() {
    //     // You may want to adjust this logic as needed for your system
    //     return !this.actor.isOwner && this.actor.isLootable && !game.user.isGM;
    // }

    // get template() {
    //     // Template selection logic for SheetV2
    //     if (this.actor.isOwner) {
    //         return `systems/ars/templates/actor/npc-sheet.hbs`;
    //     } else if (this.canLoot) {
    //         this.position.width = 500;
    //         this.position.height = 500;
    //         return `systems/ars/templates/actor/npc-loot-sheet.hbs`;
    //     } else {
    //         return `systems/ars/templates/actor/npc-limited-sheet.hbs`;
    //     }
    // }

    /** @inheritdoc */
    // leave this, it will be used in the future
    _configureRenderParts(options) {
        const parts = super._configureRenderParts(options);

        if (this.document.limited) {
            // const { header, tabs, biography } = parts;
            // return { header, tabs, biography };
        }

        return parts;
    }

    /** @inheritdoc */
    _prepareTabs(group) {
        const tabs = super._prepareTabs(group);

        if (group === 'primary') {
            //
        }

        return tabs;
    }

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

    async _onRender(context, options) {
        await super._onRender(context, options);
        const html = $(this.element);

        if (this.actor.isOwner) {
            html.find('.saves-recalculate').click((event) => this._recalculateSaves(event));
            html.find('.npc-thaco-calculate').click((event) => this._calculateTHACO(event));

            html.find('.createspelllist-button').click((event) => this._createNPCSpellList(event));
            html.find('.createactions-button').click((event) => this._createNPCActionList(event));
            html.find('.build-spellbook-from-memorized').click((event) => {
                utilitiesManager.buildSpellbookFromActorMemorizations(this.actor);
            });
            // html.find('.generate-random-name').click((event) => {
            //     const element = event.currentTarget;
            //     const tokenId = element.getAttribute('data-token-uuid');
            //     utilitiesManager.generateRandomName(this.actor, tokenId);
            // });
            html.find('.memslot-random-populate-control').click((event) => this._randomSpellListPopulation(event));
        }
    }

    // async close() {
    //     this.actor.unLockLootable();
    //     return super.close();
    // }

    // async render(force, options) {
    //     // Lootable logic for SheetV2
    //     const lockedBy = this.actor.isLockedLootable();
    //     if (game.user.isGM || this.actor.isOwner) {
    //         return super.render(force, options);
    //     } else if (this.actor.isLootable && force && !game.user.isGM && !game.paused && !lockedBy) {
    //         this.actor.lockLootable(game.user);
    //         utilitiesManager.chatMessage(
    //             ChatMessage.getSpeaker({ actor: game.user?.character }),
    //             `Looting ${this.object.type === 'lootable' ? 'Item' : 'Body'}`,
    //             `${game.user.character?.name ?? game.user.name} is looting ${this.object?.token?.name}`,
    //             this.object?.token?.img
    //         );
    //         return super.render(force, options);
    //     } else if (this.actor.isLootable && !game.paused && lockedBy && game.user.id === lockedBy.id) {
    //         return super.render(force, options);
    //     } else if (
    //         this.actor.isLootable &&
    //         this.object.type === 'npc' &&
    //         !game.paused &&
    //         lockedBy &&
    //         game.user.id !== lockedBy.id
    //     ) {
    //         ui.notifications.error(
    //             `${this.object?.token?.name} is already being looted by ${lockedBy ? lockedBy.name : '[Disconnected?]'}.`
    //         );
    //         return undefined;
    //     } else if (this.actor.isLootable && game.paused) {
    //         ui.notifications.error(`${this.object?.token?.name} cannot be looted while game is paused.`);
    //         console.warn(`${this.object?.token?.name} cannot be looted while game is paused.`);
    //         return undefined;
    //     }
    // }

    /**
     * Recalculates an NPC actor's saving throw values based on their effective Hit Dice.
     *
     * This method retrieves the actor's effective Hit Dice value and uses it to determine
     * appropriate saving throw values according to the system's rules. Before proceeding,
     * it either checks for the Control key being held or displays a confirmation dialog
     * to prevent accidental recalculation.
     *
     * @param {Event} event - The triggering event object
     * @returns {Promise<void>}
     * @private
     */
    async _recalculateSaves(event) {
        const hdValue = this.actor.effectiveHD;
        if (isControlActive() || (await dialogManager.confirm(`Set saves for effective HD${hdValue}?`, 'Recalculate Saves'))) {
            this.actor.recalculateSaves();
        } else {
            console.log('actor-sheet-npc.js _recalculateSaves FALSE CONFIRM');
        }
    }

    /**
     * Calculates and updates the NPC actor's THAC0 (To Hit Armor Class 0) value
     * based on their effective Hit Dice.
     *
     * This method retrieves the actor's effective Hit Dice value and uses it to look up
     * the appropriate THAC0 value from the system's monster THAC0 table. Before updating
     * the actor, it either checks for the Control key being held or displays a confirmation
     * dialog to prevent accidental recalculation.
     *
     * @param {Event} event - The triggering event object
     * @returns {Promise<void>}
     * @private
     */
    async _calculateTHACO(event) {
        const hdValue = this.actor.effectiveHD;
        if (
            isControlActive() ||
            (await dialogManager.confirm(`Set To Hit AC 0 for effective HD${hdValue}?`, 'Calculate Attack'))
        ) {
            this.actor.update({ 'system.attributes.thaco.value': Number(ARS.thaco.monster[hdValue]) });
        } else {
            console.log('actor-sheet-npc.js _calculateTHACO FALSE CONFIRM');
        }
    }

    /**
     *
     * Triggers on build tools recycle on memorize spells click
     * Control-LEFTCLICK will force all spell slots reset
     *
     * @param {*} event
     */
    _randomSpellListPopulation(event) {
        event.preventDefault();
        // const element = event.currentTarget;
        // const spellType = event.target.getAttribute('data-type') || 'arcane';
        // const resetAllSlots = event?.target?.getAttribute('data-reset') || false;
        const spellList = this._randomlyChooseSpellList();
        const controlSelected = isControlActive();
        if (spellList.length) this._memorizeSpells(spellList, isControlActive());
        ui.notifications.notify(`Random Memorization choices made for ${controlSelected ? 'all' : 'open'} slots.`);
    }
    /**
     *
     * Will randomly populate an array of spell objects from the world/compendiums for each spell slot
     *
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
     * Attempt to memorize spells in list to empty slots
     *
     * @param {Array} array of spells to memorize
     * @param {Boolean} replace all spell slots with spellList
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
     * take the arcane/divine spell list, look for them and
     * then set them as memorized and make sure the actor has spell slots for them.
     *
     * Populate spell slots/memorization with spells from list of spells
     * @param {*} event
     */
    _createNPCSpellList(event) {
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
            event.preventDefault();
            const inputFields = event.currentTarget.parentElement.closest('.createspelllist-control');
            const spellNames = {
                arcane: inputFields.querySelector('.arcaneSpellList')?.value,
                divine: inputFields.querySelector('.divineSpellList')?.value,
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
     *
     * Replicate "List,of,spells" as actions to actior,
     *
     * @param {*} event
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
            event.preventDefault();
            const inputFields = event.currentTarget.parentElement.closest('.createactionlist-control');
            const spellType = inputFields.querySelector('.customSpellType')?.value;
            const spellNameList = inputFields.querySelector('.customSpellList')?.value;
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
     *
     * This static private method is triggered when the random name generation button is clicked
     * in the NPC sheet. It retrieves the actor and token UUIDs from the sheet header,
     * loads the actor using the UUID, and then calls the utility function to generate
     * a random name. The utility function will display a dialog asking if the user wants
     * a male or female name, then apply the generated name to both the actor and its token.
     *
     * @private
     * @static
     * @async
     * @param {Event} event - The triggering click event
     * @param {HTMLElement} target - The target element that was clicked (the random name button)
     * @returns {Promise<void>}
     *
     * @see utilitiesManager.generateRandomName - The utility function that handles the actual name generation
     */
    static #generateRandomName = async (event, target) => {
        console.log('ARSNPCSheetV2: Generating random name for actor', { event, target });
        const header = target.closest('header');
        const tokenUuid = header.getAttribute('data-token-uuid');
        const actorUuid = header.getAttribute('data-actor-uuid');
        const actor = await fromUuid(actorUuid);

        utilitiesManager.generateRandomName(actor, tokenUuid);
    };
}
