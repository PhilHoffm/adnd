import * as debug from "../debug.js";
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

export class PartyMembers extends Actor {
    constructor() {
        debug.log("party.js PartyMembers constructor", this)
    }

    /** @override */
    prepareDerivedData() {
        super.prepareDerivedData();
        debug.log("party.js PartyMembers prepareDerivedData", this)
    }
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
        if (!game.party) {
            this._createParty();
        }
    }

    async _createParty() {
        const partyMemberID = "HpIwcPNjQC3kwEN8";
        let partyMembers = game.actors.get(partyMemberID);
        debug.log("party.js _createParty", [partyMembers]);
        if (!partyMembers) {
            partyMembers = await PartyMembers.create({
                type: 'npc',
                name: 'PartyMembers',
                id: partyMemberID,
                _id: partyMemberID,
                content: '<b>Party members information, do not delete</b>',
            }, { displaySheet: false, temporary: false, keepId: true });

            partyMembers.data.data.party = {
                logs: [],
                members: [],
                awards: []
            }
        }
        debug.log("party.js _createParty", [partyMembers]);
        game['party'] = partyMembers;
        this.partyMembers = partyMembers;
    }

    /** @override */
    static documentName = "Party";

    get party() {
        return game.party;
    }
    /**
     * Return an array of party members.
    * @type {Members[]}
    */
    get members() {
        return game.party.data.data.party.members;
    }

    /**
     * get awards
     */
    get awards() {
        return game.party.data.data.party.awards;
    }

    get logs() {
        return game.party.data.data.party.logs;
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
            party: this.partyMembers,
        };

        return data;
    }

    /** @override */
    async _render(force, options) {
        if (!game.user.isGM) return;
        return super._render(force, options);
    }

    _onDrop(event, data) {
        debug.log("party.js _onDrop", [event, data]);
    }

    /** @override */
    _handleDroppedDocument(target, data) {
        debug.log("party.js _handleDroppedDocument", [target, data]);
    }

    /** @override */
    activateListeners(html) {
        super.activateListeners(html);

        html.find('.party-award-create').click(ev => this._onAwardCreate(ev));
        html.find('#party-sheet').on("drop", this._onDrop.bind(this));
    }

    _onAwardCreate(env) {
        debug.log("party.js _onAwardCreate", { env }, this);
        let dataBundle = foundry.utils.deepClone(Object.values(this.logs));
        debug.log("party.js _onAwardCreate dataBundle1", dataBundle);
        dataBundle.push({ date: new Date().toString(), text: `CREATED AWARD` })
        debug.log("party.js _onAwardCreate dataBundle2", dataBundle);
        this.party.update({ 'data.party.logs': dataBundle });
    }

} // end Sidebar