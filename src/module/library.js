import { ARSItem } from './item/item.js';
import * as chatManager from './chat.js';
import * as utilitiesManager from './utilities.js';
import * as debug from './debug.js';

/**
 * Scans compendiums and world spells, then populates `game.ars.library.packs.items`
 * with the retrieved items for use in various spell lists.
 *
 * @async
 * @function buildPackItemList
 * @returns {Promise<void>} Resolves when the pack items list is built.
 */
export async function buildPackItemList() {
    console.log('Building pack items list for game.ars.library.packs.items', {
        game,
    });
    const packItems = await utilitiesManager.getPackItems('Item', game.user.isGM);

    if (!game.ars.library.packs?.items) foundry.utils.mergeObject(game.ars.library.packs, { items: packItems });
    else game.ars.library.packs.items = packItems;

    console.log('Pack list built as game.ars.library.packs.items', {
        packItems,
    });
}

/**
 * Loads actors into `game.ars.library.packs.actors` for actor browser functionality.
 * Only fetches data if the user is a GM.
 *
 * @async
 * @function buildPackActorList
 * @returns {Promise<void>} Resolves when the pack actors list is built.
 */
export async function buildPackActorList() {
    // Prevent concurrent loads
    if (game.ars.library.loadingActors) return;

    try {
        game.ars.library.loadingActors = true;

        console.debug('Building pack actors list for game.ars.library.packs.actors');

        // Only fetch if user is a GM
        const isGM = game.user.isGM;
        const packActors = isGM ? await utilitiesManager.getPackItems('Actor', isGM) : [];

        // Initialize game.ars.library.packs if missing
        game.ars.library.packs ??= {};

        // Direct assignment is more efficient unless you need deep merge
        game.ars.library.packs.actors = packActors;

        console.debug('Pack list built as game.ars.library.packs.actors', packActors);
    } catch (error) {
        ui.notifications.error(`Failed to build pack actors list: ${error}`);
        console.error('Failed to build pack actors list:', error);
    } finally {
        game.ars.library.loadingActors = false;
    }
}

/**
 * Initializes the `game.ars.library` object with default structure and constants,
 * and triggers the building of the pack items list.
 *
 * @async
 * @function defaultExport
 * @returns {Promise<void>} Resolves when initialization is complete.
 */
export default async function () {
    game.ars.library = {
        packs: {
            items: undefined,
            actors: undefined,
        },
        const: {
            location: {
                CARRIED: 'carried',
                EQUIPPED: 'equipped',
                NOCARRIED: 'nocarried',
            },
        },
    };

    buildPackItemList();
}
