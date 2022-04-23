import * as debug from "../debug.js";
import * as utilitiesManager from "../utilities.js";
/**
 * 
 * Party Tracker 
 * 
 */

/**
 * 
 * Add party TAB to sidebar
 * 
 * @param {*} app 
 * @param {*} html 
 */
export function addPartyTab(app, html) {
    // Create tab Party
    // Calculate new tab width
    html[0]
        .querySelector("#sidebar-tabs")
        .style.setProperty(
            "--sidebar-tab-width",
            CSS.px(
                Math.floor(
                    parseInt(getComputedStyle(html[0]).getPropertyValue("--sidebar-width")) /
                    (document.querySelector("#sidebar-tabs").childElementCount + 1)
                )
            )
        );

    const tab = document.createElement("a");
    tab.classList.add("item");
    tab.dataset.tab = "party";
    tab.dataset.tooltip = "Party tracker";
    if (!("tooltip" in game)) tab.title = "Party tracker";

    // Add icon for tab
    const icon = document.createElement("i");
    icon.setAttribute("class", `fas fa-user-cog`);
    tab.append(icon);

    // Add Party tab to sidebar before compendiums if it's not already there
    if (!document.querySelector("#sidebar-tabs > [data-tab='party']"))
        document.querySelector("#sidebar-tabs > [data-tab='combat']").after(tab);

    // this template determines where the <section> for PartySidebar is placed
    document.querySelector("template#combat").insertAdjacentHTML('afterend', `<template class="tab" id="party" data-tab="party"></template>`);
    // end party tab
}

/**
 * 
 * PartySidebar class
 * 
 */
export class PartySidebar extends SidebarTab {
    constructor(options = {}) {
        super(options);
        if (ui.sidebar) ui.sidebar.tabs.party = this;
        // if (!this.popOut) game.party.apps.push(this);

        /**
         * This is the source id we use for our faux "database"
         * It's just a actor/npc we use as a data storage device 
         * until there is something better to use... BaseDocument coming soon?
         * 
         */
        this.sourcePartyID = "HpIwcPNjQC3kwEN8";
        if (!game.party) {
            this._createParty();
        }
    }

    async _createParty() {
        let partyMembers = game.actors.get(this.sourcePartyID);
        debug.log("party.js _createParty", [partyMembers]);
        if (!partyMembers) {
            partyMembers = await Actor.create({
                type: 'npc',
                name: 'PartyMembers - DO NOT DELETE',
                id: this.sourcePartyID,
                _id: this.sourcePartyID,
                content: '<b>Party members information, do not delete</b>',
            }, { displaySheet: false, temporary: false, keepId: true });

            await partyMembers.update(
                {
                    'data.party.logs': [],
                    'data.party.awards': [],
                    'data.party.members': [],
                    'data.party.actors': []
                },
            );
        }
        debug.log("party.js _createParty", [partyMembers]);
        game['party'] = this;
        game['party']['partyMembers'] = partyMembers;
    }

    /** @override */
    static documentName = "Party";

    /**
     * get party
     */
    get party() {
        return game.party.partyMembers;
    }
    /**
     * Return an array of party members id.
    * @type {Members[]}
    */
    get members() {
        return game.party?.partyMembers.data.data.party.members;
    }

    //TODO ...
    get actors() {
        return this.members.filter(async (mem) => { return await game.actors.get(mem.id) })
    }

    /**
     * get awards
     */
    get awards() {
        return game.party?.partyMembers.data.data.party.awards;
    }

    /**
     * get logs
     */
    get logs() {
        return game.party?.partyMembers.data.data.party.logs;
    }

    /** @override */
    static get defaultOptions() {
        return foundry.utils.mergeObject(super.defaultOptions, {
            id: "party",
            template: "systems/osric/templates/sidebar/party-tracker.hbs",
            title: "Party",
            scrollY: [".directory-list"],
        });
    }

    /** @override */
    createPopout() {
        const pop = super.createPopout();
        pop.initialize({ party: this.viewed, render: true });
        return pop;
    }

