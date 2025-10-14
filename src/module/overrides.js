import { ARSActor } from './actor/actor.js';
import { ARSItem } from './item/item.js';
import { ARS } from './config.js';
import * as debug from './debug.js';
import * as chatManager from './chat.js';
import * as utilitiesManager from './utilities.js';
import * as dialogManager from './dialog.js';
import { ARSDamage } from './dice/damage.js';
import { ARSRollDamage } from './dice/rolls.js';
// import { ARSRollAttack, ARSRollDamage } from './dice/rolls.js';
import { isControlActive, isAltActive, isShiftActive } from './utilities.js';
import * as canvasUtilities from './utilities/canvas.mjs';

/**
 *
 * Various overrides
 *
 */

/**
 * Combatant extend to override isNPC to work
 * more how we expect it
 */
export class ARSCombatant extends Combatant {
    /**@override */
    _onCreate(data, options, userId) {
        // console.log('ARSCombatant _onCreate', { data, options, userId });
        super._onCreate(data, options, userId);

        /**
         * here we set the "startTime" on any temporary effects for
         * npcs that get added to the combat tracker.
         *
         * Do this so that effects on a npc timer starts at a more
         * intellingent place because they sit around on the map
         * indefinitely.
         */
        const token = canvasUtilities.getTokenById(data.tokenId, data.sceneId);
        if (game.user.isDM && token?.actor && token.actor.type !== 'character') {
            // console.log('ARSCombatant _onCreate', { token });
            const worldTime = game.time.worldTime;

            // Define an async function and immediately invoke it
            (async () => {
                for (const effect of token.actor.temporaryEffects) {
                    console.log(`Setting new start time for token ${token.name} for effect ${effect.name}.`, {
                        token,
                        effect,
                        worldTime,
                    });
                    await effect.update({
                        'duration.startTime': worldTime,
                    });
                }
            })();
        }
    }

    /**@override */
    get isNPC() {
        // return !this.actor || !this.players.length;
        return !this.actor || this.actor.type === 'npc';
    }

    getInitiativeRoll(formula, rollData = undefined) {
        console.log('overrides.js getInitiativeRoll()', { formula, rollData }, this);
        formula = formula || this._getInitiativeFormula();
        const rollContext = rollData ? rollData : this.actor?.getRollData() || {};
        return Roll.create(formula, rollContext);
    }
}

/**
 * Override ChatMessage so we can insert token object
 * to use in chat message view (see it's img)
 */
export class ARSChatMessage extends ChatMessage {
    /**
     * @override includes token in html for reference/display
     * @param {*} options
     * @returns
     */
    async renderHTML(options) {
        // Custom context enrichment
        let context = {};
        const scene = this.speaker?.scene ? game.scenes.get(this.speaker.scene) : null;
        const token = scene ? scene?.tokens?.get(this.speaker?.token) ?? undefined : undefined;
        if (token) context = { token };

        // Call base rendering method and include context
        const html = await super.renderHTML(context, options);
        // Add event listeners here
        html.querySelectorAll('.chatCard-expand-view').forEach((btn) => {
            btn.addEventListener('click', chatManager._onToggleCardDescription);
        });

        html.querySelectorAll('.card-buttons button').forEach((btn) => {
            btn.addEventListener('click', chatManager.chatAction);
        });

        return html;
    }
}

export class ARSUser extends User {
    /**
     * isDM returns true if the 'isGM' is the primary activeGM
     * There is only 1 activeGM and any others are just GMs.
     *
     * Used for things that should only run once by GM (lighting/vision updates/etc)
     */
    get isDM() {
        return this.isGMPrimary;
    }
    get isGMPrimary() {
        // return this.hasRole(CONST.USER_ROLES.GAMEMASTER);
        return game.users?.activeGM?.id === game.user.id;
    }
} // end ARSUser

/**
 * Tile @override
 *
 * Used to adjust isVisible getter to include checks for Tiles hidden from GM view
 *
 */
export class ARSTile extends foundry.canvas.placeables.Tile {
    /**
     * Is this Tile currently visible on the Canvas?
     * @type {boolean}
     */
    get isVisible() {
        const isTileControlsActive = canvas.activeLayer instanceof foundry.canvas.layers.TilesLayer;
        let canSee = true;
        if (this.document?.isGMHidden && game.user.isGM && !isTileControlsActive) {
            canSee = false;
        } else if (this.document.hidden && !game.user.isGM) {
            canSee = false;
        }
        return canSee;
        // return !this.document.hidden || game.user.isGM;
    }
}

/**
 * Custom Tile HUD override for the Advanced Roleplay System.
 * Extends the Foundry VTT TileHUD to add functionality for hiding tiles from GM view to facilitate
 * theater of the mind play.
 * Uses Application V2 architecture.
 *
 * @extends {foundry.applications.hud.TileHUD}
 */
export class ARSTileHUD extends foundry.applications.hud.TileHUD {
    /**
     * Default application options.
     * @type {object}
     * @property {object} window - Window configuration options inherited from parent
     */
    static DEFAULT_OPTIONS = {
        window: {
            ...super.DEFAULT_OPTIONS.window,
        },
    };

    /**
     * Application template parts configuration.
     * Overrides the controls template to use a custom HUD template.
     * @type {object}
     * @property {object} controls - Control template configuration
     * @property {string} controls.template - Path to the custom tile HUD template
     */
    static PARTS = {
        ...super.PARTS,
        controls: {
            template: 'systems/ars/templates/hud/tile-hud.hbs',
        },
    };

    /**
     * Prepare rendering context data for the HUD.
     * Extends the parent context with GM hidden state information.
     *
     * @param {object} options - Rendering options
     * @returns {Promise<object>} The prepared context object with gmHiddenClass property
     * @override
     */
    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        const tile = this.document;

        // Add gmHiddenClass to context
        context.gmHiddenClass = tile.isGMHidden ? 'HiddenFromGM' : 'VisibleToGM';

        return context;
    }

    /**
     * Actions to perform after the HUD has been rendered.
     * Sets up event listener for the GM hidden toggle button.
     *
     * @param {object} context - The rendering context
     * @param {object} options - Rendering options
     * @override
     */
    _onRender(context, options) {
        super._onRender(context, options);

        // Handle GM Hidden Toggle
        const gmHiddenButton = this.element.querySelector('[data-action="gm-hidden"]');
        if (gmHiddenButton) {
            gmHiddenButton.addEventListener('click', async (event) => {
                event.preventDefault();
                const tile = this.document;

                // Toggle the flag
                await tile.setGmHidden(!tile.isGMHidden);

                // Refresh the HUD to reflect changes
                this.render();
            });
        }
    }
}

/**
 * TileDocument @override
 *
 * Functionality to handle hiding tile items from GM view
 *
 */
export class ARSTileDocument extends TileDocument {
    /**
     * Retrieves the "Hide from GM" flag.
     * @returns {boolean} Whether the tile is hidden from the GM.
     */
    get isGMHidden() {
        return this.getFlag('ars', 'gmHidden') ?? false;
    }

    /**
     * Sets the "Hide from GM" flag.
     * @param {boolean} value Whether the tile should be hidden from the GM.
     */
    async setGmHidden(value) {
        return this.setFlag('ars', 'gmHidden', value);
    }
}
