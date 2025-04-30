import { ARS } from '../config.js';
import * as utilitiesManager from '../utilities.js';
import * as dialogManager from '../dialog.js';
import * as debug from '../debug.js';
import { ability } from '../data-models/_models.js';

export class ImportManager {
    static showImportFromStatblock() {
        const form = new ImportSheet('statblock');
        form.render(true);
    }

    static showImportFromNPCtext() {
        const form = new ImportSheet('npctext');
        form.render(true);
    }

    static addImportActorButton(app, html) {
        if (!game.user.isGM || app.id !== 'actors') return;

        const $html = $(html);

        // Find the header action button bar (safe target)
        const $headerActions = $html.find('.header-actions.action-buttons');
        if (!$headerActions.length) {
            console.warn('ImportActorButton: Cannot find .header-actions.action-buttons');
            return;
        }

        // Create container for import buttons
        const $importContainer = $(`
            <div class='npc-import-buttons' style='display: flex; flex-direction: row; gap: 4px;'></div>
        `);
        $headerActions.append($importContainer);

        // Statblock Import Button
        const $statblockButton = $(`
            <button class='import-manager' data-tooltip='Import NPC by statblock'>
                <i class='fas fa-user-plus'></i> Import Statblock
            </button>
        `);

        $statblockButton.on('click', () => {
            ImportManager.showImportFromStatblock();
        });

        // NPC Text Import Button
        const $npcTextButton = $(`
            <button class='import-manager' data-tooltip='Import NPC by text'>
                <i class='fas fa-user-plus'></i> Import NPCText
            </button>
        `);

        $npcTextButton.on('click', () => {
            ImportManager.showImportFromNPCtext();
        });

        // Add buttons to container
        $importContainer.append($npcTextButton, $statblockButton);
    }

    /**
     *
     * Import Actor (by text or block)
     *
     * @param {*} app
     * @param {*} html
     * @returns
     */
    static addImportActorButton(app, html) {
        if (!game.user.isGM || app.id !== 'actors') return;

        const $html = $(html);

        // Find the <search> element to insert before it
        const $search = $html.find('search');
        if (!$search.length) {
            console.warn('ImportActorButton: <search> element not found');
            return;
        }

        // Create a flex container with full width and gap between buttons
        const $buttonContainer = $(`
        <div class="header-actions action-buttons flexrow npc-import-buttons" style="margin: 0.25rem 0 0.5rem 0; gap: 0.5rem;">
        </div>
    `);

        // Statblock Import Button
        const $statblockButton = $(`
        <button class="import-manager create-entry" data-tooltip="Import NPC by statblock" style="flex: 1;">
            <i class="fas fa-user-plus"></i> Import Statblock
        </button>
    `).on('click', () => {
            ImportManager.showImportFromStatblock();
        });

        // NPC Text Import Button
        const $npcTextButton = $(`
        <button class="import-manager create-entry" data-tooltip="Import NPC by text" style="flex: 1;">
            <i class="fas fa-user-plus"></i> Import NPCText
        </button>
    `).on('click', () => {
            ImportManager.showImportFromNPCtext();
        });

        // Add both buttons to the container
        $buttonContainer.append($statblockButton, $npcTextButton);

        // Insert the container before the search bar
        $search.before($buttonContainer);
    }

