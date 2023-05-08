import { ARS } from '../config.js';
import { DiceManager } from "../dice/dice.js";
import * as utilitiesManager from "../utilities.js";
import * as dialogManager from "../dialog.js";
import * as debug from "../debug.js"

export class ImportManager {

    static showImportFromStatblock() {
        const form = new ImportSheet(game.i18n.localize("ARS.importtools.statblock"));
        form.render(true);
    }

    static showImportFromNPCtext() {
        const form = new ImportSheet(game.i18n.localize("ARS.importtools.npctext"));
        form.render(true);
    }

    static addImportFromStatblockButton(app, html) {
        // console.log("import-tools.js addImportFromStatblockButton", { app, html })
        if (app.options.id == "actors") {
            const statblockImportButton = $(`<button class='import-manager' data-tooltip='Import NPC by statblock'> ` +
                `<i class='fas fa-user-plus'></i>` +
                `Import Statblock` +
                `</button>`);

            statblockImportButton.click(function (env) {
                console.log("import-tools.js addImportFromStatblockButton", { env })
                ImportManager.showImportFromStatblock();
            });

            html.find(".header-actions").append(statblockImportButton);
        }
    }

    static addImportFromNPCTextButton(app, html) {
        // console.log("import-tools.js addImportFromNPCTextButton", { app, html })
        if (app.options.id == "actors") {
            const npctextbutton = $(`<button class='import-manager' data-tooltip='Import NPC by text'> ` +
                `<i class='fas fa-user-plus'></i>` +
                `Import NPCText` +
                `</button>`);

            npctextbutton.click(function (env) {
                console.log("import-tools.js addImportFromNPCTextButton", { env })
                ImportManager.showImportFromNPCtext();
            });

            html.find(".header-actions").append(npctextbutton);
        }
    }

} // end ImportManager

export class ImportSheet extends FormApplication {
    constructor(type) {
        super(type);
        this.type = type;
    }

    /** @override */
    static get defaultOptions() {
        return mergeObject(super.defaultOptions, {
            actionId: undefined,
            classes: ["ars"],
            closeOnSubmit: false,
            height: 400,
            id: "import-sheet",
            resizable: true,
            submitOnClose: true,
            template: "systems/ars/templates/apps/import-sheet.hbs",
            title: "Import Text",
            width: 500
        });
    }

    async getData() {
        const page = {
            type: this.type,
            expected: this.type === game.i18n.localize("ARS.importtools.statblock") ? "ARS.importtools.expected.statblock" : "ARS.importtools.expected.npctext",
            importText: '',
            ARS,
        };
        return page;
    }


    /** @override */
    async _updateObject(event, formData) {
        console.log('import-tools.js _updateObject', { event, formData });
        // this.render();
    }


    /** @override */
    activateListeners(html) {
        super.activateListeners(html);

        html.find("#importform").submit(this._importTextSubmit.bind(this));
    }

    _importTextSubmit(event) {
        console.log("import-tools.js _importTextSubmit", { event });

        event.preventDefault();
        const inputText = $(event.target).find('#inputText');
        const text = inputText.val();

        console.log("import-tools.js _importTextSubmit", { text, inputText });
        switch (this.type) {
            case game.i18n.localize("ARS.importtools.statblock"):
                this.importStatBlockText(text);
                break;
            case game.i18n.localize("ARS.importtools.npctext"):
                this.importNPCText(text);
                break;

        }
        this.close()
    }

