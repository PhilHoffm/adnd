/**
 * @file actor-sheet-lootablev2.mjs
 * @description SheetV2 implementation for lootable actors (e.g., chests, bags) in ARS for Foundry VTT v13+.
 * This sheet provides specialized rendering and permissions for lootable actors, supporting limited and full views
 * depending on user role and lootable state. Uses modern DOM and SheetV2 conventions.
 */
import * as utilitiesManager from '../utilities.js';
import * as dialogManager from '../dialog.js';
import { ARSActorSheetV2 } from './actor-sheetv2.mjs';

/**
 * SheetV2 version of the lootable actor sheet (chests, bags, etc.).
 * Handles permission, part selection, and event binding for lootable actors.
 */
export class ARSLootableSheetV2 extends ARSActorSheetV2 {
    /**
     * @param {object} options - Sheet options
     */
    constructor(options = {}) {
        super(options);
    }

    /**
     * Default options for the lootable sheet.
     * @type {object}
     */
    static DEFAULT_OPTIONS = {
        ...super.DEFAULT_OPTIONS,
        classes: ['lootable-sheetv2'],
        window: {
            title: 'ARS.sheet.actor.lootable',
            resizable: true,
            minimizable: true,
            contentClasses: ['lootable-sheetv2-content'],
        },
        position: {
            width: 550,
            height: 'auto',
        },
        actions: {
            // Add lootable-specific actions here if needed
        },
    };

    /**
     * Template parts for the lootable sheet.
     * @type {object}
     */
    static PARTS = {
        ...super.PARTS,
        header: { template: 'systems/ars/templates/actor/lootable-header-sheetv2.hbs' },
        main: { template: 'systems/ars/templates/actor/lootable-main-sheetv2.hbs', scrollable: ['.scrollable'] },
        limited: { template: 'systems/ars/templates/actor/lootable-limited-sheetv2.hbs' },
        footer: { template: 'systems/ars/templates/actor/actor-footer.hbs' },
    };

    /**
     * Determines the permission level for the current user.
     * - GM or non-lootable: use default permission.
     * - Otherwise, minimum permission is 1 (limited view).
     * @returns {number}
     */
    get permission() {
        if (game.user.isGM || !this.actor.isLootable) {
            return super.permission;
        }
        return Math.max(super.permission, 1);
    }

    /**
     * Returns the sheet title, appending [LOOT] if the actor is lootable and can be looted.
     * @returns {string}
     */
    get title() {
        const actorName = this.token?.name ?? this.actor.name;
        if (this.canLoot) return `${actorName} [LOOT]`;
        return super.title;
    }

    /**
     * Selects which template parts to render based on user role and lootable state.
     * - Non-GM & canLoot: show header, main, footer.
     * - Non-GM & cannot loot: show limited, footer.
     * - GM: show header, main, footer (no limited view).
     * @param {object} options
     * @returns {object}
     */
    _configureRenderParts(options) {
        const parts = super._configureRenderParts(options);
        if (!game.user.isGM && this.canLoot) {
            const { header, main, footer } = parts;
            return { header, main, footer };
        } else if (!game.user.isGM && !this.canLoot) {
            const { limited, footer } = parts;
            return { limited, footer };
        }
        if (game.user.isGM) {
            // dropping the limited part for GM view
            const { header, main, footer } = parts;
            return { header, main, footer };
        }
        return parts;
    }

    /**
     * Cleans up lock states or other teardown logic when the sheet is closed.
     * @param {object} options
     * @returns {Promise}
     */
    async close(options) {
        if (typeof this.actor.unLockLootable === 'function') {
            this.actor.unLockLootable();
        }
        return super.close(options);
    }