    /** @override */
    initialize({ party = null, render = true } = {}) {

        // Retrieve a default encounter if none was provided
        // if (party === null) {
        //     const members = this.members;
        //     party = members.length ? members.find(c => c.data.active) || party[0] : null;
        // }

        // Also initialize the popout
        if (this._popout) this._popout.initialize({ party, render: false });

        // Render the tracker
        if (render) this.render();
    }

    /** @override */
    async getData(options) {
        debug.log("party.js getData", [options]);
        // Prepare rendering data

        const data = {
            options: options,
            user: game.user,
            sidebar: this,
            party: game.party?.partyMembers,
            members: this.members,
            awards: this.awards,
            logs: this.logs
        };

        this.data = data;

        return data;
    }

    /** @override */
    async _render(force, options) {
        debug.log("party.js _render", force, options);
        if (!game.user.isGM) return;
        return super._render(force, options);
    }

    /**
     * 
     * When detecting a dropped item on party-tracker window
     * 
     * @param {*} event 
     * @returns 
     */
    async _onDrop(event) {
        debug.log("party.js _onDrop", [event]);
        event.preventDefault();
        const data = JSON.parse(event.originalEvent.dataTransfer.getData('text/plain'));
        debug.log("party.js _onDrop", [data], data.type, data.id);
        if (!data.type) return;
        switch (data.type) {
            case 'Actor':
                let dupe = (this.members.filter((mem) => { return mem.id === data.id }).length > 0);
                if (!dupe && data.id !== this.sourcePartyID) {
                    const actor = game.actors.get(data.id);
                    debug.log("party.js _onDrop actor", actor);
                    const membersBundle = foundry.utils.deepClone(Object.values(this.members));
                    membersBundle.push({ id: data.id, name: actor.name });
                    membersBundle.sort(utilitiesManager.sortByRecordName)
                    await this.party.update({
                        'data.party.members': membersBundle
                    });
                    this._reRender(true);
                    debug.log("party.js _onDrop this", this);
                } else {
                    debug.log("party.js _onDrop duplicate", data.id);
                }
                break;
            default:
                break;
        }
    }

    // one shot function to render in popout and original sidebar
    _reRender(ref) {
        if (this._original?.render) {
            this._original.render(ref);
        } else {
            this.render(ref)
        }
        if (this._popout) this._popout.render(ref);
    }

    /** @override */
    _handleDroppedDocument(target, data) {
        debug.log("party.js _handleDroppedDocument", [target, data]);
    }

    /** @override */
    activateListeners(html) {
        super.activateListeners(html);

        // listen for actors dropped on the party-tracker
        html.find('.party-tracker').on("drop", this._onDrop.bind(this));
        html.find('.member-remove').click(ev => this._onRemoveMember(ev));

        html.find('.award-create').click(ev => this._onAwardCreate(ev));
        html.find('.award-xp').change(this._awardXPChange.bind(this));
        html.find('.award-text').change(this._awardTextChange.bind(this));
        html.find('.award-delete').click(ev => this._onRemoveAward(ev));
        html.find('.award-apply').click(ev => this._onApplyAwards(ev));

        html.find('.logs-purge').click(ev => this._onPurgeLogs(ev));

    }

    /**
     * 
     * Purge all log entries
     * 
     * @param {*} event 
     */
    async _onPurgeLogs(event) {
        event.preventDefault();
        await this.party.update({ 'data.party.logs': [] });
        this._reRender(true);
    }

