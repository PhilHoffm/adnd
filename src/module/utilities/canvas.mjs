import * as utilitiesManager from '../utilities.js';

/**
 * @fileoverview Canvas Utilities Module
 *
 * This module provides utility functions for canvas operations, token management, and
 * scene interactions within the Advanced Roleplay System (ARS). It includes functions
 * for token manipulation, item dropping on maps, and canvas grid mode management.
 *
 * @module utilities/canvas

 *
 * @exports {Function} getTokenById - Finds and returns a token by ID across scenes
 * @exports {Function} gmDropItemOnMap - Initiates GM-controlled item drop on map
 * @exports {Function} _asGM_gmDropItemOnMap - Executes item drop as GM with lootable actor creation
 * @exports {Function} getCanvasMode - Gets current canvas grid snapping mode configuration
 */

/**
 * Finds and returns a token by ID across scenes.
 *
 * Searches for a token by its ID, either in a specific scene or across all scenes
 * in the game world. Useful for locating tokens when you have their ID but may
 * not know which scene they're currently in.
 *
 * @param {string} tokenId - The ID of the token to find
 * @param {string|null} [sceneId=null] - The ID of the scene to search. If not provided, searches all scenes
 * @returns {Token|null} The found Token object or null if not found
 *
 * @example
 * // Find token in a specific scene
 * const token = getTokenById('tokenId123', 'sceneId456');
 *
 * @example
 * // Find token across all scenes
 * const token = getTokenById('tokenId123');
 *
 * @since v1.0.0
 */
export function getTokenById(tokenId, sceneId = null) {
    // Check if a specific sceneId is provided
    if (sceneId) {
        const scene = game.scenes.get(sceneId);
        if (scene) {
            const token = scene.tokens.get(tokenId);
            if (token) {
                return token;
            }
        }
    } else {
        // If no sceneId is provided, search through all scenes
        for (const scene of game.scenes) {
            const token = scene.tokens.get(tokenId);
            if (token) {
                return token;
            }
        }
    }
    // If the token is not found in the specified or all scenes, return null
    return null;
}

/**
 * Initiates GM-controlled item drop on map canvas.
 *
 * Sends a request through the socket system to have a GM execute the item drop
 * operation. This ensures that only users with GM privileges can create the
 * lootable actors and tokens necessary for dropped items on the map.
 *
 * @param {Scene} scene - The scene where the item will be dropped
 * @param {Object} coords - The coordinates where the item will be dropped
 * @param {number} coords.x - The x-coordinate on the canvas
 * @param {number} coords.y - The y-coordinate on the canvas
 * @param {Actor|null} actor - The source actor dropping the item (can be null)
 * @param {Item} item - The item being dropped on the map
 * @returns {Promise<boolean>} Promise resolving to true if the GM command was sent successfully
 *
 * @example
 * // Drop an item at specific coordinates
 * await gmDropItemOnMap(game.scenes.current, {x: 100, y: 200}, actor, item);
 *
 * @since v1.0.0
 */
export async function gmDropItemOnMap(scene, coords, actor, item) {
    return await utilitiesManager.runAsGM({
        sourceFunction: 'utilities.js gmDropItemOnMap',
        operation: 'gmDropItemOnMap',
        user: game.user.id,
        coords: { x: coords.x, y: coords.y },
        itemUuid: item.uuid,
        actorUuid: actor?.uuid ?? undefined,
        sceneUuid: scene.uuid,
    });
}

/**
 * Executes item drop as GM with lootable actor creation.
 *
 * This function is executed via the runAsGM system and handles the actual creation
 * of a lootable actor token on the map containing the dropped item. It creates or
 * reuses a "Dropped Item" actor, places a token at the specified coordinates with
 * the item's image, and transfers the item to the lootable actor while equipping it
 * to maintain any active effects (such as light sources).
 *
 * @param {Object} data - The data object containing drop information
 * @param {Object} data.coords - The coordinates for the drop
 * @param {number} data.coords.x - The x-coordinate on the canvas
 * @param {number} data.coords.y - The y-coordinate on the canvas
 * @param {string} data.itemUuid - The UUID of the item being dropped
 * @param {string} [data.actorUuid] - The UUID of the source actor (optional)
 * @param {string} data.sceneUuid - The UUID of the target scene
 * @returns {Promise<void>} Promise that resolves when the drop operation is complete
 *
 * @example
 * // This function is typically called via runAsGM, not directly
 * // await _asGM_gmDropItemOnMap(dropData);
 *
 * @since v1.0.0
 * @internal This function is called internally by the GM command system
 */