    /**
     * Prepares context data for rendering the sheet.
     * Adds lootable-specific context if needed.
     * @param {object} options
     * @returns {Promise<object>}
     */
    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        context.canLoot = this.canLoot;
        return context;
    }

    /**
     * SheetV2: Bind lootable-specific event listeners after render.
     * This replaces activateListeners(html) in SheetV2.
     * @param {object} context
     * @param {object} options
     * @returns {Promise<void>}
     */
    async _onRender(context, options) {
        await super._onRender(context, options);
        // Add lootable-specific event listeners here if needed
        const rootElement = this.element;

        // Bind the takeLootableItem event to the item-take buttons
        rootElement.querySelectorAll('.item-take').forEach((button) => {
            button.addEventListener('click', (event) => this.takeLootableItem(event));
        });

        rootElement.querySelectorAll('.item-split').forEach((button) => {
            button.addEventListener('click', (event) => this.splitLootableItemsWithParty(event));
        });
    }

    /**
     * Determines if the actor can be looted by the current user.
     * @returns {boolean}
     */
    get canLoot() {
        return this.actor.isLootable && !this.actor.isOwner;
    }

    //** get actor to place item on */
    async _getTargetOfItem() {
        const token = canvas.tokens.controlled?.[0];
        let actor = game.user.character;

        // If there's a controlled token that the user owns, prioritize it
        if (token && token.isOwner) {
            actor = token.actor;
        }

        // Get all characters assigned to the current user
        const userCharacters = game.actors.filter((a) => {
            if (a.type !== 'character') return false;

            // Check specific user ownership
            const userOwnership = a.ownership[game.user.id];
            if (userOwnership === CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER) return true;

            // Check default ownership (All Players)
            const defaultOwnership = a.ownership.default;
            if (defaultOwnership === CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER) return true;

            return false;
        });

        // If user has multiple characters, prompt for selection
        if (userCharacters.length > 1) {
            const selectedActor = await this._selectCharacterDialog(userCharacters, actor);
            return selectedActor || actor;
        }

        return actor;
    }

    /**
     * Shows a DialogV2 to select from multiple characters
     * @param {Actor[]} characters - Array of character actors to choose from
     * @param {Actor} defaultActor - Default selected actor
     * @returns {Promise<Actor|null>} Selected actor or null if cancelled
     */
    async _selectCharacterDialog(characters, defaultActor) {
        return new Promise((resolve) => {
            const dialog = new foundry.applications.api.DialogV2({
                window: {
                    title: 'Select Character',
                    icon: 'fas fa-users',
                },
                content: `
                    <form>
                        <div class="form-group">
                            <label>Choose which character should receive the item:</label>
                            <select name="characterId" style="width: 100%; margin-top: 8px;">
                                ${characters
                                    .map(
                                        (char) =>
                                            `<option value="${char.id}" ${char.id === defaultActor?.id ? 'selected' : ''}>
                                        ${char.name}
                                    </option>`
                                    )
                                    .join('')}
                            </select>
                        </div>
                    </form>
                `,
                buttons: [
                    {
                        action: 'select',
                        label: 'Select',
                        icon: 'fas fa-check',
                        default: true,
                        callback: (event, button, dialog) => {
                            const formData = new FormData(button.form);
                            const selectedId = formData.get('characterId');
                            const selectedActor = game.actors.get(selectedId);
                            resolve(selectedActor);
                        },
                    },
                    {
                        action: 'cancel',
                        label: 'Cancel',
                        icon: 'fas fa-times',
                        callback: () => resolve(null),
                    },
                ],
                close: () => resolve(null),
            });

            dialog.render(true);
        });
    }

    async takeLootableItem(event) {
        event.preventDefault();
        // const itemId = event.currentTarget.closest('.item').dataset.id;
        const li = event.currentTarget.closest('.item');
        const itemId = li.dataset.id;
        const item = this.actor.items.get(itemId);
        if (!item) {
            console.warn(`Item with ID ${itemId} not found in actor ${this.actor.name}`);
            return;
        }

        const targetActor = await this._getTargetOfItem();
        // Proceed with taking the item

        if (targetActor) {
            const count = await utilitiesManager.purchaseItem(targetActor, item, false, item.cost, item.system.quantity);
            if (count) {
                this.#reduceQuantity(item, count, true);
            }
        }
    }
    async #reduceQuantity(item, count, deleteEmpty = true) {
        if (item.system.quantity != -1) {
            let newTotal = item.system.quantity - count;
            if (newTotal > 0 || (newTotal <= 0 && !deleteEmpty)) {
                const update = { 'system.quantity': newTotal };
                await utilitiesManager.runAsGM({
                    sourceFunction: 'actor-sheet-lootablev2.mjs #reduceQuantity',
                    operation: 'itemUpdate',
                    user: game.user.id,
                    targetTokenId: item.actor.getToken()?.id,
                    targetActorId: item.actor.id,
                    targetActorUuid: item.actor.uuid,
                    targetItemId: item.id,
                    update,
                });
            } else if (deleteEmpty) {
                await utilitiesManager.runAsGM({
                    sourceFunction: 'actor-sheet-lootablev2.mjs #reduceQuantity',
                    operation: 'deleteEmbeddedDocuments',
                    user: game.user.id,
                    targetTokenId: item.actor.getToken()?.id,
                    targetActorId: item.actor.id,
                    targetActorUuid: item.actor.uuid,
                    targetItemId: item.id,
                });
            }
        }
    }

    async splitLootableItemsWithParty(event) {
        event.preventDefault();
        const li = event.currentTarget.closest('.item');
        const itemId = li.dataset.id;
        const item = this.actor.items.get(itemId);
        if (!item) {
            console.warn(`Item with ID ${itemId} not found in actor ${this.actor.name}`);
            return;
        }

        if (item.system.quantity <= 1) {
            ui.notifications.info(`You cannot split ${item.name} because it has a quantity of 1 or less.`);
            return;
        }
        if (
            await dialogManager.confirm(
                `Are you sure you want to split ${item.name} with the party?`,
                'Split Item Amongst Party'
            )
        ) {
            // this needs to run as GM
            utilitiesManager.runAsGM({
                sourceFunction: 'actor-sheet-lootablev2.mjs splitLootableItemsWithParty',
                operation: 'partySplitLootableItemsWithParty',
                sourceActorUuid: this.actor.uuid,
                sourceItem: item.uuid,
            });
        }
    }
}
