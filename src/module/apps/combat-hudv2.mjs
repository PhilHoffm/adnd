import * as debug from '../debug.js';
import { prepareActiveEffectCategories } from '../effect/effects.js';
import { ViewState } from '../viewstate.js';
import * as utilitiesManager from '../utilities.js';
import { isControlActive, isAltActive, isShiftActive } from '../utilities.js';

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/**
 * ARSCombatHUD provides a floating combat HUD for tokens in the Advanced Roleplay System.
 * It displays combat-relevant information and controls for the associated actor.
 * Extends Foundry's ApplicationV2 with Handlebars templating.
 */
export class ARSCombatHUD extends HandlebarsApplicationMixin(ApplicationV2) {
    /**
     * Create a new ARSCombatHUD for a given token.
     * @param {Token} token - The token to attach the HUD to.
     * @param {object} [options={}] - Application options.
     */
    constructor(token, options = {}) {
        super(options);
        this.token = token;
        this.actor = token.actor;
        this.combatant = this.actor?.combatant;
        this.combat = this.actor?.combat;
        if (token.combatHud) this.closepopoutCards();
        token.combatHud = this;
        token.popoutCards = [];
        this.autoClose = game.settings.get('ars', 'floatingHudAutoClose');
        if (!game.user.combatHuds) game.user.combatHuds = [];
        game.user.combatHuds.push(this);
    }

    /**
     * Default options for the ARSCombatHUD application.
     * @type {object}
     */
    static DEFAULT_OPTIONS = {
        id: 'ars-combat-hud-v2',
        classes: ['ars', 'ars-combat-hud'],
        window: {
            icon: 'fa-solid fa-swords',
            contentClasses: ['ars-combat-hud-body'],
            title: 'ARS.combatHud.title',
            resizable: true,
            left: 100,
            top: 100,
        },
        positition: {
            width: 450,
            height: 300,
        },
        actions: {},
    };

    /**
     * Template parts for the HUD.
     * @type {object}
     */
    static PARTS = {
        body: { template: 'systems/ars/templates/apps/combat-hud-miniV2.hbs' },
        footer: { template: 'templates/generic/form-footer.hbs' },
    };

    /**
     * Get the unique ID for this HUD instance.
     * @returns {string}
     */
    get id() {
        return `ars-combat-hud-${this.token.id}`;
    }

    /**
     * Get the display title for the HUD window.
     * @returns {string}
     */
    get title() {
        const move = this.actor.type === 'npc' ? this.actor.system.movement : `${this.actor.system.attributes.movement?.value}`;
        return `${this.actor.name}, AC:${this.actor.system.armorClass?.normal || 10} / HP:${
            this.actor.system.attributes?.hp?.value
        } / MV:${this.actor.movement} (${move})`;
    }

    /**
     * Updates the application window's title in the DOM to match the current title property.
     *
     * This method accesses the window header element and updates its title text content
     * without requiring a full re-render of the application. It's designed to be called
     * whenever data that affects the title (like character name, HP, etc.) changes.
     *
     * Usage:
     *   - Call directly when specific tracked values change
     *   - Set up as a callback for reactive data tracking
     *   - Add to event listeners for document updates
     *
     * @returns {void} No return value
     * @example
     * // Call whenever character name or HP changes
     * this.updateHeaderTitle();
     *
     * // With reactive data tracking
     * this.reactive.track("document.name", () => this.updateHeaderTitle());
     */
    updateHeaderTitle() {
        // Early return if the application doesn't have a rendered DOM element yet
        // This prevents errors when trying to update an unrendered application
        if (!this.element) return;

        // Find the window title element within the application's DOM structure
        const headerTitle = this.element.querySelector('.window-title');

        if (headerTitle) {
            // This pulls the latest data without needing to pass any parameters
            headerTitle.textContent = this.title;
        }
    }
    /**
     * Prepare the context object for rendering the HUD template.
     * @param {object} options
     * @returns {object}
     */
    _prepareContext(options) {
        const effects = this.actor.getActiveEffects().filter((eff) => eff.isTemporary && eff.canSee);
        return {
            isGM: game.user.isGM,
            isDM: game.user.isDM,
            token: this.token,
            actor: this.actor,
            system: this.actor.system,
            actions: this.actor.system.actions,
            actionList: this.actor.system.actionList,
            actionCount: !foundry.utils.isEmpty(this.actor.system.actionList)
                ? Object.keys(this.actor.system?.actionList).length
                : 0,
            effects: effects,
            hasTempEffects: effects.length,
        };
    }

