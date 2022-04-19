/**
 * 
 * Party Tracker 
 * 
 */


export class PartySidebar extends SidebarTab {
    constructor(options = {}) {
        super(options);
        if (ui.sidebar) ui.sidebar.tabs.party = this;
        // if (!this.popOut) game.party.apps.push(this);
        if (!game.party) {
            game['party'] = {
                members: {},
            };
        }
    }

    /** @override */
    static documentName = "Party";

    /**
     * Return an array of party members.
    * @type {Members[]}
    */
    get members() {
        return game.party.members;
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
    activateListeners(html) {
        super.activateListeners(html);
    }

    /** @override */
    createPopout() {
        const pop = super.createPopout();
        pop.initialize({ party: this.viewed, render: true });
        return pop;
    }

    initialize({ party = null, render = true } = {}) {

        // Retrieve a default encounter if none was provided
        if (party === null) {
            const members = this.members;
            party = members.length ? members.find(c => c.data.active) || party[0] : null;
        }

        // Also initialize the popout
        if (this._popout) this._popout.initialize({ party, render: false });

        // Render the tracker
        if (render) this.render();
    }

    /** @override */
    async getData(options) {
        const members = this.members;

        // Prepare rendering data
        const data = {
            options: options,
            user: game.user,
            members: members,
        };

        return data;
    }

    /** @override */
    async _render(force, options) {
        if (!game.user.isGM) return;
        return super._render(force, options);
    }


} // end Sidebar