import { ARSRollAttack, ARSRollDamage } from '../dice/rolls.js';
import { ARSDamage } from '../dice/damage.js';
import { ARSDice } from '../dice/dice.js';
/**
 * A custom implementation of the Foundry VTT ChatLog for the Advanced Roleplay System (ARS).
 * Extends the default ChatLog to provide additional functionality such as resizable windows
 * and custom context menu options for chat log entries.
 */
export class ARSChatLog extends foundry.applications.sidebar.tabs.ChatLog {
    /**
     * Override the default options for the ARSChatLog.
     * Enables the window to be resizable.
     *
     * @returns {Object} The modified default options.
     */
    static get DEFAULT_OPTIONS() {
        const defaultOptions = foundry.utils.deepClone(super.DEFAULT_OPTIONS);
        defaultOptions.window ??= {};
        defaultOptions.window.resizable = true;
        return defaultOptions;
    }

    /**
     * Handle the first render of the chat log.
     * Ensures the popout window has its dimensions set correctly.
     *
     * @param {Object} context - The rendering context.
     * @param {Object} options - The rendering options.
     * @returns {Promise<void>} Resolves when the render logic is complete.
     */
    async _onFirstRender(context, options) {
        await super._onFirstRender(context, options);
        if (this.isPopout) {
            // this.options.window.resizable = true;
            // options.window.resizable = true;
            let { width, height } = this.element.getBoundingClientRect();
            // Set actual pixel values
            this.setPosition({ width, height });
        }
    }

    /**
     * Override to insert additional context menu options for chat log entries.
     *
     * @returns {Array<Object>} An array of context menu options.
     */
    _getEntryContextOptions() {
        let contextOptions = super._getEntryContextOptions();

        /**
         * Helper function to apply damage to the current target(s).
         *
         * @param {HTMLElement} li - The list item element representing the chat message.
         * @param {number} adjustment - The damage adjustment multiplier (e.g., 1 for full damage, 0.5 for half damage).
         * @returns {Promise<void>} Resolves when the damage has been applied.
         */
        async function applyDamageHelper(li, adjustment) {
            const message = game.messages.get(li.dataset.messageId);
            const damage = message.system.damage;
            const damageType = message.system.damageType;
            const adjustedDamage = Math.round(damage * adjustment);
            console.log(`overrides.js _getEntryContextOptions applyDamageHelper ${(damage, damageType, adjustedDamage)}`);
            const isDamage = adjustedDamage < 0;
            for (const target of game.user.targets) {
                // utilitiesManager.adjustActorHealth(target.actor, adjustedDamage);

                const damageDiceRoll = new ARSRollDamage(
                    target.actor,
                    undefined,
                    target,
                    String(Math.abs(adjustedDamage)),
                    {},
                    { skipSitiational: true }
                );
                await damageDiceRoll.rollDamage(isDamage);
                const arsdmg = new ARSDamage(isDamage, target.actor, target, undefined, damageType, damageDiceRoll);
                await arsdmg.applyDamageAdjustments();
                const diff = await arsdmg.applyDamageToActor();
                // // send damage chat message
                await arsdmg.sendDamageChatCard(diff, { flavor: ' (Manually Applied)' });
            }
        }

        /**
         * Helper function to write a chat message to a journal entry.
         *
         * @param {Object} message - The chat message object to write to the journal.
         * @returns {Promise<void>} Resolves when the journal entry has been created.
         */
        async function writeJournalHelper(message) {
            const name = message.flavor
                ? message.flavor
                : await dialogManager.getString('Name', 'Enter Page Name', 'Page Name');
            const journal = await JournalEntry.create(
                {
                    name: name,
                    // content: `${name} ${message.content}`,
                },
                { displaySheet: false }
            );

            let page = await JournalEntryPage.create(
                {
                    name: name,
                    title: {
                        showTitle: true,
                        level: 1,
                    },
                    text: {
                        content: `${name} ${message.content}`,
                    },
                    parent: journal.id,
                },
                { parent: journal }
            );

            journal.sheet.render(true);
        }

        const optionsApplyDamage = {
            name: 'CHAT.ApplyDamage', //"Apply damage to Current Target",
            icon: '<i class="fa-solid fa-swords"></i>',
            condition: (li) => {
                const message = game.messages.get(li.dataset.messageId);
                return game.user.isGM && message.system.damage ? true : false;
            },
            callback: (li) => {
                applyDamageHelper(li, 1);
            },
        };

        const optionsApplyHalfDamage = {
            name: 'CHAT.ApplyHalfDamage',
            icon: '<i class="fa-solid fa-swords"></i>',
            condition: (li) => {
                const message = game.messages.get(li.dataset.messageId);
                return game.user.isGM && message.system.damage ? true : false;
            },
            callback: (li) => {
                applyDamageHelper(li, 0.5);
            },
        };

        const optionsApplyQuarterDamage = {
            name: 'CHAT.ApplyQuarterDamage',
            icon: '<i class="fa-solid fa-swords"></i>',
            condition: (li) => {
                const message = game.messages.get(li.dataset.messageId);
                return game.user.isGM && message.system.damage ? true : false;
            },
            callback: (li) => {
                applyDamageHelper(li, 0.25);
            },
        };

        const optionWriteToJournal = {
            name: 'CHAT.WriteToJournal',
            icon: '<i class="fa-solid fa-book"></i>',
            condition: (li) => {
                const message = game.messages.get(li.dataset.messageId);
                // return message.flags?.core?.RollTable ? true : false;
                return true;
            },
            callback: (li) => {
                const message = game.messages.get(li.dataset.messageId);
                writeJournalHelper(message);
            },
        };

        contextOptions.push(optionsApplyDamage);
        contextOptions.push(optionsApplyHalfDamage);
        contextOptions.push(optionsApplyQuarterDamage);
        contextOptions.push(optionWriteToJournal);

        return contextOptions;
    }
}