    /**
     *
     * Import Table by text
     *
     * 0-1 Something
     * 2-10 Something
     * 11-100 Something
     *
     * @param {*} app
     * @param {*} html
     * @returns
     */
    static addImportTableButton(app, html) {
        if (!game.user.isGM || app.id !== 'tables') return;

        const $html = $(html);
        const $search = $html.find('search');

        if (!$search.length) {
            console.warn('ImportTableButton: <search> element not found.');
            return;
        }

        // Use existing container if available
        let $buttonContainer = $html.find('.table-import-buttons');
        if (!$buttonContainer.length) {
            $buttonContainer = $(`
            <div class="header-actions action-buttons flexrow table-import-buttons" style="margin: 0.25rem 0 0.5rem 0; gap: 0.5rem;"></div>
        `);
            $search.before($buttonContainer);
        }

        // Create the import button
        const $importButton = $(`
        <button class="import-manager create-entry" data-tooltip="Import Table From Text" style="flex: 1;">
            <i class="fas fa-user-plus"></i> Import Table
        </button>
    `);

        $importButton.on('click', function () {
            function wrapDiceRolls(text) {
                return text.replace(/\b(\d+d\d+)\b/gi, '[[/roll $1]]');
            }

            const dialog = new Dialog({
                title: 'Create Custom Table',
                content: `
                <form>
                    <div class="form-group">
                        <label>Table Name:</label>
                        <input type="text" name="table-name" placeholder="Enter table name" style="width: 100%;"/>
                    </div>
                    <div class="form-group">
                        <label>Table Text:</label>
                        <div class="notes">
                            <div>01-08 Result Text</div>
                            <div>09-20 Other Text result</div>
                        </div>
                        <textarea name="table-text" rows="10" style="width: 100%;"></textarea>
                    </div>
                </form>
            `,
                buttons: {
                    create: {
                        icon: '<i class="fas fa-check"></i>',
                        label: 'Create Table',
                        callback: async (html) => {
                            const tableName = html.find('[name="table-name"]').val().trim();
                            const tableInput = html.find('[name="table-text"]').val().trim();

                            if (!tableName || !tableInput) {
                                ui.notifications.error('Please provide both a table name and input!');
                                return;
                            }

                            let rollTable = game.tables.find((t) => t.name === tableName);
                            if (!rollTable) {
                                rollTable = await RollTable.create({ name: tableName });
                            }

                            const tableEntries = tableInput
                                .split('\n')
                                .map((line) => {
                                    const firstSpace = line.search(/\s/);
                                    if (firstSpace === -1) {
                                        ui.notifications.warn(`Skipping malformed line: "${line}"`);
                                        return null;
                                    }

                                    let rangePart = line.substring(0, firstSpace).trim();
                                    const description = line.substring(firstSpace + 1).trim();

                                    rangePart = rangePart.replace(/[\u2013\u2014]/g, '-');
                                    const dashIndex = rangePart.indexOf('-');

                                    let rangeStart, rangeEnd;
                                    if (dashIndex > -1) {
                                        rangeStart = parseInt(rangePart.slice(0, dashIndex).trim());
                                        rangeEnd = parseInt(rangePart.slice(dashIndex + 1).trim());
                                    } else {
                                        rangeStart = rangeEnd = parseInt(rangePart);
                                    }

                                    return {
                                        type: 0,
                                        text: wrapDiceRolls(description),
                                        weight: 1,
                                        range: [rangeStart, rangeEnd],
                                    };
                                })
                                .filter((e) => e !== null);

                            await rollTable.update({ results: [] });
                            for (const entry of tableEntries) {
                                await rollTable.createEmbeddedDocuments('TableResult', [entry]);
                            }

                            ui.notifications.info(`RollTable "${tableName}" has been created or updated!`);
                            rollTable.sheet.render(true);
                        },
                    },
                    cancel: {
                        icon: '<i class="fas fa-times"></i>',
                        label: 'Cancel',
                    },
                },
            });

            dialog.render(true);
        });

        // Add the import button to the container
        $buttonContainer.append($importButton);
    }
} // end ImportManager

export class ImportSheet extends FormApplication {
    constructor(type) {
        super(type);
        this.type = type;
    }

    /** @override */
    static get defaultOptions() {
        return foundry.utils.mergeObject(super.defaultOptions, {
            actionId: undefined,
            classes: ['ars'],
            closeOnSubmit: false,
            height: 400,
            id: 'import-sheet',
            resizable: true,
            submitOnClose: true,
            template: 'systems/ars/templates/apps/import-sheet.hbs',
            title: 'Import Text',
            width: 500,
        });
    }