    /**
     * Apply all awards in queue to current party members evenly
     * 
     * @param {*} event 
     */
    async _onApplyAwards(event) {
        event.preventDefault();
        const memberCount = this.members.length;
        debug.log("party.js _onApplyAwards", { memberCount }, this.awards.length);
        if (memberCount > 0 && this.awards.length > 0) {
            let xpTotal = 0;
            let xpPerMember = 0;
            for (const awd of this.awards) {
                xpTotal += awd.xp;
            }
            xpPerMember = Math.round(xpTotal / memberCount);
            for (const member of this.members) {
                const actor = game.actors.get(member.id);
                if (actor) {
                    awardExperienceToActor(actor, xpPerMember)
                }
            }
            // flush all awards, we just applied them
            await this.party.update({ 'data.party.awards': [] });
            this.addLogEntry(`Granted experience awards total ${xpTotal} as ${xpPerMember} per member.`)
        }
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
        const applyXP = (actor.data.data.applyxp || 0) + xpPerMember;
        const xp = (actor.data.data.xp || 0) + xpPerMember;
        // debug.log("party.js _onApplyAwards", actor.name, { applyXP, xp });
        await actor.update({
            'data.applyxp': applyXP,
            'data.xp': xp
        });
        let chatData = {
            content: `
                <div><h2>Experience Awarded!</h2></div>    
                <div>${actor.name} earned ${xpPerMember} experience from a pool of ${xpTotal}</div>
            `,
            user: game.user.id,
            speaker: ChatMessage.getSpeaker({ actor: actor }),
            type: game.osric.const.CHAT_MESSAGE_TYPES.OTHER,
        };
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
        const li = element.closest("li");
        const index = li.dataset.index;
        debug.log("party.js _awardXPChange", { element, index });
        const bundle = foundry.utils.deepClone(Object.values(this.awards));
        bundle.splice(index, 1);
        await this.party.update({
            'data.party.awards': bundle
        });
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
        const index = $(event.currentTarget).closest('li').data("index");
        const value = event.target.value;
        debug.log("party.js _awardXPChange", { index, value });
        const bundle = foundry.utils.deepClone(this.awards || []);
        bundle[index].xp = parseInt(value) || 0;
        await this.party.update({ 'data.party.awards': bundle });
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
        const index = $(event.currentTarget).closest('li').data("index");
        const value = event.target.value;
        debug.log("party.js _awardTextChange", { index, value });
        const bundle = foundry.utils.deepClone(this.awards || []);
        bundle[index].text = value;
        await this.party.update({ 'data.party.awards': bundle });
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
        // debug.log("party.js _onAwardCreate", { env }, this);
        this.addAward('New award', 1);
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
        const li = element.closest("li");
        const actorId = li.dataset.id;
        const index = li.dataset.index;
        if (actorId) {
            const membersBundle = foundry.utils.deepClone(Object.values(this.members));
            membersBundle.splice(index, 1);
            await this.party.update({
                'data.party.members': membersBundle
            });
            this._reRender(true);
        }
    }

    /**
     * 
     * General function to add defeated npc award ... used by system when npc is defeated
     * 
     * @param {*} token 
     */
    async addDefeatedAward(token) {
        debug.log("party.js addDefeatedAward", { token });
        const dupe = (this.awards.filter((awrd) => { return awrd.sourceId === token.id }).length > 0);
        if (!dupe) {
            const xp = token.actor.data.data.xp.value || 0;
            this.addAward(`${token.name} defeated`, xp, token.id);
        } else {
            debug.log("party.js addDefeatedAward same defeated token already exists for ", { token });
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
    async addAward(description, xp, sourceId = null) {
        debug.log("party.js addAward", { description, xp, sourceId });
        const awardsBundle = foundry.utils.deepClone(Object.values(this.awards)) || [];
        awardsBundle.push({ date: new Date().toString(), text: description, xp: xp, sourceId: sourceId });
        await this.party.update({
            'data.party.awards': awardsBundle
        });
        this.addLogEntry(`Added ${description}`);
    }

    /**
     * 
     * Write a log of what happened.
     * 
     * @param {*} text 
     */
    async addLogEntry(text) {
        const logsBundle = foundry.utils.deepClone(Object.values(this.logs)) || [];
        logsBundle.push({ date: new Date().toString(), text: text })
        await this.party.update({
            'data.party.logs': logsBundle,
        });
        this._reRender(true);
    }
} // end Sidebar