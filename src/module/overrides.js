import { OSRICActor } from "./actor/actor.js";
import * as debug from "./debug.js"
import * as utilitiesManager from "./utilities.js";
/**
 * 
 * Various overrides
 * 
 */

/**
 * 
 * Extending tokenDocument so that we can filter the TokenConfig
 * dropdown list and block recursion issues
 * 
 */
export class OSRICTokenDocument extends TokenDocument {
    /**@override */
    static getTrackedAttributes(data, _path = []) {
        // console.log("getTrackedAttributes START", { data, _path });

        if (!data) {
            data = {};
            for (let model of Object.values(game.system.model.Actor)) {
                foundry.utils.mergeObject(data, model);
            }
        }

        /**
         * we need to filter the data of getTrackedAttributes()
         * otherwise it gets in a recursion loop and have stack error
         * 
         * we NEED to ignore "contains" and "containedIn" but the others are simply
         * to reduce the spam in the resources drop down for Token config
         * 
         */
        // const checkThese = ['attributes', 'abilities', 'details', 'power'];
        const ignoreThese = ['contains', 'containedIn', 'config', 'matrix', 'classes', 'inventory', 'memorizations', 'spellInfo', 'actionInventory', 'gear', 'containers', 'skills', 'weapons', 'spells', , 'races', 'rank', 'proficiencies', 'activeClasses', 'armorClass', 'abilityList', 'itemActionCount', 'mods', 'actionCount'];

        let reducedData = duplicate(data);
        // delete entries we ignore
        ignoreThese.forEach(entry => { delete reducedData[entry] })
        // console.log("getTrackedAttributes", { reducedData });        
        // cleaned up data, now send to the super.
        return super.getTrackedAttributes(reducedData, _path);
    }
}

/**
 * 
 * Extend this to override _applyUpgrade
 * 
 * //TODO: Reported as bug, remove when fixed
 * 
 * Still not working in 9.245
 * 
 */
export class OSRICActiveEffect extends ActiveEffect {

    get originItem() {
        if (!this.parent instanceof OSRICActor) {
            return null;
        }
        if (this.data?.origin) {
            const itemId = this.data.origin.match(/Item\.([a-zA-Z0-9]+$)/i)?.[1];
            if (itemId) {
                const item = this.parent.items.get(itemId);
                return item;
            }
        }

        return null;
    }
    /**
     * getter override to determine if the item is equipped, if not, supress.
     */
    get isSuppressed() {
        const originItem = this.originItem;
        if (originItem) {
            "item",
                "ability",
                "armor",
                "background",
                "bundle",
                "container",
                "class",
                "encounter",
                "potion",
                "proficiency",
                "race",
                "spell",
                "skill",
                "weapon"
            if (['ability', 'background', 'class', 'race', 'proficiency', 'skill'].includes(originItem.type)) {
                return super.isSuppressed;
            } else {
                return !this.originItem.isEquipped;
            }
        }
        return super.isSuppressed;
    }

    _applyUpgrade(actor, change) {
        // console.log("osric.js _applyUpgrade", { actor, change });
        let { key, value, mode } = change;
        // console.log("osric.js _applyUpgrade key, value, mode", { key, value, mode });
        const current = foundry.utils.getProperty(actor.data, key);
        // console.log("osric.js _applyUpgrade current", { current });
        // if ((typeof (current) !== "number") || !Number.isNumeric(value)) return null;
        if (current && (typeof (current) !== "number")) return null;
        if (!Number.isNumeric(value)) return null;
        value = Number(value);
        // console.log("osric.js _applyUpgrade value 1", { value });
        if (current && (mode === CONST.ACTIVE_EFFECT_MODES.UPGRADE) && (current >= value)) return null;
        if (current && (mode === CONST.ACTIVE_EFFECT_MODES.DOWNGRADE) && (current <= value)) return null;
        foundry.utils.setProperty(actor.data, key, value);
        // console.log("osric.js _applyUpgrade value 2", { value });
        return value;
    }
    /**
     * 
     * Overriding this until patched (current 0.9). 
     * 
     * Still not working in 9.245
     * 
     * If "current" is null it will set the update to String even if the value is number.
     * This fixed it:
     * 
     * update = Number.isNumeric(value) ? Number(value) : value;
     * 
     */
    _applyAdd(actor, change) {
        const { key, value } = change;
        const current = foundry.utils.getProperty(actor.data, key) ?? null;
        const ct = foundry.utils.getType(current);
        let update = null;

        // Handle different types of the current data
        switch (ct) {
            case "null":
                update = Number.isNumeric(value) ? Number(value) : value;
                break;
            case "string":
                update = current + String(value);
                break;
            case "number":
                if (Number.isNumeric(value)) update = current + Number(value);
                break;
            case "Array":
                const at = foundry.utils.getType(current[0]);
                if (!current.length || (foundry.utils.getType(value) === at)) update = current.concat([value]);
        }
        if (update !== null) foundry.utils.setProperty(actor.data, key, update);
        return update;
    }
}

