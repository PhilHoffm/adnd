import * as utilitiesManager from "./utilities.js";
/**
 * 
 * Various overrides
 * 
 */

export class OSRICTokenDocument extends TokenDocument {
    /**@override */
    static getTrackedAttributes(data, _path = []) {
        // these are used to manage containers easily
        // so we skip scanning these as it would cause recursive stack error
        const skipThese = ['containedIn', 'contains'];
        //

        if (!data) {
            data = {};
            for (let model of Object.values(game.system.model.Actor)) {
                foundry.utils.mergeObject(data, model);
            }
        }

        // Track the path and record found attributes
        const attributes = {
            "bar": [],
            "value": []
        };

        // Recursively explore the object
        for (let [k, v] of Object.entries(data)) {
            // and here we check the list of things to ignore
            if (!skipThese.includes(k)) {

                let p = _path.concat([k]);

                // Check objects for both a "value" and a "max"
                if (v instanceof Object) {
                    const isBar = ("value" in v) && ("max" in v);
                    if (isBar) attributes.bar.push(p);
                    else {
                        const inner = this.getTrackedAttributes(data[k], p);
                        attributes.bar.push(...inner.bar);
                        attributes.value.push(...inner.value);
                    }
                }

                // Otherwise identify values which are numeric or null
                else if (Number.isNumeric(v) || (v === null)) {
                    attributes.value.push(p);
                }
            }
        }
        return attributes;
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

