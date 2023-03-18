import * as debug from "../debug.js"
import * as utilitiesManager from "../utilities.js";
import * as effectManager from "../effect/effects.js";
import { ARS } from '../config.js';

/**
 * Token is a PlaceableObject and we need to manipulate certain views of things for it.
 */

export class ARSToken extends Token {

    get hasAura() {
        const auraEffects =
            this.document.actor.getActiveEffects().filter(effect => {
                return effect.changes.some(changes => {
                    return changes.key.toLowerCase() === 'aura';
                })
            });
        return auraEffects;
    }

    /** @override because we need to point to this.document.name not this.data.name for actor ID name views */
    _drawNameplate() {
        const style = this._getTextStyle();
        const name = new PreciseText(this.document.name, style);
        name.anchor.set(0.5, 0);
        name.position.set(this.w / 2, this.h + 2);
        return name;
    }

    // _onCreate(data, options, userId) {
    //     console.log("ARSToken _onCreate", { data, options, userId })
    //     super._onCreate(data, options, userId);
    // }

    _onUpdate(data, options, userId) {
        console.log("ARSToken TokenAura _onUpdate", { data, options, userId }, this)
        super._onUpdate(data, options, userId);

        this._updateAuras();
    }

    /**@override */
    async draw() {
        console.log("ARSToken TokenAura draw", { arguments }, this)
        const d = await super.draw(this, arguments);
        this.auraContainer = this.addChildAt(new PIXI.Container(), 0);
        this._updateAuras()
        return d;
    }

    _updateAuras() {
        // console.log("ARSToken TokenAura _updateAuras 1 ===>", this)
        //TODO: get actual aura settings from ActiveEffect
        if (this.document && this.document.flags
            && this.document.flags.osric && this.document.flags.osric.aura) {
            const auraConfig = this.document.flags.osric.aura;
            if (auraConfig) {
                // this._checkAuras();
                if (this.auraContainer.removeChildren) {
                    this.auraContainer.removeChildren().forEach(a => a.destroy());
                }
                if (auraConfig.isEnabled) {
                    let hasPermission = false;
                    if (!auraConfig.permission || auraConfig.permission === 'all' ||
                        (auraConfig.permission === 'gm' && game.user.isGM)) {
                        hasPermission = true;
                    } else {
                        hasPermission = !!this.document?.actor?.testUserPermission(game.user, auraConfig.permission.toUpperCase());
                    }

                    // console.log("ARSToken TokenAura _updateAuras 2 ===>", { auraConfig, hasPermission })
                    if (hasPermission) {
                        // const aura = new TokenAura(this, 10, "#5666e1");
                        const aura = new TokenAura(this, auraConfig.distance, auraConfig.color, auraConfig.isSquare, auraConfig.opacity);
                        this.auraContainer.addChild(aura);
                    }
                }
            } else {
                // console.log("ARSToken TokenAura _updateAuras NO AURACONFIG", this);
            }
        }
        this.updateActiveEffectAura();
    }