export async function _asGM_gmDropItemOnMap(data) {
    const gameScene = await fromUuid(data.sceneUuid);
    const sourceActor = data.actorUuid ? await fromUuid(data.actorUuid) : undefined;
    const sourceItem = await fromUuid(data.itemUuid);

    const lootActorName = 'Dropped Item'; // this is the stub actor dropped in world list
    const lootActorType = 'lootable';
    // Look for an existing "Dropped Item" lootable actor
    let lootActor = game.actors.find((a) => a.name === lootActorName && a.type === lootActorType);

    // Create the actor if it doesn't exist
    if (!lootActor) {
        lootActor = await Actor.create({
            name: lootActorName,
            type: lootActorType,
            flags: {
                ars: {
                    droppedItem: true,
                },
            },
            system: {
                lootable: true,
                attributes: {
                    identified: true,
                },
                details: {
                    biography: {
                        value: 'Stub actor created by automation, used for any dropped items on scenes. Do not modify.',
                    },
                },
            },
            token: {
                actorLink: false,
                disposition: CONST.TOKEN_DISPOSITIONS.NEUTRAL,
            },
        });

        if (!lootActor) {
            return ui.notifications.error('Drop Item on Map: Failed to create the lootable actor.');
        }
    }

    // Get the current scene
    const scene = gameScene;
    if (!scene) {
        ui.notifications.error('Drop Item on Map: No active scene found.');
        return;
    }

    // Prepare token data for the lootable actor
    const tokenData = await lootActor.getTokenDocument();
    tokenData.updateSource({
        x: data.coords.x,
        y: data.coords.y,
        height: 0.5,
        width: 0.5,
        name: sourceItem.isIdentifiedRaw ? sourceItem.name : sourceItem.alias,
        texture: {
            src: sourceItem.img, // Use the source item's image for the
        },
    });

    // Validate the final position within the scene
    if (!canvas.dimensions.rect.contains(tokenData.x, tokenData.y)) {
        ui.notifications.error('Drop Item on Map: Token coordinates are out of bounds.');
        return;
    }

    // Create the token on the scene
    const token = await tokenData.constructor.create(tokenData, { parent: canvas.scene });
    if (!token) {
        ui.notifications.error('Drop Item on Map: Failed to create the token for the lootable actor.');
        return;
    }
    token.actor.update({ name: token.name });

    // token.actor.setFlag('ars', 'droppedItem', true);
    // Duplicate the source item and add it to the lootable actor
    const copiedItemData = foundry.utils.duplicate(sourceItem.toObject());
    const givenItems = await token.actor.createEmbeddedDocuments('Item', [copiedItemData]);
    const givenItem = givenItems[0];

    // make sure item dropped is "equipped" on the lootable actor incase of effects such as light
    givenItem.update({ 'system.location.state': 'equipped' });
    // all done, remove item from sourceItem we just dropped
    if (sourceActor) sourceActor.deleteEmbeddedDocuments('Item', [sourceItem.id]);
    console.log(`Map: Successfully dropped ${sourceItem.name} at (${data.coords.x}, ${data.coords.y}).`);
}

/**
 * Gets current canvas grid snapping mode configuration.
 *
 * Returns the appropriate grid snapping mode flags for the current canvas grid type.
 * This handles the updated Foundry VTT grid snapping system by combining multiple
 * snapping modes and adding point snapping for square grids specifically.
 *
 * @returns {number} Bitwise combination of grid snapping mode constants
 *
 * @example
 * // Get current canvas snapping mode
 * const mode = getCanvasMode();
 * // Use with canvas operations that require snapping mode
 *
 * @since v1.0.0
 * @see {@link https://foundryvtt.com/api/v12/enums/client.CONST.GRID_SNAPPING_MODES.html|GRID_SNAPPING_MODES}
 */
export function getCanvasMode() {
    let mode = CONST.GRID_SNAPPING_MODES.CENTER | CONST.GRID_SNAPPING_MODES.VERTEX | CONST.GRID_SNAPPING_MODES.EDGE_MIDPOINT;
    if (canvas.grid.isSquare) {
        mode |= CONST.GRID_SNAPPING_MODES.POINTS;
    }
    return mode;
}
