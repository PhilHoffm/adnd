import { OSRICActor } from "./actor/actor.js";
import { OSRICActiveEffectConfig } from "./effect/active-effect-config.js";
import * as debug from "./debug.js"
import * as utilitiesManager from "./utilities.js";
/**
 * 
 * Various overrides
 * 
 */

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
    // constructor(...args) {
    //     super(...args);
    //     // for use later 
    //     sheetClasses = {
    //         base: OSRICActiveEffectConfig,
    //     }
    // }
    get originItem() {
        if (!this.parent instanceof OSRICActor) {
            return null;
        }
        if (this?.origin) {
            const itemId = this.origin.match(/Item\.([a-zA-Z0-9]+$)/i)?.[1];
            if (itemId) {
                const item = this.parent.items?.get(itemId) || null;
                return item;
            }
        }

        return null;
    }
    /**
     * getter override to determine if the item is equipped/identified, if not, supress.
     */
    get isSuppressed() {
        const originItem = this.originItem;
        const parent = this.parent;
        // check to see if parent npc and if so we dont suppress for un-identified items
        // console.log("overrides.js OSRICActiveEffect isSuppressed", { parent }, parent.type)
        if (parent && ['npc'].includes(parent?.type)) {
            return super.isSuppressed;
            // if the effect comes from a item then we check item identification and supress if not id'd
        } else if (originItem) {
            // these types of items dont need to be equipped to work
            if (['ability', 'background', 'class', 'race', 'proficiency', 'skill'].includes(originItem.type)) {
                return super.isSuppressed;
            } else {
                const activeEffect = this.originItem.isEquipped && this.originItem.isIdentifiedRaw;
                return !activeEffect;
            }
        }
        return super.isSuppressed;
    }

    /** should effect be visible in UI */
    get isVisible() {
        if (game.user.isGM) return true;
        return !this.isSuppressed;
    }

    // _applyUpgrade(actor, change) {
    //     // console.log("osric.js _applyUpgrade", { actor, change });
    //     let { key, value, mode } = change;
    //     // console.log("osric.js _applyUpgrade key, value, mode", { key, value, mode });
    //     const current = foundry.utils.getProperty(actor, key);
    //     // console.log("osric.js _applyUpgrade current", { current });
    //     // if ((typeof (current) !== "number") || !Number.isNumeric(value)) return null;
    //     if (current && (typeof (current) !== "number")) return null;
    //     if (!Number.isNumeric(value)) return null;
    //     value = Number(value);
    //     // console.log("osric.js _applyUpgrade value 1", { value });
    //     if (current && (mode === CONST.ACTIVE_EFFECT_MODES.UPGRADE) && (current >= value)) return null;
    //     if (current && (mode === CONST.ACTIVE_EFFECT_MODES.DOWNGRADE) && (current <= value)) return null;
    //     foundry.utils.setProperty(actor, key, value);
    //     // console.log("osric.js _applyUpgrade value 2", { value });
    //     return value;
    // }
    // /**
    //  * 
    //  * Overriding this until patched (current 0.9). 
    //  * 
    //  * Still not working in 9.245
    //  * 
    //  * If "current" is null it will set the update to String even if the value is number.
    //  * This fixed it:
    //  * 
    //  * update = Number.isNumeric(value) ? Number(value) : value;
    //  * 
    //  */
    // _applyAdd(actor, change) {
    //     const { key, value } = change;
    //     const current = foundry.utils.getProperty(actor, key) ?? null;
    //     const ct = foundry.utils.getType(current);
    //     let update = null;

    //     // Handle different types of the current data
    //     switch (ct) {
    //         case "null":
    //             update = Number.isNumeric(value) ? Number(value) : value;
    //             break;
    //         case "string":
    //             update = current + String(value);
    //             break;
    //         case "number":
    //             if (Number.isNumeric(value)) update = current + Number(value);
    //             break;
    //         case "Array":
    //             const at = foundry.utils.getType(current[0]);
    //             if (!current.length || (foundry.utils.getType(value) === at)) update = current.concat([value]);
    //     }
    //     if (update !== null) foundry.utils.setProperty(actor, key, update);
    //     return update;
    // }
}