    importNPCText(text) {
        const block = this.parseCreatureInfo(text);
        console.log("import-tools.js importNPCText", { block });
        // {
        //     "name": "Galeb Duhr",
        //     "climate/terrain": "Any mountain",
        //     "frequency": "Very rare",
        //     "organization": "Family",
        //     "activity_cycle": "Day",
        //     "diet": "Special",
        //     "intelligence": "Very (11-12)",
        //     "treasure": "Q (×3), X",
        //     "alignment": "Neutral",
        //     "no._appearing": "1-4",
        //     "armor_class": "-2",
        //     "movement": "6",
        //     "hit_dice": "8-10",
        //     "thac0": "8 HD: 13",
        //     "10_hd": "10,000",
        //     "no._of_attacks": "2",
        //     "damage/attack": "2-16, 3-18, or 4-24",
        //     "special_attacks": "See below",
        //     "special_defenses": "See below",
        //     "magic_resistance": "20%",
        //     "size": "L (8’-12’ tall)",
        //     "morale": "Fanatic (17)",
        //     "xp_value": "8 HD: 8,000",
        //     "9_hd": "9,000",
        //     "combat": "Galeb duhr are fairly solitary creatures, preferring to live with",
        //     "habitat/society": "Galeb duhr, thought to be native to the elemental plane",
        //     "ecology": "Galeb duhr have no natural enemies, other than those who crave",
        //     "description": ""
        // }
        let newDescription = block.description ?? text;

        newDescription = newDescription.replace(/ {2,}/g, ' '); // remove double space
        newDescription = newDescription.replace(/[\s]+[\r\n]/g, '\r\n'); // remove double space
        newDescription = newDescription.replace(/-(?:\s*[\n\r])/g, '') // unwrap lines ending in -
        newDescription = newDescription.replace(/(?<!\.|\.\s)[\n\r]/g, ' ')// remove CRs for lines w/o .
        newDescription = newDescription.replace(/^([\w\/]+):/gm, (match, word) => `<h3>${word}</h3>`);
        newDescription = newDescription.replace(/[\n\r]+/g, '<p/>'); // replace EOL with <p/>
        newDescription = newDescription.replace(/(\d+)?d(\d+)([+-]\d+)?/g, (match) => `[[/roll ${match}]]`) // replace dice roll strings with inline roll

        const newData = {
            activity: block.activity_cycle ?? "",
            acNote: block.armor_class ?? "",
            climate: block["climate/terrain"] ?? "",
            diet: block.diet ?? "",
            frequency: block.frequency ?? "",
            inlair: block.inlair ?? "",
            movement: block.movement ?? "",
            numberAppearing: block["no._appearing"] ?? "",
            organization: block.organization ?? "",
            sizenote: block.size ?? "",
            damage: block["damage/attack"] ?? "",
            hitdice: block.hit_dice ?? 1,
            magicresist: block.magic_resistance ?? "",
            morale: block.morale ?? "",
            intelligence: block.intelligence ?? "",
            numberAttacks: block["no._of_attacks"] ?? "1",
            specialAttacks: block["special_attacks"] ?? "",
            specialDefenses: block["special_defenses"] ?? "",
            treasureType: block.treasure ?? "",
            attributes: {
                "ac": {
                    "value": parseInt(block.armor_class.match(/\d+$/)[0]) ?? 10,
                },
                "thaco": {
                    "value": parseInt(block.thac0.match(/\d+$/)[0]) ?? 20,
                },
                "size": "medium",
            },
            details: {
                "biography": {
                    // "value": (block?.description + block?.ecology + block?.society + block?.combat) ?? 
                    "value": newDescription,
                },
                "source": "NPC Text Import",
                "alignment": this.helperGetAlignmentShortCode(block.alignment) ?? (block.alignment?.toLowerCase() ?? "n"),
            },
            xp: {
                value: parseInt(block.xp_value.replace(/,/g, '').match(/\d+$/)[0]) ?? 1,
            }
        };

        this.createNPC(block.name, "icons/svg/mystery-man.svg", newData)
    }