    async getData() {
        const page = {
            type: this.type,
            expected: this.type === 'statblock' ? 'ARS.importtools.expected.statblock' : 'ARS.importtools.expected.npctext',
            importText: '',
            addMarkup: true,
            ARS,
        };
        return page;
    }

    /** @override */
    async _updateObject(event, formData) {
        // console.log('import-tools.js _updateObject', { event, formData });
        // this.render();
    }

    /** @override */
    activateListeners(html) {
        super.activateListeners(html);

        html.find('#importform').submit(this._importTextSubmit.bind(this));
    }

    _importTextSubmit(event) {
        // console.log("import-tools.js _importTextSubmit", { event });

        event.preventDefault();
        // const inputText = $(event.target).find('#inputText');
        // const text = inputText.val();
        // const inputAddMarkup = $(event.target).find('#inputAddMarkup');
        // const addMarkup = inputAddMarkup.val();

        const formData = new FormData(event.target);
        const addMarkup = formData.get('inputAddMarkup') === 'true';
        const text = formData.get('importext');

        console.log('import-tools.js _importTextSubmit', { text, addMarkup });
        switch (this.type) {
            case 'statblock':
                try {
                    this.importStatBlockText(text, addMarkup);
                } catch (err) {
                    ui.notifications.error(`Error: ${err}: Import failed, check format of stat block text.`);
                }
                break;
            case 'npctext':
                try {
                    this.importNPCText(text, addMarkup);
                } catch (err) {
                    ui.notifications.error(`Error: ${err}: Import failed, check format of NPC text.`);
                }
                break;
        }
        this.close();
    }

