
import * as effectManager from "./effect/effects.js";
import * as actionManager from "./apps/action.js";
import * as initLibrary from "./library.js"
import * as debug from "./debug.js";

/**
 * 
 * Capitalize string
 * 
 * @param {*} s 
 * @returns 
 */
export function capitalize(s) {
    if (typeof s !== 'string') return ''
    return s.charAt(0).toUpperCase() + s.slice(1)
}

/**
 * 
 * Request a action to be performed by the connected GM
 * 
 *           utilitiesManager.runAsGM({
 *               operation: 'applyActionEffect',
 *               user: game.user.id,
 *               sourceActorId: source.id,
 *               sourceTokenIdL sourceToken.id
 *               targetActorId: target.id,
 *               targetTokenId: token.id,
 *               targetItemId: item.id,
 *               itemUpdate: {'some.path': value}
 *               sourceAction: sourceAction
 *           });
 * 
 * @param {Object} data Requested command data
 */
export async function runAsGM(data = {}) {
    // if GM we skip to the command
    if (game.user.isGM) {
        await runGMCommand(data);
    } else {
        // send data to socket and look for GM to run the command for user
        const dataPacket = {
            requestId: randomID(16),
            ...data
        }
        // Emit a socket event
        await game.socket.emit('system.osric', dataPacket);
    }
}

/**
 * 
 * Process the requested GM Command
 * 
 * @param {*} data Requested command data
 */
export async function processGMCommand(data = {}) {
    const findGM = game.user === game.users.filter((user) => user.isGM && user.active).sort((a, b) => a.id - b.id)[0];
    if (!findGM) {
        ui.notifications.error(`No GM connected to process requested command.`);
    } else {
        if (!game.osric.runAsGMRequestIds[data.requestId]) {

            // console.log("utilities.js processGMCommand", { data });

            // We do this to make sure the command is only run once if more than 
            // one GM is on the server
            game.osric.runAsGMRequestIds[data.requestId] = data.requestId;

            /**
             * "data" is serialized and deserialized so the type is lost.
             * Because of that we just exchange IDs when we need protos/etc 
             * and load them where needed
             * 
             */
            // let source = data.sourceId ? canvas.tokens.get(data.sourceId) : undefined;
            // let target = data.targetId ? canvas.tokens.get(data.targetId) : undefined;

            // const sourceActor = data.sourceActorId ? game.actors.get(data.sourceActorId) : undefined;
            // const targetActor = data.targetActorId ? game.actors.get(data.targetActorId) : undefined;
            // const targetToken = data.targetTokenId ? canvas.tokens.get(data.targetTokenId) : undefined;

            // console.log("utilities.js processGMCommand", { data });

            await runGMCommand(data);
        } else {
            // requestId already processed
            console.log("utilities.js", "processGMCommand", "Unknown asGM request DUPLICATE ", { data });
            ui.notifications.error(`Duplicate asGM request command.`, { permanent: true });
        }
    }

}

/**
 * 
 * Run command as GM, final leg (after sending it to socket or directly executed by GM)
 * 
 * @param {Object} data 
 */