    /**
     * Set the HUD's pending position if specified.
     * @private
     */
    setPendingPosition() {
        // Apply pending position if set
        if (this._pendingPosition && this.element) {
            $(this.element).css({
                left: this._pendingPosition.left,
                top: this._pendingPosition.top,
                width: this._pendingPosition.width,
            });
            this.position.left = this._pendingPosition.left ?? 1;
            this.position.top = this._pendingPosition.top ?? 1;
            this.position.width = this._pendingPosition.width ?? 450;
            this.position.height = this._pendingPosition.height ?? 300;

            this.setPosition({
                left: this._pendingPosition?.left ?? 1,
                top: this._pendingPosition?.top ?? 1,
                width: this._pendingPosition?.width,
                height: this._pendingPosition?.height ?? 300,
            });
            // delete this._pendingPosition;
        }
    }

    // this.token?.actor?.apps
    async _onFirstRender(context, options) {
        await super._onFirstRender(context, options);
        // Safely assign this instance to the actor's apps collection
        if (this.token?.actor) {
            if (!this.token.actor.apps) {
                this.token.actor.apps = {};
            }
            this.token.actor.apps[this.id] = this;
        }
    }

    /**
     * Handle rendering logic after the HUD is rendered.
     * @param {object} context
     * @param {object} options
     * @returns {Promise<void>}
     */
    async _onRender(context, options) {
        await super._onRender(context, options);
        options.position = this._pendingPosition;
        // console.log('ARSCombatHUD _onRender', { context, options }, this.element);

        const html = $(this.element);
        const actor = this.actor;
        const arsHUDContainer = html.closest('.ars-combat-hud');

        const rootElement = this.element;

        rootElement.querySelectorAll('.chatCard-roll, .spellCard-roll').forEach((button) => {
            button.addEventListener('click', (e) => {
                this.actor.sheet._itemChatRoll.bind(this.actor.sheet)(e);
            });
        });

        rootElement.querySelectorAll('.actionCard-rollV2').forEach((button) => {
            button.addEventListener('click', (e) => {
                this.actor.sheet._actionChatRoll.bind(this.actor.sheet)(e);
            });
        });

        const initiativeControl = rootElement.querySelector('.initiative-control');
        initiativeControl?.click(async (event) => {
            const control = event.currentTarget;
            const type = control.getAttribute('data-control');
            const c = this.actor?.combatant;
            const combat = this.actor?.combat;
            switch (type) {
                case 'nextTurn':
                    return await combat.nextTurn(c);
                case 'rollInitiative':
                    await utilitiesManager.rollCombatantInitiative(c, combat, isControlActive());
                    this.render();
                    break;
                case 'delayTurn':
                    const lastInit = combat._getLastInInitiative();
                    if (c.id == combat.combatant.id) {
                        await combat.nextTurn(c);
                        return c.update({ initiative: lastInit + 1 });
                    }
                    break;
            }
        });

        const bars = $('.vertical-bar');
        bars.click(function (e) {
            const bar = $(this).toggleClass('collapsed');
            const hudName = bar.attr('data-type');
            const buttons = bar.nextUntil('.vertical-bar');
            const collapsed = bar.hasClass('collapsed');
            buttons.toggleClass('collapsed');
            ViewState.updateViewState(actor, 'collapsed', hudName, collapsed);
            arsHUDContainer.css('height', '');
        });
        this.setPendingPosition();
        this.updateHeaderTitle();
    }

