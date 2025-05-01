import * as debug from '../debug.js';
import { ARS } from '../config.js';
// import * as effectManager from '../effect/effects.js';
import * as utilitiesManager from '../utilities.js';
import * as dialogManager from '../dialog.js';
import { SocketManager } from '../sockets.js';
import { ARSDice } from '../dice/dice.js';
// import { ViewState } from '../viewstate.js';
import { isControlActive } from '../utilities.js';

// const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
// export { default as AbstractSidebarTab } from './sidebar-tab.mjs';

/**
 * Party Tracker Sidebar Appv2
 */
export class PartySidebarTabV2 extends foundry.applications.sidebar.AbstractSidebarTab {
    static tabName = 'party';
    static DEFAULT_OPTIONS = {
        id: 'party',
        classes: ['directory', 'flexcol'],
        form: {
            handler: PartySidebarTab.#onSubmit,
            closeOnSubmit: true,
        },
        position: {
            width: 800,
            height: 'auto',
        },
        tag: 'form',
        window: {
            icon: 'fas fa-users',
            title: 'Party Tracker',
            contentClasses: ['standard-form'],
            resizable: true,
        },
        actions: {
            reset: PartySidebarTab.#resetForm,
        },
    };

    static PARTS = {
        body: { template: 'systems/ars/templates/apps/party-tracker.hbs' },
        // footer: { template: 'templates/generic/form-footer.hbs' },
    };

    // Example tracked data for the party
    #partyMembers = game.settings.get('ars', 'partyMembers') || [];

    /** Submit handler for saving data */
    static #onSubmit(event, formData) {
        const members = Object.entries(formData)
            .filter(([key]) => key.startsWith('member-'))
            .map(([, value]) => value.trim())
            .filter(Boolean);