    /**
     * Import npctext block to actor
     *
     * @param {*} text
     */
    importNPCText(text, addMarkup = false) {
        const fieldMappings = {
            activity_cycle: ['ACTIVITY CYCLE', 'ACTIVE TIME'],
            alignment: ['ALIGNMENT'],
            armor_class: ['ARMOR CLASS', 'ARMOUR CLASS'],
            climate_terrain: ['CLIMATE/TERRAIN', 'CLIMATE', 'TERRAIN'],
            damage: ['DAMAGE/ATTACK', 'DAMAGE'],
            diet: ['DIET'],
            frequency: ['FREQUENCY'],
            hit_dice: ['HIT DICE'],
            intelligence: ['INTELLIGENCE'],
            inlair: ['LAIR PROBABILITY', '% IN LAIR'],
            magic_resist: ['MAGIC RESISTANCE'],
            morale: ['MORALE'],
            movement: ['MOVEMENT', 'MOVE'],
            no_appearing: ['NO. APPEARING', 'NO. ENCOUNTERED'],
            no_attacks: ['NO. OF ATTACKS', 'ATTACKS'],
            organization: ['ORGANIZATION'],
            size: ['SIZE'],
            special_attacks: ['SPECIAL ATTACKS'],
            special_defenses: ['SPECIAL DEFENSES', 'SPECIAL DEFENCES'],
            thaco: ['THAC0', 'THACO'],
            treasure: ['TREASURE', 'TREASURE TYPE'],
            xp_value: ['XP VALUE'],
            xp_osriccalc: ['LEVEL/XP', 'LEVEL/X.P.'],
        };

        const block = this.parseNPCText(text, fieldMappings);
        console.log('import-tools.js importNPCText', { text, block });

        // convert damage entries like 2-8 to 2d4.
        const diceRollDamage = block.damage
            ? block.damage.replace(/(\d+)-(\d+)/g, (match, min, max) => {
                  const diceRoll = utilitiesManager.convertToDiceRoll(`${min}-${max}`);
                  return diceRoll;
              })
            : '';
        block.damage = diceRollDamage;

        // conver 1-4 to 1d4 in this field
        block.no_appearing =
            block?.no_appearing?.replace(/(\d+)-(\d+)/g, (match, min, max) => {
                const diceRoll = utilitiesManager.convertToDiceRoll(`${min}-${max}`);
                return diceRoll;
            }) || '';

        let newDescription = utilitiesManager.textCleanPaste(block.description ?? text);
        if (addMarkup) newDescription = utilitiesManager.textAddSimpleMarkup(newDescription);

        // do funky xp calcs for osric
        if (block.xp_osriccalc) {
            //strip commas
            let xpcalc = block.xp_osriccalc.replace(/,/g, '').replace(/\s/g, '');
            //"8/3520 + 16/hp";
            const regex = /\d+\/(\d+)\s*\+\s*(\d+)\/hp/;
            const [_, exp, perhpxp] = xpcalc.match(regex);
            // 195+(@system.attributes.hp.max*4)
            if (exp && perhpxp) block.xp_value = `${exp}+(@attributes.hp.max*${perhpxp})`;
            else if (exp) block.xp_value = `${exp}`;
            else block.xp_value = 0;
        } else {
            // convert text to number
            block.xp_value = parseInt(block.xp_value?.replace(/,/g, '')?.match(/\d+/)?.[0]) || 1;
        }

        // figure out what the .size value should be from text size value found
        if (block.size) {
            function getSizeType(text) {
                const sizeAbbreviations = {
                    T: 'tiny',
                    S: 'small',
                    M: 'medium',
                    L: 'large',
                    H: 'huge',
                    G: 'gargantuan',
                };

                for (const [abbreviation, sizeType] of Object.entries(sizeAbbreviations)) {
                    if (text.includes(abbreviation)) {
                        return sizeType;
                    }
                }

                return null;
            }
            block.size_specific = getSizeType(block.size);
        }
        // convert thaco to number found
        if (block.thaco) {
            block.thaco = parseInt(block.thaco?.match(/\d+/)?.[0]) || 20;
        } else {
            // otherwise calculate thaco from HD
            // Retrieve the effective HD (Hit Dice) value for the actor, defaulting to 1 if not defined
            const hdValue = utilitiesManager.effectiveLevel(block.hit_dice);
            // Update the THAC0 (To Hit Armor Class 0) value based on the hdValue
            block.thaco = Number(ARS.thaco.monster[hdValue]) || 20;
        }
        if (block.armor_class) {
            const ac = parseInt(block.armor_class?.match(/[\-]?\d+/)?.[0]);
            if (isNaN(ac)) {
                block.armor_class = 10;
            } else {
                block.armor_class = ac;
            }
        } else {
            block.armor_class = 10;
        }
        const newData = {
            activity: block.activity_cycle ?? '',
            acNote: block.armor_class ?? '',
            climate: block.climate_terrain ?? '',
            diet: block.diet ?? '',
            frequency: block.frequency ?? '',
            inlair: block.inlair ?? '',
            movement: block.movement ?? '',
            numberAppearing: block.no_appearing ?? '',
            organization: block.organization ?? '',
            sizenote: block.size ?? '',
            damage: block.damage ?? '',
            hitdice: block.hit_dice ?? 1,
            magicresist: block.magic_resist ?? '',
            morale: block.morale ?? '',
            intelligence: block.intelligence ?? '',
            numberAttacks: block.no_attacks ?? '1',
            specialAttacks: block.special_attacks ?? '',
            specialDefenses: block.special_defenses ?? '',
            treasureType: block.treasure ?? '',
            attributes: {
                ac: {
                    value: block.armor_class,
                },
                thaco: {
                    value: block.thaco,
                },
                size: block.size_specific ?? 'medium',
            },
            details: {
                biography: {
                    value: newDescription,
                },
                source: 'NPC Text Import',
                alignment: this.helperGetAlignmentShortCode(block.alignment) ?? block.alignment?.toLowerCase() ?? 'n',
            },
            xp: {
                value: block.xp_value || 0,
            },
        };

        this.createNPC(block.name, 'icons/svg/mystery-man.svg', newData);
    }

