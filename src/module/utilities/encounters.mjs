/**
 *
 * When encounter dropped on scene add contents
 *
 * @param {*} item item object (encounter item)
 * @param {*} dropData drop data that includes x/y
 */
import * as utilitiesManager from '../utilities.js';
import * as canvasUtilities from './canvas.mjs';
import { isControlActive, isAltActive, isShiftActive } from '../utilities.js';
export async function encounterDrop(item, dropData) {
    console.log('encounter.js encounterDrop', { item, dropData });
    if (item) {
        // Spiral movement logic
        const directions = [
            { dx: 1, dy: 0 }, // Right
            { dx: 0, dy: -1 }, // Up
            { dx: -1, dy: 0 }, // Left
            { dx: 0, dy: 1 }, // Down
        ];

        // now we have count and actor object, lets drop them.
        const scene = canvas.scene;
        const spacing = canvas.grid.size; // Ensure placement honors grid size
        // Get the snapped drop position
        const mode = canvasUtilities.getCanvasMode();
        let { x: px, y: py } = canvas.grid.getSnappedPoint({ x: dropData.x, y: dropData.y }, { mode, resolution: 1 });
        let allPositions = []; // Track all positions across all NPCs
        let step = 1,
            dirIndex = 0;

        for await (const npcr of item.system.npcList) {
            let actor = npcr.uuid ? await fromUuid(npcr.uuid) : await game.actors.get(npcr.id);
            if (!actor && npcr.pack) {
                actor = await game.packs.get(npcr.pack).getDocument(npcr.id);
            }
            if (actor) {
                if (actor.inCompendium) {
                    const actorData = game.actors.fromCompendium(actor);
                    if (Object.keys(npcr.npcDiff).length > 0) {
                        foundry.utils.mergeObject(actorData, npcr.npcDiff);
                    }
                    // create local actor, use same id so we can use it instead if we drop this again
                    actor = await Actor.implementation.create({ ...actorData, id: npcr.id, _id: npcr.id }, { keepId: true });

                    // place this actor into a dump folder
                    const dumpfolder = await utilitiesManager.getFolder('Encounter Drops', 'Actor');
                    actor.update({ folder: dumpfolder.id });
                }

                const countFor = (await utilitiesManager.evaluateFormulaValue(npcr.count)) || 1;
                console.log(`encounter.js EncounterDrop() spawning ${countFor} ${actor.name}`);

                let currentNpcPositions = [];

                // If this is the first NPC, add the initial position
                if (allPositions.length === 0) {
                    currentNpcPositions.push({ x: px, y: py });
                    allPositions.push({ x: px, y: py });
                }

                while (currentNpcPositions.length < countFor) {
                    for (let i = 0; i < 2; i++) {
                        // Each step size is repeated twice (square spiral pattern)
                        for (let j = 0; j < step; j++) {
                            if (currentNpcPositions.length >= countFor) break;
                            px += directions[dirIndex].dx * spacing;
                            py += directions[dirIndex].dy * spacing;

                            // Snap the position to the grid
                            const mode = canvasUtilities.getCanvasMode();
                            let snapped = canvas.grid.getSnappedPoint({ x: px, y: py }, { mode, resolution: 1 });
                            currentNpcPositions.push({ x: snapped.x, y: snapped.y });
                            allPositions.push({ x: snapped.x, y: snapped.y });
                        }
                        dirIndex = (dirIndex + 1) % 4; // Cycle through directions
                    }
                    step++; // Increase step size every full cycle
                }

                // Create token data using actor.getTokenDocument()
                let tokenDataArray = [];
                for (let pos of currentNpcPositions) {
                    const tokenData = await actor.getTokenDocument({ x: pos.x, y: pos.y, hidden: isAltActive() });
                    const tokenObject = tokenData.toObject();
                    tokenObject.name = npcr.npcDiff.name || tokenObject.name; // Use provided name or default
                    tokenObject.texture.src = npcr.npcDiff.img || tokenObject.img; // Use provided image or default
                    tokenDataArray.push(tokenObject); // Convert to plain object for document creation
                }

                // Create Token Documents
                const tokens = await scene.createEmbeddedDocuments('Token', tokenDataArray);
                for (let token of tokens) {
                    // apply diffs to actor if it exists
                    if (Object.keys(npcr.npcDiff).length > 0) {
                        await token.actor.update(npcr.npcDiff);
                    }
                    // have to do this for each token so we can generate formula for item count
                    if (npcr.itemList.length) {
                        const itemDocuments = await token.actor.createEmbeddedDocuments(
                            'Item',
                            await Promise.all(
                                npcr.itemList.map(async (itemRecord) => {
                                    const item = await fromUuid(itemRecord.uuid);
                                    const itemCount = (await utilitiesManager.evaluateFormulaValue(itemRecord.count)) || 1;
                                    const itemObject = item.toObject();
                                    itemObject.system.quantity = itemCount;
                                    itemObject.system.location = itemRecord.location || 'carried';
                                    if (Object.keys(itemRecord.itemDiff).length > 0) {
                                        foundry.utils.mergeObject(itemObject, itemRecord.itemDiff);
                                    }
                                    return itemObject;
                                })
                            )
                        );
                    }
                    // console.log('encounter.js EncounterDrop() itemDocuments', itemDocuments);
                }
            }
        }
    }
}