    updateActiveEffectAura() {
        // get all the aura effects that are active
        const auraEffects =
            this.document.actor.getActiveEffects().filter(effect => {
                return effect.changes.some(changes => {
                    return changes.key.toLowerCase() === 'aura';
                })
            });

        // console.log("token.js updateActiveEffectAura", { auraEffects });

        for (const effect of auraEffects) {
            // console.log("token.js updateActiveEffectAura", { effect })
            //only a single aura allowed per "effect"
            const change = effect.changes.find(c => c.key.toLowerCase() === 'aura');
            let [distance, color, faction, opacity, shape] = change.value.toLowerCase().trim().split(" ");
            distance = parseInt(distance);
            if (ARS.htmlBasicColors[color])
                color = ARS.htmlBasicColors[color];
            let isSquare = false;
            if (shape == 'square')
                isSquare = true;
            if (opacity)
                opacity = parseFloat(opacity);

            // game.osric.const.TOKEN_DISPOSITIONS.FRIENDLY:
            // game.osric.const.TOKEN_DISPOSITIONS.NEUTRAL:
            // game.osric.const.TOKEN_DISPOSITIONS.HOSTILE:
            let visibleAura = false;
            switch (faction) {
                case 'self':
                case 'ally':
                case 'friend':
                case 'friendly':
                case 'neutral':
                    if (this.document.disposition === game.osric.const.TOKEN_DISPOSITIONS.FRIENDLY ||
                        this.document.disposition === game.osric.const.TOKEN_DISPOSITIONS.NEUTRAL) {
                        visibleAura = true;
                    }
                    break;
                case 'foe':
                case 'enemy':
                    if (this.document.disposition === game.osric.const.TOKEN_DISPOSITIONS.HOSTILE) {
                        visibleAura = true;
                    }
                    break;

                default:
                    break
            }

            // console.log("token.js updateActiveEffectAura", { visibleAura, distance, color, faction, isSquare, opacity })
            if (visibleAura || game.user.isGM) {
                const aura = new TokenAura(this, distance, color, isSquare, opacity);
                this.auraContainer.addChild(aura);
            }
        }
    }
}// end Token

/**
 * Skeleton test for token auras
 */
class TokenAura extends PIXI.Graphics {
    constructor(token, distance, color, isSquare = false, opacity = 0.25) {
        super();

        // console.log("TokenAura constructor", { token, distance, color, isSquare, opacity }, this)

        const squareGrid = canvas.scene.grid.type === 1;
        const dim = canvas.dimensions;
        const unit = dim.size / dim.distance;
        const [cx, cy] = [token.w / 2, token.h / 2];
        const { width, height } = token.document;

        if (distance <= 0) distance = 10;

        // console.log("TokenAura constructor", { squareGrid, dim, unit, cx, cy, width, height })
        let w, h;
        if (isSquare) {
            w = distance * 2 + (width * dim.distance);
            h = distance * 2 + (height * dim.distance);
        } else {
            [w, h] = [distance, distance];

            if (squareGrid) {
                w += width * dim.distance / 2;
                h += height * dim.distance / 2;
            } else {
                w += (width - 1) * dim.distance / 2;
                h += (height - 1) * dim.distance / 2;
            }
        }
        // set w/h
        w *= unit;
        h *= unit;

        this.filters = [this.#createReverseMaskFilter()];

        this.distance = distance;
        this.color = Color.from(color);
        // this.color = color;
        this.isSquare = isSquare;
        // this.source = 'aura';

        this.lineStyle(3, Color.from(color));
        this.beginFill(Color.from(color), opacity);
        if (isSquare) {
            const [x, y] = [cx - w / 2, cy - h / 2];
            this.drawRect(x, y, w, h);
        } else {
            this.drawEllipse(cx, cy, w, h);
        }
        this.endFill();
    }

    // updatePosition(x, y) {
    //     console.log("TokenAura updatePosition", { x, y }, this)
    //     this.position.set(x, y);
    // }

    /**
    * Create the reverse mask filter.
    * @returns {ReverseMaskFilter}  The reference to the reverse mask.
     */
    #createReverseMaskFilter() {
        if (!this.reverseMaskfilter) {
            this.reverseMaskfilter = ReverseMaskFilter.create({
                uMaskSampler: canvas.primary.tokensRenderTexture,
                channel: "a"
            });
            this.reverseMaskfilter.blendMode = PIXI.BLEND_MODES.NORMAL;
        }
        return this.reverseMaskfilter;
    }
}

/**
 * 
 * Extending tokenDocument so that we can filter the TokenConfig
 * dropdown list and block recursion issues
 * 
 * and also override name to hide npc names everywhere
 * 
 */
export class ARSTokenDocument extends TokenDocument {
    get nameRaw() {
        return this.name;
    }

