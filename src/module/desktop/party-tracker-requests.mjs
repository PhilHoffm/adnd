import { ARS } from '../config.js';
import * as utilitiesManager from '../utilities.js';
import * as dialogManager from '../dialog.js';
import { ARSDice } from '../dice/dice.js';
import { isControlActive } from '../utilities.js';
const { ApplicationV2, HandlebarsApplicationMixin, TemplateApplication } = foundry.applications.api;

export class ARSRequestedRolls extends HandlebarsApplicationMixin(ApplicationV2) {
    constructor(app) {
        super(app);
        this.items = [];
        this.filters = [];
        this.selectedActors = [];
    }

    static DEFAULT_OPTIONS = {
        id: 'party-rolls-sheet',
        classes: ['ars', 'party-rolls'],
        window: {
            icon: 'fas fa-dice-d20',
            title: 'ARS.party.partyRequests',
            width: 600,
            height: 800,
            resizable: true,
            minimizable: true,
        },
        // scrollY: ['.filter-list', '.item-list'],
    };

    static PARTS = {
        body: { template: 'systems/ars/templates/apps/party-tracker-requests.hbs' },
        footer: { template: 'systems/ars/templates/apps/party-tracker-requests-footer.hbs' },
    };

    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        const rrData = await game.user.getFlag('ars', 'rrData');
        let items = rrData?.items || [];

        if (items.length) {
            let groupedByType = items.reduce((acc, item) => {
                if (!acc[item.type]) acc[item.type] = [];
                acc[item.type].push(item);
                return acc;
            }, {});
            Object.keys(groupedByType).forEach((type) => {
                groupedByType[type].sort((a, b) => a.name.localeCompare(b.name));
            });
            items = groupedByType;
        }

        const docTypes = ['all', ...Object.keys(game.system.documentTypes.Item)];
        const documentTypes = docTypes.reduce((acc, type) => {
            acc[type] = utilitiesManager.capitalize(type);
            return acc;
        }, {});

        let partyMembers = await game.settings.get('ars', 'partyMembers');
        const membersMap = new Map();
        partyMembers.forEach((member) => {
            const actor = game.actors.get(member.id);
            if (actor) {
                actor.apps[this.appId] = this;
                membersMap.set(member.id, actor);
            }
        });
        this.members = membersMap;