    /**
     * Import statblock as actor
     *
     * @param {*} text
     */
    async importStatBlockText(text, addMarkup = false) {
        const fieldMappings = {
            ac: { matchStrings: ['AC'], type: 'string' },
            acNote: { matchStrings: ['AC'], type: 'string' },
            hd: { matchStrings: ['HD', 'HitDice'], type: 'string' },
            hp: { matchStrings: ['hp', 'HP'], type: 'number' },
            specialDefense: { matchStrings: ['SD'], type: 'string' },
            specialAttacks: { matchStrings: ['SA'], type: 'string' },
            magicresist: { matchStrings: ['MR'], type: 'string' },
            move: { matchStrings: ['MV', 'MOVE', 'MOVEMENT'], type: 'string' },
            thaco: { matchStrings: ['THACO', 'THAC0'], type: 'number' },
            numAttacks: { matchStrings: ['#AT', 'NO. OF ATTACKS'], type: 'number' },
            damage: { matchStrings: ['Dmg'], type: 'string' },
            size: { matchStrings: ['SZ', 'SIZE'], type: 'string' },
            morale: { matchStrings: ['ML'], type: 'string' },
            intelligence: { matchStrings: ['INTEL'], type: 'string' },
            alignment: { matchStrings: ['AL'], type: 'string' },
            xp: { matchStrings: ['XP', 'EXPERIENCE', 'EXP'], type: 'string' },
            // ability scores
            ability_strength_percent: { matchStrings: ['Str'], type: 'string' },
            ability_strength: { matchStrings: ['Str'], type: 'number' },
            ability_dexterity: { matchStrings: ['Dex'], type: 'number' },
            ability_consitution: { matchStrings: ['Con'], type: 'number' },
            ability_intelligence: { matchStrings: ['Int'], type: 'number' },
            ability_wisdom: { matchStrings: ['Wis'], type: 'number' },
            ability_charisma: { matchStrings: ['Cha', 'Chr'], type: 'number' },
            // thief skills
            pick_pocket: { matchStrings: ['PP'], type: 'number' },
            open_locks: { matchStrings: ['OL'], type: 'number' },
            find_traps: { matchStrings: ['FT'], type: 'number' },
            move_silently: { matchStrings: ['MS'], type: 'number' },
            hide_shadows: { matchStrings: ['HS'], type: 'number' },
            detect_noise: { matchStrings: ['DN', 'HN'], type: 'number' },
            climb_walls: { matchStrings: ['CW'], type: 'number' },
            read_languages: { matchStrings: ['RL'], type: 'number' },
        };

        const block = this.parseStatblockText(text, fieldMappings);
        console.log('import-tools.js importStatBlockText', { text, block });

        let newDescription = utilitiesManager.textCleanPaste(text);
        if (addMarkup) newDescription = utilitiesManager.textAddSimpleMarkup(newDescription);

        if (block.ac) {
            const ac = parseInt(block.ac?.match(/[\-]?\d+/)?.[0]);
            if (isNaN(ac)) {
                block.ac = 10;
            } else {
                block.ac = ac;
            }
        } else {
            block.ac = 10;
        }
        block.xp = parseInt(block.xp?.replace(/,/g, '')?.match(/\d+/)?.[0]) || 1;

        const diceRollDamage = block.damage
            ? block.damage.replace(/(\d+)-(\d+)/g, (match, min, max) => {
                  const diceRoll = utilitiesManager.convertToDiceRoll(`${min}-${max}`);
                  return diceRoll;
              })
            : '';
        block.damage = diceRollDamage;

        const npcName = block.name;
        const npcImage = 'icons/svg/mystery-man.svg';
        const newData = {
            acNote: block.acNote ?? '',
            sizenote: block.size ?? '',
            damage: block.damage ?? '',
            hitdice: block.hd ?? 1,
            magicresist: block.magicresist ?? '',
            morale: block.morale ?? '',
            intelligence: block.intelligence ?? '',
            movement: block.move ?? '',
            numberAttacks: block.numAttacks ?? '1',
            specialAttacks: block.specialAttacks ?? '',
            specialDefenses: block.specialDefense ?? '',
            treasureType: block.treasureType ?? '',
            attributes: {
                ac: {
                    value: block.ac || 10,
                },
                thaco: {
                    value: block.thaco || 20,
                },
                hp: {
                    base: 0,
                    value: block.hp,
                    min: 0,
                    max: block.hp,
                },
                // "movement": {
                //     "value": block.move ?? 12,
                //     "unit": "ft"
                // },
                size: 'medium',
            },
            details: {
                biography: {
                    value: text,
                },
                source: 'Statblock Import',
                alignment: this.helperGetAlignmentShortCode(block.alignment) ?? block.alignment?.toLowerCase() ?? 'n',
            },
            xp: {
                value: block.xp ?? 1,
            },
        };

        const newActor = await this.createNPC(npcName, npcImage, newData);
        if (newActor) {
            // ability scores
            if (block.ability_charisma) {
                newActor.update({ 'system.abilities.cha.value': block.ability_charisma });
            }
            if (block.ability_consitution) {
                newActor.update({ 'system.abilities.con.value': block.ability_consitution });
            }
            if (block.ability_dexterity) {
                newActor.update({ 'system.abilities.dex.value': block.ability_dexterity });
            }
            if (block.ability_intelligence) {
                newActor.update({ 'system.abilities.int.value': block.ability_intelligence });
            }
            if (block.ability_wisdom) {
                newActor.update({ 'system.abilities.wis.value': block.ability_wisdom });
            }
            if (block.ability_strength) {
                newActor.update({ 'system.abilities.str.value': block.ability_strength });
            }
            if (block.ability_strength_percent) {
                let percent = block.ability_strength_percent.split('/')[1];
                percent = parseInt(percent, 10);
                if (!isNaN(percent)) newActor.update({ 'system.abilities.str.percent': percent });
            }
            // thief skills
            //TODO: there should be a name mapping for this so OSRIC/v1/v2 can properly
            // handle this.
            const _PP = 'pick pockets';
            const _FT = 'find/remove traps';
            const _MS = 'move silently';
            const _HS = 'hide in shadows';
            const _DN = 'detect noise';
            const _CW = 'climb walls';
            const _RL = 'read languages';
            const _OL = 'open locks';
            async function _addSkill(skillItem, skillRating) {
                if (skillItem) {
                    const newSkillList = await newActor.createEmbeddedDocuments('Item', [skillItem.toObject()]);
                    const newSkill = newSkillList[0];
                    if (newSkill) {
                        // adjust for the base target of the skill and set
                        // the class to remaining
                        const target = parseInt(newSkill.system.features.target, 10);
                        newSkill.update({ 'system.features.modifiers.class': Math.abs(target - skillRating) });
                    }
                }
            }
            if (block.pick_pocket) {
                _addSkill(utilitiesManager.getItemByName(_PP), block.pick_pocket);
            }
            if (block.find_traps) {
                _addSkill(utilitiesManager.getItemByName(_FT), block.find_traps);
            }
            if (block.move_silently) {
                _addSkill(utilitiesManager.getItemByName(_MS), block.move_silently);
            }
            if (block.hide_shadows) {
                _addSkill(utilitiesManager.getItemByName(_HS), block.hide_shadows);
            }
            if (block.detect_noise) {
                _addSkill(utilitiesManager.getItemByName(_DN), block.detect_noise);
            }
            if (block.climb_walls) {
                _addSkill(utilitiesManager.getItemByName(_CW), block.climb_walls);
            }
            if (block.read_languages) {
                _addSkill(utilitiesManager.getItemByName(_RL), block.read_languages);
            }
            if (block.open_locks) {
                _addSkill(utilitiesManager.getItemByName(_OL), block.open_locks);
            }
        }
    }

