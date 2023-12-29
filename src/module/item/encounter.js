import * as effectManager from '../effect/effects.js';
import * as chatManager from '../chat.js';
import * as utilitiesManager from '../utilities.js';
import * as debug from '../debug.js';
import * as macrosManager from '../macros.js';
import * as actionManager from '../apps/action.js';

/**
 *
 * When encounter dropped on scene add contents
 *
 * @param {*} item item object (encounter item)
 * @param {*} dropData drop data that includes x/y
 */
// export async function encounterDrop(item, dropData) {
//     console.log('encounter.js encounterDrop', { item, dropData });
//     if (item) {
//         let newPos = 1;
//         let lastX = dropData.x;
//         let lastY = dropData.y;
//         for await (const npcr of item.system.npcList) {
//             // console.log("encounter.js encounterDrop", { npcr });
//             // let actor = await Actor.implementation.fromDropData({ id: npcr.id, type: 'Actor', pack: npcr.pack });
//             let actor = npcr.uuid ? await fromUuid(npcr.uuid) : await game.actors.get(npcr.id);
//             if (!actor && npcr.pack) {
//                 actor = await game.packs.get(npcr.pack).getDocument(npcr.id);
//             }
//             if (actor) {
//                 // console.log("encounter.js encounterDrop actor", { actor });
//                 if (actor.compendium) {
//                     const actorData = game.actors.fromCompendium(actor);
//                     // console.log("encounter.js encounterDrop actorData", { actorData });
//                     // create local actor, use same id so we can use it instead if we drop this again
//                     actor = await Actor.implementation.create({ ...actorData, id: npcr.id, _id: npcr.id }, { keepId: true });

//                     // place this actor into a dump folder
//                     const dumpfolder = await utilitiesManager.getFolder('Encounter Drops', 'Actor');
//                     actor.update({ folder: dumpfolder.id });
//                 }

//                 // console.log("encounter.js encounterDrop resolve", { actor, npcr });
//                 const countFor = utilitiesManager.evaluateFormulaValue(npcr.count) || 1;
//                 console.log(`EncounterDrop spawning ${countFor} ${actor.name}`);
//                 await new Promise(async (resolve, reject) => {
//                     // console.log("encounter.js encounterDrop td x/y", dropData.x, dropData.y);
//                     for (let i = 0; i < countFor; i++) {
//                         // Prepare the Token data
//                         // const td = await actor.getTokenData({ x: dropData.x, y: dropData.y });
//                         // console.log("encounter.js encounterDrop resolve", { actor });
//                         const td = await actor.getTokenDocument({ x: dropData.x, y: dropData.y });
//                         // const td = await actor.getTokenDocument({ x: dropData.x, y: dropData.y });

//                         // console.log("encounter.js encounterDrop resolve", { td });

//                         //TODO fix these so they are placed smartly, not like this
//                         const widthPos = (td.width * canvas.grid.w) / 2;
//                         const heightPos = (td.height * canvas.grid.h) / 2;

//                         //
//                         td.updateSource({
//                             x: lastX - widthPos,
//                             y: lastY - heightPos,
//                         });

//                         // snap to near grid slot
//                         //
//                         const hw = canvas.grid.w / 2;
//                         const hh = canvas.grid.h / 2;
//                         td.updateSource(canvas.grid.getSnappedPosition(td.x - td.width * hw, td.y - td.height * hh));

//                         // Validate the final position
//                         if (canvas.dimensions.rect.contains(td.x, td.y)) {
//                             // Submit the Token creation request and activate the Tokens layer (if not already active)
//                             // canvas.scene.activate();
//                             //
//                             // const cls = getDocumentClass("Token");
//                             // await cls.create(td, { parent: canvas.scene });
//                             td.constructor.create(td, { parent: canvas.scene });
//                             // console.log("encounter.js encounterDrop", { td });
//                             lastX = td.x;
//                             lastY = td.y;
//                         } else {
//                             console.log('encounter.js encounterDrop invalid placement ', { newX, newY });
//                             ui.notifications.error('Could not drop token due to invalid placement.');
//                         }
//                         newPos++;
//                     }
//                     resolve();
//                 }).then(() => {
//                     // console.log("encounter.js encounterDrop DONE");
//                 });
//             }
//         }
//     }
// }