    /**
     * 
     * @returns name processed with some tests
     */
    getName() {
        // console.log("getName() ARSTokenDocument", this)
        if (['npc', 'lootable'].includes(this?.actor?.type)) {
            if (!game.user.isGM) {
                // actor already does all the revelvant checks/points to alias
                return this.actor.getName();
            }
        }
        return this.name;
    }

    prepareDerivedData() {
        //     // for v10 requirements
        //     // console.log("token.js prepareDerivedData", this)
        super.prepareDerivedData();
        this.name = this.getName();
    }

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

    /**
     * //BUG:
     * This doesn't work perfectly with tokens that are not scale/size 1:1. Anything above/below and it skews
     * some distances but I'm not sure why.
     * 
     * Get the distance to a token
     * 
     * @param {TokenDocument} tokenDocument 
     * @returns {Number} The distance between the tokens
     * 
     */
    getDistance(tokenDocument = undefined) {
        const sourceDocument = this;
        console.log("token.js getDistance", { sourceDocument, tokenDocument })
        if (!tokenDocument) {
            ui.notifications.error(`token.js getDistance() requires tokenDocument target [${tokenDocument}]`)
            return {}
        }

        const sourceToken = sourceDocument.object;
        const targetToken = tokenDocument.object;

        // gridsize (5/10/etc)
        const gridDistance = canvas.scene.grid.distance;
        // pixels per grid (50/100/200/etc)
        const gridSize = canvas.scene.grid.size;
        // types of grid unit, (ft/mile/yard/etc)
        const gridUnits = canvas.scene.grid.units;

        // // figure out the size of the tokens so we can account for it's space
        const sourceDisplacement = (Math.max(sourceDocument.height, sourceDocument.width) / 2);
        const targetDisplacement = (Math.max(tokenDocument.height, tokenDocument.width) / 2);

        const tokenDisplacement = sourceDisplacement + targetDisplacement;
        let tokenSpace = tokenDisplacement * gridSize;

        const ray = new Ray(sourceToken.center, targetToken.center);
        // const ray = new Ray(sourceCenter, targetCenter);

        let nx = Math.abs(ray.dx);
        let ny = Math.abs(ray.dy);

        // Determine the number of straight and diagonal moves
        let nd = Math.min(nx, ny);
        let ns = Math.abs(ny - nx);
        // let lineDistance = (nd + ns);
        let rayDistance = Math.abs(ray.dx);
        // let rayDistance = (nd + ns);
        let range = rayDistance > 0 ? rayDistance - tokenSpace : 0;
        let tokenReduction = tokenSpace;
        // angles are slightly different, so if nx is < than ny, we adjust
        if (nd < ny) {
            ns = Math.abs(ny - nd);
            tokenReduction = tokenSpace - nx;
            range = ns - tokenReduction;
        }

        // const rayDistance = Math.abs(ray.dx);
        const between = range > 0 ? Math.floor((range / gridSize) * gridDistance) : 0;
        console.log(`Distance between ${sourceToken.name} and ${targetToken.name} is ${between} ${gridUnits}`);
        return between;
    }

}// end TokenDocument

export class ARSTokenLayer extends TokenLayer {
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
        const td = await actor.getTokenDocument({ x: data.x, y: data.y, hidden: event.altKey });

        // Bypass snapping
        if (event.shiftKey) td.updateSource({
            x: td.x - (td.width * canvas.grid.w / 2),
            y: td.y - (td.height * canvas.grid.h / 2)
        });

        // Otherwise, snap to the nearest vertex, adjusting for large tokens
        else {
            const hw = canvas.grid.w / 2;
            const hh = canvas.grid.h / 2;
            td.updateSource(canvas.grid.getSnappedPosition(td.x - (td.width * hw), td.y - (td.height * hh)));
        }
        // Validate the final position
        if (!canvas.dimensions.rect.contains(td.x, td.y)) return false;

        // Submit the Token creation request and activate the Tokens layer (if not already active)
        this.activate();
        // const cls = getDocumentClass("Token");
        // return cls.create(td, { parent: canvas.scene });
        return td.constructor.create(td, { parent: canvas.scene });
    }
}