export class OSRICTokenLayer extends TokenLayer {

    /**
     * 
     * This override is to push pack versions be dropped into folder called "Map Drops"
     * and to prevent it from making multiple copies there of the same creature (use local if id exists)
     * -cel
     * 
     * The bulk of this is copy/paste from foundry.js otherwise
     * 
     * @param {*} event 
     * @param {*} data 
     * @returns 
     */
    async _onDropActorData(event, data) {
        // console.log("overrides.js _onDropActorData", { event, data });

        // Ensure the user has permission to drop the actor and create a Token
        if (!game.user.can("TOKEN_CREATE")) {
            return ui.notifications.warn(`You do not have permission to create new Tokens!`);
        }

        //** new code -cel
        let actor = await game.actors.get(data.id);
        //** end new code -cel

        // Acquire dropped data and import the actor
        if (!actor) actor = await Actor.implementation.fromDropData(data);
        if (!actor.isOwner) {
            return ui.notifications.warn(`You do not have permission to create a new Token for the ${actor.name} Actor.`);
        }
        if (actor.compendium) {
            const actorData = game.actors.fromCompendium(actor);
            // actor = await Actor.implementation.create(actorData);
            //** new piece -cel
            actor = await Actor.implementation.create({ ...actorData, id: data.id, _id: data.id }, { keepId: true });
            const dumpfolder = await utilitiesManager.getFolder("Map Drops", "Actor");
            // console.log("overrides.js _onDropActorData", { dumpfolder });
            // actor.update({ 'folder': dumpfolder.id });
            // without the delay see .hud errors
            const _timeout = setTimeout(() => actor.update({ 'folder': dumpfolder.id }), 300);
            //** end new piece -cel
        }

        // Prepare the Token data
        const td = await actor.getTokenData({ x: data.x, y: data.y, hidden: event.altKey });

        // Bypass snapping
        if (event.shiftKey) td.update({
            x: td.x - (td.width * canvas.grid.w / 2),
            y: td.y - (td.height * canvas.grid.h / 2)
        });

        // Otherwise snap to nearest vertex, adjusting for large tokens
        else {
            const hw = canvas.grid.w / 2;
            const hh = canvas.grid.h / 2;
            td.update(canvas.grid.getSnappedPosition(td.x - (td.width * hw), td.y - (td.height * hh)));
        }

        // Validate the final position
        if (!canvas.dimensions.rect.contains(td.x, td.y)) return false;

        // Submit the Token creation request and activate the Tokens layer (if not already active)
        this.activate();
        const cls = getDocumentClass("Token");
        return cls.create(td, { parent: canvas.scene });
    }
}

/**
 * 
 * We override this so that the permissions are set recursively.
 * 
 * this will check for children in folder and if exist also set permissions in those
 * 
 */
export class OSRICPermissionControl extends PermissionControl {

    async _updateObject(event, formData) {
        console.log("overrides.js OSRICPermissionControl _updateObject", { event, formData });
        console.log("overrides.js OSRICPermissionControl _updateObject this.document", this.document);
        event.preventDefault();
        if (!game.user.isGM) throw new Error("You do not have the ability to configure permissions.");
        // Collect user permissions
        const perms = {};
        for (let [user, level] of Object.entries(formData)) {
            if (level === -1) {
                delete perms[user];
                continue;
            }
            perms[user] = level;
        }

        const allFolders = (folderDoc) => {
            // console.log("overrides.js OSRICPermissionControl allFolders", { folderDoc });
            const cls = getDocumentClass(folderDoc.type);
            const updates = folderDoc.content.map(e => {
                const p = foundry.utils.deepClone(e.data.permission);
                for (let [k, v] of Object.entries(perms)) {
                    if (v === -2) delete p[k];
                    else p[k] = v;
                }
                return { _id: e.id, permission: p }
            });
            cls.updateDocuments(updates, { diff: false, recursive: false, noHook: true });
            const children = folderDoc?.children;
            if (children) children.forEach(e => allFolders(e));
        };


        // Update all documents in a Folder
        if (this.document instanceof Folder) {
            return allFolders(this.document);
        }

        // Update a single Document
        return this.document.update({ permission: perms }, { diff: false, recursive: false, noHook: true });
    }
}