export async function encounterDrop(item, dropData) {
    console.log('encounter.js encounterDrop', { item, dropData });

    const usedLocations = [];

    function findUnoccupiedPosition(startX, startY, tokenWidth, tokenHeight) {
        let dx = 0,
            dy = 0;
        let direction = 0; // 0: right, 1: down, 2: left, 3: up
        let steps = 1,
            stepCount = 0;

        const gridWidth = tokenWidth * canvas.grid.w;
        const gridHeight = tokenHeight * canvas.grid.h;
        while (true) {
            // Infinite loop, will break when an unoccupied position is found
            let checkX = startX + dx * canvas.grid.size;
            let checkY = startY + dy * canvas.grid.size;

            const snappedPosition = canvas.grid.getSnappedPosition(checkX, checkY);
            const newLocation = {
                x: snappedPosition.x + canvas.grid.w / 2 - gridWidth / 2,
                y: snappedPosition.y + canvas.grid.h / 2 - gridHeight / 2,
            };

            if (isPositionUnoccupied(newLocation.x, newLocation.y, tokenWidth, tokenHeight)) {
                console.log(`encounter.js isPositionUnoccupied() SET:`, { newLocation });
                usedLocations.push(`${newLocation.x}:${newLocation.y}`);
                return { x: newLocation.x, y: newLocation.y };
            }

            // Update dx, dy based on direction
            switch (direction) {
                case 0:
                    dx++;
                    break; // Move right
                case 1:
                    dy++;
                    break; // Move down
                case 2:
                    dx--;
                    break; // Move left
                case 3:
                    dy--;
                    break; // Move up
            }

            stepCount++;
            if (stepCount === steps) {
                stepCount = 0;
                direction = (direction + 1) % 4; // Change direction
                if (direction === 0 || direction === 2) steps++; // Increase step size every full cycle
            }
            console.log(
                `encounter.js isPositionUnoccupied() x${checkX} y${checkY} w${canvas.grid.width} h${canvas.grid.height}`
            );
            if (checkX > canvas.grid.width || checkY > canvas.grid.height) {
                ui.notifications.error(`Reached edge of canvas and did not find clear location x${checkX} y${checkY}`);
                break;
            }
        }
    }

    function isPositionUnoccupied(x, y, tokenWidth, tokenHeight) {
        // Check if the position is outside the canvas boundaries
        if (
            x < 0 ||
            y < 0 ||
            x + tokenWidth * canvas.grid.w > canvas.dimensions.width ||
            y + tokenHeight * canvas.grid.h > canvas.dimensions.height ||
            usedLocations.includes(`${x}:${y}`)
        ) {
            console.log(`encounter.js isPositionUnoccupied DUMP OUT`, { x, y, tokenWidth, tokenHeight });
            return false;
        }

        // Check for overlap with existing tokens
        return !canvas.tokens.placeables.some((token) => {
            const overlapsX = x < token.x + token.width * canvas.grid.w && x + tokenWidth * canvas.grid.w > token.x;
            const overlapsY = y < token.y + token.height * canvas.grid.h && y + tokenHeight * canvas.grid.h > token.y;
            return overlapsX && overlapsY;
        });
    }

    if (item) {
        for await (const npcr of item.system.npcList) {
            let actor = npcr.uuid ? await fromUuid(npcr.uuid) : await game.actors.get(npcr.id);
            if (!actor && npcr.pack) {
                actor = await game.packs.get(npcr.pack).getDocument(npcr.id);
            }
            if (actor) {
                if (actor.compendium) {
                    const actorData = game.actors.fromCompendium(actor);
                    // create local actor, use same id so we can use it instead if we drop this again
                    actor = await Actor.implementation.create({ ...actorData, id: npcr.id, _id: npcr.id }, { keepId: true });

                    // place this actor into a dump folder
                    const dumpfolder = await utilitiesManager.getFolder('Encounter Drops', 'Actor');
                    actor.update({ folder: dumpfolder.id });
                }

                const countFor = utilitiesManager.evaluateFormulaValue(npcr.count) || 1;
                console.log(`encounter.js EncounterDrop() spawning ${countFor} ${actor.name}`);
                for (let i = 0; i < countFor; i++) {
                    // Prepare the Token data
                    const td = await actor.getTokenDocument({ x: dropData.x, y: dropData.y, hidden: event.altKey });

                    console.log(`encounter.js ...START EncounterDrop() getTokenDocument`, { td });

                    // Find an unoccupied position
                    const unoccupiedPosition = findUnoccupiedPosition(td.x, td.y, td.width, td.height);
                    if (!unoccupiedPosition) {
                        ui.notifications.warn(`No unoccupied space found for the ${actor.name} Token.`);
                        continue;
                    }
                    console.log(`encounter.js EncounterDrop() unoccupiedPosition`, { td, unoccupiedPosition });

                    await td.updateSource({
                        x: unoccupiedPosition.x,
                        y: unoccupiedPosition.y,
                    });
                    console.log(`encounter.js EncounterDrop() updateSource`, { td });

                    // Validate the final position
                    if (!canvas.dimensions.rect.contains(td.x, td.y)) continue;
                    console.log(`encounter.js EncounterDrop() canvas.dimensions.rect`, { td });

                    await td.constructor.create(td, { parent: canvas.scene });
                    console.log(`encounter.js ...END EncounterDrop() td.constructor`, { td });
                }
            }
        }
    }
}
