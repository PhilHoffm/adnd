import * as utilitiesManager from '../../utilities.js';
import * as dialogManager from '../../dialog.js';

/**
 * sheet-helper-lootables.mjs
 *
 * Helper functions for managing lootable items and item transfers in Foundry VTT (ARS system).
 * Provides utilities for selecting actors, handling item pickup, quantity reduction, and party splitting.
 *
 * Functions:
 *   - _getTargetOfItem: Determines the actor to receive an item, prompting user if multiple options exist.
 *   - _selectCharacterDialog: Presents a DialogV2 for the user to select a character from a list.
 *   - takeLootableItem: Handles the process of taking an item from a lootable sheet and transferring it to an actor.
 *   - reduceQuantity: Reduces the quantity of an item, optionally deleting it if depleted.
 *   - splitLootableItemsWithParty: Splits an item's quantity among party members, with confirmation dialog.
 */

/**
 * Determines the actor to place an item on, prioritizing controlled tokens or prompting if multiple characters are available.
 * @returns {Promise<Actor>} The selected or default actor to receive the item.
 */

export async function _getTargetOfItem() {
    const token = canvas.tokens.controlled?.[0];
    let actor = game.user.character;

    // If there's a controlled token that the user owns, prioritize it
    if (token && token.isOwner) {
        actor = token.actor;
    }

    // Get all characters assigned to the current user, or all characters/NPCs if GM
    const userCharacters = game.actors.filter((a) => {
        // If user is GM, include all characters in world and NPCs in current scene
        if (game.user.isGM) {
            // Include all character type actors
            if (a.type === 'character') return true;

            // Include NPCs that are in the current scene
            if (a.type === 'npc' && canvas.scene) {
                const actorTokens = canvas.scene.tokens.filter((token) => token.actorId === a.id);
                return actorTokens.length > 0;
            }

            return false;
        }

        // For non-GM users, use original ownership logic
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
        const selectedActor = await _selectCharacterDialog(userCharacters, actor);
        if (!selectedActor) {
            ui.notifications.warn('No character selected for item placement.');
            return null; // Return null if no actor was selected
        }
        return selectedActor;
    }

    return actor;
}

/**
 * Shows a DialogV2 to select from multiple characters for item placement.
 * @param {Actor[]} characters - Array of character actors to choose from.
 * @param {Actor} defaultActor - Default selected actor.
 * @returns {Promise<Actor|null>} Selected actor or null if cancelled.
 */
export async function _selectCharacterDialog(characters, defaultActor) {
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

/**
 * Handles the process of taking a lootable item and transferring it to the selected actor.
 * @param {Event} event - The triggering event.
 * @param {Object} sheet - The sheet instance containing the item.
 */
export async function takeLootableItem(event, sheet) {
    event.preventDefault();
    const li = event.currentTarget.closest('.item');
    const itemId = li.dataset.id;
    const item = sheet.actor.items.get(itemId);
    if (!item) {
        console.warn(`Item with ID ${itemId} not found in actor ${sheet.actor.name}`);
        return;
    }

    const targetActor = await _getTargetOfItem();
    // Proceed with taking the item

    if (targetActor) {
        const count = await utilitiesManager.purchaseItem(targetActor, item, false, item.cost, item.system.quantity);
        if (count) {
            reduceQuantity(item, count, true);
        }
    }
}

/**
 * Reduces the quantity of an item, optionally deleting it if quantity reaches zero.
 * @param {Item} item - The item to update.
 * @param {number} count - The amount to reduce.
 * @param {boolean} [deleteEmpty=true] - Whether to delete the item if quantity is zero or less.
 */
export async function reduceQuantity(item, count, deleteEmpty = true) {
    if (item.system.quantity != -1) {
        let newTotal = item.system.quantity - count;
        if (newTotal > 0 || (newTotal <= 0 && !deleteEmpty)) {
            const update = { 'system.quantity': newTotal };
            await utilitiesManager.runAsGM({
                sourceFunction: 'sheet-helper-lootables.mjs reduceQuantity',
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
                sourceFunction: 'sheet-helper-lootables.mjs reduceQuantity',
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

/**
 * Splits a lootable item's quantity among party members, with confirmation dialog.
 * @param {Event} event - The triggering event.
 * @param {Object} sheet - The sheet instance containing the item.
 */
export async function splitLootableItemsWithParty(event, sheet) {
    event.preventDefault();
    const li = event.currentTarget.closest('.item');
    const itemId = li.dataset.id;
    const item = sheet.actor.items.get(itemId);
    if (!item) {
        console.warn(`Item with ID ${itemId} not found in actor ${sheet.actor.name}`);
        return;
    }

    if (item.system.quantity <= 1) {
        ui.notifications.info(`You cannot split ${item.name} because it has a quantity of 1 or less.`);
        return;
    }
    if (
        await dialogManager.confirm(`Are you sure you want to split ${item.name} with the party?`, 'Split Item Amongst Party')
    ) {
        // this needs to run as GM
        utilitiesManager.runAsGM({
            sourceFunction: 'sheet-helper-lootables.mjs splitLootableItemsWithParty',
            operation: 'partySplitLootableItemsWithParty',
            sourceActorUuid: sheet.actor.uuid,
            sourceItem: item.uuid,
        });
    }
}
