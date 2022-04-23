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
        this.sourcePartyID = "HpIwcPNjQC3kwEN8";
        if (!game.party) {
            this._createParty();
        }
    }

    async _createParty() {
        // const partyMemberID = "HpIwcPNjQC3kwEN8";
        let partyMembers = game.actors.get(this.sourcePartyID);
        debug.log("party.js _createParty", [partyMembers]);
        if (!partyMembers) {
            partyMembers = await Actor.create({
                type: 'npc',
                name: 'PartyMembers',
                id: this.sourcePartyID,
                _id: this.sourcePartyID,
                content: '<b>Party members information, do not delete</b>',
            }, { displaySheet: false, temporary: false, keepId: true });

            // partyMembers.data.data.party = {
            //     logs: [],
            //     members: [],
            //     awards: []
            // }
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
        // game['party'] = partyMembers;
        game['party'] = partyMembers;
    }

    /** @override */
    static documentName = "Party";

    get party() {
        return game.party;
    }
    /**
     * Return an array of party members id.
    * @type {Members[]}
    */
    get members() {
        return game.party?.data.data.party.members;
    }
    //TODO ...
    get actors() {
        return this.members.filter(async (mem) => { return await game.actors.get(mem.id) })
    }

    /**
     * get awards
     */
    get awards() {
        return game.party?.data.data.party.awards;
    }

    get logs() {
        return game.party?.data.data.party.logs;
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
            party: game.party,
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

    async _onDrop(event) {
        debug.log("party.js _onDrop", [event]);
        event.preventDefault();
        const data = JSON.parse(event.originalEvent.dataTransfer.getData('text/plain'));
        debug.log("party.js _onDrop", [data], data.type, data.id);
        if (!data.type) return;
        switch (data.type) {
            case 'Actor':
                let dupe = (this.members.filter((mem) => { return mem.id === data.id }).length > 0);
                debug.log("party.js _onDrop dupe", dupe);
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

        html.find('.party-award-create').click(ev => this._onAwardCreate(ev));
        html.find('.party-member-remove').click(ev => this._onRemoveMember(ev));
        html.find('#party-sheet').on("drop", this._onDrop.bind(this));

        html.find('.award-xp').change(this._awardXPChange.bind(this));
        html.find('.award-text').change(this._awardTextChange.bind(this));
        html.find('.award-delete').click(ev => this._onRemoveAward(ev));
    }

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
        debug.log("party.js _onAwardCreate", { env }, this);
        const logsBundle = foundry.utils.deepClone(Object.values(this.logs));
        logsBundle.push({ date: new Date().toString(), text: `CREATED AWARD` })
        const awardsBundle = foundry.utils.deepClone(Object.values(this.awards));
        awardsBundle.push({ date: new Date().toString(), text: `New Award`, xp: 1 });
        await this.party.update({
            'data.party.logs': logsBundle,
            'data.party.awards': awardsBundle
        });
        this._reRender(true);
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
} // end Sidebar