    /**
     * Parses input text using provided field mappings and returns an object with the collected values.
     *
     * @param {string} text - The input text to be parsed.
     * @param {object} fieldMappings - An object containing match strings and data types for the fields to be parsed.
     * @return {object} - An object containing the parsed field values.
     */
    parseStatblockText(text, fieldMappings) {
        // Initialize the result object to store parsed field values
        let result = {};

        // Extract the name from the input text and store it in the result object
        const nameMatch = text.match(/^(.*?):/i);
        result.name = nameMatch ? nameMatch[1] : 'No-Name-Found';

        // Iterate through the keys in the fieldMappings object
        for (const key in fieldMappings) {
            // Destructure the matchStrings and type properties from the current fieldMapping
            const { matchStrings, type } = fieldMappings[key];

            // Find the first match string present in the input text
            const matchString = matchStrings.find((ms) => text.includes(ms));

            // If a match string is found
            if (matchString) {
                // Create a regular expression based on the field type (number or string)
                const regex =
                    type === 'number'
                        ? new RegExp(`${matchString}\\s+\\d+`)
                        : new RegExp(`${matchString}\\s+([a-zA-Z0-9_,\\"\\-\\+\\(\\)\\/'\\s\%]+)`);
                // Find the matching value in the input text using the regular expression
                const match = text.match(regex);

                // If a matching value is found
                if (match) {
                    // Extract the value based on the field type (number or string) and store it in the result object
                    const value = type === 'number' ? parseFloat(match[0].replace(matchString, '').trim()) : match[1].trim();
                    result[key] = value;
                }
            }
        }

        // Return the result object containing the parsed field values
        return result;
    }