        return {
            ...context,
            rrData,
            items,
            documentTypes,
            this: this,
            filters: this.filters,
            game: game,
            config: ARS,
            isGM: game.user.isGM,
            members: this.getMemberArray(),
        };
    }

    async _onRender(context, options) {
        await super._onRender(context, options);
        const html = $(this.element);

        const selectActors = html.find('#actor-request-roll-select');
        const multiSelectControlGroup = html.find('#multi-select-control-group');
        const chkUseSelected = html.find('#useSelected');
        const getSelected = () => {
            let selectedTokens = canvas.tokens.controlled;
            let actorIds = selectedTokens.map((token) => token.actor.id);
            return actorIds;
        };
        const selectAbility = html.find('#member-ability-select');
        const selectSaves = html.find('#member-saves-select');
        const selectMisc = html.find('#member-misc-select');
        const inputDice = html.find('#member-dice-formula');
        const inputCheckTarget = html.find('#member-dice-checktarget');
        const selectDiceRollType = html.find('#member-dice-type');
        const inputDesc = html.find('#member-dice-desc');
        const btnRequestRolls = html.find('#btn-request-roll');
        const btnRequestRollsClear = html.find('#btn-request-roll-clear');
        const btnCollapsible = html.find('.ars_clps');

        // get data
        const rrData = await game.user.getFlag('ars', 'rrData');
        let items = rrData?.items || [];
        if (rrData) {
            // preselection of actor ids - will failsafe
            const useSelected = localStorage.getItem('rrUseSelected');
            if (useSelected !== 'true') {
                try {
                    selectActors.val(rrData.actorIds);
                } catch (e) {
                    rrData.actorIds = [];
                    selectActors.val(rrData.actorIds);
                }
            } else {
                multiSelectControlGroup.hide();
                chkUseSelected.prop('checked', true);
            }

            selectAbility.val(rrData.ability || 'none');
            selectSaves.val(rrData.save || 'none');
            selectMisc.val(rrData.misc || 'none');
            inputDice.val(rrData.dice || '');
            inputCheckTarget.val(rrData.checkTarget || '');
            selectDiceRollType.val(rrData.diceType || '');
            inputDesc.val(rrData.desc || '');
            rrData.actorIds.forEach((actorId) => {
                const actor = game.actors.get(actorId);
                this.selectedActors.push(actor);
            });
        }

        // record preference for using selected (lasso) vs. just selected from party check (dropdown)
        chkUseSelected.click(function (e) {
            const checked = $(this).prop('checked');
            if (checked) multiSelectControlGroup.hide();
            else multiSelectControlGroup.show();

            localStorage.setItem('rrUseSelected', checked);
        });

        // roll them dice
        btnRequestRolls.click(async (e) => {
            const shortUniqueId = () => {
                return Math.random().toString(36).substr(2, 9);
            };

            let actorIds = chkUseSelected.is(':checked') ? getSelected() : selectActors.val(),
                ability = selectAbility.val(),
                save = selectSaves.val(),
                misc = selectMisc.val(),
                dice = inputDice.val(),
                checkTarget = inputCheckTarget.val(),
                diceType = selectDiceRollType.val(),
                desc = inputDesc.val();

            if (actorIds.includes('all'))
                actorIds = [...selectActors[0].querySelectorAll('select option:not([value="all"])')]
                    .map((option) => option.value)
                    .filter(Boolean);

            ability = ability !== 'none' ? ability : null;
            save = save !== 'none' ? save : null;
            misc = misc !== 'none' ? misc : null;
            dice = dice !== '' ? dice : null;
            checkTarget = checkTarget !== '' ? +checkTarget : null;
            diceType = checkTarget !== '' ? diceType : null;

            const invalid = (!ability && !save && !misc && !dice && !checkTarget && !diceType) || actorIds.length === 0;
            if (invalid) {
                ui.notifications.error(
                    'Invalid selection - Make sure you have at least one Actor selected and at least one roll type'
                );
                return;
            }

            const createPendingEntry = (actor, type, id, value) => {
                const ability = game.i18n.localize(ARS.abilityTypes[value]);
                const save = game.i18n.localize(ARS.saveTypes[value]);
                let strLabel = '';
                if (type === 'ability') strLabel = ability + ' Check';
                else if (type === 'save') strLabel = save;

                if (value === 'surprise') {
                    type = 'surprise';
                    strLabel = 'Surprise';
                }
                if (type === 'dice') {
                    const vs = checkTarget ? ` vs ${checkTarget}` : '';
                    const type = checkTarget ? ` (${diceType})` : '';
                    strLabel = `Dice Roll ${value}${vs}${type}`;
                }

                items.push({
                    name: actor.name,
                    img: actor.img,
                    type: type,
                    label: strLabel,
                    result: 'Pending Roll...',
                    id: id,
                    pending: true,
                });
            };

            let selectedActors = [];
            for (const actorId of actorIds) {
                const actor = await game.actors.get(actorId);
                if (actor) {
                    const id = shortUniqueId();
                    if (ability) createPendingEntry(actor, 'ability', id, ability);
                    if (save) createPendingEntry(actor, 'save', id, save);
                    if (misc) createPendingEntry(actor, 'surprise', id, misc);
                    if (dice) createPendingEntry(actor, 'dice', id, dice);
                    selectedActors.push(actor);
                    actor.setFlag('ars', 'rrPendingId', id);
                }
            }

            const rrData = {
                actorIds,
                ability,
                save,
                dice,
                checkTarget,
                diceType,
                desc,
                misc,
                items,
                selectedActors,
            };

            await game.user.setFlag('ars', 'rrData', rrData);

            await this._requestRollsFromPlayers(rrData);

            this.render(true);
        });

        // clear
        btnRequestRollsClear.click(async (e) => {
            await game.user.unsetFlag('ars', 'rrData');
            localStorage.removeItem('rrUseSelected');
            this.render();
        });

        // collapsible containers
        btnCollapsible.click(function () {
            let header = $(this),
                container = header.next('.ars_clps_container'),
                open = container.is(':visible'),
                control = header.attr('data-vs-control'); // pull the correct property from the attribute on the node, should be object (parse with json.parse) to support multiple types of state!

            // collapsed toggle
            if (open) header.addClass('ars_clps_on');
            else header.removeClass('ars_clps_on');

            // update viewState data
            // ViewState.updateViewState(actor, 'collapsed', control, open);

            // dont bubble
            return false;
        });
    } // end _onRender

    getMemberArray() {
        // clean up missing actors
        // they got deleted but not removed from party
        if (this.members) {
            for (const [key, actor] of this.members) {
                if (!actor || !game.actors.get(key)) this.members.delete(key);
            }
            return Array.from(this.members, ([key, value]) => {
                return value;
            });
        }
        return [];
    }

    async _requestRollsFromPlayers(rollData) {
        const selectedActors = rollData.selectedActors;
        const gms = game.users.filter((user) => user.isGM)[0]; // Get the first GM

        // for each selected actor
        for (let actor of selectedActors) {
            // get all active, non-gm owners
            const owners = game.users.filter((user) => actor.testUserPermission(user, 'OWNER') && !user.isGM && user.active);
            if (owners.length) {
                for (let owner of owners) {
                    console.log(`Sending roll request to active owner ${owner.name} for ${actor.name}`);
                    SocketManager.notify(owner.id, actor.id, 'requestRoll', {
                        ownerId: owner.id,
                        actorId: actor.id,
                        rollData,
                    });
                }
            } else {
                console.log(`No active owners for ${actor.name}. Sending request to GM ${gms.name}`);
                await ARSRequestedRolls.handlePlayerRollRequest({
                    ownerId: gms.id,
                    actorId: actor.id,
                    rollData,
                });
            }
        }
    }

    static async handlePlayerRollRequest(data) {
        const { ability, save, misc, dice, checkTarget, diceType, desc } = data.rollData;
        const abilityText = game.i18n.localize(ARS.abilityTypes[ability]);
        const saveText = game.i18n.localize(ARS.saveTypes[save]);
        const miscText = misc !== 'none' ? utilitiesManager.capitalize(misc) : null;
        const sAbility = abilityText ? `<li>${abilityText} Check</li>` : '';
        const sSave = saveText ? `<li>${saveText} Save</li>` : '';
        const sSurprise = miscText ? `<li>${miscText}</li>` : '';
        const sCheckTarget = checkTarget ? ` vs. ${checkTarget}` : '';
        const sDicetype = checkTarget ? ` (${diceType})` : '';
        const sDiceDesc = desc !== '' ? `<h3 style="text-align: center;">${desc}</h3>` : '';
        const sDice = dice ? `<li>Dice Roll: ${dice}${sCheckTarget}${sDicetype}</li>` : '';

        if (game.user.id !== data.ownerId) return;

        const actor = game.actors.get(data.actorId);
        if (!actor) return ui.notifications.error('Actor not found!');

        const pendingId = actor.getFlag('ars', 'rrPendingId');
        actor.unsetFlag('ars', 'rrPendingId');

        const chatContent = `
            <div>
                ${sDiceDesc}
                <p><b>${actor.name}</b> has been requested to <b>roll dice for:</b></p>  
                <ul>             
                ${sAbility}${sSave}${sSurprise}${sDice}
                </ul>
                <button class="roll-confirm" 
                    data-actor-id="${actor.id}" 
                    data-ability-type="${ability}" 
                    data-save-type="${save}"  
                    data-misc-type="${misc}" 
                    data-dice-formula="${dice}" 
                    data-check-target="${checkTarget}" 
                    data-dice-type="${diceType}"
                    data-pending-type="${pendingId}"
                    data-desc="${desc}"
                >Roll Now</button>
            </div>
        `;

        ChatMessage.create({
            content: chatContent,
            speaker: { alias: actor.name },
            whisper: [data.ownerId],
        });
    }

    static async handleGMReceivedRollResult(data) {
        const rrData = await game.user.getFlag('ars', 'rrData');
        if (!rrData) return;

        // pending id - look for and remove any item with matching id from the final collection
        let pendingId = data.pending;
        let filteredItems = rrData.items.filter((item) => item.id !== pendingId);

        // add the filtered collection with the new items
        rrData.items = filteredItems.concat(data.items);

        // update requested roll data for GM
        await game.user.setFlag('ars', 'rrData', rrData);

        // refresh the app
        for (let key in ui.windows) {
            let app = ui.windows[key];
            if (app instanceof ARSRequestedRolls) {
                app.render(true, { focus: true });
            }
        }
    }

    static async confirmRoll(e) {
        // unpack all data
        const { actorId, abilityType, saveType, miscType, diceFormula, checkTarget, diceType, desc, pendingType } =
            e.currentTarget.dataset;

        // serialize
        const rollData = {
            abilityType: abilityType !== 'null' ? abilityType : null,
            saveType: saveType !== 'null' ? saveType : null,
            miscType: miscType !== 'null' ? miscType : null,
            diceFormula: diceFormula !== 'null' ? diceFormula : null,
            checkTarget: checkTarget !== 'null' ? checkTarget : null,
            diceType: diceType !== 'null' ? diceType : null,
            desc,
            pendingIds: pendingType,
        };

        const actor = game.actors.get(actorId);
        if (!actor) return ui.notifications.error('Actor not found!');

        // do roll
        this.performRoll(actor, rollData);
    }

    static async performRoll(actor, rollData) {
        // unpack all data from the request
        const { abilityType, saveType, miscType, diceFormula, checkTarget, diceType, pendingIds } = rollData;

        // utility for building out the final results object
        const buildRollResult = (actor, rollData, rollType) => {
            if (!rollData) return null;

            let result = rollData.success ? 'Success' : 'Failure';
            let label = rollData.label;
            if (rollType === 'dice') {
                const vs = checkTarget ? ` vs. ${checkTarget}` : '';
                const type = checkTarget ? ` (${diceType})` : '';
                label = `Dice Roll: ${diceFormula}${vs}${type}`;
                result = rollData._total;
            }

            return {
                name: actor.name,
                img: actor.img,
                type: rollType,
                label: label,
                result: result,
            };
        };

        // roll objects
        let rollAbilityCheckOnAttack = null,
            rollSaveCheck = null,
            rollSurprise = null,
            rollDice = null;

        // ability check
        if (abilityType) {
            rollAbilityCheckOnAttack = await new ARSDice(actor).makeAbilityCheckRollAsync(abilityType, 'd20');
        }

        // saving throw
        if (saveType) {
            rollSaveCheck = await new ARSDice(actor).makeSaveRollAsync(saveType);
        }

        // dice roll
        if (diceFormula) {
            rollDice = await new ARSDice(actor).makeGenericRoll(diceFormula, checkTarget, diceType);
        }

        // surprise
        if (miscType) {
            const surpriseItem = actor.skills.find((item) => item.name?.toLowerCase().includes('surprise'));
            if (surpriseItem) {
                rollSurprise = await new ARSDice(actor, surpriseItem).makeSkillRoll(false, saveType, true);

                if (!rollSurprise.success) {
                    const effectData = {
                        label: 'Surprised',
                        icon: surpriseItem.img,
                        origin: actor.uuid,
                        disabled: false,
                        duration: {
                            seconds: 60,
                            startRound: game.combat?.round ?? 0,
                            startTime: game.time.worldTime,
                            combat: game.combat?.id || null,
                        },
                        changes: [],
                    };

                    // Apply effect if not already present
                    if (!actor.effects.some((eff) => eff.name === 'Surprised')) {
                        await actor.createEmbeddedDocuments('ActiveEffect', [effectData]);
                    }
                }
            }
        }

        // build results using the helper function
        const results = [
            buildRollResult(actor, rollAbilityCheckOnAttack, 'ability'),
            buildRollResult(actor, rollSaveCheck, 'save'),
            buildRollResult(actor, rollSurprise, 'surprise'),
            buildRollResult(actor, rollDice, 'dice'),
        ].filter(Boolean);

        // get owners and GM
        const owners = game.users.filter((user) => actor.testUserPermission(user, 'OWNER') && !user.isGM && user.active);
        const gmUserId = game.users.find((user) => user.isGM)?.id;
        const data = {
            actorId: actor.id,
            ownerId: gmUserId,
            items: results,
            pending: pendingIds,
        };
        if (owners.length) {
            for (let owner of owners) {
                console.log(`Sending roll results from ${owner.name} to GM`);
                SocketManager.notify(game.user.id, gmUserId, 'sendRequestRollResult', data);
            }
        } else {
            console.log(`Owner is inactive. Sending roll results to GM`);
            await ARSRequestedRolls.handleGMReceivedRollResult(data);
        }
    }
}