        game.settings.set('ars', 'partyMembers', members);
    }

    /** Optional form reset action */
    static #resetForm() {
        game.settings.set('ars', 'partyMembers', []);
        ui.notifications.info('Party tracker has been reset.');
    }

    async _onFirstRender(context, options) {
        await super._onFirstRender(context, options);
        if (ui.sidebar) ui.sidebar.tabs.party = this;
        if (!game.party) {
            game['party'] = this;
        }
        this.initialized = true;
        // let firstTimeInitialization = false;
        let partyMembers = await game.settings.get('ars', 'partyMembers');
        if (!partyMembers) {
            game.settings.set('ars', 'partyMembers', []);
            game.settings.set('ars', 'partAwards', []);
            game.settings.set('ars', 'partyLogs', []);
            // firstTimeInitialization = true;
        }
        game['party'] = this;
        // if (firstTimeInitialization) {
        //     await this.addLogEntry(`
        //        <p>Look here for logs generated from the Party-Tracker.</p>\n
        //        <p>***</p>\n
        //        `);
        // }

        const membersMap = new Map();
        partyMembers.forEach((member) => {
            const actor = game.actors.get(member.id);
            if (actor) {
                actor.apps[this.appId] = this;
                membersMap.set(member.id, actor);
            }
        });
        this.members = membersMap;

        this._reRender(true);
    }

    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        Object.assign(context, {
            documentName: 'Party',
            options: options,
            user: game.user,
            sidebar: this,
            members: this.#partyMembers,
            awards: this.getAwards(),
            logs: this.getLogs(),
            game: game,
            armorDamage: game.settings.get('ars', 'useArmorDamage'),
            buttons: [{ type: 'submit', icon: 'fa-solid fa-save', label: 'SETTINGS.Save' }],
            sidebarIcon: 'fas fa-users',
        });

        // Object.assign(context, {
        //   folderIcon: CONFIG.Folder.sidebarIcon,
        //   label: game.i18n.localize("PACKAGE.TagCompendium"),
        //   labelPlural: game.i18n.localize("SIDEBAR.TabCompendium"),
        //   documentName: "Compendium", // Honorary documentName for use in `DocumentDirectory` templates
        //   sidebarIcon: "fa-solid fa-book-atlas"
        // });

        return context;
    }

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
            // partyLogs.sort().reverse();
            partyLogs = sortLogsByReverseDate(partyLogs);
        }
        return partyLogs;
    }
    async setLogs(logsList) {
        await game.settings.set('ars', 'partyLogs', logsList);
    }

    /**
     *
     * Purge all log entries
     *
     * @param {*} event
     */
    async _onPurgeLogs(event) {
        event.preventDefault();
        if (await dialogManager.confirm(`Purge all party logs?`)) {
            await this.setLogs([]);
            this._reRender(true);
        }
    }

    /**
     * Apply all awards in queue to current party members
     *
     * @param {*} event
     */
    async _onApplyAwards(event) {
        event.preventDefault();
        if (await dialogManager.confirm(`Grant all experience awards to party members?`)) {
            // const memberCount = this.getMembers().length;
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
                // for (const member of this.getMembers()) {
                for (const actor of memberListArray) {
                    // const actor = game.actors.get(member.id);
                    console.log('party.js _onApplyAwards processing :', actor.name);
                    // if (actor) {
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
                    // }
                }

                // create final description (awards (n)) text
                awardDesc = awardDesc.join(', ');

                // flush all awards, we just applied them
                await this.setAwards([]);

                // output
                await this.addLogEntry(
                    `${awardDesc}: Group experience dispersed, awards of ${xpPerMember} per member from ${xpTotal}.`
                );
            }
        }
    }

    /**
     *
     * Award individual experience to actor
     *
     * @param {*} actor
     * @param {*} awards
     */
    async _awardIndividualAward(actor, awards) {
        let xpTotal = 0;
        let awardDesc = [];
        for (const awd of awards) {
            awardDesc.push(awd.text);
            xpTotal += awd.xp;
        }
        await this.awardExperienceToActor(actor, xpTotal);

        // create final description (awards (n)) text
        awardDesc = awardDesc.join(', ');

        // output
        await this.addLogEntry(`${awardDesc}: Granted personal experience award to ${actor.name} for a total of ${xpTotal}.`);
    }

    /**
     *
     * Apply experience to single actor
     *
     * @param {*} actor
     * @param {*} xpPerMember
     */
    async awardExperienceToActor(actor, xpPerMember) {
        // xp is running total of xp ever received
        // applyXP is newly received XP that is due to be applied to class(s)
        const applyXP = (actor.system.details.applyxp || 0) + xpPerMember;
        const xp = (actor.system.details.xp || 0) + xpPerMember;
        // console.log("party.js _onApplyAwards", actor.name, { applyXP, xp });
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
        //use user current setting? game.settings.get("core", "rollMode")
        // ChatMessage.applyRollMode(chatData, 'selfroll')
        ChatMessage.applyRollMode(chatData, game.settings.get('core', 'rollMode'));
        ChatMessage.create(chatData);
    }

    /**
     *
     * Delete a select award
     *
     * @param {*} event
     */
    async _onRemoveAward(event) {
        event.preventDefault();
        const element = event.currentTarget;
        const li = element.closest('li');
        const index = li.dataset.index;
        const bundle = foundry.utils.deepClone(Object.values(this.getAwards()));
        bundle.splice(index, 1);
        await this.setAwards(bundle);
        this._reRender(true);
    }

    /**
     *
     * Edit XP field on a award
     *
     * @param {*} event
     */
    async _awardXPChange(event) {
        event.preventDefault();
        const index = $(event.currentTarget).closest('li').data('index');
        const value = event.target.value;
        const bundle = foundry.utils.deepClone(this.getAwards() || []);
        bundle[index].xp = parseInt(value) || 0;

        // !look at me
        // update logs - rewrite the logs based on this text change!
        const logs = foundry.utils.deepClone(this.getLogs() || []);
        for (let i in logs) {
            const text = bundle[i]?.text || logs[i].text;
            logs[i].text = text;
        }

        // set the logs
        this.setLogs(logs);

        // re-render!
        await this.setAwards(bundle);
        this._reRender(true);
    }

    /**
     *
     * Edit text field on award
     *
     * @param {*} event
     */
    async _awardTextChange(event) {
        event.preventDefault();
        const index = $(event.currentTarget).closest('li').data('index');
        const value = event.target.value;
        const bundle = foundry.utils.deepClone(this.getAwards() || []);
        bundle[index].text = value;

        // !look at me
        // update logs - rewrite the logs based on this text change!
        const logs = foundry.utils.deepClone(this.getLogs() || []);
        for (let i in logs) {
            const text = bundle[i]?.text || logs[i].text;
            logs[i].text = text;
        }

        // set the logs
        this.setLogs(logs);

        // re-render!
        await this.setAwards(bundle);
        this._reRender(true);
    }

    /**
     * Edit the destination of xp award
     *
     * @param {*} event
     */
    async _awardDestinationChange(event) {
        event.preventDefault();
        const element = event.currentTarget;
        const actorId = element.value;
        const li = element.closest('li');
        const index = li.dataset.index;

        const bundle = foundry.utils.deepClone(this.getAwards() || []);
        bundle[index].targetId = actorId;
        await this.setAwards(bundle);
        this._reRender(true);
    }

    /**
     *
     * Create an XP award entry
     *
     * @param {*} env
     */
    async _onAwardCreate(env) {
        env.preventDefault();
        // console.log("party.js _onAwardCreate", { env }, this);
        this.addAward('New award', 1);
    }

    /**
     *
     * Add member
     *
     * @param {*} actor
     */
    async _addMember(actor) {
        console.log('party.js _addMember', { actor });
        game.party.members.set(actor.id, actor);
        actor.apps[this.appId] = this;
        await this.setMembers();
        await this.addLogEntry(`Added ${actor.name} to Party-Tracker`);
    }

    /**
     *
     * Toggle the flag "henchman" (get 50% less XP)
     *
     * @param {*} event
     */
    async _onConfigureMember(event) {
        event.preventDefault();
        const element = event.currentTarget;
        const li = element.closest('li');
        const actorId = li.dataset.id;
        const index = li.dataset.index;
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

    /**
     *
     * Remove a party member
     *
     * @param {*} event
     */
    async _onRemoveMember(event) {
        event.preventDefault();
        const element = event.currentTarget;
        const li = element.closest('li');
        const actorId = li.dataset.id;
        const index = li.dataset.index;
        // const actor = game.actors.get(actorId);

        const actor = game.party.members.get(actorId);
        // remove this actor's app id link PartySidebar class to stop refreshes
        delete actor.apps[this.appId];

        game.party.members.delete(actorId);
        // const membersBundle = foundry.utils.deepClone(Object.values(this.getMembers()));
        // membersBundle.splice(index, 1);
        await this.setMembers();

        if (actor && actor.name) this.addLogEntry(`Removed ${actor.name} from Party-Tracker`);
        else this.addLogEntry(`Removed stale actor from Party-Tracker`);
    }

    /**
     *
     * General function to add defeated npc award ... used by system when npc is defeated
     *
     * @param {*} token
     */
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

    /**
     *
     * Add an award
     *
     * @param {*} description
     * @param {*} xp
     * @param {*} sourceId (optional)
     */
    async addAward(description, xp, sourceId = null, targetId = null) {
        // console.log("party.js addAward", { description, xp, sourceId });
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

    /**
     *
     * Write a log of what happened.
     *
     * Sometimes you want to await if you're doing a lot
     * of log entries because it's just an array object and
     * things get tricky otherwise.
     *
     * We use it for the central locale for reRender()
     *
     * @param {*} text
     */
    async addLogEntry(text) {
        let logBundle = foundry.utils.deepClone(this.getLogs()) || [];
        logBundle.push({ date: new Date().toLocaleString(), text: text });
        await this.setLogs(logBundle);
        this._reRender(true);
    }

    /**
     *
     * Process a long rest for entire party member list
     *
     * @param {*} event
     */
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

    /**
     *
     * Process a long rest for an actor
     *
     * @param {*} actor
     */
    async longRest(actor, consumeProvisions) {
        console.log('party.js longRest:', actor.name);
        actor.longRest(consumeProvisions);
        await this.addLogEntry(`${actor.name} took a long rest.`);
    }

    /**
     *
     * Advance time of type amount
     *
     * @param {*} type
     * @param {*} amount
     */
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
        // console.log("party.js _onTimeAdvanceCustom", { event });
        const timePassage = await this.getTimePassage(`Passage of Time`);
        if (timePassage) {
            for (const key in timePassage) {
                // console.log("party.js _onTimeAdvanceCustom", { key }, timePassage[key])
                this._onTimeAdvance(key, timePassage[key], true);
            }
        }
    }

    /**
     *
     * Dialog to ask for custom time passage values
     *
     * @param {*} title
     * @param {*} options
     * @returns
     */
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

    /**
     *
     * Dialog to get all character actors list for selection
     *
     * @param {*} event
     * @param {*} text
     * @param {*} title
     * @param {*} options
     * @returns
     */
    async _getCharacter(text = 'Select Character Actor', title = 'Character Select', options = {}) {
        const _onDialogSubmit = (html) => {
            const form = html[0].querySelector('form');
            const memberId = form.memberAddSelect.value || undefined;
            return memberId;
        };

        const currentMembers = this.getMembers().map((p) => p.id);
        // const currentMembers = game.party.members.map(p => p.id);
        // console.log('party.js _getCharacter', { currentMembers });
        const characterList = game.actors.filter((act) => act.type === 'character' && !currentMembers.includes(act.id));
        // const characterList = game.actors;
        // console.log('party.js _getCharacter', { characterList });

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

    /**
     *
     * Prompt dialog to add member from dialog list of actors not in party
     *
     * @param {*} event
     */
    async _addPartyMember(event) {
        event.preventDefault();
        const newMemberId = await this._getCharacter();
        if (newMemberId) this._addMember(game.actors.get(newMemberId));
    }

    /**
     * Launch the party inventory app - provides a birdseye view of inventory/totals for all characters in the party sheet
     * @param {*} event
     */
    _partyInventoryApp(event) {
        const app = new ARSPartyInventoryBrowswer();
        app.render(true);
    }

    /**
     * Launch the party rolls app - requested rolls ect.
     * @param {*} event
     */
    _partyRollsApp(event) {
        const app = new ARSRequestedRolls();
        app.render(true);
    }

    /**
     * Launch the party stats app - overview of various stats for party members
     * @param {*} event
     */
    _partyStatsApp(event) {
        const app = new ARSPartyStats();
        app.render(true);
    }

    /**
     * Launch the party award logs app - overview of all experiencs/ect rewards
     * @param {*} event
     */
    _partyAwardsApp(event) {
        const app = new ARSPartyAwardLog();
        app.render(true);
    }
}

export function addPartyTab(app, html) {
    console.log('PartyTracker addPartyTab', { app, html });
    if (!game.user.isGM) return;

    ui.party = new PartySidebarTab();
    ui.sidebar.tabs['party'] = ui.party;
    ui.sidebar.render();
}