async function runGMCommand(data) {

    debug.log("utilitis.js runGMCommand", { data })

    const sourceActor = data.sourceActorId ? game.actors.get(data.sourceActorId) : undefined;
    const sourceToken = data.sourceTokenId ? canvas.tokens.get(data.sourceTokenId) : undefined;
    const targetActor = data.targetActorId ? game.actors.get(data.targetActorId) : undefined;
    const targetToken = data.targetTokenId ? canvas.tokens.get(data.targetTokenId) : undefined;
    const targetItemId = data.targetItemId ? data.targetItemId : undefined;

    // console.log("utilitis.js runGMCommand", { sourceActor, targetActor, targetToken })
    switch (data.operation) {

        case 'game.party.updateMember':
            if (data.sourceActorId) {
                game.party.updateMember(data.sourceActorId);
            }
            break;

        case 'deleteEmbeddedDocuments':
            if (targetActor && targetItemId) {
                targetActor.deleteEmbeddedDocuments("Item", [targetItemId]);
            } else if (targetToken && targetItemId) {
                targetToken.actor.deleteEmbeddedDocuments("Item", [targetItemId]);
            }
            break;

        case 'createEmbeddedDocuments':
            if (targetActor && data.itemData) {
                await targetActor.createEmbeddedDocuments("Item", [data.itemData]);
            }
            break;

        case "deleteActiveEffect":
            targetToken.actor.deleteEmbeddedDocuments("ActiveEffect", data.effectIds);
            break;

        case "applyActionEffect":
            await effectManager.applyActionEffect(sourceActor, targetToken, data.sourceAction, data.user);
            break;

        case "adjustTargetHealth":
            await setActorHealth(targetToken.actor, data.targetHPresult);
            if (targetToken.hasActiveHUD) canvas.tokens.hud.render();
            break;

        case "unsetFlag":
            await targetToken.document.unsetFlag("osric", data.flag.tag);
            break;

        case "setFlag":
            await targetToken.document.setFlag("osric", data.flag.tag, data.flag.data);
            break;

        case 'itemUpdate':
            let itemToUpdate;
            if (targetActor && targetItemId && data.update) {
                itemToUpdate = await targetActor.getEmbeddedDocument("Item", targetItemId);
                if (itemToUpdate) itemToUpdate.update(data.update);
            } else if (targetToken && targetItemId && data.update) {
                itemToUpdate = await targetToken.actor.getEmbeddedDocument("Item", targetItemId);
                if (itemToUpdate) itemToUpdate.update(data.update);
            }
            break;

        case 'actorUpdate':
            if (targetActor && data.update) {
                await targetActor.update(data.update);
            } else if (targetToken && data.update) {
                await targetToken.actor.update(data.update);
            }
            break;

        case 'partyAddLogEntry':
            if (data.text && game.party?.addLogEntry) {
                await game.party.addLogEntry(data.text);
            }
            break;

        case 'partyShareLootedCoins':
            if (sourceToken && game.party?.shareLootedCoins) {
                game.party.shareLootedCoins(sourceToken);
            }
            break;

        default:
            console.log("utilities.js processGMCommand Unknown asGM/runGMCommand request ", data.operation, { data });
            break;
    };
}

/**
 * 
 * Adjust actor heath accounting for min/max
 * 
 * @param {*} actor 
 * @param {*} adjustment  12 or -12
 */
export function adjustActorHealth(actor, adjustment) {
    // console.log("utilitis.js adjustActorHealth ", { actor, adjustment });

    const nCurrent = parseInt(actor.data.data.attributes.hp.value);
    const nMax = parseInt(actor.data.data.attributes.hp.max);
    const nMin = parseInt(actor.data.data.attributes.hp.min);

    let nNew = nCurrent + parseInt(adjustment);
    if (nNew > nMax) nNew = nMax;
    if (nNew < nMin) nNew = nMin;
    setActorHealth(actor, nNew);
}
/**
 * 
 * Set new health value on token.
 * 
 * @param {*} targetActor  targetActor's health to adjust
 * @param {*} value  The new value of target tokens health
 */
export async function setActorHealth(targetActor, value) {
    // console.log("utilities.js setActorHealth", { targetActor, value });
    await targetActor.update({ "data.attributes.hp.value": value });
    // set status markers for health values
    setHealthStatusMarkers(targetActor);
}
/**
 * 
 * If the actor hp is at min or lower, mark them defeated
 * 
 * @param {*} actorData 
 */
