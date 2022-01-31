import * as effectManager from "../effects.js";
import * as chatManager from "../chat.js";
import * as utilitiesManager from "../utilities.js";
import * as macrosManager from "../macros.js";
import * as actionManager from "../apps/action.js";
import * as initLibrary from "../library.js"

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
        const newPos = 10;
        let lastX = dropData.x;
        let lastY = dropData.y;
        let toggle = false;
        for await (const npcr of item.data.data.npcList) {
            console.log("encounter.js encounterDrop", { npcr });
            // let actor = await Actor.implementation.fromDropData({ id: npcr.id, type: 'Actor', pack: npcr.pack });
            let actor = await game.actors.get(npcr.id)
            if (!actor && npcr.pack) {
                actor = await game.packs.get(npcr.pack).getDocument(npcr.id);
            }
            if (actor) {
                console.log("encounter.js encounterDrop actor", { actor });
                if (actor.compendium) {
                    const actorData = game.actors.fromCompendium(actor);
                    // console.log("encounter.js encounterDrop actorData", { actorData });
                    // create local actor, use same id so we can use it instead if we drop this again
                    actor = await Actor.implementation.create({ ...actorData, id: npcr.id, _id: npcr.id }, { keepId: true });

                    // place this actor into a dump folder
                    const dumpfolder = await utilitiesManager.getFolder("Encounter Drops", "Actor");
                    actor.update({ 'folder': dumpfolder.id })
                }

                console.log("encounter.js encounterDrop resolve", { actor, npcr });

                await new Promise(async (resolve, reject) => {
                    for (let i = 0; i < npcr.count; i++) {
                        toggle = !toggle
                        const posChange = (Math.round(i * newPos));
                        // lastX = toggle ? lastX + posChange : dropData.x - posChange;
                        // lastY = !toggle ? lastY + posChange : dropData.y - posChange;
                        lastX = toggle ? lastX + posChange : lastX;
                        lastY = !toggle ? lastY + posChange : lastY;
                        console.log("encounter.js encounterDrop adding", { actor, lastX, lastY });
                        // Prepare the Token data
                        const td = await actor.getTokenData({ x: lastX, y: lastY });

                        // token position placement, dont use snapping
                        td.update({
                            x: td.x - (td.width * canvas.grid.w / 2),
                            y: td.y - (td.height * canvas.grid.h / 2)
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
                            ui.notifications.error('Could not drop token due to invalid placement.');
                        }
                    }
                    resolve();
                }).then(() => {
                    lastX += newPos;
                    lastY += newPos;
                    console.log("encounter.js encounterDrop DONE");
                });
            }
        }
    }
}