/**
 * Override to point the permissions to our OSRICPermissionControl so we can set permissions
 * across all subfolders also.
 * 
 * This is is extended per ui in OSRIC.ui.*
 */
export class OSRICSidebarDirectory extends SidebarDirectory {

    _getFolderContextOptions() {
        debug.log("overrides.js OSRICSidebarDirectory _getFolderContextOptions")
        return [
            {
                name: "FOLDER.Edit",
                icon: '<i class="fas fa-edit"></i>',
                condition: game.user.isGM,
                callback: header => {
                    const li = header.parent()[0];
                    const folder = game.folders.get(li.dataset.folderId);
                    const options = { top: li.offsetTop, left: window.innerWidth - 310 - FolderConfig.defaultOptions.width };
                    new FolderConfig(folder, options).render(true);
                }
            },
            {
                name: "PERMISSION.Configure",
                icon: '<i class="fas fa-lock"></i>',
                condition: () => game.user.isGM,
                callback: header => {
                    const li = header.parent()[0];
                    const folder = game.folders.get(li.dataset.folderId);
                    new OSRICPermissionControl(folder, {
                        top: Math.min(li.offsetTop, window.innerHeight - 350),
                        left: window.innerWidth - 720
                    }).render(true);
                }
            },
            {
                name: "FOLDER.Export",
                icon: `<i class="fas fa-atlas"></i>`,
                condition: header => {
                    const folder = game.folders.get(header.parent().data("folderId"));
                    return CONST.COMPENDIUM_DOCUMENT_TYPES.includes(folder.type);
                },
                callback: header => {
                    const li = header.parent();
                    const folder = game.folders.get(li.data("folderId"));
                    return folder.exportDialog(null, {
                        top: Math.min(li[0].offsetTop, window.innerHeight - 350),
                        left: window.innerWidth - 720,
                        width: 400
                    });
                }
            },
            {
                name: "FOLDER.CreateTable",
                icon: `<i class="${CONFIG.RollTable.sidebarIcon}"></i>`,
                condition: header => {
                    const folder = game.folders.get(header.parent().data("folderId"));
                    return CONST.COMPENDIUM_DOCUMENT_TYPES.includes(folder.type);
                },
                callback: header => {
                    const li = header.parent()[0];
                    const folder = game.folders.get(li.dataset.folderId);
                    return Dialog.confirm({
                        title: `${game.i18n.localize("FOLDER.CreateTable")}: ${folder.name}`,
                        content: game.i18n.localize("FOLDER.CreateTableConfirm"),
                        yes: () => RollTable.fromFolder(folder),
                        options: {
                            top: Math.min(li.offsetTop, window.innerHeight - 350),
                            left: window.innerWidth - 680,
                            width: 360
                        }
                    });
                }
            },
            {
                name: "FOLDER.Remove",
                icon: '<i class="fas fa-trash"></i>',
                condition: game.user.isGM,
                callback: header => {
                    const li = header.parent();
                    const folder = game.folders.get(li.data("folderId"));
                    return Dialog.confirm({
                        title: `${game.i18n.localize("FOLDER.Remove")} ${folder.name}`,
                        content: `<h4>${game.i18n.localize("AreYouSure")}</h4><p>${game.i18n.localize("FOLDER.RemoveWarning")}</p>`,
                        yes: () => folder.delete({ deleteSubfolders: false, deleteContents: false }),
                        options: {
                            top: Math.min(li[0].offsetTop, window.innerHeight - 350),
                            left: window.innerWidth - 720,
                            width: 400
                        }
                    });
                }
            },
            {
                name: "FOLDER.Delete",
                icon: '<i class="fas fa-dumpster"></i>',
                condition: game.user.isGM,
                callback: header => {
                    const li = header.parent();
                    const folder = game.folders.get(li.data("folderId"));
                    return Dialog.confirm({
                        title: `${game.i18n.localize("FOLDER.Delete")} ${folder.name}`,
                        content: `<h4>${game.i18n.localize("AreYouSure")}</h4><p>${game.i18n.localize("FOLDER.DeleteWarning")}</p>`,
                        yes: () => folder.delete({ deleteSubfolders: true, deleteContents: true }),
                        options: {
                            top: Math.min(li[0].offsetTop, window.innerHeight - 350),
                            left: window.innerWidth - 720,
                            width: 400
                        }
                    });
                }
            }
        ];
    }

}
/**
 * override for subfolder permissions
 */
export class OSRICJournalDirectory extends OSRICSidebarDirectory {