    /**
     * Toggle the auto-close setting for this HUD.
     * @private
     */
    toggleAutoClose() {
        this.autoClose = !this.autoClose;
        this.render();
    }

    /**
     * Toggle the collapsed state of the HUD.
     * @private
     */
    toggleHud() {
        const actor = this.actor;
        const toggleOn = !$('.vertical-bar, .mini-action').eq(0).hasClass('collapsed');
        const btnsHud = $('.vertical-bar, .mini-action');
        if (toggleOn) btnsHud.addClass('collapsed');
        else btnsHud.removeClass('collapsed');
        const arsHUDContainer = btnsHud.closest('.ars-combat-hud');
        const collapsed = btnsHud.hasClass('collapsed');
        btnsHud.each(function () {
            const btn = $(this);
            if (btn.hasClass('vertical-bar')) {
                const hudName = btn.attr('data-type');
                ViewState.updateViewState(actor, 'collapsed', hudName, collapsed);
            }
        });
        arsHUDContainer.css('height', '');
    }

    /**
     * Handle drag start for items in the HUD.
     * @param {DragEvent} event
     */
    // _onDragStart(event) {
    //     const itemId = event.target.getAttribute('data-id');
    //     const item = this.actor.getEmbeddedDocument('Item', itemId);
    //     if (item) {
    //         event.dataTransfer.setData(
    //             'text/plain',
    //             JSON.stringify({
    //                 type: 'Item',
    //                 actorId: this.actor.id,
    //                 actorUuid: this.actor.uuid,
    //                 id: item.id,
    //                 uuid: item.uuid,
    //                 macroData: {
    //                     type: item.type,
    //                     img: item.img,
    //                     name: item.name,
    //                 },
    //             })
    //         );
    //     }
    // }

    // /**
    //  * Handle drag drop event (not implemented).
    //  * @param {DragEvent} event
    //  */
    // _onDragDrop(event) {}
    // /**
    //  * Determine if drag start is allowed (always false).
    //  * @param {Event} event
    //  * @returns {boolean}
    //  */
    // _canDragStart(event) {
    //     return false;
    // }
    // /**
    //  * Determine if drag drop is allowed (always false).
    //  * @param {Event} event
    //  * @returns {boolean}
    //  */
    // _canDragDrop(event) {
    //     return false;
    // }

    /**
     * Create and render the HUD at the appropriate position for the token.
     * @returns {Promise<ARSCombatHUD|undefined>}
     */
    async createHud() {
        const token = this.token;
        const actor = this.actor;
        if (!actor || (!actor.isOwner && !game.user.isGM)) return;

        const viewportWidth = document.documentElement.clientWidth;
        const viewportHeight = document.documentElement.clientHeight;
        let hudTopPosition,
            hudLeftPostion,
            hudWidth = this.position?.width || 450;
        let hudHeight = this.position?.height || 300;
        if (game.settings.get('ars', 'floatingHudStaticPosition')) {
            const hudBottomOffset = 100;
            const element = document.getElementById('ui-bottom');
            const position = element.getBoundingClientRect();
            hudTopPosition = position.top - hudBottomOffset;
            hudLeftPostion = position.left;
            let hudTop = undefined,
                hudLeft = undefined;
            const saveKey = `${game.user.id}-combat-hud-location`;
            try {
                [hudTop, hudLeft, hudWidth, hudHeight] = JSON.parse(localStorage.getItem(saveKey));
            } catch (err) {}
            if (!hudWidth) hudWidth = this.position?.width || 600;
            if (hudTop || hudLeft) {
                if (hudLeft > 0 && hudLeft < viewportWidth && hudTop < viewportHeight) {
                    hudTopPosition = hudTop;
                    hudLeftPostion = hudLeft;
                }
            }
        } else {
            const tokenWidth = Math.round(token.w * canvas.stage.scale.x),
                tokenHeight = Math.round(token.h * canvas.stage.scale.y),
                left = Math.round(token.worldTransform.tx),
                top = Math.round(token.worldTransform.ty),
                right = left + tokenWidth,
                bottom = top + tokenHeight;
            const tokenHudOffset = 35;
            hudTopPosition = bottom + tokenHudOffset;
            hudLeftPostion = left;
            if (bottom + tokenHudOffset > viewportHeight) {
                hudTopPosition = top + tokenHudOffset;
            }
            if (left < 0) {
                hudLeftPostion = right;
            }
            if (left + 100 > viewportWidth) {
                hudLeftPostion = Math.round(viewportWidth / 2);
            }
        }
        this._pendingPosition = {
            left: hudLeftPostion,
            top: hudTopPosition,
            width: typeof hudWidth === 'number' && !isNaN(hudWidth) ? hudWidth : 450,
            height: 'auto',
            // typeof hudHeight === 'number' && !isNaN(hudHeight) ? hudHeight : 600,
        };
        await this.render(true);
        return this;
    }