async function setHealthStatusMarkers(targetActor) {
    // console.log("utilities.js setDefeatedStatus", { targetActor });
    let myTokenId = targetActor.token?.id;
    if (!myTokenId) myTokenId = targetActor.getActiveTokens(true)[0]?.id || undefined;
    const thisActorsToken = myTokenId ? canvas?.tokens.get(myTokenId) : undefined;

    if (thisActorsToken) {
        const defeated = targetActor.data.data.attributes.hp.value <= targetActor.data.data.attributes.hp.min;
        const alreadyDown = (thisActorsToken.actor?.effects.find(e => e.getFlag("core", "statusId") === CONFIG.Combat.defeatedStatusId));
        if (game.party?.getMembers().length && !alreadyDown && defeated) {
            game.party.addDefeatedAward(thisActorsToken);
        }
        const status = CONFIG.statusEffects.find(e => e.id === CONFIG.Combat.defeatedStatusId);
        const effect = thisActorsToken.actor && status ? status : CONFIG.controlIcons.defeated;
        // check to see if they need defeated mark or remove defeated mark
        if ((!defeated && alreadyDown) || (defeated && !alreadyDown)) {
            await thisActorsToken.toggleEffect(effect, { overlay: true, active: defeated });
        }
    }
}


/**
 * 
 * @param {Number} slotIndex 
 * @param {String} slotType arcaneSlots or divineSlots
 * @param {Boolean} bValue  Set true or false
 */
export async function memslotSetUse(actor, slotType, slotLevel, slotIndex, bValue) {
    let memSlots = foundry.utils.deepClone(actor.data.data.spellInfo.memorization);
    memSlots[slotType][slotLevel][slotIndex].cast = bValue;
    await actor.update({ "data.spellInfo.memorization": memSlots })
}

/**
 * 
 * @param {String} slotType  arcaneSlots or divineSlots
 * @param {Number} slotIndex 
 * 
 */
export function isMemslotUsed(actor, slotType, slotLevel, slotIndex) {
    // console.log("utilitis.js  isMemslotUsed", { actor, slotType, slotLevel, slotIndex });
    const spellUsed = actor.data.data.spellInfo.memorization[slotType][slotLevel][slotIndex]?.cast || false;
    return spellUsed;
}


/**
 * 
 * Use ammo for weapon (range/thrown)
 * 
 * @param {*} actor 
 * @param {*} weapon 
 * @returns 
 */
export async function useWeaponAmmo(actor, weapon) {
    // console.log("utilities.js useWeaponAmmo", { actor, weapon })
    let itemId = weapon.data.data.resource.itemId;
    if (!itemId) {
        itemId = await dialogGetInventoryItem(actor, `Ammo for ${weapon.name}`, `Select Ammo`);
        weapon.update({ 'data.resource.itemId': itemId });
    }
    if (itemId) {
        let item = actor.items.get(itemId);
        if (item) {
            let itemCount = item.data.data.quantity;
            if (itemCount - 1 >= 0) {
                await item.update({ 'data.quantity': (itemCount - 1) });
                return true;
            }
        }
    }
    return false;
}

/**
 * 
 * Use a charge for an action
 * 
 * @param {*} actor 
 * @param {*} action 
 * @returns 
 */
export async function useActionCharge(actor, itemSource, action) {
    // console.log("utilities.js useActionCharge", { actor, action })
    let actionBundle = itemSource ? foundry.utils.deepClone(itemSource.data.data.actions) : foundry.utils.deepClone(actor.data.data.actions);

    const type = action.resource.type;
    const cost = action.resource.count.cost;
    const max = action.resource.count.max;
    let used = action.resource.count.value;
    let itemId = action.resource.itemId;

    debug.log("utilities.js useActionCharge", { type, cost, max, used, itemId })

    switch (type) {
        case 'charged':
            if ((used + cost) <= max) {
                // console.log("utilities.js useActionCharge itemCount - (used + cost)", (used + cost))
                // console.log("utilities.js useActionCharge itemCount - max", max)
                actionBundle[action.index].resource.count.value = (used + cost);
                itemSource ? await itemSource.update({ "data.actions": actionBundle }) :
                    await actor.update({ "data.actions": actionBundle })
                // console.log("utilities.js useActionCharge TRUE")
                return true;
            } else {
                // no charges left
                return false;
            }
            break;

        case 'item':
            if (!itemId) {
                itemId = await dialogGetInventoryItem(actor, `Resource for ${action.name}`, `Select Resource`);
                actionBundle[action.index].resource.itemId = itemId;
                if (itemSource) {
                    await itemSource.update({ "data.actions": actionBundle })
                } else {
                    await actor.update({ "data.actions": actionBundle });
                }
            }
            // let item = actor.items.get(itemId);
            let item = await actor.getEmbeddedDocument("Item", itemId);
            // console.log("utilities.js useActionCharge item", item)
            if (item) {
                let itemCount = item.data.data.quantity;
                // console.log("utilities.js useActionCharge itemCount", itemCount)
                if ((itemCount - cost) >= 0) {
                    // console.log("utilities.js useActionCharge itemCount - cost", (itemCount - cost))
                    await item.update({ 'data.quantity': (itemCount - cost) });
                    return true;
                } else {
                    return false;
                }
            }
            break;
    }
    // console.log("utilities.js useActionCharge FALSE")
    return false;
}

