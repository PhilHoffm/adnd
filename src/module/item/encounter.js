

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
            let actor;
            if (npcr.pack) {
                actor = await game.packs.get(npcr.pack).getDocument(npcr.id);
            } else {
                actor = await game.actors.get(npcr.id);
            }
            if (actor) {
                if (actor.compendium) {
                    const actorData = game.actors.fromCompendium(actor);
                    actor = await Actor.implementation.create(actorData);
                }
                console.log("encounter.js encounterDrop resolve", { actor, npcr });

                await new Promise(async (resolve, reject) => {
                    for (let i = 0; i < npcr.count; i++) {
                        toggle = !toggle
                        // lastX = toggle ? lastX + (Math.round(i * newPos)) : lastX;
                        // lastY = toggle ? lastY : lastY + (Math.round(i * newPos));
                        lastX = lastX + (Math.round(i * newPos));
                        lastY = lastY + (Math.round(i * newPos));
                        console.log("encounter.js encounterDrop adding", { actor, lastX, lastY });
                        // Prepare the Token data
                        const td = await actor.getTokenData({ x: lastX, y: lastY });
                        const hw = canvas.grid.w / 2;
                        const hh = canvas.grid.h / 2;
                        td.update(canvas.grid.getSnappedPosition(td.x - (td.width * hw), td.y - (td.height * hh)));

                        // Validate the final position
                        if (canvas.dimensions.rect.contains(td.x, td.y)) {
                            // Submit the Token creation request and activate the Tokens layer (if not already active)
                            canvas.scene.activate();
                            const cls = getDocumentClass("Token");
                            cls.create(td, { parent: canvas.scene });
                        } else {
                            ui.notications.error('Could not drop token due to invalid placement.')
                        }
                    }
                    resolve();
                }).then(() => {
                    lastX += newPos;
                    lastY += newPos;
                    console.log("encounter.js encounterDrop DONE");
                    // actor.delete();
                });
            }
        }
    }
}
