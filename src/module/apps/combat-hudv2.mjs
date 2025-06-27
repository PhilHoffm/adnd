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
        options = foundry.utils.mergeObject(
            {
                id: `ars-combat-hud-v2-${token.id}`,
            },
            options
        );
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
        position: {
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
        body: { template: 'systems/ars/templates/apps/combat-hud-miniv2.hbs' },
        footer: { template: 'templates/generic/form-footer.hbs' },
    };

    /**
     * Get the unique ID for this HUD instance.
     * @returns {string}
     */
    // get id() {
    //     return `ars-combat-hud-v2-${this.token.id}`;
    // }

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
        // Only apply saved position if not already rendered
        if (!this._positionRestored) {
            const applyPosition = () => {
                if (!this.element || !this.element.parentElement || this.element.offsetParent === null) return;
                const savedPos = this.getSavedWindowPosition();
                if (savedPos) {
                    this.setPosition(savedPos);
                } else {
                    const viewportWidth = document.documentElement.clientWidth;
                    const viewportHeight = document.documentElement.clientHeight;
                    let hudTopPosition, hudLeftPostion;
                    let hudWidth = this.options.position?.width || 450;
                    let hudHeight = this.options.position?.height || 300;
                    if (game.settings.get('ars', 'floatingHudStaticPosition')) {
                        const hudBottomOffset = 100;
                        const element = document.getElementById('ui-bottom');
                        if (!element) return;
                        const position = element.getBoundingClientRect();
                        hudTopPosition = position.top - hudHeight - hudBottomOffset;
                        hudLeftPostion = position.left;
                    } else {
                        const token = this.token;
                        if (!token) return;
                        const tokenWidth = Math.round(token.w * canvas.stage.scale.x),
                            tokenHeight = Math.round(token.h * canvas.stage.scale.y),
                            left = Math.round(token.worldTransform.tx),
                            top = Math.round(token.worldTransform.ty),
                            right = left + tokenWidth,
                            bottom = top + tokenHeight;
                        const tokenHudOffset = 35;
                        hudTopPosition = bottom + tokenHudOffset;
                        hudLeftPostion = left;
                        if (bottom + tokenHudOffset + hudHeight > viewportHeight) {
                            hudTopPosition = top - hudHeight - tokenHudOffset;
                        }
                        if (hudTopPosition < 0) {
                            hudTopPosition = top + tokenHudOffset;
                        }
                        if (left < 0) {
                            hudLeftPostion = right;
                        }
                        if (left + hudWidth > viewportWidth) {
                            hudLeftPostion = right - hudWidth;
                        }
                        if (hudLeftPostion < 0) {
                            hudLeftPostion = Math.round(viewportWidth / 2 - hudWidth / 2);
                        }
                    }
                    this.setPosition({
                        left: hudLeftPostion,
                        top: hudTopPosition,
                        width: hudWidth,
                        height: hudHeight,
                    });
                }
                this._positionRestored = true;
            };
            if (!this.element || !this.element.parentElement || this.element.offsetParent === null) {
                requestAnimationFrame(applyPosition);
            } else {
                applyPosition();
            }
        }
        // Save position if manually moved (dragged)
        if (this.element) {
            const dragHandler = () => {
                this.saveWindowPosition();
            };
            // Remove previous listener to avoid duplicates
            this.element.removeEventListener('mouseup', this._hudDragHandler);
            this._hudDragHandler = dragHandler;
            this.element.addEventListener('mouseup', this._hudDragHandler);
        }

        const actor = this.actor;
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
        initiativeControl?.addEventListener('click', async (event) => {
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

        const bars = rootElement.querySelectorAll('.vertical-bar');
        bars.forEach((bar) => {
            bar.addEventListener('click', (e) => {
                bar.classList.toggle('collapsed');
                const hudName = bar.dataset.type;

                const buttons = [];
                let nextSibling = bar.nextElementSibling;
                while (nextSibling && !nextSibling.matches('.vertical-bar')) {
                    buttons.push(nextSibling);
                    nextSibling = nextSibling.nextElementSibling;
                }

                const collapsed = bar.classList.contains('collapsed');
                buttons.forEach((button) => button.classList.toggle('collapsed'));
                ViewState.updateViewState(actor, 'collapsed', hudName, collapsed);
                this.element.style.height = '';
            });
        });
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
        const btnsHud = this.element.querySelectorAll('.vertical-bar, .mini-action');
        if (!btnsHud.length) return;

        const shouldCollapse = !btnsHud[0].classList.contains('collapsed');

        btnsHud.forEach((btn) => {
            btn.classList.toggle('collapsed', shouldCollapse);
            if (btn.matches('.vertical-bar')) {
                const hudName = btn.dataset.type;
                ViewState.updateViewState(actor, 'collapsed', hudName, shouldCollapse);
            }
        });

        this.element.style.height = '';
    }

    /**
     * Create and render the HUD at the appropriate position for the token.
     * @returns {Promise<ARSCombatHUD|undefined>}
     */
    async createHud() {
        const token = this.token;
        const actor = this.actor;
        if (!actor || (!actor.isOwner && !game.user.isGM)) return;
        // Only render, do not pass position object
        await this.render(true);
        return this;
    }

    /**
     * Retrieve the last saved window position from localStorage, if available and valid.
     * @returns {object|null} {left, top, width, height} or null if not found/invalid
     */
    getSavedWindowPosition() {
        const saveKey = `${game.user.id}-combat-hud-location`;
        try {
            const saved = JSON.parse(localStorage.getItem(saveKey));
            if (Array.isArray(saved) && saved.length === 4) {
                const [top, left, width, height] = saved;
                // Validate position is within viewport
                const viewportWidth = document.documentElement.clientWidth;
                const viewportHeight = document.documentElement.clientHeight;
                if (left >= 0 && left < viewportWidth && top >= 0 && top < viewportHeight && width > 0 && height > 0) {
                    return { left, top, width, height };
                }
            }
        } catch (err) {
            // Ignore parsing errors
        }
        return null;
    }

    /**
     * Save the current window position to localStorage.
     * @private
     */
    saveWindowPosition() {
        if (this.rendered) {
            const windowX = this.position.left;
            const windowY = this.position.top;
            const windowW = this.element.offsetWidth;
            const windowH = this.element.offsetHeight;
            const saveKey = `${game.user.id}-combat-hud-location`;
            localStorage.setItem(saveKey, JSON.stringify([windowY, windowX, windowW, windowH]));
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
                const controlled = canvas.tokens.controlled;
                if (game.user.combatHuds?.length) {
                    for (const hud of game.user.combatHuds) {
                        if (!controlled.includes(token))
                            if (hud.autoClose) {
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
