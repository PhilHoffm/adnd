import { ARS } from '../config.js';
import { DiceManager } from "../dice/dice.js";
import * as utilitiesManager from "../utilities.js";
import * as dialogManager from "../dialog.js";
import * as debug from "../debug.js"

export class ImportManager {

    static showImportFromStatblock() {
        const form = new ImportSheet();
        form.render(true);
    }

    static addImportFromStatblockButton(app, html) {
        // console.log("import-tools.js addImportFromStatblockButton", { app, html })
        if (app.options.id == "actors") {
            const statblockImportButton = $(`<button class='import-statblock' data-tooltip='Import NPC by statblock'> ` +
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


} // end ImportManager

export class ImportSheet extends FormApplication {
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

        html.find("#importform").submit(this._importTextInput.bind(this));
    }

    _importTextInput(event) {
        console.log("import-tools.js _importTextInput", { event });

        event.preventDefault();
        const inputText = $(event.target).find('#inputText');
        const text = inputText.val();

        console.log("import-tools.js _importTextInput", { text, inputText });
        this.importStatBlockText(text);
        this.close()
    }

    async importStatBlockText(text) {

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

        function helperGetAlignmentShortCode(alignmentName) {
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
                "alignment": helperGetAlignmentShortCode(block.alignment) ?? (block.alignment?.toLowerCase() ?? "n"),
            },
            xp: {
                value: block.xp ?? 1,
            }
        }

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


} // end ImportSheet