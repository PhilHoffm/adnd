import { ARS } from '../config.js';
// import * as effectManager from '../effect/effects.js';
import * as ARSPartyInventory from './party-tracker-inventory.mjs';
import * as ARSRequests from './party-tracker-requests.mjs';
import * as utilitiesManager from '../utilities.js';
import * as dialogManager from '../dialog.js';
import { ARSDice } from '../dice/dice.js';
import { isControlActive } from '../utilities.js';
const { ApplicationV2, HandlebarsApplicationMixin, TemplateApplication } = foundry.applications.api;

export class PartyTracker extends HandlebarsApplicationMixin(ApplicationV2) {
    constructor(options = {}) {
        super(options);
        this.initialized = false;
        if (ui.party) ui.party = this;

        if (!game.party) {
            game['party'] = this;
        }
    }

    // static documentName = 'Party';

    static DEFAULT_OPTIONS = {
        id: 'party',
        classes: ['ars', 'party-tracker'],
        window: {
            icon: 'fas fa-users',
            contentClasses: ['party-tracker-content'],
            title: 'ARS.party.title',
            resizable: true,
            width: 400,
            height: 'auto',
        },
        position: {
            width: 400,
            height: 'auto',
        },
        actions: {},
        // tabs: [{ navSelector: '.tabs', contentSelector: '.sheet-body', initial: 'party' }],
    };

    static PARTS = {
        // navBar: { template: 'systems/ars/templates/generic/tab-navigation.hbs' },
        navBar: { template: 'templates/generic/tab-navigation.hbs' },
        body: { template: 'systems/ars/templates/apps/party-tracker-body.hbs' },
        members: { template: 'systems/ars/templates/apps/party-tracker-members.hbs', scrollable: ['scrollable'] },
        awards: { template: 'systems/ars/templates/apps/party-tracker-awards.hbs', scrollable: ['scrollable'] },
        logs: { template: 'systems/ars/templates/apps/party-tracker-logs.hbs', scrollable: ['scrollable'] },
        footer: { template: 'templates/generic/form-footer.hbs' },
    };

    static TABS = {
        body: {
            tabs: [
                { id: 'party', icon: 'fas fa-user', label: 'ARS.party.members', tooltip: 'Party members' },
                { id: 'awards', icon: 'fas fa-trophy', label: 'ARS.party.awards', tooltip: 'Awards for party' },
                { id: 'logs', icon: 'fas fa-file-alt', label: 'ARS.party.logs', tooltip: 'Logs of party' },
            ],
            initial: 'party',
        },
    };

    async initializePartyTracker() {
        console.log('PartyTracker initializePartyTracker');
        this.initialized = true;
        let firstTimeInitialization = false;
        let partyMembers = await game.settings.get('ars', 'partyMembers');
        if (!partyMembers) {
            game.settings.set('ars', 'partyMembers', []);
            game.settings.set('ars', 'partAwards', []);
            game.settings.set('ars', 'partyLogs', []);
            firstTimeInitialization = true;
        }
        game['party'] = this;
        if (firstTimeInitialization) {
            await this.addLogEntry(`
               <p>Look here for logs generated from the Party-Tracker.</p>\n
               <p>***</p>\n
               `);
        }

        const membersMap = new Map();
        partyMembers.forEach((member) => {
            const actor = game.actors.get(member.id);
            if (actor) {
                actor.apps[this.appId] = this;
                membersMap.set(member.id, actor);
            }
        });
        this.members = membersMap;
    }

    // _replaceHTML(result, content, options) {
    //     super._replaceHTML(result, content, options);
    // }
    // async _renderHTML(context, options) {
    //     return super._renderHTML(context, options);
    // }