/**
 * Evaluate a formula to it's total number value
 * @param {String} formula 
 */
export async function evaluateFormulaValue(formula, data = {}) {
    if (formula) {
        let fRoll;
        try {
            // fRoll = new Roll(String(formula), data).roll({ async: false });
            fRoll = await new Roll(String(formula), data).roll({ async: true });
        } catch {
            return 0
        }
        return Math.round(fRoll.total); // round it off
    } else {
        return 0;
    }
}


/**
 * Do somethings when NPC token first placed.
 *  
 * Roll hp using static hp, hp calculation or hitdice
 * 
 * @param {Object} token NPC Token instance
 */
export async function postNPCTokenCreate(token) {
    // wont run this if the npc token already has a .max value
    // if (!token.actor.data.data.attributes.hp.max) {
    const hitdice = String(token.actor.data.data.hitdice);
    const hpCalc = String(token.actor.data.data.hpCalculation);
    const hpStatic = parseInt(token.actor.data.data.attributes.hp.value);
    let formula = "";

    let hp = 0;
    if (hpStatic > 0) {
        // console.log("_postNPCTokenCreate:createToken:hpStatic", { hpStatic });
        hp = hpStatic;
    } else if (hpCalc.length > 0) {
        formula = hpCalc;
        // console.log("_postNPCTokenCreate:createToken:hpCalc", { formula });
    } else if (hitdice.length > 0) {
        const aHitDice = hitdice.match(/^(\d+)(.*)/);
        const sHitDice = aHitDice[1]
        const sRemaining = aHitDice[2];
        formula = sHitDice + "d8" + sRemaining;
        // console.log("_postNPCTokenCreate:createToken:hitdice", { aHitDice, sHitDice, sRemaining, formula });
    }

    // console.log("_postNPCTokenCreate:createToken:formula", { formula });

    if (!hpStatic) {
        const roll = new Roll(formula).roll({ async: false });
        hp = roll.total;
    }
    // at least 1 hp
    hp = Math.max(hp, 1);

    // console.log("_postNPCTokenCreate:createToken:hp", { hp });

    const npcNumberedNames = game.settings.get("osric", "npcNumberedNames");
    let newName = ""
    if (npcNumberedNames) {
        // set NPC name # with random value so they can be called out
        const MaxRandom = 25;
        const npcTokens = token.collection ? token.collection.filter(function (mapObject) { return mapObject?.actor?.type === 'npc' }) : [];
        let randomRange = MaxRandom + npcTokens.length;
        let loops = 0;

        do {
            loops += 1;
            const nNumber = Math.floor(Math.random() * (randomRange + loops)) + 1;
            // if the name contains #XX remove it, happens when you copy/paste a existing npc token
            let sName = token.name.replace(/#\d+/, '');
            sName = `${sName} #${nNumber}`;
            const matchedNPCs = npcTokens.filter(function (npcToken) { return npcToken.name.toLowerCase() === sName.toLowerCase() });
            if (matchedNPCs.length < 1) {
                newName = sName;
            }
            if (loops > 100) {
                newName = `${token.name} #xXxXxX`;
            }
        } while (newName == "");
    } else {
        newName = token.name;
    }

    // if we have a list of damage entries and nothing in actions, create some
    const damageList = token.actor.data.data.damage.match(/(\d+[\-dD]\d+([\-\+]\d+)?)/g);

    console.log("Error in _postNPCTokenCreate: ", { damageList, token })

    if (damageList?.length) {
        if (!token.actor.data.data.actions || token.actor.data.data.actions?.length < 1) {
            actionManager.createActionForNPCToken(token, damageList);
        }
    }

    // set values for updates
    const actorUpdates = {
        "data.attributes.hp.value": hp,
        "data.attributes.hp.max": hp,
        "data.attributes.hp.min": 0,
        "name": newName,
    };
    const tokenUpdates = {
        'name': newName,
    };

    // generate coin formulas when spawning npc
    for (const coin in token.actor.data.data.currency) {
        const formula = token.actor.data.data.currency[coin];
        if (formula) {
            const coinValue = parseInt(await evaluateFormulaValue(formula, null)) || 0;
            actorUpdates[`data.currency.${coin}`] = coinValue;
        }

    }
    // debug.log("utilities.js postNPCTokenCreate", { actorUpdates, tokenUpdates })

    const _timeout1 = setTimeout(async () => await token.update(tokenUpdates), 300);
    // without this I sometimes will see (50%) errors with hud.*
    const _timeout2 = setTimeout(async () => await token.actor.update(actorUpdates), 300);
}

/**
 * 
 * Sort callback function to sort by record.name
 * 
 * @param {*} a 
 * @param {*} b 
 * @returns 
 */
export function sortByRecordName(a, b) {
    const nameA = a.name.toLowerCase();
    const nameB = b.name.toLowerCase();
    if (nameA < nameB) {
        return -1;
    }
    if (nameA > nameB) {
        return 1;
    }
    return 0;
}

/**
 * 
 * Sort callback function to sort by record.level
 * 
 * @param {*} a 
 * @param {*} b 
 * @returns 
 */
export function sortByLevel(a, b) {
    if (a.level < b.level) {
        return -1;
    }
    if (a.level > b.level) {
        return 1;
    }
    return 0;
}

/**
 * 
 * Wrapper function to get item from world or from packs
 * 
 * @param {*} itemId 
 * @returns 
 */
export async function getItem(itemId) {
    let item = getWorldItem(itemId);
    // console.log("utilitiesManager.js getItem 1", { itemId, item });
    // if (!item) item = await getPackItem(itemId);
    // console.log("utilitiesManager.js getItem 2", { itemId, item });
    return item;
}

/**
 * 
 * Get item by name in world or pack file, first match
 * 
 * @param {*} name 
 * @returns 
 */
export async function getItemByName(name) {
    let item = await getWorldItemByName(name);
    // if (!item) item = await getPackItemByName(name);
    return item;
}


/**
 * 
 * Get an item from any pack file
 * 
 * @param {*} itemId 
 * @returns 
 */
export async function getPackItem(itemId) {
    const _getPackItem = async (itemId) => {
        let matchedItem;
        for (const foundItem of game.osric.library.allItems) {
            if (foundItem.id === itemId) {
                matchedItem = await foundItem.pack.getDocument(itemId);
                break;
            }
        }
        return matchedItem;
    }
    const item = await _getPackItem(itemId);

    // console.log("utilitiesManager.js getPackItem 1", { itemId, item });
    return item;
}

/**
 * 
 * Get an item in the Campaign local
 * 
 * @param {*} itemId 
 * @returns 
 */
export function getWorldItem(itemId) {
    const item = game.items.get(itemId);
    // console.log("utilitiesManager.js getWorldItem 1", { itemId, item });
    return item;
}

/**
 * 
 * Get a item by name from pack files
 * 
 * @param {*} name 
 * @returns 
 */
export async function getPackItemByName(name) {
    const _getPackItemEntry = async (name) => {
        let matchedItem;
        for (const foundItem of game.osric.library.allItems) {
            if (foundItem.name === name) {
                matchedItem = await foundItem.pack.getDocument(foundItem.id);
                break;
            }
        }
        return matchedItem;
    }
    const item = await _getPackItemEntry(name);
    return item;
}

/**
 * 
 * Get a item from world files by name
 * 
 * @param {*} name 
 * @returns 
 */
export async function getWorldItemByName(name) {
    const items = await game.items.filter(a => { return a.name === name });
    const item = items[0] ? item[0] : undefined
    return item;
}

/**
 * Function to allow refresh of library data, used by modules
 */
export async function initializeLibrary() {
    await initLibrary.default();
}

/**
 * 
 * Get folder record or create one to match name/type.
 * 
 * @param {String} folderName "Dropped NPCs"
 * @param {String} type "Actor" or "Item" .etc
 * @param {String} sort "a" for auto, "m" for manual
 * @param {Number} sortNumber "0"
 * @returns Folder
 */
export async function getFolder(folderName, type, sort = 'a', sortNumber = 0) {
    let folder;
    // const folderList = game.folders.filter(a => { a.name === folderName && a.type == type });
    const foundFolder = game.folders.getName(folderName);
    // console.log("utilitiesManager.js getFolder 1", { foundFolder })
    if (foundFolder) {
        // console.log("utilitiesManager.js getFolder 2", { foundFolder })
        folder = foundFolder;
    } else {
        let folderData = {
            name: folderName,
            type: type,
            sorting: "a",
            sort: 0,
        };
        const rootFolder = await Folder.implementation.create(folderData);
        // console.log("utilitiesManager.js getFolder 3", { rootFolder })
        folder = rootFolder;
    }

    // console.log("utilitiesManager.js getFolder", { folder })
    return folder;
}
/**
 * 
 *  Clear save Cache
 * 
 * @param {Actor} sourceActor 
 * @param {Token} targetToken 
 */
export async function deleteSaveCache(targetToken) {
    await runAsGM({
        operation: "unsetFlag",
        user: game.user.id,
        targetTokenId: targetToken.id,
        targetActorId: targetToken.actor.id,
        // sourceActorId: sourceActor.id,
        flag: {
            tag: 'saveCache',
        }
    });
}

/**
 * 
 * Set the saveCache for follow up spell damage reductions
 * 
 * @param {Actor} sourceActor 
 * @param {Token} targetToken 
 */
export async function setSaveCache(sourceActor, targetToken) {
    await runAsGM({
        operation: "setFlag",
        user: game.user.id,
        targetTokenId: targetToken.id,
        targetActorId: targetToken.actor.id,
        sourceActorId: sourceActor.id,
        flag: {
            tag: 'saveCache',
            data: { save: 'halve', sourceId: sourceActor.id }
        }
    });
}

/**
 * 
 * prompt dialog for a quantity of something
 * 
 * @param {*} mincount 
 * @param {*} maxcount 
 * @param {*} question 
 * @param {*} title 
 * @param {*} options 
 * @returns 
 */
export async function quantityDialog(mincount = 0, maxcount = 1, question = 'Take how many?', title = 'Taking', confirmLabel = 'Take', cancelLabel = 'Leave', options = {}) {

    debug.log("utilities.js quantityDialog", { mincount, maxcount });

    const content = await renderTemplate("systems/osric/templates/dialogs/dialog-quantity.hbs", {
        question,
        mincount,
        maxcount,
    });

    const _onDialogSubmit = (html) => {
        const form = html[0].querySelector("form");
        let quantity = 0;
        quantity = form.quantity.value
        if (quantity < mincount) quantity = mincount;
        if (quantity > maxcount) quantity = maxcount;

        return parseInt(quantity);
    }

    return new Promise(resolve => {
        new Dialog({
            title,
            content,
            buttons: {
                submit: {
                    label: confirmLabel,
                    callback: html => resolve(_onDialogSubmit(html))
                },
                cancel: {
                    label: cancelLabel,
                    callback: html => resolve(null)
                }
            },
            close: () => resolve(null)
        }, options).render(true);
    });
}

/**
 * 
 * prompt a confirmation dialog
 * 
 * @param {*} question 
 * @param {*} title 
 * @param {*} options 
 * @returns 
 */
export async function confirmDialog(question = `<p>Are you sure?</p>`, title = 'Confirmation', options = {}) {
    // debug.log("utilities.js confirmDialog", { title, question });
    return Dialog.confirm({
        title: title,
        content: question,
        yes: () => { return true },
        no: () => { return false },
    });
}

/**
 * 
 * Send generic chat message with minimal requirements
 * 
 * @param {*} speaker  ChatMessage.getSpeaker({ actor: this.actor })
 * @param {*} title 
 * @param {*} message 
 */
export function chatMessage(speaker, title = `Message`, message = `Forgot something...`) {
    let chatData = {
        title: title,
        content: `<div><h2>${title}</h2></div>    
               <div>${message}</div>`,
        user: game.user.id,
        speaker: speaker,
        type: game.osric.const.CHAT_MESSAGE_TYPES.OTHER,
    };
    //use user current setting? game.settings.get("core", "rollMode") 
    // ChatMessage.applyRollMode(chatData, 'selfroll')
    ChatMessage.create(chatData);
}

/**
 * 
 * Get a situational modifer value
 * 
 * @param {*} min 
 * @param {*} max 
 * @param {*} defmod Default modifier value
 * @param {*} question 
 * @param {*} title 
 * @param {*} options 
 * @returns Number
 */
export async function getSituationalDialog(min = 0, max = 1, defmod = 0, question = 'Situational Modifier:', title = 'Modifier', options = {}) {

    const content = await renderTemplate("systems/osric/templates/dialogs/dialog-situational-modifier.hbs", {
        question,
        min,
        max,
        defmod,
        CONFIG,
    });

    const _onDialogSubmit = (html) => {
        const form = html[0].querySelector("form");
        let modifier = 0;
        modifier = parseInt(form.modifier.value);
        if (isNaN(modifier)) modifier = 0;
        if (modifier < min) modifier = min;
        if (modifier > max) modifier = max;

        return { mod: modifier, rollMode: form.rollMode.value };
    }

    return new Promise(resolve => {
        new Dialog({
            title,
            content,
            buttons: {
                submit: {
                    label: 'Apply',
                    callback: html => resolve(_onDialogSubmit(html))
                },
                cancel: {
                    label: 'None',
                    callback: html => resolve(_onDialogSubmit(html))
                }
            },
            close: () => resolve({ mod: undefined, rollMode: undefined })
        }, options).render(true);
    });
}

/**
 * 
 * Select a item in actor's inventory and return itemId of selected
 * 
 * @param {*} actor 
 * @param {*} question 
 * @param {*} title 
 * @param {*} options 
 * @returns 
 */
export async function dialogGetInventoryItem(actor, question = 'Select Item Resource', title = 'Resource Selection', options = {}) {

    const content = await renderTemplate("systems/osric/templates/dialogs/dialog-inventory-item.hbs", {
        actor,
        title,
        question,
        CONFIG,
    });

    const _onDialogSubmit = (html) => {
        const form = html[0].querySelector("form");
        const itemId = form.inventorySelect.value || undefined;
        return itemId;
    }

    return new Promise(resolve => {
        new Dialog({
            title,
            content,
            buttons: {
                submit: {
                    label: 'Select',
                    callback: html => resolve(_onDialogSubmit(html))
                },
                // cancel: {
                //     label: 'None',
                //     callback: html => resolve(_onDialogSubmit(html))
                // }
            },
            close: () => resolve(undefined)
        }, options).render(true);
    });
}