    /**
     * Save the current window position to localStorage.
     * @private
     */
    saveWindowPosition() {
        if (this.rendered) {
            const windowX = this.position.left;
            const windowY = this.position.top;
            const windowW = typeof this.position.width === 'number' && !isNaN(this.position.width) ? this.position.width : 600;
            const saveKey = `${game.user.id}-combat-hud-location`;
            localStorage.setItem(saveKey, JSON.stringify([windowY, windowX, windowW]));
        }
    }

    /**
     * Close any popout cards associated with this HUD.
     * @private
     */
    closepopoutCards() {
        if (this.token?.popoutCards?.length) {
            const removePopouts = foundry.utils.deepClone(this.token.popoutCards);
            for (let i = 0; i < removePopouts.length; i++) {
                const popout = removePopouts[i];
                popout.close();
            }
        }
    }

    /**
     * Close the HUD and perform cleanup.
     * @param {object} options
     * @returns {Promise<void>}
     */
    async close(options) {
        const index = game.user.combatHuds.indexOf(this);
        if (index !== -1) {
            game.user.combatHuds.splice(index, 1);
        }
        this.saveWindowPosition();
        if (!window.preventCardClose) this.closepopoutCards();
        delete window.preventCardClose;
        const apps = this.token?.actor?.apps;
        if (apps) {
            for (const [id, app] of Object.entries(apps)) {
                if (app === this) {
                    delete apps[id];
                }
            }
        }
        delete this.token?.combatHud;
        delete this.token?.popoutCards;
        return super.close(options);
    }

    /**
     * Activate the combat HUD for a token if allowed by settings.
     * @param {Token} token
     * @param {boolean} selected
     * @returns {Promise<void>}
     */
    static async activateCombatHud(token, selected) {
        if (game.settings.get('ars', 'floatingHudAllowPlayer')) {
            if (!['lootable', 'merchant'].includes(token?.actor?.type)) {
                const floatingHudAutoClose = game.settings.get('ars', 'floatingHudAutoClose');
                const controlled = canvas.tokens.controlled;
                if (game.user.combatHuds?.length) {
                    for (const hud of game.user.combatHuds) {
                        if (!controlled.includes(token))
                            if (hud.autoClose && floatingHudAutoClose) {
                                await hud.close();
                            }
                    }
                }
                if (selected) {
                    const useHudToggleKey = game.settings.get('ars', 'useHudToggleKey');
                    const augmentedHUDLaunch = useHudToggleKey && isShiftActive();
                    const defaultBehavior = !useHudToggleKey;
                    if (!token.combatHud) {
                        const cHud = new ARSCombatHUD(token);
                        if (defaultBehavior) cHud.createHud();
                        else if (augmentedHUDLaunch) cHud.createHud();
                    } else {
                        if (defaultBehavior) token.combatHud.render();
                        else if (augmentedHUDLaunch) token.combatHud.render();
                    }
                }
            }
        }
    }
}