    parseNPCText(text, fieldMappings) {
        const lines = text.split('\n');
        const creatureInfo = {};
        const keyValuePattern = /(\w[\w\s\.\\\/]*):(.+)/i;

        creatureInfo['name'] = lines[0].trim();
        const descriptionLines = [];

        for (const line of lines.slice(1)) {
            if (keyValuePattern.test(line)) {
                const [, key, value] = line.match(keyValuePattern);
                const matchingField = Object.entries(fieldMappings).find(([, matches]) =>
                    matches.some((match) => line.trim().match(new RegExp('^' + match + '\\s*[:]', 'i')))
                );

                if (matchingField) {
                    const [mappedKey] = matchingField;
                    creatureInfo[mappedKey] = value.trim();
                } else {
                    descriptionLines.push(line.trim());
                }
            } else {
                descriptionLines.push(line.trim());
            }
        }

        creatureInfo['description'] = descriptionLines.join('\r\n').trim();

        return creatureInfo;
    }

    helperGetAlignmentShortCode(alignmentName) {
        // Generate a reverse mapping object
        const reverseAlignmentMap = {};
        for (const key in ARS.alignmentLongNameMap) {
            reverseAlignmentMap[ARS.alignmentLongNameMap[key]] = key;
        }

        // Normalize the input alignment name (remove spaces and convert to lowercase)
        const normalizedAlignmentName = alignmentName?.replace(/\s+/g, '')?.toLowerCase() ?? 'N';

        // Return the short code for the given alignment name, or undefined if not found
        return reverseAlignmentMap[normalizedAlignmentName];
    }

    // This asynchronous function creates a new NPC with the given name, image, and data
    // npcName: the name of the new NPC
    // npcImage: the image URL for the new NPC
    // newData: an object containing additional data for the new NPC
    async createNPC(npcName, npcImage, newData) {
        // Create the new actor with the provided data and options
        let actor = await Actor.create(
            {
                name: npcName,
                type: 'npc',
                img: npcImage,
                system: {
                    ...newData,
                },
            },
            {
                renderSheet: true,
            }
        );

        // Recalculate the saves for the new actor
        await actor.recalculateSaves();
        return actor;
    }
} // end ImportSheet