    async _onRender(context, options) {
        await super._onRender(context, options);
        const html = $(this.element);

        // Drag and Drop
        new foundry.applications.ux.DragDrop.implementation({
            dragSelector: '.entry.actor',
            dropSelector: '.window-content',
            permissions: {
                dragstart: () => game.user?.isGM,
                drop: () => game.user?.isGM,
            },
            callbacks: {
                drop: this._onDrop.bind(this),
                dragstart: this._onDragStart.bind(this),
            },
        }).bind(this.element);

        // html.find('.entry.actor').on('dragstart', (ev) => this._onDragStart(ev));
        // html.find('.party-tracker').on('drop', (ev) => this._onDrop(ev));
        html.find('.party-longrest').on('click', (ev) => this.partyLongRest(ev));
        html.find('.member-configure').on('click', (ev) => this._onConfigureMember(ev));
        html.find('.member-remove').on('click', (ev) => this._onRemoveMember(ev));
        html.find('.member-longrest').on('click', (ev) => {
            ev.preventDefault();
            const element = ev.currentTarget;
            const divEl = element.closest('div.entry.actor');
            const actorId = divEl.dataset.id;
            this.longRest(game.party.members.get(actorId));
        });
        html.find('.member, .token-image').on('click', (ev) => {
            ev.preventDefault();
            const element = ev.currentTarget;
            const divEl = element.closest('div.entry.actor');
            const actorId = divEl.dataset.id;
            const actor = game.party.members.get(actorId);
            actor.sheet.render(true);
        });
        html.find('.award-create').on('click', (ev) => this._onAwardCreate(ev));
        html.find('.award-xp').on('change', (ev) => this._awardXPChange(ev));
        html.find('.award-text').on('change', (ev) => this._awardTextChange(ev));
        html.find('.award-destination').on('change', (ev) => this._awardDestinationChange(ev));
        html.find('.award-delete').on('click', (ev) => this._onRemoveAward(ev));
        html.find('.award-apply').on('click', (ev) => this._onApplyAwards(ev));
        html.find('.logs-purge').on('click', (ev) => this._onPurgeLogs(ev));
        html.find('.time-round1').on('click', (ev) => this._onTimeAdvance('round', 1));
        html.find('.time-turn1').on('click', (ev) => this._onTimeAdvance('turn', 1));
        html.find('.time-hour1').on('click', (ev) => this._onTimeAdvance('hour', 1));
        html.find('.time-day1').on('click', (ev) => this._onTimeAdvance('day', 1));
        html.find('.time-custom').on('click', (ev) => this._onTimeAdvanceCustom(ev));
        html.find('.member-add').on('click', (ev) => this._addPartyMember(ev));
        html.find('.member-stats-toggle').on('click', (e) => {
            html.find('.more-stats').toggle();
            const on = html.find('.more-stats').is(':visible');
            localStorage.setItem('moreStats', on);
        });
        html.find('.btn-launch-party-inventory').on('click', (ev) => this._partyInventoryApp(ev));
        html.find('.btn-rolls').on('click', (ev) => this._partyRollsApp(ev));
        html.find('.member-stats.abilities a:not(.hnr)').on('click', async function () {
            let link = $(this),
                actorId = link.closest('.entry.actor').attr('data-id'),
                actor = game.party.members.get(actorId),
                abilityType = link.data('ability');
            await new ARSDice(actor).makeAbilityCheckRollAsync(abilityType, 'd20');
        });
    }

    async _prepareContext(options) {
        const members = this.getMemberArray();

        //figure out who can control the actor to show on tracker
        members.forEach((member) => {
            let controllerNames = [];

            // Get all users who own this character
            if (member.ownership) {
                Object.entries(member.ownership).forEach(([userId, level]) => {
                    // Skip "default" entry, users with level < 2 (less than Observer), and GMs
                    if (userId === 'default' || level < 2) return;

                    const user = game.users.get(userId);
                    if (!user || user.isGM) return; // Skip if user is a GM

                    controllerNames.push(user.name);
                });
            }

            // If no controllers found, add "Unassigned" as controller
            if (controllerNames.length === 0) {
                controllerNames.push('Unassigned');
            }

            // Join the array into a comma-separated string
            member.controllers = controllerNames.join(', ');
        });

        let data = await super._prepareContext(options);
        if (this.initialized) {
            data = {
                ...data,
                options: options,
                user: game.user,
                sidebar: this,
                members,
                awards: this.getAwards(),
                logs: this.getLogs(),
                game: game,
                armorDamage: game.settings.get('ars', 'useArmorDamage'),
            };
            this.data = data;
        }
        return data;
    }

    // async _render(force, options) {
    //     if (!game.user.isGM) return;
    //     return super._render(force, options);
    // }