    /** @override */
    static documentName = "JournalEntry";

    /* -------------------------------------------- */

    /** @override */
    _getEntryContextOptions() {
        const options = super._getEntryContextOptions();
        return options.concat([
            {
                name: "SIDEBAR.JumpPin",
                icon: '<i class="fas fa-crosshairs"></i>',
                condition: li => {
                    const entry = game.journal.get(li.data("document-id"));
                    return !!entry.sceneNote;
                },
                callback: li => {
                    const entry = game.journal.get(li.data("document-id"));
                    return entry.panToNote();
                }
            }
        ]);
    }
}

/**
 * override for subfolder permissions
 */
export class OSRICItemDirectory extends OSRICSidebarDirectory {

    /** @override */
    static documentName = "Item";

    /* -------------------------------------------- */

    /** @override */
    _canDragDrop(selector) {
        return game.user.can("ITEM_CREATE");
    }

    /* -------------------------------------------- */

    /** @override */
    _getEntryContextOptions() {
        const options = super._getEntryContextOptions();
        return [
            {
                name: "ITEM.ViewArt",
                icon: '<i class="fas fa-image"></i>',
                condition: li => {
                    const item = game.items.get(li.data("documentId"));
                    return item.data.img !== CONST.DEFAULT_TOKEN;
                },
                callback: li => {
                    const item = game.items.get(li.data("documentId"));
                    new ImagePopout(item.data.img, {
                        title: item.name,
                        shareable: true,
                        uuid: item.uuid
                    }).render(true);
                }
            }
        ].concat(options);
    }
}

/**
 * override for subfolder permissions
 */
export class OSRICRollTableDirectory extends OSRICSidebarDirectory {

    /** @override */
    static documentName = "RollTable";
}

export class OSRICActorDirectory extends OSRICSidebarDirectory {
    constructor(...args) {
        super(...args);
        this._dragDrop[0].permissions["dragstart"] = () => game.user.can("TOKEN_CREATE");
        this._dragDrop[0].permissions["dragdrop"] = () => game.user.can("ACTOR_CREATE");
    }

    /* -------------------------------------------- */

    /** @override */
    static documentName = "Actor";

    /* -------------------------------------------- */

    /** @override */
    _canDragStart(selector) {
        return game.user.can("TOKEN_CREATE");
    }

    /* -------------------------------------------- */

    /** @override */
    _onDragStart(event) {
        const li = event.currentTarget.closest(".directory-item");
        let actor = null;
        if (li.dataset.documentId) {
            actor = game.actors.get(li.dataset.documentId);
            if (!actor || !actor.visible) return false;
        }

        // Parent directory drag start handling
        super._onDragStart(event);

        // Create the drag preview for the Token
        if (actor && canvas.ready) {
            const img = li.querySelector("img");
            const td = actor.data.token;
            const w = td.width * canvas.dimensions.size * td.scale * canvas.stage.scale.x;
            const h = td.height * canvas.dimensions.size * td.scale * canvas.stage.scale.y;
            const preview = DragDrop.createDragImage(img, w, h);
            event.dataTransfer.setDragImage(preview, w / 2, h / 2);
        }
    }

    /* -------------------------------------------- */

    /** @override */
    _canDragDrop(selector) {
        return game.user.can("ACTOR_CREATE");
    }

    /* -------------------------------------------- */

    /** @override */
    _getEntryContextOptions() {
        const options = super._getEntryContextOptions();
        return [
            {
                name: "SIDEBAR.CharArt",
                icon: '<i class="fas fa-image"></i>',
                condition: li => {
                    const actor = game.actors.get(li.data("documentId"));
                    return actor.data.img !== CONST.DEFAULT_TOKEN;
                },
                callback: li => {
                    const actor = game.actors.get(li.data("documentId"));
                    new ImagePopout(actor.data.img, {
                        title: actor.name,
                        shareable: true,
                        uuid: actor.uuid
                    }).render(true);
                }
            },
            {
                name: "SIDEBAR.TokenArt",
                icon: '<i class="fas fa-image"></i>',
                condition: li => {
                    const actor = game.actors.get(li.data("documentId"));
                    if (actor.data.token.randomImg) return false;
                    return ![null, undefined, CONST.DEFAULT_TOKEN].includes(actor.data.token.img);
                },
                callback: li => {
                    const actor = game.actors.get(li.data("documentId"));
                    new ImagePopout(actor.data.token.img, {
                        title: actor.name,
                        shareable: true,
                        uuid: actor.uuid
                    }).render(true);
                }
            }
        ].concat(options);
    }
}