/**
 * 
 * We override this so that the permissions are set recursively.
 * 
 * this will check for children in folder and if exist also set permissions in those
 * 
 */
export class OSRICPermissionControl extends DocumentOwnershipConfig {
    async _updateObject(event, formData) {
        // console.log("overrides.js OSRICPermissionControl _updateObject", { event, formData });
        // console.log("overrides.js OSRICPermissionControl _updateObject this.document", this.document);
        event.preventDefault();
        if (!game.user.isGM) throw new Error("You do not have the ability to configure permissions.");
        // Collect user permissions
        const metaLevels = CONST.DOCUMENT_META_OWNERSHIP_LEVELS;
        const isFolder = this.document instanceof Folder;
        const omit = isFolder ? metaLevels.NOCHANGE : metaLevels.DEFAULT;

        const ownershipLevels = {};
        for (let [user, level] of Object.entries(formData)) {
            if (level === omit) {
                delete ownershipLevels[user];
                continue;
            }
            ownershipLevels[user] = level;
        }

        const allFolders = (folderDoc) => {
            console.log("overrides.js OSRICPermissionControl", folderDoc.name, { folderDoc });
            const updates = folderDoc.contents.map(e => {
                const ownership = foundry.utils.deepClone(e.ownership);
                for (let [k, v] of Object.entries(ownershipLevels)) {
                    if (v === metaLevels.DEFAULT) delete ownership[k];
                    else ownership[k] = v;
                    // if (v === -2) delete p[k];
                    // else p[k] = v;
                }
                // return { _id: e.id, permission: p }
                return { _id: e.id, ownership };
            });
            const cls = getDocumentClass(folderDoc.type);
            cls.updateDocuments(updates, { diff: false, recursive: false, noHook: true });
            const children = folderDoc?.children;
            if (children) children.forEach(e => {
                if (e?.folder instanceof Folder)
                    allFolders(e.folder);
            });
        };


        // Update all documents in a Folder
        if (this.document instanceof Folder) {
            return allFolders(this.document);
        }

        // Update a single Document
        // return this.document.update({ permission: perms }, { diff: false, recursive: false, noHook: true });
        return this.document.update({ ownership: ownershipLevels }, { diff: false, recursive: false, noHook: true });
    }
}

export class OSRICJournalDirectory extends JournalDirectory {
    // /** @inheritdoc */
    // static get defaultOptions() {
    //     const opts = super.defaultOptions;
    //     opts.resizable = true;
    //     return opts;
    // }

    /** @override */
    createPopout() {
        const pop = super.createPopout();
        pop.options.resizable = true;
        return pop;
    }
}

export class OSRICRollTableDirectory extends RollTableDirectory {
    // /** @inheritdoc */
    // static get defaultOptions() {
    //     const opts = super.defaultOptions;
    //     opts.resizable = true;
    //     return opts;
    // }
    /** @override */
    createPopout() {
        const pop = super.createPopout();
        pop.options.resizable = true;
        return pop;
    }

}

export class OSRICItemDirectory extends ItemDirectory {
    // /** @inheritdoc */
    // static get defaultOptions() {
    //     const opts = super.defaultOptions;
    //     opts.resizable = true;
    //     return opts;
    // }
    /** @override */
    createPopout() {
        const pop = super.createPopout();
        pop.options.resizable = true;
        return pop;
    }
}

export class OSRICPlaylistDirectory extends PlaylistDirectory {
    // /** @inheritdoc */
    // static get defaultOptions() {
    //     const opts = super.defaultOptions;
    //     opts.resizable = true;
    //     return opts;
    // }
    /** @override */
    createPopout() {
        const pop = super.createPopout();
        pop.options.resizable = true;
        return pop;
    }

}
//BUG: this doesn't actually let us resize the compendium popout for some reason
export class OSRICCompendiumDirectory extends CompendiumDirectory {
    // /** @inheritdoc */
    // static get defaultOptions() {
    //     const opts = super.defaultOptions;
    //     opts.resizable = true;
    //     return opts;
    // }
    /** @override */
    createPopout() {
        const pop = super.createPopout();
        pop.options.resizable = true;
        return pop;
    }

}