    importStatBlockText(text) {

        const fieldMappings = {
            ac: { matchStrings: ['AC'], type: 'number' },
            acNote: { matchStrings: ['AC'], type: 'string' },
            hd: { matchStrings: ['HD'], type: 'number' },
            hp: { matchStrings: ['hp', 'HP'], type: 'number' },
            specialDefense: { matchStrings: ['SD'], type: 'string' },
            specialAttacks: { matchStrings: ['SA'], type: 'string' },
            magicresist: { matchStrings: ['MR'], type: 'string' },
            move: { matchStrings: ['MV', 'MOVE'], type: 'string' },
            thaco: { matchStrings: ['THACO'], type: 'number' },
            numAttacks: { matchStrings: ['#AT'], type: 'number' },
            damage: { matchStrings: ['Dmg'], type: 'string' },
            size: { matchStrings: ['SZ', 'SIZE'], type: 'string' },
            morale: { matchStrings: ['ML'], type: 'string' },
            intelligence: { matchStrings: ['Int', 'INTEL'], type: 'string' },
            alignment: { matchStrings: ['AL'], type: 'string' },
            xp: { matchStrings: ['XP', 'EXPERIENCE', 'EXP'], type: 'number' },
        };

        const block = this.parseText(text, fieldMappings);
        console.log("import-tools.js importStatBlockText", { text, block })

        const npcName = block.name;
        const npcImage = "icons/svg/mystery-man.svg";
        const newData = {
            acNote: block.acNote ?? "",
            sizenote: block.size ?? "",
            damage: block.damage ?? "",
            hitdice: block.hd ?? 1,
            magicresist: block.magicresist ?? "",
            morale: block.morale ?? "",
            intelligence: block.intelligence ?? "",
            movement: block.move ?? "",
            numberAttacks: block.numAttacks ?? "1",
            specialAttacks: block.specialAttacks ?? "",
            specialDefenses: block.specialDefense ?? "",
            treasureType: block.treasureType ?? "",
            attributes: {
                "ac": {
                    "value": block.ac ?? 10,
                },
                "thaco": {
                    "value": block.thaco ?? 20,
                },
                "hp": {
                    "base": 0,
                    "value": block.hp ?? 0,
                    "min": 0,
                    "max": block.hp ?? 0,
                },
                // "movement": {
                //     "value": block.move ?? 12,
                //     "unit": "ft"
                // },
                "size": "medium",
            },
            details: {
                "biography": {
                    "value": text,
                },
                "source": "Statblock Import",
                "alignment": this.helperGetAlignmentShortCode(block.alignment) ?? (block.alignment?.toLowerCase() ?? "n"),
            },
            xp: {
                value: block.xp ?? 1,
            }
        }

        this.createNPC(npcName, npcImage, newData)
    }

    /**
     * Parses input text using provided field mappings and returns an object with the collected values.
     *
     * @param {string} text - The input text to be parsed.
     * @param {object} fieldMappings - An object containing match strings and data types for the fields to be parsed.
     * @return {object} - An object containing the parsed field values.
     */
    parseText(text, fieldMappings) {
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
            const matchString = matchStrings.find(ms => text.includes(ms));

            // If a match string is found
            if (matchString) {
                // Create a regular expression based on the field type (number or string)
                // const regex = type === 'number'
                //     ? new RegExp(`${matchString}\\s*\\d+`, 'i')
                //     : new RegExp(`${matchString}\\s*([a-zA-Z0-9_,\\-\\+\\(\\)\\/'\\s]+)`, 'i');
                const regex = type === 'number'
                    ? new RegExp(`${matchString}\\s+\\d+`)
                    : new RegExp(`${matchString}\\s+([a-zA-Z0-9_,\\"\\-\\+\\(\\)\\/'\\s]+)`);
                // Find the matching value in the input text using the regular expression
                const match = text.match(regex);

                // If a matching value is found
                if (match) {
                    // Extract the value based on the field type (number or string) and store it in the result object
                    const value = type === 'number'
                        ? parseFloat(match[0].replace(matchString, '').trim())
                        : match[1].trim();
                    result[key] = value;
                }
            }
        }

        // Return the result object containing the parsed field values
        return result;
    }


    parseCreatureInfo(text) {
        const lines = text.split('\n');
        const creatureInfo = {};
        const keyValuePattern = /(\w[\w\s\.\\\/]*):(.+)/;

        creatureInfo['name'] = lines[0].trim();

        const firstBlankLineIndex = lines.findIndex(line => line.trim() === '');
        const keyValueLines = lines.slice(1, firstBlankLineIndex);
        const descriptionLines = lines.slice(firstBlankLineIndex + 1);

        for (const line of keyValueLines) {
            if (keyValuePattern.test(line)) {
                const [, key, value] = line.match(keyValuePattern);
                const formattedKey = key.trim().toLowerCase().replace(/ /g, '_');
                creatureInfo[formattedKey] = value.trim();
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
        const normalizedAlignmentName = alignmentName.replace(/\s+/g, '').toLowerCase();

        // Return the short code for the given alignment name, or undefined if not found
        return reverseAlignmentMap[normalizedAlignmentName];
    }

    async createNPC(npcName, npcImage, newData) {
        let actor = await Actor.create({
            name: npcName,
            type: "npc",
            img: npcImage,
            data: {
                ...newData,
            },
        }, {
            temporary: false,
            renderSheet: true,
        });
        actor.recalculateSaves();
    }

} // end ImportSheet