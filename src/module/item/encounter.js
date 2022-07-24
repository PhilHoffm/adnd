import * as effectManager from "../effect/effects.js";
import * as chatManager from "../chat.js";
import * as utilitiesManager from "../utilities.js";
import * as macrosManager from "../macros.js";
import * as actionManager from "../apps/action.js";


/**
 * 
 * When encounter dropped on scene add contents
 * 
 * @param {*} item item object (encounter item)
 * @param {*} dropData drop data that includes x/y
 */
export async function encounterDrop(item, dropData) {
    console.log("encounter.js encounterDrop", { item, dropData });
    if (item) {
        const newPos = 1;
        let selastX = dropData.x;
        let selastY = dropData.y;
        let nwlastX = dropData.x;
        let nwlastY = dropData.y;
        let toggle = false;
        for await (const npcr of item.data.data.npcList) {
            // console.log("encounter.js encounterDrop", { npcr });
            // let actor = await Actor.implementation.fromDropData({ id: npcr.id, type: 'Actor', pack: npcr.pack });
            let actor = await game.actors.get(npcr.id);
            if (!actor && npcr.pack) {
                actor = await game.packs.get(npcr.pack).getDocument(npcr.id);
            }
            if (actor) {
                // console.log("encounter.js encounterDrop actor", { actor });
                if (actor.compendium) {
                    const actorData = game.actors.fromCompendium(actor);
                    // console.log("encounter.js encounterDrop actorData", { actorData });
                    // create local actor, use same id so we can use it instead if we drop this again
                    actor = await Actor.implementation.create({ ...actorData, id: npcr.id, _id: npcr.id }, { keepId: true });

                    // place this actor into a dump folder
                    const dumpfolder = await utilitiesManager.getFolder("Encounter Drops", "Actor");
                    actor.update({ 'folder': dumpfolder.id })
                }

                // console.log("encounter.js encounterDrop resolve", { actor, npcr });
                const countFor = await utilitiesManager.evaluateFormulaValue(npcr.count) || 1;
                console.log(`EncounterDrop spawning ${countFor} ${actor.name}`);
                await new Promise(async (resolve, reject) => {
                    // console.log("encounter.js encounterDrop td x/y", dropData.x, dropData.y);
                    for (let i = 0; i < countFor; i++) {
                        //TODO fix these so they are placed smartly, not like this
                        toggle = !toggle
                        // const posChange = (Math.round(i * newPos));
                        // lastX = toggle ? lastX + posChange : dropData.x - posChange;
                        // lastY = !toggle ? lastY + posChange : dropData.y - posChange;

                        // Prepare the Token data
                        const td = await actor.getTokenData({ x: dropData.x, y: dropData.y });
                        const widthPos = (td.width * canvas.grid.w / 2);
                        const heightPos = (td.height * canvas.grid.h / 2);
                        // console.log("encounter.js encounterDrop td x/y", td.width, td.height);

                        // lastX = (toggle ? dropData.x + (dropData.x - lastX) : dropData.x - (dropData.x + lastX)) + (td.width * canvas.grid.w);
                        // lastY = (!toggle ? dropData.y + (dropData.y - lastY) : dropData.y - (dropData.y + lastY)) + (td.height * canvas.grid.h);


                        if (toggle) {
                            selastX = selastX + widthPos;
                            selastY = selastY + heightPos;
                        } else {
                            nwlastX = nwlastX + widthPos;
                            nwlastY = nwlastY + heightPos;
                        }

                        const newX = toggle ? selastX : nwlastX;
                        const newY = !toggle ? selastY : nwlastY;

                        // console.log("encounter.js encounterDrop last x/y", { selastX, selastY, nwlastX, nwlastY });
                        // console.log("encounter.js encounterDrop new x/y", { newX, newY });
                        // token position placement, dont use snapping

                        td.update({
                            x: newX - (td.width * canvas.grid.w / 2),
                            y: newY - (td.height * canvas.grid.h / 2)
                        });

                        // if snap is used, tokens end up stacked on each other.
                        //
                        // const hw = canvas.grid.w / 2;
                        // const hh = canvas.grid.h / 2;
                        // td.update(canvas.grid.getSnappedPosition(td.x - (td.width * hw), td.y - (td.height * hh)));

                        // Validate the final position
                        if (canvas.dimensions.rect.contains(td.x, td.y)) {
                            // Submit the Token creation request and activate the Tokens layer (if not already active)
                            canvas.scene.activate();
                            const cls = getDocumentClass("Token");
                            cls.create(td, { parent: canvas.scene });
                        } else {
                            console.log("encounter.js encounterDrop invalid placement ", { newX, newY });
                            ui.notifications.error('Could not drop token due to invalid placement.');
                        }
                    }
                    resolve();
                }).then(() => {
                    // console.log("encounter.js encounterDrop DONE");
                });
            }
        }
    }
}
