export class ARSChatLog extends foundry.applications.sidebar.tabs.ChatLog {
    static get DEFAULT_OPTIONS() {
        const defaultOptions = foundry.utils.deepClone(super.DEFAULT_OPTIONS);
        defaultOptions.window ??= {};
        defaultOptions.window.resizable = true;
        return defaultOptions;
    }

    async _onFirstRender(context, options) {
        // console.log('ARSChatLog _onFirstRender', { context, options });
        await super._onFirstRender(context, options);
        if (this.isPopout) {
            // this.options.window.resizable = true;
            // options.window.resizable = true;
            const width = Math.round(this.element.offsetWidth);
            const height = Math.round(this.element.offsetHeight);
            // Set actual pixel values
            this.setPosition({ width, height });
        }
    }

    /**@override so we can insert some additional context menus */
    _getEntryContextOptions() {
        let contextOptions = super._getEntryContextOptions();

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

    // async getData() {
    //     const context = await super.getData();
    //     console.log('overrides.js ARSChatLog ', { context });
    //     return context;
    // }
}