    get party() {
        return this.getMembers();
    }
    getMembers() {
        return game.settings.get('ars', 'partyMembers');
    }
    async setMembers() {
        await game.settings.set('ars', 'partyMembers', this.getMembersBundle());
    }
    getMembersBundle() {
        return Array.from(this.members, ([key, value]) => {
            return { id: key, uuid: value.uuid, name: value.name };
        });
    }
    getMemberArray() {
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
    getAwards() {
        return game.settings.get('ars', 'partyAwards') || [];
    }
    async setAwards(awardsList) {
        await game.settings.set('ars', 'partyAwards', awardsList);
    }

    getLogs() {
        function sortLogsByReverseDate(logArray) {
            return logArray.sort((a, b) => new Date(b.date) - new Date(a.date));
        }

        let partyLogs = game.settings.get('ars', 'partyLogs') || [];
        if (Array.isArray(partyLogs)) {
            partyLogs = sortLogsByReverseDate(partyLogs);
        }
        return partyLogs;
    }
    async setLogs(logsList) {
        await game.settings.set('ars', 'partyLogs', logsList);
    }

    async _onDrop(event) {
        console.log('party.js _onDrop', { event });
        event.preventDefault();
        const data = JSON.parse(event.dataTransfer.getData('text/plain'));
        if (!data.type) return;
        switch (data.type) {
            case 'Actor':
                const actor = await fromUuid(data.uuid);
                if (!game.party.members.has(actor.id)) {
                    await this._addMember(actor);
                } else {
                    console.log('party.js _onDrop duplicate', { actor });
                }
                break;
            default:
                break;
        }
    }

    async _onDragStart(event) {
        const el = event.currentTarget.closest('.entry');
        let actor = null;
        if (el.dataset.id) {
            actor = game.actors.get(el.dataset.id);
            if (!actor || !actor.visible) return false;
        }
        event.stopPropagation();
        const dragData = {
            type: actor.documentName,
            id: actor.id,
            uuid: actor.uuid,
        };
        event.dataTransfer.setData('text/plain', JSON.stringify(dragData));
        if (actor && canvas.ready) {
            const img = el.querySelector('img');
            const td = actor.prototypeToken;
            const w = td.width * canvas.dimensions.size * td.scale * canvas.stage.scale.x;
            const h = td.height * canvas.dimensions.size * td.scale * canvas.stage.scale.y;
            const preview = foundry.applications.ux.DragDrop.createDragImage(img, w, h);
            event.dataTransfer.setDragImage(preview, w / 2, h / 2);
        }
    }

    async _onPurgeLogs(event) {
        event.preventDefault();
        if (await dialogManager.confirm(`Purge all party logs?`)) {
            await this.setLogs([]);
            if (this.rendered) this.render(true);
        }
    }

    async _onApplyAwards(event) {
        event.preventDefault();
        if (await dialogManager.confirm(`Grant all experience awards to party members?`)) {
            const memberListArray = this.getMemberArray();
            const memberCount = memberListArray.length;
            const partyAwards = this.getAwards().filter((awd) => {
                return !awd.targetId;
            });
            const individualAwards = this.getAwards().filter((awd) => {
                return awd.targetId;
            });
            console.log('party.js _onApplyAwards', {
                memberCount,
                partyAwards,
                individualAwards,
            });
            if (memberCount > 0 && (partyAwards.length > 0 || individualAwards.length > 0)) {
                console.log('party.js _onApplyAwards', {
                    partyAwards,
                    individualAwards,
                });
                let xpTotal = 0;
                let xpPerMember = 0;
                let awardDesc = [];
                for (const awd of partyAwards) {
                    awardDesc.push(awd.text);
                    xpTotal += awd.xp;
                }
                xpPerMember = Math.round(xpTotal / memberCount);
                for (const actor of memberListArray) {
                    if (xpPerMember > 0) {
                        const xpEarned = actor.getFlag('world', 'henchman') ? Math.round(xpPerMember * 0.5) : xpPerMember;
                        await this.awardExperienceToActor(actor, xpEarned);
                        await this.addLogEntry(`Granted group experience award of ${xpEarned} to ${actor.name}.`);
                    }
                    const personalAwards = individualAwards.filter((awd) => {
                        return awd.targetId == actor.id;
                    });
                    console.log('party.js _onApplyAwards', actor.name, {
                        personalAwards,
                    });
                    if (personalAwards.length) {
                        await this._awardIndividualAward(actor, personalAwards);
                    }
                }

                awardDesc = awardDesc.join(', ');

                await this.setAwards([]);

                await this.addLogEntry(
                    `${awardDesc}: Group experience dispersed, awards of ${xpPerMember} per member from ${xpTotal}.`
                );
            }
        }
    }

    async _awardIndividualAward(actor, awards) {
        let xpTotal = 0;
        let awardDesc = [];
        for (const awd of awards) {
            awardDesc.push(awd.text);
            xpTotal += awd.xp;
        }
        await this.awardExperienceToActor(actor, xpTotal);

        awardDesc = awardDesc.join(', ');

        await this.addLogEntry(`${awardDesc}: Granted personal experience award to ${actor.name} for a total of ${xpTotal}.`);
    }

    async awardExperienceToActor(actor, xpPerMember) {
        const applyXP = (actor.system.details.applyxp || 0) + xpPerMember;
        const xp = (actor.system.details.xp || 0) + xpPerMember;
        await actor.update({
            'system.details.applyxp': applyXP,
            'system.details.xp': xp,
        });
        let chatData = {
            content: `
                   <div><h2>Experience Awarded!</h2></div>    
                   <div>${actor.name} earned ${xpPerMember} experience</div>
               `,
            author: game.user.id,
            speaker: ChatMessage.getSpeaker({ actor: actor }),
            style: game.ars.const.CHAT_MESSAGE_STYLES.OTHER,
        };
        ChatMessage.applyRollMode(chatData, game.settings.get('core', 'rollMode'));
        ChatMessage.create(chatData);
    }

    async _onRemoveAward(event) {
        event.preventDefault();
        const element = event.currentTarget;
        const li = element.closest('li');
        const index = li.dataset.index;
        const bundle = foundry.utils.deepClone(Object.values(this.getAwards()));
        bundle.splice(index, 1);
        await this.setAwards(bundle);
        if (this.rendered) this.render(true);
    }

    async _awardXPChange(event) {
        event.preventDefault();
        const index = $(event.currentTarget).closest('li').data('index');
        const value = event.target.value;
        const bundle = foundry.utils.deepClone(this.getAwards() || []);
        bundle[index].xp = parseInt(value) || 0;

        const logs = foundry.utils.deepClone(this.getLogs() || []);
        for (let i in logs) {
            const text = bundle[i]?.text || logs[i].text;
            logs[i].text = text;
        }

        this.setLogs(logs);

        await this.setAwards(bundle);
        if (this.rendered) this.render(true);
    }

    async _awardTextChange(event) {
        event.preventDefault();
        const index = $(event.currentTarget).closest('li').data('index');
        const value = event.target.value;
        const bundle = foundry.utils.deepClone(this.getAwards() || []);
        bundle[index].text = value;

        const logs = foundry.utils.deepClone(this.getLogs() || []);
        for (let i in logs) {
            const text = bundle[i]?.text || logs[i].text;
            logs[i].text = text;
        }

        this.setLogs(logs);

        await this.setAwards(bundle);
        if (this.rendered) this.render(true);
    }

    async _awardDestinationChange(event) {
        event.preventDefault();
        const element = event.currentTarget;
        const actorId = element.value;
        const li = element.closest('li');
        const index = li.dataset.index;
        const bundle = foundry.utils.deepClone(this.getAwards() || []);
        bundle[index].targetId = actorId;
        await this.setAwards(bundle);
        if (this.rendered) this.render(true);
    }

    async _onAwardCreate(env) {
        env.preventDefault();
        this.addAward('New award', 1);
    }

    async _addMember(actor) {
        console.log('party.js _addMember', { actor });
        game.party.members.set(actor.id, actor);
        actor.apps[this.appId] = this;
        await this.setMembers();
        await this.addLogEntry(`Added ${actor.name} to Party-Tracker`);
    }

    async _onConfigureMember(event) {
        event.preventDefault();
        const element = event.currentTarget;
        const divEl = element.closest('div.entry.actor');
        const actorId = divEl.dataset.id;
        const actor = game.party.members.get(actorId);
        if (actor) {
            const isHenchman = actor.getFlag('world', 'henchman');
            const toggleHenchman = await dialogManager.confirm(
                `${isHenchman ? 'Deactivate' : 'Activate'} henchman status?`,
                'Configure Party Member'
            );
            if (toggleHenchman) {
                actor.setFlag('world', 'henchman', !isHenchman);
            }
        }
    }

    async _onRemoveMember(event) {
        event.preventDefault();
        const element = event.currentTarget;
        const divEl = element.closest('div.entry.actor');
        const actorId = divEl.dataset.id;
        const index = divEl.dataset.index;

        const actor = game.party.members.get(actorId);
        const apps = actor?.apps;
        if (apps) {
            for (const [id, app] of Object.entries(apps)) {
                if (app === this) {
                    delete apps[id];
                }
            }
        }

        game.party.members.delete(actorId);
        await this.setMembers();

        if (actor && actor.name) this.addLogEntry(`Removed ${actor.name} from Party-Tracker`);
        else this.addLogEntry(`Removed stale actor from Party-Tracker`);
    }

    async addDefeatedAward(token) {
        if (game.user.isGM) {
            console.log('party.js addDefeatedAward', { token });
            if (token.actor && token.actor.type === 'npc') {
                const dupe =
                    this.getAwards().filter((awrd) => {
                        return awrd.sourceId === token.id;
                    }).length > 0;
                if (!dupe) {
                    const xp = parseInt(token.actor.system.xp.value) || 0;
                    this.addAward(`${token.name} defeated`, xp, token.id);
                } else {
                    console.log('party.js addDefeatedAward same defeated token already exists for ', { token });
                }
            }
        }
    }

    async addAward(description, xp, sourceId = null, targetId = null) {
        const awardsBundle = foundry.utils.deepClone(Object.values(this.getAwards())) || [];
        awardsBundle.push({
            date: new Date().toLocaleString(),
            text: description,
            xp: xp,
            sourceId: sourceId,
            targetId: targetId,
        });
        await this.setAwards(awardsBundle);
        this.addLogEntry(`Added ${description}`);
    }

    async addLogEntry(text) {
        let logBundle = foundry.utils.deepClone(this.getLogs()) || [];
        logBundle.push({ date: new Date().toLocaleString(), text: text });
        await this.setLogs(logBundle);
        if (this.rendered) this.render(true);
    }

    async partyLongRest(event) {
        event.preventDefault();
        const rest = await dialogManager.askLongRest();
        if (!rest.cancel && rest.longRest) {
            for (const actor of this.getMemberArray()) {
                if (actor) await this.longRest(actor, rest.consumeProvisions);
            }
            game.time.advance(CONFIG.time.hourTime * 8);
        }
    }

    async longRest(actor, consumeProvisions) {
        console.log('party.js longRest:', actor.name);
        actor.longRest(consumeProvisions);
        await this.addLogEntry(`${actor.name} took a long rest.`);
    }

    async shareLootedCoins(lootedToken) {
        const lootedActor = lootedToken.actor;
        const memberCount = this.getMemberArray().length;
        if (memberCount) {
            let coinDetails = [];
            for (const coin in lootedActor.system.currency) {
                const count = parseInt(lootedActor.system.currency[coin]);
                const coinPer = Math.floor(count / memberCount);
                const coinRemainder = count % memberCount;
                if (count > 0 && coinPer > 0) {
                    await this.memberSplit(coinPer, coin);
                    lootedActor.update({
                        [`system.currency.${coin}`]: coinRemainder,
                    });
                    coinDetails.push(`${coinPer} ${coin}`);
                }
            }
            if (coinDetails.length) {
                const coinText = coinDetails.join(', ');
                for (const actor of this.getMemberArray()) {
                    utilitiesManager.chatMessage(
                        ChatMessage.getSpeaker({ actor: actor }),
                        `Aquired Split Coin`,
                        `${actor.name} received ${coinText} from ${lootedActor.name}.`
                    );
                    await this.addLogEntry(
                        `${actor.name} received ${coinText} from party split from ${lootedActor.name}.`,
                        'icons/commodities/currency/coins-plain-stack-gold-yellow.webp'
                    );
                }
            }
        }
    }

    async memberSplit(coinPer, coinType) {
        for (const actor of this.getMemberArray()) {
            const current = parseInt(actor.system.currency[coinType]) || 0;
            actor.update({
                [`system.currency.${coinType}`]: current + coinPer,
            });
            console.log('party.js memberSplit', { actor, coinPer, current });
        }
    }

    async _onTimeAdvance(type, amount, skipDialog = isControlActive()) {
        amount = Math.round(amount);
        const finalAmount = skipDialog
            ? amount
            : await dialogManager.getQuantity(-100000, 100000, 1, `How many ${type}s`, `Advance ${type}`, 'Accept', 'Cancel');
        if (finalAmount) {
            let advance = finalAmount;
            switch (type) {
                case 'round':
                    advance = 60 * finalAmount;
                    break;
                case 'turn':
                    advance = 60 * 10 * finalAmount;
                    break;
                case 'hour':
                    advance = 60 * 60 * finalAmount;
                    break;
                case 'day':
                    advance = 60 * 60 * 24 * finalAmount;
                    break;
                default:
                    advance = 0;
                    break;
            }
            console.log('party.js _onTimeAdvance', { type, advance });
            game.time.advance(advance);
        }
    }

    async _onTimeAdvanceCustom(event) {
        const timePassage = await this.getTimePassage(`Passage of Time`);
        if (timePassage) {
            for (const key in timePassage) {
                this._onTimeAdvance(key, timePassage[key], true);
            }
        }
    }

    async getTimePassage(title, options = {}) {
        const content = await foundry.applications.handlebars.renderTemplate(
            'systems/ars/templates/dialogs/dialog-getTimePassage.hbs',
            {
                CONFIG,
            }
        );

        const _onDialogSubmit = (html) => {
            const form = html[0].querySelector('form');
            let round = 0;
            let turn = 0;
            let hour = 0;
            let day = 0;
            round = parseInt(form.round.value);
            turn = parseInt(form.turn.value);
            hour = parseInt(form.hour.value);
            day = parseInt(form.day.value);
            if (isNaN(round)) round = 0;
            if (isNaN(turn)) turn = 0;
            if (isNaN(hour)) hour = 0;
            if (isNaN(day)) day = 0;

            return { round: round, turn: turn, hour: hour, day: day };
        };

        return new Promise((resolve) => {
            new Dialog(
                {
                    title,
                    content,
                    buttons: {
                        submit: {
                            label: 'Apply',
                            callback: (html) => resolve(_onDialogSubmit(html)),
                        },
                        cancel: {
                            label: 'None',
                            callback: (html) => resolve(undefined),
                        },
                    },
                    default: 'submit',
                    close: () => resolve(undefined),
                },
                options
            ).render(true);
        });
    }

    async _getCharacter(text = 'Select Character Actor', title = 'Character Select', options = {}) {
        const _onDialogSubmit = (html) => {
            const form = html[0].querySelector('form');
            const memberId = form.memberAddSelect.value || undefined;
            return memberId;
        };

        const currentMembers = this.getMembers().map((p) => p.id);
        const characterList = game.actors.filter((act) => act.type === 'character' && !currentMembers.includes(act.id));

        const content = await foundry.applications.handlebars.renderTemplate(
            'systems/ars/templates/apps/party-dialog-addmember.hbs',
            {
                text,
                title,
                characterList,
                CONFIG,
            }
        );

        return new Promise((resolve) => {
            new Dialog(
                {
                    title,
                    content,
                    buttons: {
                        submit: {
                            label: game.i18n.localize('ARS.party.addcharacter'),
                            callback: (html) => resolve(characterList.length ? _onDialogSubmit(html) : undefined),
                        },
                        cancel: {
                            label: game.i18n.localize('ARS.party.cancel'),
                            callback: (html) => resolve(undefined),
                        },
                    },
                    default: 'submit',
                    close: () => resolve(undefined),
                },
                options
            ).render(true);
        });
    }

    async _addPartyMember(event) {
        event.preventDefault();
        const newMemberId = await this._getCharacter();
        if (newMemberId) this._addMember(game.actors.get(newMemberId));
    }

    _partyInventoryApp(event) {
        const app = new ARSPartyInventory.ARSPartyInventoryBrowswer();
        app.render(true);
    }

    _partyRollsApp(event) {
        const app = new ARSRequests.ARSRequestedRolls();
        app.render(true);
    }

    _partyStatsApp(event) {
        const app = new ARSPartyStats();
        app.render(true);
    }
}
