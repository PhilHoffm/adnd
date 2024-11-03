import { ARS } from './config.js';
import * as effectManager from './effect/effects.js';
import { ARSActionGroup, createActionForNPCToken } from './action/action.js';
import * as initLibrary from './library.js';
import * as dialogManager from './dialog.js';
import { ARSCharacterSheet } from './actor/actor-sheet-character.js';
import { ARSNPCSheet } from './actor/actor-sheet-npc.js';

import * as debug from './debug.js';
import { CombatManager } from './combat/combat.js';
import { ARSPsionics } from './psionics/psionics.js';

/**
 *
 * Capitalize string
 *
 * @param {*} s
 * @returns
 */
export function capitalize(s) {
    if (typeof s !== 'string') return '';
    return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 *
 * Request a action to be performed by the connected GM
 *
 *           utilitiesManager.runAsGM({
 *               operation: 'applyActionEffect',
 *               user: game.user.id,
 *               sourceActorId: source.id,
 *               sourceTokenId: sourceToken.id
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
            requestId: foundry.utils.randomID(16),
            type: 'runAsGM',
            ...data,
        };
        // Emit a socket event
        console.trace('runAsGM', { data, dataPacket });
        await game.socket.emit('system.ars', dataPacket);
    }
}

/**
 *
 * Process the requested GM Command
 *
 * @param {*} data Requested command data
 */
export async function processGMCommand(data = {}) {
    const findGM = game.users.activeGM;
    console.trace('processGMCommand', { data, findGM });
    if (!findGM) {
        ui.notifications.error(`No GM connected to process requested command.`);
        console.trace('processGMCommand No GM connected to process requested command.');
    }
    // check to see if the GM we found is the person we've emit'd to and if so run command.
    else if (findGM.id === game.user.id) {
        if (!game.ars.runAsGMRequestIds[data.requestId]) {
            // console.log("utilities.js processGMCommand", { data });

            // We do this to make sure the command is only run once if more than
            // one GM is on the server
            game.ars.runAsGMRequestIds[data.requestId] = data.requestId;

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
            console.log('utilities.js', 'processGMCommand', 'Unknown asGM request DUPLICATE ', { data });
            ui.notifications.error(`Duplicate asGM request command.`, {
                permanent: true,
            });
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
    console.log('utilitis.js runGMCommand', { data });

    // const sourceActor = data.sourceActorId ? game.actors.get(data.sourceActorId) : undefined;
    const sourceActor = data.sourceActorUuid ? await fromUuid(data.sourceActorUuid) : game.actors.get(data.sourceActorId);

    const sourceToken = data.sourceTokenId ? canvas.tokens.get(data.sourceTokenId) : undefined;
    const targetActor = data.targetActorUuid ? await fromUuid(data.targetActorUuid) : game.actors.get(data.targetActorId);
    const targetToken = data.targetTokenId ? canvas.tokens.get(data.targetTokenId) : undefined;
    const targetItemId = data.targetItemId ? data.targetItemId : undefined;
    const targetItemUuid = data.sourceItem ? data.sourceItem : undefined;
    const combatTracker = data.combatTrackerId ? game.combats.get(data.combatTrackerId) : undefined;

    // console.log("utilitis.js runGMCommand", { sourceActor, sourceToken, targetActor, targetToken, targetItemId })
    switch (data.operation) {
        // case 'game.party.updateMember':
        //     if (data.sourceActorId) {
        //         game.party.updateMember(data.sourceActorId);
        //     }
        //     break;

        case 'deleteEmbeddedDocuments':
            if (targetToken && targetItemId) {
                targetToken.actor.deleteEmbeddedDocuments('Item', [targetItemId], { hideChanges: true });
            } else if (targetActor && targetItemId) {
                targetActor.deleteEmbeddedDocuments('Item', [targetItemId], {
                    hideChanges: true,
                });
            }
            break;

        case 'createEmbeddedDocuments':
            if (targetActor && data.itemData) {
                await targetActor.createEmbeddedDocuments('Item', [data.itemData], { hideChanges: true, skipCombine: true });
            }
            break;

        case 'deleteActiveEffect':
            await targetToken.actor.deleteEmbeddedDocuments('ActiveEffect', data.effectIds);
            break;

        case 'applyActionEffect':
            await effectManager.applyActionEffect(
                sourceToken ? sourceToken.actor : sourceActor,
                targetToken,
                data.sourceAction,
                data.user
            );
            break;

        case 'applyActionEffect-Item':
            if (targetItemUuid) {
                const item = fromUuidSync(targetItemUuid);
                if (item) {
                    await effectManager.applyActionEffect(item, undefined, data.sourceAction, data.user);
                }
            }
            break;

        case 'adjustTargetHealth':
            await setActorHealth(targetActor ? targetActor : targetToken.actor, data.targetHPresult);
            if (targetToken?.hasActiveHUD) canvas.tokens.hud.render();
            break;

        case 'adjustTargetPSP':
            await setActorPSP(targetActor ? targetActor : targetToken.actor, data.dmgType, data.dmgAdjustment);
            if (targetToken?.hasActiveHUD) canvas.tokens.hud.render();
            break;

        case 'unsetFlag':
            await targetToken.document.unsetFlag('world', data.flag.tag);
            break;

        case 'setFlag':
            await targetToken.document.setFlag('world', data.flag.tag, data.flag.data);
            break;

        case 'setCombatTrackerFlag':
            if (combatTracker) await combatTracker.setFlag('ars', data.flag.tag, data.flag.data);
            break;

        case 'itemUpdate':
            let itemToUpdate;
            if (targetToken && targetItemId && data.update) {
                itemToUpdate = await targetToken.actor.getEmbeddedDocument('Item', targetItemId);
                if (itemToUpdate) itemToUpdate.update(data.update);
            } else if (targetActor && targetItemId && data.update) {
                itemToUpdate = await targetActor.getEmbeddedDocument('Item', targetItemId);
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

        // case 'partyShareLootedCoins':
        //     if (sourceToken && game.party?.shareLootedCoins) {
        //         game.party.shareLootedCoins(sourceToken);
        //     }
        //     break;

        default:
            console.log('utilities.js processGMCommand Unknown asGM/runGMCommand request ', data.operation, { data });
            break;
    }
}

/**
 *
 * Adjust actor heath accounting for min/max
 *
 * @param {*} actor
 * @param {*} adjustment  12 or -12
 */
export function adjustActorHealth(actor, adjustment) {
    console.log('utilitis.js adjustActorHealth ', { actor, adjustment });

    const nCurrent = parseInt(actor.system.attributes.hp.value);
    const nMax = parseInt(actor.system.attributes.hp.max);
    const nMin = parseInt(actor.system.attributes.hp.min);

    // console.log("utilitis.js adjustActorHealth ", { actor, adjustment, nCurrent, nMax, nMin });

    const nNew = Math.clamp(nCurrent + parseInt(adjustment), nMin, nMax);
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
    console.log('utilities.js setActorHealth', { targetActor, value });
    await targetActor.update({ 'system.attributes.hp.value': value });
    // set status markers for health values
    // setHealthStatusMarkers(targetActor);
    // moved to _update() in actor.js
}

/**
 *
 * Set psp value on token.
 *
 * @param {*} targetActor  targetActor's health to adjust
 * @param {*} value  The new value of target tokens health
 */
export async function setActorPSP(targetActor, dmgType, pspAdjustment) {
    console.log('utilities.js setActorPSP', { targetActor, dmgType, pspAdjustment });

    if (isNaN(pspAdjustment)) {
        console.log('not a valid number');
        return;
    }

    const usePsionicsV1 = game.settings.get('ars', 'usePsionicsV1');
    const newPsp = Math.max(0, targetActor.system.psionics.psp.value - pspAdjustment);
    const pspPspAttack = Math.max(0, targetActor.totalPsionicAttackStrength - pspAdjustment);
    const newPspDefense = Math.max(0, targetActor.totalPsionicDefenseStrength - pspAdjustment);
    const pathPsp = 'system.psionics.psp.value';
    const pathPspAttack = 'system.psionics.pspattack.value';
    const pathPspDefense = 'system.psionics.pspdefense.value';

    // intBase = Math.max(0, intScore - 12);
    if (usePsionicsV1) {
        const bothPspPools = dmgType === 'psp';
        if (bothPspPools) targetActor.update({ [pathPspAttack]: pspPspAttack, [pathPspDefense]: newPspDefense });
        else if (dmgType == 'pspattack') targetActor.update({ [pathPspAttack]: pspPspAttack });
        else if (dmgType == 'pspdefense') targetActor.update({ [pathPspDefense]: newPspDefense });
    } else {
        targetActor.update({ [pathPsp]: newPsp });
    }
}

/**
 *
 * If the actor hp is at min or lower, mark them defeated
 *
 * @param {*} actorData
 */
export async function setHealthStatusMarkers(targetActor) {
    console.log('utilities.js setHealthStatusMarkers', { targetActor });
    // need token object, not token document
    const token = targetActor.getToken()?.object;
    if (token) {
        // console.log("utilities.js setHealthStatusMarkers", { token });
        const optionNegativeHP = game.settings.get('ars', 'optionNegativeHP');
        const isDead =
            optionNegativeHP && targetActor.type == 'character'
                ? targetActor.system.attributes.hp.value <= targetActor.system.attributes.hp.min
                : targetActor.system.attributes.hp.value <= 0;
        const isUnconscious = !isDead && optionNegativeHP ? targetActor.system.attributes.hp.value <= 0 : false;
        const hasDeathStatus = token.actor.hasStatusEffect('dead');
        const hasUnconsciousStatus = token.actor.hasStatusEffect('dying');
        // find dead status
        const statusDead = CONFIG.statusEffects.find((e) => e.id === 'dead');
        // const effectDead = token.actor && statusDead ? statusDead : CONFIG.controlIcons.defeated;
        const statusUnconscious = CONFIG.statusEffects.find((e) => e.id === 'dying');
        // const effectUnconscious = token.actor && statusUnconscious ? statusUnconscious : undefined;

        // check to see if they need dead mark or remove dead mark
        // if ((!dead && alreadyDown) || (dead && !alreadyDown)) {
        if ((!hasUnconsciousStatus && isUnconscious) || (hasUnconsciousStatus && !isUnconscious)) {
            await token.actor.toggleStatusEffect('dying', {
                overlay: isUnconscious,
                active: isUnconscious,
            });
        }

        if ((!hasDeathStatus && isDead) || (hasDeathStatus && !isDead)) {
            await token.actor.toggleStatusEffect('dead', { overlay: isDead, active: isDead });
        }
        // if (hasDeathStatus && isDead) {
        //     // dont need to add it, we have it already
        // } else {
        //     await token.toggleEffect(effect, {
        //         overlay: defeated,
        //         active: defeated,
        //     });
        // }
        // }
    }
}

/**
 *
 * @param {Number} slotIndex
 * @param {String} slotType arcaneSlots or divineSlots
 * @param {Boolean} bValue  Set true or false
 */
export async function memslotSetUse(actor, slotType, slotLevel, slotIndex, bValue) {
    let memSlots = foundry.utils.deepClone(actor.system.spellInfo.memorization);
    memSlots[slotType][slotLevel][slotIndex].cast = bValue;
    await actor.update({ 'system.spellInfo.memorization': memSlots });
}

/**
 *
 * @param {String} slotType  arcaneSlots or divineSlots
 * @param {Number} slotIndex
 *
 */
export function isMemslotUsed(actor, slotType, slotLevel, slotIndex) {
    // console.log("utilitis.js  isMemslotUsed", { actor, slotType, slotLevel, slotIndex });
    const spellUsed = actor.system.spellInfo.memorization[slotType][slotLevel][slotIndex]?.cast || false;
    return spellUsed;
}

// not sure we need this
// /**
//  * Return ammo remaining for weapon
//  *
//  * @param {*} actor
//  * @param {*} weapon
//  * @returns
//  */
// export async function getAmmoRemaining(actor, weapon) {
//     let itemId = weapon.system.resource.itemId;
//     if (!itemId) {
//         // itemId = await dialogManager.getInventoryItem(
//         //     actor,
//         //     `Ammo for ${weapon.name}`,
//         //     `Select Ammo`,
//         //     { inventory: actor.weapons }
//         // );
//         if (!itemId) return 0; // If no item id found, assume no ammo left
//     }
//     if (itemId) {
//         // let item = actor.items.get(itemId);
//         let item = actor.getEmbeddedDocument("Item", itemId);
//         if (item) {
//             return item.system.quantity;
//         }
//     }
//     return 0; // Default return value indicating no ammo left
// }

/**
 * Use ammo from a weapon. If ammo runs out, prompts user to select a new ammo item.
 *
 * @param {Object} actor - The actor entity using the weapon.
 * @param {Object} weapon - The weapon entity from which ammo is being used.
 * @returns {Promise<boolean>} - Returns true if ammo was successfully used, false otherwise.
 */
export async function useWeaponAmmo(actor, weapon) {
    if (!game.ars.config.ammoAttacks.includes(weapon.system.attack.type)) return true;
    try {
        // if weapon has ammo set to infinite yeap out
        if (weapon.system?.attributes?.infiniteammo) {
            return true;
        }

        // Use optional chaining to ensure there's no error if weapon is undefined.
        const ammoItem = weapon?.ammo;

        // Determine the quantity of the current ammo item.
        const ammoQuantity = ammoItem ? ammoItem.system.quantity : 0;

        // Check if there's a valid ammo item with non-zero quantity.
        if (ammoItem && ammoQuantity > 0) {
            await adjustAmmoQuantity(ammoItem, ammoQuantity);
            return true;
        }

        // If no ammo or quantity is zero, prompt user to select a new ammo item.
        const newAmmoItemId = await promptForAmmoSelection(actor, weapon);
        if (!newAmmoItemId) return false;

        // Update weapon with new ammo item's ID.
        await weapon.update({ 'system.resource.itemId': newAmmoItemId });

        // Recursively call this function to handle the newly set ammo.
        return await useWeaponAmmo(actor, weapon);
    } catch (error) {
        console.error('Error in useWeaponAmmo function:', error);
        return false;
    }
}

/**
 * Prompt the user to select a new ammo item from their inventory.
 *
 * @param {Object} actor - The actor entity in need of new ammo.
 * @param {Object} weapon - The weapon entity requiring ammo.
 * @returns {Promise<string|null>} - Returns the ID of the selected ammo item or null if none was chosen.
 */
async function promptForAmmoSelection(actor, weapon) {
    return dialogManager.getInventoryItem(actor, `Ammo for ${weapon.name}`, `Select Ammo`, { inventory: actor.weapons });
}

/**
 * Adjust the quantity of a given ammo item.
 *
 * @param {Object} ammoItem - The ammo item whose quantity needs to be adjusted.
 * @param {number} currentQuantity - The current quantity of the ammo item.
 */
async function adjustAmmoQuantity(ammoItem, currentQuantity) {
    // If there's more than one ammo item left, decrease its quantity.
    if (currentQuantity - 1 >= 0) {
        await ammoItem.update({ 'system.quantity': currentQuantity - 1 });
    } else {
        // If no ammo is left, remove the ammo item from the weapon.
        // await ammoItem.update({ 'system.resource.-=itemId': null });
        await ammoItem.update({ 'system.resource.itemId': '' });
    }
}

/**
 * Return charges remaining for action
 *
 * @param {*} actor
 * @param {*} itemSource
 * @param {*} action
 * @returns
 */
export function getActionCharges(actor, itemSource, action) {
    if (!actor || !action) return 0;
    const type = action.resource.type;
    const cost = action.resource.count.cost;
    const max = Number.isInteger(action.resource.count.max)
        ? action.resource.count.max
        : evaluateFormulaValueSync(action.resource.count.max, actor.getRollData());
    let used = parseInt(action.resource.count.value);
    const remaining = max - used;
    const remainingUses = Math.floor(remaining / cost);
    let itemId = action.resource.itemId;

    switch (type) {
        case 'charged':
            return remainingUses;

        case 'item':
        case 'powered':
            if (!itemId && type !== 'powered') {
                if (!itemId) return 0;
            } else if (!itemId && type === 'powered' && itemSource) {
                itemId = itemSource.id;
            }
            let item = actor.getEmbeddedDocument('Item', itemId);
            if (!item && itemSource && type === 'powered') item = itemSource;

            if (item) {
                if (type === 'item') {
                    const itemCount = item.system.quantity;
                    const itemCountUses = Math.floor(itemCount / cost);
                    return itemCountUses;
                } else if (type === 'powered' && item.system.charges) {
                    const poweredUsed = item.system.charges.value;
                    const maxCount = item.system.charges.max;
                    const poweredRemaining = maxCount - poweredUsed;
                    const powerRemainingUses = Math.floor(poweredRemaining / cost);
                    return powerRemainingUses;
                }
            } else {
                return 0;
            }
            break;

        default:
            return 0;
    }
    return 0;
}

/**
 *
 * Use a charge for an action
 *
 * @param {*} actor
 * @param {*} action
 * @returns
 */
export async function useActionCharge(actor, action, itemSource) {
    // console.trace('utilities.js useActionCharge', { actor, action, itemSource });

    if (!game.ars.config.chargedActions.includes(action.type) || action.resource.type == 'none') return true;

    const type = action.resource.type;
    const cost = action.resource.count.cost;
    const max = Number.isInteger(action.resource.count.max)
        ? action.resource.count.max
        : await evaluateFormulaValue(action.resource.count.max, actor.getRollData());
    let used = parseInt(action.resource.count.value);
    let itemId = action.resource.itemId;

    console.log('utilities.js useActionCharge', {
        type,
        cost,
        max,
        used,
        itemId,
    });

    switch (type) {
        case 'charged':
            if (used + cost <= max) {
                action.resource.count.value = used + cost;
                if (!action.resource.trackTime) action.resource.trackTime = game.time.worldTime;
                await action.parentGroup.save();
                return true;
            } else {
                // no charges left
                return false;
            }
            break;

        case 'item':
        case 'powered':
            if (!itemId && type !== 'powered') {
                if ((['potion'].includes(action.source.type) || action.source.isScroll) && action.source.system.quantity) {
                    itemId = action.source.id;
                }
                // if still no itemId prompt
                if (!itemId) {
                    itemId = await dialogManager.getInventoryItem(actor, `Resource for ${action.name}`, `Select Resource`);
                }
                if (!itemId) return false;
                action.resource.itemId = itemId;
                await action.parentGroup.save();
            } else if (!itemId && type === 'powered' && action.source) {
                action.resource.itemId = action.source.id;
                await action.parentGroup.save();
            }
            let item = await actor.getEmbeddedDocument('Item', itemId);
            if (!item && action.source && type === 'powered') item = action.source;

            if (item) {
                if (type === 'item') {
                    let itemCount = item.system.quantity;
                    if (itemCount - cost >= 0) {
                        await item.update({
                            'system.quantity': itemCount - cost,
                        });
                        return true;
                    } else {
                        // no more left, remove this item so next time it prompts to select
                        if (itemCount <= 0) {
                            action.resource.itemId = '';
                            await action.parentGroup.save();
                        }
                        return false;
                    }
                } else if (type === 'powered') {
                    // we use charges from another item to power this action
                    let poweredUsed = item.system.charges.value;
                    let maxCount = item.system.charges.max;
                    if (poweredUsed + cost <= maxCount) {
                        const newUsed = poweredUsed + cost;
                        await item.update({ 'system.charges.value': newUsed });
                        return true;
                    } else {
                        return false;
                    }
                }
            } else {
                ui.notifications.error(
                    `Unable to find the object associated with this power. Check the action->resource section and verify the item is set correctly. `
                );
            }
            break;
    }
    // action.parentGroup.save();
    // console.log("utilities.js useActionCharge FALSE")
    return false;
}

/**
 * Evaluate a formula to it's total number value, async
 * @param {String} formula
 * @param {*} data
 * @param {*} options
 * @returns
 */
export async function evaluateFormulaValue(formula, data = {}, options = {}) {
    // console.log('utilities.js evaluateFormulaValueAsync', { formula, data });
    if (formula) {
        let fRoll;
        try {
            fRoll = await new Roll(String(formula), data).evaluate();
            // console.log("utilities.js evaluateFormulaValue 2", { formula, data, fRoll });
        } catch (err) {
            console.warn('utilities.js evaluateFormulaValueAsync formula process error', { err, formula, data, options });
            return 0;
        }

        // console.log("utilities.js evaluateFormulaValue 1", { fRoll });
        if (options && options.showRoll) {
            if (game.dice3d) await game.dice3d.showForRoll(fRoll, game.user, true);
        }
        return fRoll.total; // round it off
    } else {
        // console.log("utilities.js evaluateFormulaValue NOT FORMULA PASSED");
        return 0;
    }
}

/**
 *
 * Eval a formula w/o async
 *
 * @param {*} formula
 * @param {*} RollData
 * @returns
 */
export function evaluateFormulaValueSync(formula, data = {}, options = {}) {
    // console.log("utilities.js evaluateFormulaValue 1", { formula, data });
    if (formula) {
        let fRoll;
        try {
            fRoll = new Roll(String(formula), data).evaluateSync();
        } catch (err) {
            // console.trace();
            console.warn('utilities.js evaluateFormulaValue formula process', { err, data, formula, options });
            return 0;
        }
        if (options && options.showRoll) {
            if (game.dice3d) game.dice3d.showForRoll(fRoll, game.user, false);
        }
        return fRoll.total;
    } else {
        // console.log("utilities.js evaluateFormulaValue NO FORMULA PASSED");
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
    // if (!token.actor.system.attributes.hp.max) {
    const hitdice = String(token.actor.system.hitdice);
    const hpCalc = String(token.actor.system.hpCalculation);
    const hpStatic = parseInt(token.actor.system.attributes.hp.value);
    let formula = '';

    let hp = 0;
    if (hpStatic > 0) {
        hp = hpStatic;
    } else if (hpCalc.length > 0) {
        formula = hpCalc;
    } else if (hitdice.length > 0) {
        try {
            const aHitDice = hitdice.match(/^(\d+)(.*)/);
            const sHitDice = aHitDice[1];
            const sRemaining = aHitDice[2];
            formula = sHitDice + 'd8' + sRemaining;
        } catch (err) {
            ui.notifications.error(`Error in utilities.js postNPCTokenCreate() ${err}`);
        }
    }

    if (!hpStatic) {
        const roll = await new Roll(formula).evaluate();
        hp = roll.total;
    }
    // at least 1 hp
    hp = Math.max(hp, 1);

    console.log('_postNPCTokenCreate:createToken:hp', { hp });

    const npcNumberedNames = game.settings.get('ars', 'npcNumberedNames');
    let newName = '';
    if (npcNumberedNames) {
        // set NPC name # with random value so they can be called out
        const MaxRandom = 25;
        const npcTokens = token.collection
            ? token.collection.filter(function (mapObject) {
                  return mapObject?.actor?.type === 'npc';
              })
            : [];
        let randomRange = MaxRandom + npcTokens.length;
        let loops = 0;

        do {
            loops += 1;
            const nNumber = Math.floor(Math.random() * (randomRange + loops)) + 1;
            // if the name contains #XX remove it, happens when you copy/paste a existing npc token
            let sName = token.name.replace(/#\d+/, '');
            sName = `${sName} #${nNumber}`;
            const matchedNPCs = npcTokens.filter(function (npcToken) {
                return npcToken.name.toLowerCase() === sName.toLowerCase();
            });
            if (matchedNPCs.length < 1) {
                newName = sName;
            }
            if (loops > 100) {
                newName = `${token.name} #xXxXxX`;
            }
        } while (newName == '');
    } else {
        newName = token.name;
    }

    // if we have a list of damage entries and nothing in actions or no weapons, create some
    try {
        const damageList = token.actor.system.damage.match(/(\d+[\-dD]\d+([\-\+]\d+)?)/g);
        // token.actor.weapons
        // if (damageList?.length && token.actor.system?.weapons?.length < 1) {
        if (damageList?.length && token.actor?.weapons?.length < 1) {
            if (!token.actor.system.actionGroups || token.actor.system.actionGroups?.length < 1) {
                await createActionForNPCToken(token, damageList);
            }
        }
    } catch (err) {
        ui.notifications.error(`Error in utilities.js postNPCTokenCreate() ${err}`);
    }

    // calculate size when dropped.
    const protoSizeWidth = token.actor.prototypeToken.width;
    const protoSizeHeight = token.actor.prototypeToken.height;
    const customSettingSize = protoSizeHeight != 1 || protoSizeWidth != 1;
    console.log('_postNPCTokenCreate:createToken:hp', { token, protoSizeHeight, protoSizeWidth, hp }, protoSizeHeight != 1);
    const sizeSetting = ARS.tokenSizeMapping[token.actor.system.attributes.size] ?? 1;

    /**
     * do this so we can calculate xp at drop time with current hp for older systems
     *
     * 15+(@system.attributes.hp.max*100) would be 15+maxHP*100 and when killed granted to party xp
     *
     */
    const rollData =
        foundry.utils.mergeObject(token.actor.getRollData(), {
            // system: {
            attributes: {
                hp: { max: hp },
            },
            // }
        }) || 0;

    const xpTotal = await evaluateFormulaValue(token.actor.system.xp.value, rollData);

    console.log('utilities.js postNPCTokenCreate', { rollData, xpTotal }, token.actor.system.xp.value);

    // set values for updates
    const actorUpdates = {
        'system.attributes.hp.value': hp,
        'system.attributes.hp.max': hp,
        'system.attributes.hp.min': 0,
        'system.xp.value': xpTotal,
        name: newName,
    };
    const tokenUpdates = {
        name: newName,
        width: customSettingSize ? protoSizeWidth : sizeSetting,
        height: customSettingSize ? protoSizeHeight : sizeSetting,
        'xp.value': xpTotal,
    };

    // generate coin formulas when spawning npc
    for (const coin in token.actor.system.currency) {
        const formula = token.actor.system.currency[coin];
        if (formula) {
            const coinValue = parseInt(await evaluateFormulaValue(formula, null)) || 0;
            // actorUpdates[`system.currency.${coin}`] = coinValue;
            token.actor.giveSpecificCurrency(coinValue, coin);
        }
    }
    // console.log("utilities.js postNPCTokenCreate", { actorUpdates, tokenUpdates })
    // use this for token update instead?
    Hooks.call('arsUpdateToken', this, token, tokenUpdates, 300);
    Hooks.call('arsUpdateActor', token.actor, actorUpdates);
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
    if (a?.name && b?.name) {
        const nameA = a.name.toLowerCase();
        const nameB = b.name.toLowerCase();
        if (nameA < nameB) {
            return -1;
        }
        if (nameA > nameB) {
            return 1;
        }
    }
    return 0;
}

/**
 *
 * Sort by the item.data.sort value
 *
 * @param {*} a
 * @param {*} b
 * @returns
 */
export function sortBySort(a, b) {
    const nameA = a.sort;
    const nameB = b.sort;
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
    // look for item in world first
    let item = getWorldItem(itemId);
    // if not in world, find in packs
    if (!item) item = await getPackItem(itemId);
    return item;
}

/**
 *
 * Get item by name in world or pack file, first match
 *
 * @param {*} name
 * @returns
 */
// export function getItemByName(name) {
//     let item = getWorldItemByName(name);
//     if (!item) item = getPackItemByName(name);
//     return item;
// }

/**
 *
 * Get an item from any pack file
 *
 * @param {*} itemId
 * @returns
 */
export async function getPackItem(itemId) {
    let item;
    const allItemPacks = game.packs.filter((i) => i.metadata.type === 'Item');
    // console.log('utilities.js getPackItem', { allItemPacks });
    for (const pack of allItemPacks) {
        const foundItem = await game.packs.get(pack.collection).getDocument(itemId);
        if (foundItem) {
            if (game.user.isGM || pack.visible) {
                item = foundItem;
            }
            break;
        }
    }
    // const itemIdx = game.ars.library.packs.itemsIndex.find((item) => item.id == `_${itemId}`);
    // const item = fromUuidSync(itemIdx.uuid);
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
// export function getPackItemByName(name) {
//     return game.ars.library.packs.items.find((entry) => entry.name.toLowerCase() === name.toLowerCase());
// }

/**
 *
 * Get a item from world files by name
 *
 * @param {*} name
 * @returns
 */
export function getWorldItemByName(name) {
    return game.items.getName(name);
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
            sorting: 'a',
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
        operation: 'unsetFlag',
        user: game.user.id,
        targetTokenId: targetToken.id,
        targetActorId: targetToken.actor.id,
        targetActorUuid: targetToken.actor.uuid,
        // sourceActorId: sourceActor.id,
        flag: {
            tag: 'saveCache',
        },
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
        operation: 'setFlag',
        user: game.user.id,
        targetTokenId: targetToken.id,
        targetActorId: targetToken.actor.id,
        targetActorUuid: targetToken.actor.uuid,
        sourceActorId: sourceActor.id,
        sourceActorUuid: sourceActor.uuid,
        flag: {
            tag: 'saveCache',
            data: { save: 'halve', sourceId: sourceActor.id },
        },
    });
}

/**
 * Send generic chat message with minimal requirements
 *
 * @param {*} speaker ChatMessage.getSpeaker({ actor: this.actor })
 * @param {*} title
 * @param {*} message
 * @param {*} img
 * @param {*} chatCustomData
 */
export function chatMessage(
    speaker = ChatMessage.getSpeaker(),
    title = `Message`,
    message = `Forgot something...`,
    img = '',
    chatCustomData = { rollMode: game.settings.get('core', 'rollMode') }
) {
    let imageHTML = '';
    if (img) {
        imageHTML = `<div class="a25-image"><img src="${img}" height="64"/></div>`;
    }
    let chatData = {
        title: title,
        content: `<div><h2>${title}</h2></div>` + `${imageHTML ? imageHTML : ''}` + `<div>${message}</div>`,
        author: game.user.id,
        speaker: speaker,
        style: game.ars.const.CHAT_MESSAGE_STYLES.OTHER,
    };
    foundry.utils.mergeObject(chatData, { ...chatCustomData });

    console.log('utilities.js chatMessage()', { speaker, title, message, img, chatCustomData, chatData });

    //use user current setting? game.settings.get("core", "rollMode")
    if (chatCustomData.rollMode) ChatMessage.applyRollMode(chatData, chatCustomData.rollMode);
    return ChatMessage.create(chatData);
}

/**
 *
 * Send a private message to list of "targetUsers"
 *
 * @param {Object} targetUsers
 * @param {*} speaker
 * @param {String} title
 * @param {String} message
 * @param {String} img
 * @param {Object} chatCustomData
 */
export function chatMessagePrivate(
    targetUsers = undefined,
    speaker = ChatMessage.getSpeaker(),
    title = `Message`,
    message = `Forgot something...`,
    img = '',
    chatCustomData = { rollMode: game.settings.get('core', 'rollMode') }
) {
    if (!targetUsers) {
        throw new Error('utilities.js, chatMessagePrivate() missing targetUsers');
    }
    console.log('utilities.js chatMessagePrivate', { targetUsers, speaker, title, message, img, chatCustomData });

    const imageHTML = img ? `<div class="a25-image"><img src="${img}" height="64"/></div>` : '';
    const chatData = {
        title: title,
        content: `<div><h2>${title}</h2></div>` + `${imageHTML}` + `<div>${message}</div>`,
        author: game.user.id,
        speaker: speaker,
        whisper: targetUsers.map((u) => u.id),
        ...chatCustomData,
    };

    //use user current setting? game.settings.get("core", "rollMode")
    if (chatCustomData.rollMode) ChatMessage.applyRollMode(chatData, chatCustomData.rollMode);
    ChatMessage.create(chatData);
}
/**
 *
 * Simple message for SideVSide initiative rolls
 *
 * @param {*} speaker
 * @param {*} title
 * @param {*} message
 * @param {*} roll
 */
export async function chatMessageForSideVSideInitiative(speaker, title, roll) {
    const content = await renderTemplate('systems/ars/templates/chat/parts/chatCard-sidevside-roll.hbs', {
        title,
        roll,
    });

    let chatData = {
        title: title,
        content: content,
        author: game.user.id,
        rolls: [roll],
        rollMode: game.settings.get('core', 'rollMode'),
        speaker: speaker,
        style: game.ars.const.CHAT_MESSAGE_STYLES.OTHER,
    };
    //use user current setting? game.settings.get("core", "rollMode")
    ChatMessage.applyRollMode(chatData, game.settings.get('core', 'rollMode'));
    ChatMessage.create(chatData);
}

/**
 *
 * Return a itemList record from a item
 *
 * @param {*} itm Item Record
 * @returns { id: itm.id, uuid: itm.uuid, img: itm.img, name: itm.name, type: itm.type, quantity: itm.system.quantity }
 */
export function makeItemListRecord(itm) {
    if (itm) {
        return {
            id: itm.id ? itm.id : itm?.uuid?.split('.')?.pop(),
            uuid: itm.uuid,
            img: itm.img,
            name: itm.name,
            type: itm.type,
            quantity: itm.system.quantity,
        };
    }
}

/**
 *
 * Take a time type (round|turn|hour|day) and convert the
 * count to seconds for duration management.
 *
 * @param {*} type
 * @param {*} count
 * @returns Integer (seconds)
 */
export function convertTimeToSeconds(count = 1, type = 'round') {
    // console.log("utilities.js convertTimeToSeconds", { count, type })
    let timeMultiplier = 60;
    switch (type) {
        // turn is 10 rounds
        case 'turn':
            timeMultiplier = 600;
            break;
        // hour is 6 turns
        case 'hour':
            timeMultiplier = 3600;
            break;
        // day is 24 hours
        case 'day':
            timeMultiplier = 86400;
            break;

        // default is round, 60 seconds
        default:
            timeMultiplier = 60;
            break;
    }

    // console.log("utilities.js convertTimeToSeconds count * timeMultiplier", count * timeMultiplier)
    const result = count ? count * timeMultiplier : undefined;
    return result;
}

/**
 *
 * return array of all items in all compendiums
 *
 * @param {String} objectType Default 'Item'
 * @param {Boolean} gmOnly  Default false
 * @returns
 */
export async function getPackItems(objectType = 'Item', isGM = false) {
    // console.log("utilities.js getPackItems", { objectType, isGM })
    const allItemPacks = game.packs.filter((i) => i.metadata.type === objectType);
    // console.log("utilities.js getPackItems", { allItemPacks }, typeof allItemPacks, allItemPacks.length)
    const maxPacks = allItemPacks.length;
    let packItems = [];
    let count = 0;

    console.groupCollapsed('ARS | Loaded Compendium Data');

    SceneNavigation.displayProgressBar({
        label: `${game.i18n.localize('ARS.loadingItemBrowser')}`,
        // pct: ((count / allItemPacks.length) * 100).toFixed(0),
        pct: 1,
    });

    for (const pack of allItemPacks) {
        // console.log("utilities.js getPackItems", { pack }, pack.collection, pack.index.size)
        if (pack.visible) {
            // cap it at 99 so it shows until we're finished (see pct: 100 later)
            const percent = Math.min((count / maxPacks) * 100, 99).toFixed(0);

            SceneNavigation.displayProgressBar({
                label: `${game.i18n.localize('ARS.loadingItemBrowser')}: ${pack.title}`,
                pct: percent,
            });

            // const fields = ['system'];
            // const itemsIndex = await pack.getIndex({ fields });
            const items = await pack.getDocuments();
            console.log(`Loaded ${pack.title} ${objectType}:`, { items });
            packItems = packItems.concat(items);
        }
        count++;
    }

    SceneNavigation.displayProgressBar({
        label: `${game.i18n.localize('ARS.loadingItemBrowser')}`,
        pct: 100,
    });
    console.groupEnd();
    return packItems;
}

/**
 *
 * Check to see if using speed to initiative, if they've already roll, then roll initiative
 *
 * @param {Object} actor
 * @param {Object} item
 * @param {Object} action
 * @returns
 */
export async function rollInitiativeWithSpeed(actor, item, manualRoll = false, actionGroup = undefined) {
    const variant = game.ars.config.settings.systemVariant;
    const initiativeUseSpeed = game.settings.get('ars', 'initiativeUseSpeed');
    let useSpeed = true;
    if (
        initiativeUseSpeed &&
        item &&
        actor.getCombatant() &&
        (actor.initiative == undefined || (actor.initiative != undefined && manualRoll))
    ) {
        const combatant = actor.getCombatant();
        let initSpeed = 0;
        if (!actionGroup) {
            switch (item.type) {
                case 'weapon':
                    // for whatever reason v0/v1 do not use weapon speed
                    if (variant != 0 && variant != 1) {
                        initSpeed = item.speed || 0;
                    } else {
                        useSpeed = false;
                    }
                    break;
                case 'spell':
                    const spellCastInit = parseInt(item.system.castingTime);
                    if (Number(item.system.castingTime) || spellCastInit === 0) initSpeed = spellCastInit;
                    // assume its 1 round, turn/hour/etc so it doesn't really need a speed cept last.
                    else initSpeed = 99;
                    break;
                case 'power': {
                    initSpeed = 0; // #psionic
                    break;
                }
                default:
                    return false;
                    break;
            }
        } else {
            initSpeed = actionGroup.speed || 1;
        }

        // set descriptions for init roll based on what you're rolling with
        const isSpell = item.type === 'spell';
        const isPower = item.type === 'power';
        const itemName = item.system.attributes.identified ? item.name : item.alias ? item.alias : null;
        const attackingWith = itemName ? itemName : isPower ? 'Power' : isSpell ? 'Spell' : 'Weapon';
        let actionText = `${isSpell ? 'Casting' : isPower ? 'Using Power' : 'Attack with'} ${attackingWith}`;
        let actionFlavor = `Initiative for ${attackingWith}`;
        if (actionGroup) {
            actionText = `${actionGroup.name}`;
            actionFlavor = `Initiative for ${actionGroup.name}`;
        }

        await rollCombatantInitiative(combatant, combatant.combat, isControlActive(), {
            initSpeedMod: initSpeed,
            useSpeed,
            useAction: actionGroup != undefined,
            useWeapon: item.type === 'weapon',
            useSpell: item.type === 'spell',
            casting: item.type === 'spell' || item.type === 'power',
            usePower: item.type === 'power',
            question: 'Modifier',
            title: 'Initiative',
            flavor: actionFlavor,
            actionText: actionText,
            // action: action,
            actionGroup: actionGroup,
            img: item.img,
            item: item,
        });
        return true;
    }
    return false;
}

/**
 * Roll initiative. Check turn, check values, check for situation dialog() then roll
 *
 * @param {*} combatant
 * @param {*} combat
 * @param {*} ctrlKey
 * @param {*} initOptions
 * @returns
 */
export async function rollCombatantInitiative(
    combatant,
    combat,
    ctrlKey = isControlActive(),
    initOptions = {
        initSpeedMod: 0,
        useSpeed: false,
        useWeapon: false,
        useSpell: false,
        usePower: false,
        casting: false,
        question: 'Modifier',
        title: 'Initiative',
        flavor: 'Rolling Initiative',
        formula: undefined,
        actionText: game.i18n.localize('ARS.dialog.actionDefault'),
        img: 'systems/ars/icons/general/d10.webp',
        item: undefined,
    }
) {
    console.log('utilities.js rollCombatantInitiative', {
        combatant,
        combat,
        ctrlKey,
        initOptions,
    });
    // const initSideVSide = game.settings.get('ars', 'initSideVSide');
    const beginningOfRound = combat.getFlag('ars', 'beginningOfRound');

    // if (!game.user.isGM && (combatant.initiative !== null || combat.turn !== 0)) {
    if (!game.user.isGM && combatant.initiative !== null) {
        ui.notifications.warn(`You cannot roll initiative more than once.`);
        return;
    }

    const dialogOptions = {
        actionText: initOptions.actionText,
        usePower: initOptions.usePower,
    };
    const init = ctrlKey
        ? {
              mod: 0,
              rollMode: initOptions?.rollMode ? initOptions.rollMode : '',
          }
        : await dialogManager.getInitiative(
              initOptions.question,
              initOptions.title,
              initOptions.flavor,
              initOptions.casting,
              dialogOptions
          );

    // #attacks tracking - on rolling init track #attacks per round - create/update the tracking object
    CombatManager.attacksPerRoundTracker().init(initOptions, combatant);

    const currentInitiative = combat._getCurrentTurnInitiative();
    const startingTurnIndex = combat.turn;

    if (isNaN(init.mod)) return null;
    if (init.casting) {
        combatant.setFlag('world', 'initCasting', true);
    }
    const initFormula = combatant._getInitiativeFormula();
    let formula = initOptions.formula ? initOptions.formula : `${initFormula}`;
    // do this incase they adjusted.
    if (init.actionText) {
        initOptions.actionText = init.actionText;
    }

    if (initOptions.useSpeed) {
        // formula += ` + ${initOptions.initSpeedMod}`;
        formula += ` + ${initOptions.useWeapon ? '@speedfactor' : '@casttime'}`;
        if (initOptions.useWeapon) {
            //store some values and reuse during automated rolls as "default" weapon
            combatant.token.setFlag('world', 'lastInitiativeFormula', formula);
            combatant.token.setFlag('world', 'lastInitiativeMod', initOptions.initSpeedMod);
            combatant.token.setFlag('world', 'init.actionText', initOptions.actionText);
        } else if (initOptions.useAction) {
            combatant.token.setFlag('world', 'init.actionText', initOptions.actionText);
        }
    }

    if (initOptions?.item) {
        const itemInitFormula = initOptions.item.system?.attack?.speedmod;
        if (itemInitFormula) formula += ` + ${itemInitFormula}`;
    }

    if (combatant.actor?.system?.mods?.initiative) formula += ' + @mods.initiative';
    if (combatant.actor.initiativeModifier) formula += ' + @initStatusMod';
    // if (init.mod) formula += ` + ${init.mod}`;
    if (init.mod) formula += ` + @situational`;
    if (!beginningOfRound && combat.turn && currentInitiative) {
        // formula += ` +${currentInitiative + 1}`;
        formula += ` + @initOutOfTurn`;
    } else if (!beginningOfRound && combat.turn && !currentInitiative) {
        ui.notifications.warn(`${combatant?.actor?.name} rolled after round started.`);
        console.warn(`${combatant?.actor?.name} rolled after round started?`, { combat, currentInitiative }, beginningOfRound);
        // formula += ` +${combat._getLastInInitiative() + 1}`;
        formula += ` + @initLate`;
    }
    console.log('utilities.js rollCombatantInitiative', { formula, combat, combatant });
    // await combat.rollInitiative([combatant.id], {
    //     formula: formula,
    //     updateTurn: !startingTurnIndex,
    //     messageOptions: { rawformula: formula, flavor: initOptions.flavor, rollMode: init.rollMode },
    // });
    const rollData = foundry.utils.mergeObject(combatant.actor?.getRollData(), {
        speedfactor: initOptions.initSpeedMod,
        casttime: initOptions.initSpeedMod,
        situational: init.mod,
        initOutOfTurn: beginningOfRound ? 0 : currentInitiative + 1,
        initLate: combat._getLastInInitiative() + 1,
    });
    await combat.rollInitiativeIndividual(combatant, {
        formula: formula,
        updateTurn: !startingTurnIndex || beginningOfRound,
        rollData: rollData,
        messageOptions: { img: initOptions.img, rawformula: formula, flavor: initOptions.flavor, rollMode: init.rollMode },
    });
    if (initOptions.actionText) {
        combatant.token.setFlag('world', 'init.actionText', initOptions.actionText);
    }
    // dont update turn if combat is already progressed past first person
    if (startingTurnIndex && !beginningOfRound) {
        if (combatant.index < startingTurnIndex) {
            console.log('utilities.js rollCombatantInitiative', 'SET TO :', combatant.index);
            await combat.update({ turn: combatant.index });
        }
    } else {
        console.log('utilities.js rollCombatantInitiative', 'SET TO DEFAULT:', 0);
        await combat.update({ turn: 0 });
    }
    // return combat.turn ? combat : await combat.update({ turn: 0 });
    if (combatant.actor?.sheet?.rendered && combatant.actor.isOwner) combatant.actor.sheet.render();
    return combat;
}

/**
 *
 * Debug code to see what total CP value before/after resulted in to check math on calculateCoins()
 *
 * @param {*} availableCurrency
 * @returns
 */
function getCurrentCPTotal(availableCurrency) {
    const variant = game.ars.config.settings.systemVariant;
    const currencyBaseExchange = ARS.currencyValue[variant];
    let totalAvailable = 0;
    for (let currency in availableCurrency) {
        totalAvailable += availableCurrency[currency] * currencyBaseExchange[currency];
    }

    return totalAvailable;
}

/**
 *
 * Calculate copper base from current carried coins
 * Calculate copper base for costAmount
 *
 * @param {*} availableCurrency
 * @param {*} costAmount
 * @param {*} costCurrency
 * @returns { avaliable: totalAvailable, costBase: costInBaseValue, canPurchase: (totalAvailable < costInBaseValue) }
 */
export function calculateCopperBase(availableCurrency, costAmount, costCurrency) {
    const variant = game.ars.config.settings.systemVariant;
    const currencyBaseExchange = ARS.currencyValue[variant];

    // Convert the cost amount and currency type to base value
    let costInBaseValue = costAmount * currencyBaseExchange[costCurrency];

    // Calculate the total available currency in base value
    let totalAvailable = 0;
    for (let currency in availableCurrency) {
        totalAvailable += availableCurrency[currency] * currencyBaseExchange[currency];
    }

    return {
        avaliable: totalAvailable,
        costBase: costInBaseValue,
        currencyType: costCurrency,
        canBuy: totalAvailable >= costInBaseValue,
    };
}

/**
 *
 * Pay for something using costInBase (copper value)
 *
 * adjust quantities of carried currency or
 * delete carried currency item until costInBase has been paid.
 *
 * Pay a specified amount from an actor's available currencies.
 *
 * @param {Object} actor - The actor from whom the amount will be deducted.
 * @param {number} costInBase - The total cost in base currency (copper).
 * @param {string} costCurrency - The currency type for the cost.
 * @return {Object} An object containing the currencies spent and change remaining.
 * @returns { spent: spentCurrency, change: changeGiven }
 */
export async function payCopperBase(actor, costInBase, costCurrency) {
    // Get the variant and currency exchange rates from the game settings
    const variant = game.ars.config.settings.systemVariant;
    const currencyBaseExchange = ARS.currencyValue[variant];
    const carriedCurrency = actor.carriedCurrencyItems;

    // Initialize lists for updates and deletions
    const updateList = [];
    const deleteList = [];

    // Initialize counters for spent and change
    let spentCurrency = { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
    let change = { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };

    // Initialize remaining cost and change variables
    let costRemaining = costInBase;
    let changeGiven = 0;

    // Loop through each type of currency from lowest to highest value
    for (const currencyOrder of Object.keys(currencyBaseExchange)) {
        // Loop through each carried currency item to find matching types
        for (const coinItem of carriedCurrency) {
            const currencyType = coinItem.system.cost.currency.toLowerCase();

            // Skip if the current item's currency type does not match
            if (currencyOrder !== currencyType) continue;

            // Calculate the item's total value in base currency
            const quantity = parseInt(coinItem.system.quantity) || 0;
            const itemBaseValue = quantity * currencyBaseExchange[currencyType];

            // Handle cases where the item's value can be fully used for payment
            if (itemBaseValue <= costRemaining && itemBaseValue >= currencyBaseExchange[costCurrency]) {
                spentCurrency[currencyType] += quantity;
                costRemaining -= itemBaseValue;
                deleteList.push(coinItem);

                // Handle cases where only part of the item's value is needed
            } else if (itemBaseValue > costRemaining) {
                const remaining = itemBaseValue - costRemaining;
                const remainingBase = remaining % currencyBaseExchange[currencyType];
                const correctChangeRemaining = Math.floor(remaining / currencyBaseExchange[currencyType]);

                spentCurrency[currencyType] += Math.ceil((itemBaseValue - remaining) / currencyBaseExchange[currencyType]);
                if (remainingBase) changeGiven += remainingBase;
                costRemaining = 0;

                // Add to update list if some quantity remains, else mark for deletion
                if (correctChangeRemaining) {
                    updateList.push({
                        item: coinItem,
                        quantity: correctChangeRemaining,
                    });
                } else {
                    deleteList.push(coinItem);
                }
            }
        }
    }

    // Apply all the queued updates and deletions

    for (const { item, quantity } of updateList) {
        if (actor.isOwner) {
            // might seem redundant but we need async and can't async a socket/runAsGM
            await item.update({ 'system.quantity': quantity });
        } else {
            await runAsGM({
                sourceFunction: 'utilities.js payCopperBase',
                operation: 'itemUpdate',
                user: game.user.id,
                targetTokenId: actor.getToken()?.id,
                targetActorId: actor.id,
                targetActorUuid: actor.uuid,
                targetItemId: item.id,
                update: { 'system.quantity': quantity },
            });
        }
    }

    for (const coinItem of deleteList) {
        if (actor.isOwner) {
            // might seem redundant but we need async and can't async a socket/runAsGM
            await actor.deleteEmbeddedDocuments('Item', [coinItem.id]);
        } else {
            const itemId = coinItem.id;
            await runAsGM({
                sourceFunction: 'actor-sheet.js handleSourceActor',
                operation: 'deleteEmbeddedDocuments',
                user: game.user.id,
                targetTokenId: actor.getToken()?.id,
                targetActorId: actor.id,
                targetActorUuid: actor.uuid,
                targetItemId: itemId,
            });
        }
    }

    console.log('actor.carriedCurrencyItems', actor.carriedCurrencyItems);
    // Calculate change if any
    if (changeGiven) change = await giveCurrency(actor, changeGiven);

    return { spent: spentCurrency, change };
}

/**
 *
 * Give currency to actor of amount copperBaseGiven as copperBase
 * Will attempt to give highest value currency first looking for
 * existing currency items of those types, if they do not exist
 * will create
 *
 * @param {*} actor
 * @param {*} copperBaseGiven
 *
 * @returns { change: change }
 *
 */
export async function giveCurrency(actor, copperBaseGiven) {
    const variant = game.ars.config.settings.systemVariant;
    const currencyBaseExchange = ARS.currencyValue[variant];
    const currencies = Object.keys(currencyBaseExchange);
    const change = {
        cp: 0,
        sp: 0,
        ep: 0,
        gp: 0,
        pp: 0,
    };
    let remainingChange = copperBaseGiven;
    const currencyItems = [];

    // Loop through each currency from highest to lowest
    for (let i = currencies.length - 1; i >= 0; i--) {
        const currencyOrder = currencies[i];
        let count = Math.floor(remainingChange / currencyBaseExchange[currencyOrder]);
        // const leftOver = remainingChange % currencyBaseExchange[currencyOrder];
        if (count > 0) {
            // Decrease the remaining change
            remainingChange -= count * currencyBaseExchange[currencyOrder];
            // Try to update the actor's existing currency items
            const coinItem = actor.carriedCurrencyItems.find((coinItem) => {
                const currencyType = coinItem.system.cost.currency.toLowerCase();
                return currencyOrder === currencyType;
            });
            if (coinItem) {
                // update existing coin item
                change[currencyOrder] += Math.ceil(count);
                const quantity = parseInt(coinItem.system.quantity) || 0;
                const newQuantity = quantity + count;
                // await coinItem.update({ 'system.quantity': newQuantity });

                await runAsGM({
                    sourceFunction: 'utilities.js giveCurrency',
                    operation: 'itemUpdate',
                    user: game.user.id,
                    targetTokenId: actor.getToken()?.id,
                    targetActorId: actor.id,
                    targetActorUuid: actor.uuid,
                    targetItemId: coinItem.id,
                    update: { 'system.quantity': newQuantity },
                });
            } else {
                // create coin item
                change[currencyOrder] += Math.ceil(count);
                const currencyName =
                    game.i18n.localize(`ARS.currency.short.${currencyOrder}`) + ` ${game.i18n.localize('ARS.coins')}` || 'Change';
                const currencyWeight = 1 / ARS.currencyWeight[variant];
                const currencyData = {
                    name: currencyName,
                    type: 'currency',
                    img: ARS.icons.general.currency[currencyOrder],
                    system: {
                        quantity: count,
                        weight: currencyWeight,
                        cost: {
                            currency: currencyOrder,
                        },
                    },
                };
                currencyItems.push(currencyData);
            }
        }
    }

    if (currencyItems.length > 0) {
        // await actor.createEmbeddedDocuments('Item', currencyItems, {
        //     hideChanges: true,
        // });
        if (actor.isOwner) {
            await actor.createEmbeddedDocuments('Item', currencyItems, { hideChanges: true });
        } else {
            for (const itemData of currencyItems) {
                await runAsGM({
                    sourceFunction: 'utilities.js giveCurrency()',
                    operation: 'createEmbeddedDocuments',
                    user: game.user.id,
                    targetTokenId: actor.getToken()?.id,
                    targetActorId: actor.id,
                    targetActorUuid: actor.uuid,
                    itemData,
                });
            }
        }
    }

    return { ...change };
}

/**
 *
 * Actor purchase item (or take if buy false)
 *
 * @param {Object} actor to get item
 * @param {Object} item to give to actor
 * @param {Boolean} buy charge if buy, free if false
 * @param {Number} cost per item cost of item
 * @param {Number} quantity available
 * @param {Number} count amount taken/purchased
 * @param {Object} merchant actor who gets the amount spent (if any)
 * @returns {Number} total count of items given
 *
 */
export async function purchaseItem(actor, item, buy, cost, quantity = 10000, count = 0, merchant = undefined) {
    console.log('utilities.js purchaseItem', { actor, item, buy, cost, quantity, count, merchant });

    async function getCount(quantity, item) {
        return ['item', 'container', 'potion', 'weapon'].includes(item.type)
            ? await dialogManager.getQuantity(
                  0,
                  quantity,
                  1,
                  `${buy ? 'Buy' : 'Take'} how many ${item.name}?`,
                  `Aquire Item`,
                  `${buy ? 'Buy' : 'Take'}`,
                  'Cancel'
              )
            : 1;
    }
    let finalCount = 0;
    let amountPaid = undefined;
    if (item) {
        if (actor) {
            if (!count) count = await getCount(quantity, item);
            if (count && count > 0) {
                let purchaseDetails = '';
                let changeDetails = '';
                if (buy) {
                    const price = cost * count;
                    const currency = item.system.cost.currency;
                    const purchase = calculateCopperBase(actor.currency, price, currency);
                    console.log(`utilties.js pruchaseItem, cost:`, { price, currency, purchase });
                    if (!purchase.canBuy) {
                        // if (!purchase) {
                        ui.notifications.error(`${actor.name} cannot afford ${price} ${currency} for ${count} ${item.name}`);
                        return 0;
                    } else {
                        const buyIt = await payCopperBase(actor, purchase.costBase, currency);

                        purchaseDetails = Object.entries(buyIt.spent)
                            .filter(([, value]) => value > 0)
                            .map(([currency, value]) => `${value} ${currency.toUpperCase()}`)
                            .join(', ');

                        changeDetails = Object.entries(buyIt.change)
                            .filter(([, value]) => value > 0)
                            .map(([currency, value]) => `${value} ${currency.toUpperCase()}`)
                            .join(', ');

                        ui.notifications.notify(
                            `${actor.name} purchased ${count} ${item.name} and spent ${purchaseDetails}` +
                                (changeDetails ? ` and received ${changeDetails} in change` : '')
                        );
                        console.log(
                            'utilities.js purchaseItem',
                            `${actor.name} purchased ${count} ${item.name} and ${purchaseDetails}` +
                                (changeDetails ? ` and received ${changeDetails} in change` : '')
                        );
                        if (merchant) {
                            const changeGiven = calculateCopperBase(buyIt.spent, 0, '');
                            amountPaid = await giveCurrency(merchant, changeGiven.avaliable);
                        }
                    }
                }
                finalCount = count;
                const itemData = item.toObject();
                itemData.system.quantity = count;
                itemData.system.sourceUuid = item.uuid;
                // have to runAsGM because players can sell to merchant
                if (actor.isOwner) {
                    await actor.createEmbeddedDocuments('Item', [itemData]);
                } else {
                    await runAsGM({
                        sourceFunction: 'utilities.js purchaseItem()',
                        operation: 'createEmbeddedDocuments',
                        user: game.user.id,
                        targetTokenId: actor.getToken()?.id,
                        targetActorId: actor.id,
                        targetActorUuid: actor.uuid,
                        itemData,
                    });
                }

                console.log('utilities.js purchaseItem', { itemData });
                let messageText = `
                <div>
                    ${buy ? 'Bought' : 'Took'} ${count} ${itemData.name}
                    ${purchaseDetails ? ` and spent ${purchaseDetails}` : ''}
                    ${changeDetails ? ` and received ${changeDetails} in change` : ''}.
                </div>                
            `;
                if (merchant) {
                    const currencyToString = (currency) => {
                        return Object.entries(currency)
                            .filter(([key, value]) => value !== 0)
                            .map(([key, value]) => `${value} ${key.toUpperCase()}`)
                            .join(', ');
                    };
                    messageText += `
                <div>
                ${merchant.name} received ${currencyToString(amountPaid)}.
                </div>
                `;
                }

                const msg = chatMessage(ChatMessage.getSpeaker({ actor: actor }), `Aquired Item`, messageText, itemData.img, {
                    flags: {
                        world: {
                            item: {
                                itemData,
                            },
                            details: {
                                purchased: buy,
                                spent: purchaseDetails,
                                change: changeDetails,
                            },
                        },
                    },
                    rollMode: game.user.isGM ? 'selfroll' : '',
                });
                console.log('ITEM-BROWSER', `${actor.name} aquired ${count} ${itemData.name}.`);
            }
        } else {
            ui.notifications.error(`ERROR: Must control an actor (GM: or select token) to aquire items.`);
        }
    }
    return finalCount;
}

/**
 *
 * Escape any regular expression characters in string
 *
 * @param {*} string
 * @returns
 */
export function escapeRegExp(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); // $& means the whole matched string
}

/**
 * @summary: Navigate to item by id and scroll the item into view
 * @param {*} node - dom node containing the required data in order to perform the task
 * @returns
 * @returns
 */
export async function navToItem(node) {
    const entry = $(node);
    const characterId = entry.attr('data-id');
    const itemId = entry.attr('data-item-id');
    const actor = game.actors.get(characterId);

    if (!actor) {
        ui.notifications.error('Actor not found');
        return;
    }

    // Open the actor sheet
    actor.sheet.render(true);

    // Wait for the sheet to render
    Hooks.once('renderActorSheet', (app, html, data) => {
        // Activate the inventory tab
        app.activateTab('items');

        // Scroll to the specific item
        let itemElement = html.find(`[data-item-id="${itemId}"]`);

        // item found
        if (itemElement.length) {
            // if inside a collapsed container, open it up!
            itemElement.closest('.container-collapse').css('display', '');

            // scroll into view and highlight
            itemElement[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
            itemElement.addClass('item-row-selection-highlight');

            // self-cleaning
            setTimeout(function () {
                $('.item-row-selection-highlight').removeClass('item-row-selection-highlight');
            }, 2000);
        } else {
            ui.notifications.error('Item not found in inventory');
        }
    });
}

/**
 *
 * Find a item name/type match in current inventory of actor if it exists
 *
 * finds itemToMatch.name split up by space or comma to see if its in the item.name
 * of the actors inventory of items
 *
 * @param {*} targetActor actor these items exist on
 * @param {*} itemToMatch item object to find similar
 * @param {*} itemTypes  Filter itemToMatch types out (optional)
 * @param {*} matchToType Only compare itemToMatch against items of this type (optional) i.e. look for a name of weapon itemToMatch in proficiency item names
 * @returns
 */
export function findSimilarItem(
    targetActor,
    itemToMatch,
    itemTypes = ['item', 'weapon', 'currency', 'potion'],
    matchToType = null
) {
    const MIN_WORD_LENGTH = 3;
    const attributeTypes = [
        // "alchemical",
        'ammunition',
        // "animal",
        // "art",
        // "clothing",
        'daily food and lodging',
        // "equipment packs",
        // "gear",
        // "gem",
        // "jewelry",
        'provisions',
        // "scroll",
        // "service",
        'herb or spice',
        // "tack and Harness",
        'tool',
        // "transport",
        'other',
    ];

    //if this isnt a item type valid to look for, return not found
    if (
        (itemTypes.length && !itemTypes.includes(itemToMatch.type)) ||
        (itemToMatch?.system?.attributes?.magic && !itemToMatch?.system?.attributes?.identified)
    ) {
        return undefined;
    }

    // if only matching a item, only look at specific attribute types, not everything
    if (
        (itemToMatch.system?.attributes?.type != '' || itemToMatch.system.attributes?.subtype != '') &&
        !matchToType &&
        !['type', 'subtype'].some((attr) => attributeTypes.includes(itemToMatch?.system?.attributes?.[attr]?.toLowerCase() ?? ''))
    ) {
        return undefined;
    }

    function matchWords(nameWord, queryWord) {
        const sanitizedName = escapeRegExp(nameWord);
        const sanitizedQuery = escapeRegExp(queryWord);
        const nameRegex = new RegExp(`\\b${sanitizedName}\\b`, 'i');
        const queryRegex = new RegExp(`\\b${sanitizedQuery}\\b`, 'i');
        return nameRegex.test(sanitizedQuery) || queryRegex.test(sanitizedName);
    }

    function escapeRegExp(str) {
        return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    /**search for every piece of item.name in every part of the object name in the list of objects     */
    function searchObjectsByName(queryItem, objectList) {
        const ignoreWords = ['and', 'art', 'day', 'etc', 'from', 'for', 'gem', 'level', 'night', 'per', 'the', 'tun', 'was'];
        const escapedQuery = escapeRegExp(queryItem.name);
        const filteredList = objectList.filter((obj) => {
            const { id, type, name } = obj;
            if (queryItem.id === id) return false;

            const nameWords = name
                .toLowerCase()
                .split(/[\s,]+/)
                .filter((w) => w.length >= MIN_WORD_LENGTH && !ignoreWords.includes(w));
            const queryWords = escapedQuery
                .toLowerCase()
                .split(/[\s,]+/)
                .filter((w) => w.length >= MIN_WORD_LENGTH && !ignoreWords.includes(w));
            const matchType = matchToType ? type === matchToType : queryItem.type === type;
            // dont prompt to combine currency if they dont match currency (gp to gp, etc)
            if (matchType && queryItem.type == 'currency' && queryItem.system.cost.currency != obj.system.cost.currency)
                return false;

            return matchType && queryWords.some((qWord) => nameWords.some((nWord) => matchWords(nWord, qWord)));
        });

        return filteredList;
    }

    const foundItems = searchObjectsByName(itemToMatch, targetActor.items);

    // console.log("utilities.js findSimilarItem", { foundItems });
    return foundItems;
}

/**
 *
 * Fix double spacing.
 * Remove end of line when ending in -CR
 * Remove CR on lines not ending with .
 * Replace EOL with <p/>
 *
 * @param {*} text
 * @returns
 */
export function textCleanPaste(text) {
    let newText = text;
    // remove double space
    newText = newText.replace(/ {2,}/g, ' ');
    // remove double space
    newText = newText.replace(/[\s]+[\r\n]/g, '\r\n');
    // unwrap lines ending in -
    newText = newText.replace(/-(?:\s*[\n\r])/g, '');
    // remove CRs for lines w/o .
    newText = newText.replace(/(?<!\.|\.\s)[\n\r]/g, ' ');
    // replace EOL with <p/>
    newText = newText.replace(/[\n\r]+/g, '<p/>');
    // clean up highbit chars and replace with ascii
    newText = this.replaceHighBitChars(newText);

    return newText;
}

/**
 *
 * Swap out odd characters for matching ascii
 *
 * @param {*} inputString
 * @returns
 */
export function replaceHighBitChars(inputString) {
    // Define a lookup table for high-bit characters and their ASCII equivalents
    const highBitToAsciiMap = {
        Á: 'A',
        á: 'a',
        Â: 'A',
        â: 'a',
        Ã: 'A',
        ã: 'a',
        Ä: 'A',
        ä: 'a',
        Å: 'A',
        å: 'a',
        Æ: 'AE',
        æ: 'ae',
        Ç: 'C',
        ç: 'c',
        È: 'E',
        è: 'e',
        É: 'E',
        é: 'e',
        Ê: 'E',
        ê: 'e',
        Ë: 'E',
        ë: 'e',
        Ì: 'I',
        ì: 'i',
        Í: 'I',
        í: 'i',
        Î: 'I',
        î: 'i',
        Ï: 'I',
        ï: 'i',
        Ð: 'D',
        ð: 'd',
        Ñ: 'N',
        ñ: 'n',
        Ò: 'O',
        ò: 'o',
        Ó: 'O',
        ó: 'o',
        Ô: 'O',
        ô: 'o',
        Õ: 'O',
        õ: 'o',
        Ö: 'O',
        ö: 'o',
        Ø: 'O',
        ø: 'o',
        Ù: 'U',
        ù: 'u',
        Ú: 'U',
        ú: 'u',
        Û: 'U',
        û: 'u',
        Ü: 'U',
        ü: 'u',
        Ý: 'Y',
        ý: 'y',
        Þ: 'P',
        þ: 'p',
        ß: 's',
        Œ: 'OE',
        œ: 'oe',
        Š: 'S',
        š: 's',
        Ÿ: 'Y',
        ž: 'z',
        Ž: 'Z',
        ƒ: 'f',
        '—': '--', // Add em dash to its ASCII equivalent
    };

    // Replace high-bit characters with their ASCII equivalents
    const asciiString = inputString.replace(/[^\x00-\x7F]/g, (char) => highBitToAsciiMap[char] || char);

    return asciiString;
}

/**
 *
 * If line starts with Word: add <h3>Word</h3>
 * Find any dice roll and add [[//roll diceRoll]]
 *
 * @param {*} text
 * @returns
 */
export function textAddSimpleMarkup(text) {
    let newText = text;

    // remove period from vs. and vrs.
    function replaceVsAndVrs(text) {
        const regex = /(vs|vrs)[.]/gi;
        return text.replace(regex, (match) => match.slice(0, -1));
    }

    newText = replaceVsAndVrs(newText);

    // replace Word: with <h3>word</h3>
    newText = newText.replace(/<p\/>([\w\/]+):/gim, (match, word) => `<h2>${word}</h2>`);
    // replace dice roll strings with inline roll
    // newText = newText.replace(/(\d+)?d(\d+)([+-]\d+)?/gm, (match) => `[[/roll ${match}]]`);
    newText = newText.replace(/(?<!\[\[?\/roll [^\]]*?)(\d+)?d(\d+)([+-]\d+)?(?![^\[]*?\]?])/gm, (match) => `[[/roll ${match}]]`);
    newText = textAddBoldTags(newText, ARS.markupPhrases);

    return newText;
}

export function textAddBoldTags(text, phrases) {
    const regexPhrases = phrases.join('|');
    const regex = new RegExp(`[^.!?]*(?:${regexPhrases})[^.!?]*[.!?]`, 'gi');

    return text.replace(regex, (match) => `<b>${match}</b>`);
}

// This function converts a range into a dice roll string (e.g., '2d6+1')
// range: a string representing a range of possible values (e.g., '1-6')

/**
 * This function converts a range into a dice roll string (e.g., '2d6+1')
 *
 * @param {String} range: a string representing a range of possible values (e.g., '1-6')
 * @returns String
 */
export function convertToDiceRoll(range) {
    // Split the range into min and max, then convert them to numbers
    const [min, max] = range.split('-').map(Number);

    // Array of valid dice types (number of sides)
    const validDiceTypes = [2, 4, 6, 8, 10, 12, 20, 100];

    // Check if the range is valid (max should be greater or equal to min)
    if (max < min) {
        throw new Error('Invalid range: Max value should be greater than or equal to Min value');
    }

    // Calculate the difference between max and min values
    const difference = max - min + 1;

    // Initialize variables for optimal dice roll configuration
    let numberOfSides = difference;
    let numberOfDice = 1;
    let bestDifference = Number.MAX_SAFE_INTEGER;
    let bestModifier = 0;

    // Iterate through each dice type to find the optimal configuration
    for (let dice of validDiceTypes) {
        // Iterate through possible dice counts
        for (let count = 1; count <= difference; count++) {
            // Iterate through possible modifiers
            for (let modifier = 0; modifier < dice; modifier++) {
                // Calculate min and max values for the current configuration
                const minValue = count + modifier;
                const maxValue = count * dice + modifier;
                const currentDifference = Math.abs(maxValue - minValue + 1 - difference);

                // Check if the current configuration satisfies the input range
                // and has a smaller difference than the best configuration found so far
                if (min >= minValue && max <= maxValue && currentDifference < bestDifference) {
                    bestDifference = currentDifference;
                    numberOfSides = dice;
                    numberOfDice = count;
                    bestModifier = modifier;
                }
            }
        }
    }

    // Generate the modifier string based on the bestModifier value
    const modifierString = bestModifier > 0 ? `+${bestModifier}` : '';

    // Return the dice roll string with the optimal configuration
    return `${numberOfDice}d${numberOfSides}${modifierString}`;
}

// This function calculates the effective level of a character based on hit dice (HD)
// hitDice: the hit dice string (e.g., '1d6+2')
export function effectiveLevel(hitDice) {
    // Helper function to extract hit dice value and modifier from the hit dice string
    function helperGetHitDice(hitDice) {
        try {
            const hitDiceString = String(hitDice);
            const [, hitDiceValue, , modifierType, modifierValue] = hitDiceString?.match(/^(\d+)(([+\-])(\d+))?/);

            if (hitDiceValue) {
                const parsedHitDiceValue = parseInt(hitDiceValue);
                const parsedModifierType = modifierType || '';
                const parsedModifierValue = modifierValue || 0;
                const calculatedModifierValue = parseInt(`${parsedModifierType}${parsedModifierValue}`) || 0;

                return [parsedHitDiceValue, calculatedModifierValue];
            }
        } catch (err) {
            ui.notifications.error(`Error in utilities.js effectiveLevel() ${err}`);
            return [1, 0];
        }
        return [1, 0];
    }

    // Get the hit dice and modifier value
    const [hdValue, modValue] = helperGetHitDice(hitDice);
    const variant = ARS.settings.systemVariant;
    let effectiveHD = -1;

    // Handle different system variants (0 for OSRIC, others for different versions)
    if (Number(variant) === 0) {
        if (hdValue > 0 && modValue > 0) {
            effectiveHD = hdValue + 2;
        } else if (hdValue === 1 && modValue === -1) {
            effectiveHD = hdValue;
        } else if (hdValue === 1 && modValue < -1) {
            effectiveHD = 0;
        } else if (hdValue > 0) {
            effectiveHD = hdValue + 1;
        } else {
            effectiveHD = hdValue;
        }
    } else {
        const bonusHD = Math.floor(modValue / 4);
        effectiveHD = hdValue + bonusHD + (modValue > 0 ? 1 : modValue < 0 ? -1 : 0);
    }

    // Ensure the effective HD is within the valid range of 0 to 21
    effectiveHD = Math.min(Math.max(effectiveHD, 0), 21);

    // Return the effective HD
    return effectiveHD;
}

/**
 * Converts a given string into a format safe for use as an object key.
 *
 * @param {string} str The string to be converted.
 * @return {string} A string safe for use as an object key.
 */
export function safeKey(str) {
    // Replace spaces with underscores and remove special characters
    str = str;
    // let key = str.slugify({ strict: true });
    let key = str
        .replace(/([_\-\.])([a-z])/g, (match, separator, nextChar) => separator + nextChar.toUpperCase()) // Capitalize character following hyphen/dot/underscore
        .replace(/\s+/g, '-') // Replace spaces with underscores
        .replace(/[^\w\-]+/g, '') // Remove all non-word chars
        .replace(/\-\-+/g, '-') // Replace multiple hyphens with single underscore
        .replace(/^-+/, '') // Trim hyphens from the start
        .replace(/-+$/, '');

    // Ensure the key does not start with a digit
    if (/^\d/.test(key)) {
        key = '_' + key;
    }

    // Convert to camelCase
    key = key.replace(/_([a-z])/g, function (g) {
        return g[1].toUpperCase();
    });

    return key;
}

/**
 *
 * This takes a dice string like 2-5 and figures out a way
 * to make it a dice roll (2d3-1, 1d4+1/etc)
 *
 * Old NPC entries have this ;(
 *
 * @param {String} diceString
 * @returns
 */
export function diceFixerOLD(diceString) {
    let fixedRoll = '';
    const rollValues = diceString?.match(/^(\d+)[\-](\d+)$/);
    let nCount = rollValues[1];
    let nSize = rollValues[2];
    if (nCount === 1) {
        fixedRoll = `${nCount}d${nSize}`;
    } else {
        const nSizeAdjusted = Math.floor(nSize / nCount);
        const nRemainder = nSize % nCount; // nSize - (nSizeAdjusted * nCount);

        if (nCount > nSizeAdjusted) {
            fixedRoll = `${nSizeAdjusted}d${nCount}`;
        } else {
            fixedRoll = `${nCount}d${nSizeAdjusted}`;
        }

        if (nRemainder > 0) {
            fixedRoll += `+ ${nRemainder}`;
        } else if (nRemainder < 0) {
            fixedRoll += `${nRemainder}`;
        }
    }

    return fixedRoll;
}

export function diceFixer(rangeStr) {
    const [min, max] = rangeStr.split('-').map(Number);
    if (isNaN(min) || isNaN(max) || min >= max) {
        throw new Error('Invalid range string. Ensure it is in the format "min-max" with min < max.');
    }

    const range = max - min + 1;
    let diceRoll = '';

    if (range <= 6) {
        diceRoll = `1d${range} + ${min - 1}`;
    } else {
        const diceCombinations = [
            { sides: 4, count: Math.ceil(range / 4) },
            { sides: 6, count: Math.ceil(range / 6) },
            { sides: 8, count: Math.ceil(range / 8) },
            { sides: 10, count: Math.ceil(range / 10) },
            { sides: 12, count: Math.ceil(range / 12) },
            { sides: 20, count: Math.ceil(range / 20) },
        ];

        for (const combo of diceCombinations) {
            if (combo.sides * combo.count >= range) {
                diceRoll = `${combo.count}d${combo.sides} + ${min - 1}`;
                break;
            }
        }
    }

    return diceRoll;
}

/**
 *
 * Look at the trigger effects on source and see if they are triggered because of opponent
 *
 * @param {*} source actorObject
 * @param {*} opponent actorObject
 * @param {String} directionType 'target' or 'attacker' from target.alignment or attacker.alignment
 * @param {String} combatType null for all, melee,ranged,thrown or save types such as spell,breath/etc
 * @param {String} type attack, damage, save, magicpotency
 * @param {*} sourceItem
 * @returns
 */
export async function getTriggerFormula(
    source,
    opponent,
    directionType = 'target',
    combatType = undefined,
    type = 'attack',
    sourceItem
) {
    let rollData = [],
        bonusFormula = [];

    /** update rollData/bonusFormula */
    async function _updateFormulas(effect, triggerType, details) {
        const formulaKey = safeKey(`effect.${effect?.name ? effect.name : 'trigger'}.${directionType}.${triggerType}`);
        const formulaTag = `@${formulaKey}`;
        if (!bonusFormula.includes(formulaTag)) bonusFormula.push(formulaTag);
        if (typeof rollData[formulaKey] !== 'number') {
            rollData[formulaKey] = 0;
        }
        const formulaResult = await evaluateFormulaValue(details.formula, source.getRollData(), {
            showRoll: details.type === 'damage',
        });
        rollData[formulaKey] += parseInt(formulaResult) || 0;
        console.log('_updateFormulas', { rollData });
    }
    /**
     * generate and set formula for this trigger
     * @param {Object} effect
     * @param {String} triggerType alignment, type, distance etc...
     * @param {Object} details
     */
    async function _setFormula(effect, triggerType, details) {
        //attack and damage details.type
        if (details.type == type || (details.type == 'damage' && type.startsWith('damage.'))) {
            await _updateFormulas(effect, triggerType, details);
        } else if (combatType && details.type.startsWith('attack') && details.type.startsWith(type)) {
            const checkType = `${type}.${combatType}`;
            switch (checkType) {
                //attack.melee, attack.ranged, attack.thrown, damage.melee, damage.ranged, ramage.thrown
                case `${type}.melee`:
                case `${type}.ranged`:
                case `${type}.thrown`:
                    {
                        if (details.type == type || details.type.endsWith(combatType)) {
                            await _updateFormulas(effect, triggerType, details);
                        }
                    }
                    break;

                default:
                    // attack or damage, use for all
                    {
                        if (details.type == type) _updateFormulas(effect, triggerType, details);
                    }
                    break;
            }
            //save details.type
        } else if (details.type.startsWith('save') && details.type.startsWith(type)) {
            const saveTypes = details?.saveTypes
                ?.toLowerCase()
                ?.split(',')
                ?.map((text) => text.trim()) || ['all'];

            if (saveTypes.length && (saveTypes.includes(combatType) || saveTypes.includes('all'))) {
                await _updateFormulas(effect, triggerType, details);
            }
            //save details.type
        } else if (details.type.startsWith('magicpotency') && details.type.startsWith(type)) {
            await _updateFormulas(effect, triggerType, details);
        } else {
            // ui.notifications.warn(`utilities.js getTriggerFormula() _setFormula ${details.type}`);
            console.log('utilities.js getTriggerFormula _setFormula unknown details.type', { details });
        }
    }

    /**
     * test triggers
     * @param {*} effect
     * @param {*} triggerType
     * @param {*} details
     */
    async function _testTrigger(effect, triggerType, details) {
        switch (triggerType) {
            case 'alignment':
                const alignments = details.trigger.split(',').map((text) => text.trim().toLowerCase());
                if (alignments.includes(opponent.system.details.alignment)) {
                    await _setFormula(effect, triggerType, details);
                }
                break;

            case 'type':
                let types = opponent.types;
                if (opponent.type !== 'character') {
                    if (opponent.system.details.type) {
                        types = opponent.system.details.type.split(',').map((text) => text.trim().toLowerCase());
                    }
                }

                if (types?.length) {
                    const triggerTypes = details.trigger?.split(',').map((text) => text.trim().toLowerCase());
                    const foundTypeMatch = triggerTypes?.some((typeTrigger) => {
                        return types.includes(typeTrigger);
                    });
                    if (foundTypeMatch) await _setFormula(effect, triggerType, details);
                }
                break;

            case 'size':
                const sizes = details.trigger.split(',').map((text) => text.trim().toLowerCase());
                if (sizes.includes(opponent.system.attributes.size)) {
                    await _setFormula(effect, triggerType, details);
                }
                break;

            case 'distance':
                // console.log("opponent.js getTriggerFormula", { thisActor, actor, triggerType, details, details.trigger })
                // const distances = details.trigger.split(',').map((text) => text.trim());
                const [minDistanceStr, maxDistanceStr] = details.trigger.split(',').map((text) => text.trim());
                const minValue = parseInt(minDistanceStr || 0);
                const maxValue = parseInt(maxDistanceStr || 1);
                const distance = source.getToken().getDistance(opponent.getToken());
                if (distance <= maxValue && distance >= minValue) {
                    await _setFormula(effect, triggerType, details);
                }
                break;

            case 'always':
                await _setFormula(effect, triggerType, details);
                break;

            case 'hitdice':
                console.log('utilities.js getTriggerFormula TODO', {
                    triggerType,
                    details,
                });
                break;

            case 'weapontype':
                console.log('utilities.js getTriggerFormula TODO', {
                    triggerType,
                    details,
                });
                break;

            case 'properties_all':
                {
                    const actorPropertiesSanitized = Object.values(opponent.system?.properties).map((value) =>
                        value.toLowerCase().trim()
                    );
                    const propsSearch = details.trigger.split(',').map((text) => text.trim().toLowerCase());
                    if (propsSearch.every((prop) => actorPropertiesSanitized.includes(prop))) {
                        await _setFormula(effect, triggerType, details);
                    }
                }
                break;
            case 'properties_any':
                {
                    const actorPropertiesSanitized = Object.values(opponent.system?.properties).map((value) =>
                        value.toLowerCase().trim()
                    );
                    const propsSearch = details.trigger.split(',').map((text) => text.trim().toLowerCase());
                    if (propsSearch.some((prop) => actorPropertiesSanitized.includes(prop))) {
                        await _setFormula(effect, triggerType, details);
                    }
                }
                break;
            // case 'properties_missing': {
            //   const actorPropertiesSanitized = Object.values(opponent.system?.properties).map(value => value.toLowerCase().trim());
            //   const propsSearch = details.trigger.toLowerCase().split(',').map(text => text.trim());
            //   console.log("utilities.js getTriggerFormula TODO", { triggerType, details, actorPropertiesSanitized, propsSearch })
            //   if (actorPropertiesSanitized.every(prop => !propsSearch.includes(prop))) {
            //     _setFormula(effect, triggerType, details);
            //   }
            // }
            //   break;

            default:
                ui.notifications.warn(`utilities.js _processEffectTests() unknown triggerType (${triggerType})`);
                console.log('utilities.js _processEffectTests() unknown triggerType', { triggerType });
                break;
        } // end switch triggerType
    }

    /** start of function */
    if (source && opponent) {
        /**
         * Creates an array of effect data objects, each with a single change based on provided key-value pairs.
         * We build this so that the conditionals that are just key/value can be iterated over properly
         *
         * @param {Array} changesArray - An array of objects with key and value properties.
         * @returns {Array} An array of effect data objects.
         */
        async function helper_createEffectsFromConditionals(changesArray) {
            if (!changesArray) return [];
            return changesArray.map((change) => {
                return {
                    label: change.name ? change.name : 'Proficiency Conditional Trigger',
                    img: 'icons/svg/sword.svg', // Customize the icon as needed
                    changes: [{ key: change.key, mode: CONST.ACTIVE_EFFECT_MODES.CUSTOM, value: change.value }],
                };
            });
        }

        const sourceEffects = source.getActiveEffects(sourceItem);
        const conditionalEffects = sourceItem ? await helper_createEffectsFromConditionals(sourceItem.conditionals) : [];

        const effectList = conditionalEffects?.length ? sourceEffects.concat(conditionalEffects) : sourceEffects;
        for (const effect of effectList) {
            for (const change of effect?.changes) {
                try {
                    const details = JSON.parse(change.value);
                    //target.alignment to [target, alignement]
                    //^direction ^
                    //            \-triggerType
                    const triggers = change.key.split('.').map((text) => text.trim().toLowerCase());
                    // [target, alignement]
                    // direction = target
                    // triggerType = alignment
                    const [direction, triggerType] = triggers;
                    if (direction == directionType) {
                        // console.log('----------->', { directionType, direction, effect, change, details });
                        await _testTrigger(effect, triggerType, details);
                    }
                } catch (err) {}
            } // end changes
        } // end all effects

        if (bonusFormula.length) {
            return { formula: bonusFormula, rollData };
        }
    }
    return undefined;
}

/**
 * Refresh actor sheets that are opened
 *
 */
export function refreshAllActorSheetsOpened() {
    for (let key in ui.windows) {
        const app = ui.windows[key];
        // Check if the window is an instance of ActorSheet
        if (app instanceof ARSCharacterSheet || app instanceof ARSNPCSheet) {
            // Re-render the actor sheet
            app.render(true);
        }
    }
}

/**
 *
 * Pass text in, returns an array of all unique words in lower case
 *
 * @param {*} text
 * @returns {Array}
 */
export function getUniqueWordsAsArray(text) {
    // Convert the text to lowercase and then split into words using a regular expression.
    const words = text?.toLowerCase()?.match(/\b\w+\b/g);

    // Use a Set to remove duplicates and then convert it back to an array
    const uniqueWords = Array.from(new Set(words));

    return uniqueWords;
}

/**
 * Tests if a given formula is valid based on simplified criteria:
 * - Contains mathematical operations and/or recognized JavaScript Math function names.
 * - If non-Math words are present, "@" must also be present anywhere in the formula.
 *
 * @param {string} formula The formula to test.
 * @returns {boolean} True if the formula meets the criteria, false otherwise.
 */
export function isValidFormula(formula) {
    // List of JavaScript Math function names
    const mathFunctions = [
        'abs',
        'acos',
        'acosh',
        'asin',
        'asinh',
        'atan',
        'atan2',
        'atanh',
        'cbrt',
        'ceil',
        'cos',
        'cosh',
        'exp',
        'floor',
        'log',
        'max',
        'min',
        'pow',
        'random',
        'round',
        'sin',
        'sinh',
        'sqrt',
        'tan',
        'tanh',
        'trunc',
    ];

    // Regex to match mathematical operations
    const mathOpsRegex = /[\d\s]+[\+\-\*\/]+[\d\s]+/;
    // Check for presence of any Math function name
    const containsMathFunction = mathFunctions.some((fn) => formula.includes(fn));
    // Check for "@" symbol
    const containsAtSymbol = formula.includes('@');

    // Determine if there are any words that are not recognized Math functions
    let containsNonMathWords = false;
    formula.replace(/\b([a-zA-Z_][a-zA-Z0-9_]*)\b/g, (match, p1) => {
        if (!mathFunctions.includes(p1) && !p1.startsWith('@')) {
            containsNonMathWords = true;
        }
    });

    const mathops = mathOpsRegex.test(formula);

    let valid = mathops || containsMathFunction;
    if (!valid) valid = !containsNonMathWords || (containsNonMathWords && containsAtSymbol);

    // A formula is valid if:
    // It contains mathematical operations or recognized Math functions, and
    // If it contains non-Math words, "@" must also be present
    return valid;
}

/**
 * Test if a value is a json parsable string
 *
 * @param {*} value
 * @returns
 */
export function isJSONString(value) {
    try {
        JSON.parse(value);
        return true;
    } catch (e) {
        return false;
    }
}

/**
 *
 * Make sure name used for formula is unique
 *
 * @param {Array} effectFormulas ({ name: `${effect.name}-${change.key}`, formula: details.formula })
 * @param {String} baseName
 * @returns String
 *
 */
export function getUniqueFormulaName(effectFormulas, baseName) {
    let uniqueName = baseName;
    let counter = 1;

    // Check if the uniqueName already exists in effectFormulas
    while (effectFormulas.some((formula) => formula.name === uniqueName)) {
        // If it does, append/increment a counter to make the name unique
        uniqueName = `${baseName}-${counter}`;
        counter++;
    }

    return uniqueName;
}

/**
 * Retrieves the human-readable label of a compendium pack given an item's pack identifier.
 * @param {string} packIdentifier - The compendium pack identifier from item.pack.
 * @returns {string|null} The human-readable label of the compendium, or null if not found.
 */
export function getCompendiumLabelFromPackIdentifier(packIdentifier) {
    // Find the compendium pack in the game.packs collection
    const pack = game.packs.find((p) => p.collection === packIdentifier);

    // If the pack is found, return its label; otherwise, return null
    return pack ? pack.metadata.label : null;
}

/**
 * Sync owned spells with source spells.
 *
 * Search through an actor's owned items for spells, look for matching spells
 * in the game items and compendiums, and update the actor's spell with
 * differences from the found spell.
 *
 * @param {Actor} actor - The actor to search through.
 */
export async function updateActorSpellsFromSources(actor) {
    // Ensure the actor has items
    if (!actor.items) return;

    /** helper function to match spell */
    function validSpellMatch(item, spell) {
        return (
            item.type === 'spell' &&
            item.system?.attributes?.type.toLowerCase() !== 'scroll' &&
            item.name === spell.name &&
            item.system.type === spell.system.type &&
            item.system.level === spell.system.level
        );
    }

    /**
     * Update the spell on the actor with differences from the found spell.
     * @param {Item} spell - The actor's spell to update.
     * @param {Item} foundSpell - The found matching spell.
     */
    async function updateSpell(spell, foundSpell) {
        const diff = foundry.utils.diffObject(spell.toObject(), foundSpell.toObject());

        // Define an array of properties to exclude from the update
        const excludeProperties = ['quantity', 'learned', 'xp', 'attributes', 'weight'];

        // Remove the excluded properties from diff.system if present
        if (diff.system) {
            excludeProperties.forEach((prop) => {
                if (diff.system.hasOwnProperty(prop)) delete diff.system[prop];
            });
        }

        // Check if there's anything left to update after excluding properties
        if (!foundry.utils.isEmpty(diff) && !foundry.utils.isEmpty(diff.system)) {
            // ui.notifications.warn(`Updating ${spell.name}.`);
            console.log(`Updating ${spell.name}`, { spell, foundSpell }, diff);
            await spell.update({ system: diff.system });
            ARSActionGroup.loadAll(spell);
        }
    }

    // Search in compendiums
    const allItemPacks = game.packs.filter((i) => i.metadata.type === 'Item');
    let packItems = [];
    for (let pack of allItemPacks) {
        const packContent = await pack.getDocuments();
        packItems = packItems.concat(packContent);
    }

    // Search for matches in game.items and loaded compendiums

    let loopTotal = game.items.size;
    let loopCount = 0;
    for (let spell of actor.spells) {
        loopCount++;
        let matches = [];
        game.items.forEach((item) => {
            if (validSpellMatch(item, spell)) {
                matches.push({ item, source: 'World' });
            }
        });

        packItems.forEach((item) => {
            if (validSpellMatch(item, spell)) {
                // matches.push({ item, source: pack.metadata.label });
                matches.push({ item, source: getCompendiumLabelFromPackIdentifier(item.pack) });
            }
        });

        // If there are multiple matches, prompt the user to select one
        if (matches.length > 1) {
            let dialogContent = `<form><div class="form-group"><label>Multiple matches found for ${spell.name}, select one:</label><select id="match-select">`;
            matches.forEach((match, index) => {
                dialogContent += `<option value="${index}">${match.item.name} (${match.source})</option>`;
            });
            dialogContent += `</select></div></form>`;

            new Dialog({
                title: `Select Match for ${spell.name}`,
                content: dialogContent,
                buttons: {
                    select: {
                        icon: '<i class="fas fa-check"></i>',
                        label: 'Select',
                        callback: (html) => {
                            const selectedIndex = parseInt(html.find('#match-select').val());
                            const selectedMatch = matches[selectedIndex];
                            updateSpell(spell, selectedMatch.item);
                        },
                    },
                },
            }).render(true);
        } else if (matches.length === 1) {
            // If there is exactly one match, update the spell directly
            updateSpell(spell, matches[0].item);
        }
        SceneNavigation.displayProgressBar({
            label: `Updating spell ${spell.name}`,
            pct: Math.round((loopCount * 100) / loopTotal),
        });
    }
    SceneNavigation.displayProgressBar({ label: 'Updating spells', pct: 100 });
    ui.notifications.notify(`Update complete.`);
}

/**
 * Sync owned powers with source powers. A simple port of the sync-spells method
 * @param {Actor} actor - The actor to search through.
 */
export async function updateActorPowersFromSources(actor) {
    // Ensure the actor has items
    if (!actor.items) return;

    /** helper function to match power */
    function validPowerMatch(item, power) {
        return item.type === 'power' && item.name === power.name;
    }

    /**
     * Update the power on the actor with differences from the found power.
     * @param {Item} power - The actor's power to update.
     * @param {Item} foundPower - The found matching power.
     */
    async function updatePower(power, foundPower) {
        const diff = foundry.utils.diffObject(power.toObject(), foundPower.toObject());

        // Define an array of properties to exclude from the update
        const excludeProperties = ['quantity', 'learned', 'xp', 'attributes', 'weight'];

        // Remove the excluded properties from diff.system if present
        if (diff.system) {
            excludeProperties.forEach((prop) => {
                if (diff.system.hasOwnProperty(prop)) delete diff.system[prop];
            });
        }

        // Check if there's anything left to update after excluding properties
        if (!foundry.utils.isEmpty(diff) && !foundry.utils.isEmpty(diff.system)) {
            // ui.notifications.warn(`Updating ${power.name}.`);
            console.log(`Updating ${power.name}`, { power, foundPower }, diff);
            await power.update({ img: foundPower.img, system: diff.system });
            ARSActionGroup.loadAll(power);
        }
    }

    // Search in compendiums
    const allItemPacks = game.packs.filter((i) => i.metadata.type === 'Item');
    let packItems = [];
    for (let pack of allItemPacks) {
        const packContent = await pack.getDocuments();
        packItems = packItems.concat(packContent);
    }

    // Search for matches in game.items and loaded compendiums
    let loopTotal = game.items.size;
    let loopCount = 0;
    for (let power of actor.powers) {
        loopCount++;
        let matches = [];
        game.items.forEach((item) => {
            if (validPowerMatch(item, power)) {
                matches.push({ item, source: 'World' });
            }
        });

        packItems.forEach((item) => {
            if (validPowerMatch(item, power)) {
                // matches.push({ item, source: pack.metadata.label });
                matches.push({ item, source: getCompendiumLabelFromPackIdentifier(item.pack) });
            }
        });

        // If there are multiple matches, prompt the user to select one
        if (matches.length > 1) {
            let dialogContent = `<form><div class="form-group"><label>Multiple matches found for ${power.name}, select one:</label><select id="match-select">`;
            matches.forEach((match, index) => {
                dialogContent += `<option value="${index}">${match.item.name} (${match.source})</option>`;
            });
            dialogContent += `</select></div></form>`;

            new Dialog({
                title: `Select Match for ${power.name}`,
                content: dialogContent,
                buttons: {
                    select: {
                        icon: '<i class="fas fa-check"></i>',
                        label: 'Select',
                        callback: (html) => {
                            const selectedIndex = parseInt(html.find('#match-select').val());
                            const selectedMatch = matches[selectedIndex];
                            updatePower(power, selectedMatch.item);
                        },
                    },
                },
            }).render(true);
        } else if (matches.length === 1) {
            // If there is exactly one match, update the power directly
            updatePower(power, matches[0].item);
        }
        SceneNavigation.displayProgressBar({
            label: `Updating power ${power.name}`,
            pct: Math.round((loopCount * 100) / loopTotal),
        });
    }
    SceneNavigation.displayProgressBar({ label: 'Updating powers', pct: 100 });
    ui.notifications.notify(`Update complete.`);
}

export function playAudioDeath(rollMode = 'publicroll') {
    const audioPlayTriggers = game.settings.get('ars', 'audioPlayTriggers');
    const audioTriggersVolume = game.settings.get('ars', 'audioTriggersVolume');
    console.log('utilities.js playAudioDeath', {
        rollMode,
        audioPlayTriggers,
        audioTriggersVolume,
    });
    if (audioPlayTriggers) {
        const audioTriggerDeath = game.settings.get('ars', 'audioTriggerDeath');
        foundry.audio.AudioHelper.play(
            {
                src: audioTriggerDeath,
                volume: audioTriggersVolume,
            },
            false
        );
    }
}

export function playAudioUnconscious(rollMode = 'publicroll') {
    const audioPlayTriggers = game.settings.get('ars', 'audioPlayTriggers');
    const audioTriggersVolume = game.settings.get('ars', 'audioTriggersVolume');
    console.log('utilities.js playAudioUnconscious', {
        rollMode,
        audioPlayTriggers,
        audioTriggersVolume,
    });
    if (audioPlayTriggers) {
        const audioTriggerUnconscious = game.settings.get('ars', 'audioTriggerUnconscious');
        foundry.audio.AudioHelper.play(
            {
                src: audioTriggerUnconscious,
                volume: audioTriggersVolume,
            },
            false
        );
    }
}

/**
 * Delays the execution of a function.
 * @param {Function} callback - A function to execute after the delay.
 * @param {number} delay - The delay in milliseconds before executing the callback.
 * @returns {number} The timeout ID that can be used to cancel the timeout with clearTimeout.
 */
export function delayExecution(callback, delay) {
    const timeoutId = setTimeout(callback, delay);
    return timeoutId;
}

/**
 * Return whether dice rolls for dice so nice should show to everyone or not
 * @param {String} rollMode
 * @returns {Boolean}
 */
export function diceRollModeVisibility(rollMode, self = false) {
    console.log('CONST', { CONST });
    switch (rollMode) {
        case CONST.DICE_ROLL_MODES.PUBLIC:
            return true;
        case CONST.DICE_ROLL_MODES.PRIVATE:
        case CONST.DICE_ROLL_MODES.BLIND:
        case CONST.DICE_ROLL_MODES.SELF:
            return false;
            break;
        default:
            return true;
    }
}

/**
 *
 * Find Token by ID and return it
 *
 * @param {string} tokenId - The ID of the token to find.
 * @param {string} [sceneId] - The ID of the scene to search. If not provided, searches all scenes.
 * @returns {Token|null} The found Token object or null if not found.
 *
 */
export function getTokenById(tokenId, sceneId = null) {
    // Check if a specific sceneId is provided
    if (sceneId) {
        // Try to find the specified scene using the provided sceneId
        let scene = game.scenes.get(sceneId);
        // If the scene is found, try to find the token within that scene
        if (scene) {
            let token = scene.tokens.get(tokenId);
            // If the token is found, return the token object
            if (token) {
                return token;
            }
        }
    } else {
        // If no sceneId is provided, loop through all scenes in the game
        for (let scene of game.scenes.contents) {
            // Try to find the token within the current scene using the provided tokenId
            let token = scene.tokens.get(tokenId);
            // If the token is found, return the token object
            if (token) {
                return token;
            }
        }
    }
    // If the token is not found in the specified or all scenes, return null
    return null;
}

/**
 *
 * Create a hash id that is the same using the provided effectId and actorId
 *
 * @param {String} effectId
 * @param {String} actorId
 * @returns {String} hash of the 2 ids.
 */
export function createHashFromIds(effectId, actorId) {
    const combinedString = `${effectId}-${actorId}`;
    let hash = 0;
    for (let i = 0; i < combinedString.length; i++) {
        const char = combinedString.charCodeAt(i);
        hash = (hash << 5) - hash + char;
        hash |= 0; // Convert to 32bit integer
    }
    const uniqueId = Math.abs(hash).toString(36).padStart(16, '0').slice(0, 16);
    return uniqueId;
}

/**
 * Convert the old *.system.actions to the new *.system.actionGroups
 *
 * Incase something is missed in a migration this can be used.
 *
 * This is safe to use as it will only convert items that do not
 * have a *.system.actionGroup but do have .actions.
 *
 *
 * This can be removed after v13 probably
 */
export async function ConvertOldActionsManually() {
    /**
     * this is the code used to convert old actions to new style
     *
     * this might be used in older migrate style
     *
     * const ag1 = game.ars.ARSAction.convertFromActionBundle(_token.actor, _token.actor.system.actions);
     *
     * const t1 = game.ars.ARSActionGroup.serializeGroups(ag1);
     *
     * _token.actor.update({'system.actionGroups':t1})
     *
     */
    ui.notifications.info(`Starting action to actionV2...`);

    // convert the bundle to actionGroups
    async function processObject(obj) {
        if (!obj) return;
        if (obj?.system?.actions?.length && !obj.system.actionGroups?.length) {
            console.log(`Processing object ${obj.name}...`, { obj });
            // console.log(`Processing ${obj.name}'s actions to actionsV2`, { obj });

            obj.actionGroups = game.ars.ARSAction.convertFromActionBundle(obj, obj.system.actions);
            await game.ars.ARSActionGroup.saveAll(obj);
        } else if (obj.system.actionGroups?.length) {
            // to save the new format of castShape
            await game.ars.ARSActionGroup.saveAll(obj);
        }
    }

    // convert actor and their contained items actions
    async function processActor(actor) {
        if (!actor) return;

        processObject(actor);
        for (const item of actor.items) {
            await processObject(item);
        }
    }

    // check all scenes and convert all tokens actions
    for (const scene of game.scenes) {
        console.log(`Processing scene `, { scene });
        for (const token of scene.tokens) {
            // console.log(`Processing token ${token.name}`, { token });
            await processActor(token.actor);
        }
    }

    // check all actors in world and process actions
    for (const actor of game.actors) {
        await processActor(actor);
    }

    // check all items in world and process actions
    for (const item of game.items) {
        await processObject(item);
    }
    ui.notifications.info(`...DONE`, { permanent: true });
}

/**
 * @summary Drives inventory filtering
 * @param {*} html - Container context
 * @param {*} filter - Filter value
 */
export async function filterHelper(html, filter) {
    const items = html.find('.item-list.inventory .item-entry');
    const isGM = game.user.isGM;

    if (filter === 'none') {
        items.show();
    } else {
        items.hide();

        items.each(function () {
            const row = $(this);
            const type = (row.attr('data-type') || '').trim().toLowerCase();
            const isMagic = row.attr('data-magic') === 'true' || type === 'spell';
            const location = (row.attr('data-location') || '').trim().toLowerCase();
            const identified = row.attr('data-identified') === 'true';

            // dont show unidentified magic or items to players who dont know what they're yet!
            if (!isGM) {
                if ((isMagic && row.attr('data-identified') === 'false') || !identified) {
                    return;
                }
            }

            if (
                (filter === 'magic' && isMagic) ||
                (filter === 'indentified' && identified) ||
                (filter === 'unidentified' && !identified) ||
                (filter === 'equipped' && location === 'equipped') ||
                (filter === 'carried' && location === 'carried') ||
                filter === type
            ) {
                row.parents('.in-container').show();
                row.show();
            }
        });
    }
}

/**
 * @summary Drives inventory searching
 * @param {*} html - Container context
 * @param {*} searchQuery - Search string
 * @param {*} filter - Filter value
 */
export async function searchHelper(html, searchQuery, filter) {
    let items = html.find('.item-list.inventory .item-entry');

    if (filter !== 'none') {
        switch (filter) {
            case 'magic':
                if (game.user.isGM) {
                    items = items.filter('[data-magic="true"], [data-type="spell"]');
                } else {
                    items = items.filter(
                        '[data-magic="true"][data-identified="true"], [data-type="spell"][data-identified="true"]'
                    );
                }
                break;
            case 'indentified':
                items = items.filter('[data-identified="true"]');
                break;
            case 'unidentified':
                if (game.user.isGM) {
                    items = items.filter('[data-identified="false"]');
                }
                break;
            case 'equipped':
                items = items.filter('[data-location="equipped"]');
                break;
            case 'carried':
                items = items.filter('[data-location="carried"]');
                break;
            default:
                items = items.filter(`[data-type="${filter}"]`);
                break;
        }
    }

    if (searchQuery === '') {
        items.show();
    } else {
        items.hide();

        items.each(function () {
            const row = $(this);
            const name = (row.attr('data-name') || '').trim().toLowerCase();

            if (name.includes(searchQuery)) {
                row.parents('.in-container').show();
                row.show();
            }
        });
    }
}

/**
 * Initialize codeMirror dynamically on (n) textareas within a given scope
 * @param {$element} container - scope
 */
export async function initCodeMirror(container) {
    // delegate button launch event to the container
    container.not('.cm-initialized').on('click', '.cm-launch', function (e) {
        const effectContainer = $(this).closest('.effect-change');
        const textarea = effectContainer.find('.effect-editor')[0];
        const toolbar = effectContainer.find('.cm-toolbar');
        const btnFormat = toolbar.find('#format-code');
        const btnClose = toolbar.find('#close');

        // if toggling instance - change back to textarea and destroy
        if (textarea.codemirrorInstance) {
            textarea.codemirrorInstance.toTextArea();
            textarea.codemirrorInstance = null;
            toolbar.hide();
            return;
        }

        // expose toolbar
        toolbar.show();

        // initialization
        const cmInstance = CodeMirror.fromTextArea(textarea, {
            mode: 'application/json',
            lineNumbers: true,
            theme: 'default',
        });

        // on change - update source textarea
        cmInstance.on('change', (cm) => {
            textarea.value = cm.getValue();
        });

        // format
        btnFormat.click((e) => {
            try {
                const code = cmInstance.getValue();
                const formattedCode = js_beautify(JSON.stringify(JSON.parse(code), null, 2));
                cmInstance.setValue(formattedCode);
            } catch (e) {
                // console.error('JSON formatting error:', e);
                return false;
            }
            return false;
        });

        // destroy codemirror instance
        btnClose.click(() => {
            textarea.value = cmInstance.getValue();
            cmInstance.toTextArea();
            textarea.codemirrorInstance = null;
            toolbar.hide();
            return false;
        });

        // set instance to node
        textarea.codemirrorInstance = cmInstance;

        // format on open
        btnFormat.click();
    });

    // tag as completed so that it never double initializes
    container.addClass('cm-initialized');
}

// import { isControlActive, isAltActive,isShiftActive } from './utilities.js';
/** detect if CONTROL key is active */
export function isControlActive() {
    return keyboard.isModifierActive(KeyboardManager.MODIFIER_KEYS.CONTROL);
}
/** detect if ALT key is active */
export function isAltActive() {
    return keyboard.isModifierActive(KeyboardManager.MODIFIER_KEYS.ALT);
}
/** detect if SHIFT key is active */
export function isShiftActive() {
    return keyboard.isModifierActive(KeyboardManager.MODIFIER_KEYS.SHIFT);
}

// authoring scripts to help with content
window.authoringHelpers = function () {
    // Function to set images based on path
    async function setActorTokenImages(imageDirectoryPath = 'modules/mc-planescape/assets/tokens/') {
        // Get all files in the specified directory using FilePicker
        const result = await FilePicker.browse('data', imageDirectoryPath);

        // util helper to find the closest filename match based on actor's name
        const findClosestMatch = (files, actorName, imageDirectoryPath) => {
            let bestMatch = null;
            let highestSimilarity = 0;

            files.forEach((file) => {
                // Remove the directory path, then remove the file extension
                let fileName = file
                    .replace(imageDirectoryPath, '') // Remove the root directory path
                    .replace(/\.[^/.]+$/, '') // Remove only the final dot and file extension
                    .replace(/[^a-zA-Z]/g, '') // Remove non-letter characters
                    .toLowerCase(); // Convert to lowercase

                const normalizedActorName = actorName.replace(/[^a-zA-Z]/g, '').toLowerCase();

                console.log('File:', fileName);
                console.log('Actor:', normalizedActorName);

                // Calculate similarity score
                const similarity = longestSubstringMatchScore(normalizedActorName, fileName);

                if (similarity > highestSimilarity) {
                    highestSimilarity = similarity;
                    bestMatch = file;
                }
            });

            return bestMatch;
        };

        // util helper - calculate similarity based on longest matching word sequenceh
        const longestSubstringMatchScore = (str1, str2) => {
            let longestMatchLength = 0;

            for (let i = 0; i < str1.length; i++) {
                for (let j = i + 1; j <= str1.length; j++) {
                    const substring = str1.slice(i, j);
                    if (str2.includes(substring) && substring.length > longestMatchLength) {
                        longestMatchLength = substring.length;
                    }
                }
            }

            return longestMatchLength;
        };

        if (result.files.length === 0) {
            ui.notifications.warn(`No images found in directory: ${imageDirectoryPath}`);
            return;
        }

        // Loop through all actors
        for (let actor of game.actors.contents) {
            const actorName = actor.name;

            // Find the closest matching file based on actor name
            const bestMatch = findClosestMatch(result.files, actorName, imageDirectoryPath);

            if (bestMatch) {
                console.log(`Setting image for ${actorName} to ${bestMatch}`);

                // Update the actor's portrait image
                await actor.update({
                    img: img,
                });

                await actor.prototypeToken.update({
                    'texture.src': img,
                });
                ui.notifications.info(`Updated token image for ${actorName}`);
            } else {
                console.warn(`No suitable image found for actor: ${actorName}`);
            }
        }
    }

    // update protoype image from base image
    // Update prototype image from base image with optional updates for the actor only
    async function updateActorProperties(optionalActorUpdates = {}) {
        // Loop through all actors
        for (let actor of game.actors.contents) {
            const img = actor.img; // Get the current portrait image

            // Default updates for the actor
            let actorUpdates = {
                img: img,
            };

            // Merge optionalActorUpdates only with actor updates
            actorUpdates = { ...actorUpdates, ...optionalActorUpdates };

            // Default update for the prototype token image
            let prototypeTokenUpdates = {
                'texture.src': img, // Use texture.src to update the token image
            };

            // Update the actor's portrait image and system details
            await actor.update(actorUpdates);

            // Update the actor's prototype token image
            await actor.prototypeToken.update(prototypeTokenUpdates);
        }
    }

    // wrapper dialog for power builder
    function openPowersBuilderDialog() {
        new Dialog({
            title: 'Create Powers from Journal',
            content: `
                <form>
                    <div class="form-group">
                        <label>Journal ID:</label>
                        <input type="text" name="journalId" value="agAQF6hmObr1tkw2" />
                    </div>
                    <div class="form-group">
                        <label>Folder Name:</label>
                        <input type="text" name="folderName" value="Clairsentience" />
                    </div>
                    <div class="form-group">
                        <label>Discipline:</label>
                        <input type="text" name="discipline" value="clairsentience" /> <!-- Default value for discipline -->
                    </div>
                    <div class="form-group">
                        <label>Compendium ID:</label>
                        <input type="text" name="compendiumId" value="2e-complete-psionics-handbook.2e-complete-psionics-journals" placeholder="moduleName.packName" /> <!-- Compendium ID field -->
                    </div>
                    <div class="form-group">
                        <label>Start Page ID (Optional):</label>
                        <input type="text" name="startPageId" value="gtOOkI0UlwchA9KC" />
                    </div>
                    <div class="form-group">
                        <label>End Page ID (Optional):</label>
                        <input type="text" name="endPageId" value="0OINJX2ceOB3Jfnv" />
                    </div>
                </form>
            `,
            buttons: {
                create: {
                    label: 'Create Powers',
                    callback: (html) => {
                        const journalId = html.find('[name="journalId"]').val();
                        const folderName = html.find('[name="folderName"]').val();
                        const discipline = html.find('[name="discipline"]').val(); // Get the discipline value
                        const compendiumId = html.find('[name="compendiumId"]').val(); // Get the compendium ID value
                        const startPageId = html.find('[name="startPageId"]').val();
                        const endPageId = html.find('[name="endPageId"]').val();
                        createPowersFromJournal(journalId, folderName, discipline, compendiumId, startPageId, endPageId); // Pass compendiumId as a new parameter
                    },
                },
                cancel: {
                    label: 'Cancel',
                },
            },
            default: 'create',
        }).render(true);
    }

    // scan journal and create powers
    async function createPowersFromJournal(
        journalId,
        folderName = 'testing',
        discipline = 'psychometabolism',
        compendiumName = '2e-complete-psionics-handbook.2e-complete-psionics-journals', // Use the compendium name instead of a direct journal ID
        startPageId = '',
        endPageId = ''
    ) {
        // Get the folder where the items will be stored, or create it if it doesn't exist
        let folder = game.folders.find((f) => f.name === folderName && f.type === 'Item');
        if (!folder) {
            folder = await Folder.create({
                name: folderName,
                type: 'Item',
                parent: null,
            });
        }

        const lookup = {
            'Aura Sight': {
                img: 'icons/magic/control/silhouette-hold-change-blue.webp',
            },
            Clairaudience: {
                img: 'icons/magic/sonic/projectile-sound-rings-wave.webp',
            },
            Clairvoyance: {
                img: 'icons/magic/perception/third-eye-blue-red.webp',
            },
            'Object Reading': {
                img: 'icons/sundries/gaming/dice-runed-brown.webp',
            },
            Precognition: {
                img: 'icons/magic/time/arrows-circling-pink.webp',
            },
            'Sensitivity to Psychic Impressions': {
                img: 'icons/magic/time/day-night-sunset-sunrise.webp',
            },
            'All-Round Vision': {
                img: 'icons/creatures/eyes/humanoid-single-yellow.webp',
            },
            'Combat Mind': {
                img: 'icons/skills/melee/swords-triple-orange.webp',
            },
            'Danger Sense': {
                img: 'icons/magic/death/skeleton-worn-skull-tan.webp',
            },
            'Feel Light': {
                img: 'icons/magic/light/hand-sparks-smoke-teal.webp',
            },
            'Feel Sound': {
                img: 'icons/magic/sonic/explosion-shock-sound-wave.webp',
            },
            'Hear Light': {
                img: 'icons/magic/light/explosion-impact-purple.webp',
            },
            'Know Direction': {
                img: 'icons/tools/navigation/compass-chain-blue.webp',
            },
            'Know Location': {
                img: 'icons/tools/navigation/map-marked-green.webp',
            },
            'Poison Sense': {
                img: 'icons/consumables/potions/potion-labeled-poison-white.webp',
            },
            'Radial Navigation': {
                img: 'icons/tools/navigation/watch-simple-blue.webp',
            },
            'See Sound': {
                img: 'icons/magic/sonic/bell-alarm-red-purple.webp',
            },
            'Spirit Sense': {
                img: 'icons/magic/death/undead-ghost-scream-teal.webp',
            },
            'Create Object': {
                img: 'icons/magic/earth/projectile-stone-boulder-blue.webp',
            },
            Detonate: {
                img: 'icons/magic/fire/explosion-fireball-large-blue.webp',
            },
            Disintegrate: {
                img: 'icons/magic/unholy/beam-impact-purple.webp',
            },
            'Molecular Rearrangement': {
                img: 'icons/magic/water/orb-water-bubbles-blue.webp',
            },
            'Project Force': {
                img: 'icons/magic/sonic/projectile-shock-wave-blue.webp',
            },
            Telekinesis: {
                img: 'icons/magic/earth/projectile-boulder-debris.webp',
            },
            'Animate Object': {
                img: 'icons/containers/kitchenware/vase-clay-painted-brown-white.webp',
            },
            'Animate Shadow': {
                img: 'icons/magic/unholy/silhouette-evil-horned-giant.webp',
            },
            'Ballistic Attack': {
                img: 'icons/magic/earth/projectile-stone-bullet-pink.webp',
            },
            'Control Body': {
                img: 'icons/magic/control/control-influence-puppet.webp',
            },
            'Control Flames': {
                img: 'icons/magic/fire/elemental-creature-horse.webp',
            },
            'Control Light': {
                img: 'icons/magic/light/beam-rays-yellow-blue-small.webp',
            },
            'Control Sound': {
                img: 'icons/magic/sonic/explosion-impact-shock-wave.webp',
            },
            'Control Wind': {
                img: 'icons/magic/air/air-pressure-shield-blue.webp',
            },
            'Create Sound': {
                img: 'icons/magic/sonic/scream-wail-shout-teal.webp',
            },
            'Inertial Barrier': {
                img: 'icons/magic/defensive/barrier-shield-dome-blue-purple.webp',
            },
            Levitation: {
                img: 'icons/skills/movement/arrows-up-trio-red.webp',
            },
            'Molecular Agitation': {
                img: 'icons/magic/unholy/projectiles-binary-pink.webp',
            },
            'Molecular Manipulation': {
                img: 'icons/magic/unholy/projectiles-blood-salvo-red.webp',
            },
            Soften: {
                img: 'icons/commodities/materials/slime-thick-blue.webp',
            },
            'Animal Affinity': {
                img: 'icons/magic/nature/wolf-paw-glow-large-teal-blue.webp',
            },
            'Complete Healing': {
                img: 'icons/magic/life/cross-beam-green.webp',
            },
            'Death Field': {
                img: 'icons/magic/unholy/orb-glowing-purple.webp',
            },
            'Energy Containment': {
                img: 'icons/magic/light/explosion-star-glow-silhouette.webp',
            },
            'Life Draining': {
                img: 'icons/magic/unholy/energy-smoke-pink.webp',
            },
            Metamorphosis: {
                img: 'icons/creatures/abilities/lion-roar-yellow.webp',
            },
            'Shadow-form': {
                img: 'icons/magic/perception/silhouette-stealth-shadow.webp',
            },
            'Absorb Disease': {
                img: 'icons/skills/wounds/blood-cells-vessel-blue.webp',
            },
            'Adrenaline Control': {
                img: 'icons/magic/control/orb-web-hold.webp',
            },
            Aging: {
                img: 'icons/magic/death/hand-withered-gray.webp',
            },
            Biofeedback: {
                img: 'icons/commodities/biological/organ-heart-red.webp',
            },
            'Body Control': {
                img: 'icons/magic/control/buff-strength-muscle-damage-orange.webp',
            },
            'Body Equilibrium': {
                img: 'icons/magic/movement/abstract-ribbons-red-orange.webp',
            },
            'Body Weaponry': {
                img: 'icons/magic/unholy/hand-fire-skeleton-pink.webp',
            },
            Catfall: {
                img: 'icons/magic/movement/chevrons-down-yellow.webp',
            },
            'Cause Decay': {
                img: 'icons/magic/nature/plant-undersea-seaweed-glow-green.webp',
            },
            'Cell Adjustment': {
                img: 'icons/skills/wounds/blood-cells-vessel-red.webp',
            },
            'Chameleon Power': {
                img: 'icons/magic/nature/leaf-armor-scale-worn-green.webp',
            },
            'Chemical Simulation': {
                img: 'icons/skills/wounds/blood-cells-disease-green.webp',
            },
            Displacement: {
                img: 'icons/magic/defensive/illusion-evasion-echo-purple.webp',
            },
            'Double Pain': {
                img: 'icons/skills/wounds/injury-face-impact-orange.webp',
            },
            'Ectoplasmic Form': {
                img: 'icons/magic/death/undead-ghost-scream-teal.webp',
            },
            'Enhanced Strength': {
                img: 'icons/magic/control/debuff-chains-shackle-movement-red.webp',
            },
            Expansion: {
                img: 'icons/magic/control/encase-creature-monster-hold.webp',
            },
            'Flesh Armor': {
                img: 'icons/magic/defensive/armor-stone-skin.webp',
            },
            'Graft Weapon': {
                img: 'icons/skills/melee/strike-weapon-polearm-ice-blue.webp',
            },
            'Heightened Senses': {
                img: 'icons/magic/perception/eye-ringed-glow-angry-small-teal.webp',
            },
            Immovability: {
                img: 'icons/magic/defensive/shield-barrier-deflect-teal.webp',
            },
            'Lend Health': {
                img: 'icons/magic/life/heart-hand-gold-green-light.webp',
            },
            'Mind Over Body': {
                img: 'icons/magic/symbols/chevron-elipse-circle-blue.webp',
            },
            Reduction: {
                img: 'icons/magic/control/encase-creature-humanoid-hold.webp',
            },
            'Share Strength': {
                img: 'icons/magic/control/buff-flight-wings-runes-red-yellow.webp',
            },
            'Suspend Animation': {
                img: 'icons/magic/water/orb-ice-glow.webp',
            },
            Banishment: {
                img: 'icons/magic/unholy/orb-swirling-teal.webp',
            },
            'Probability Travel': {
                img: 'icons/magic/sonic/explosion-shock-wave-teal.webp',
            },
            'Summon Planar Creature': {
                img: 'icons/magic/unholy/strike-body-explode-disintegrate.webp',
            },
            Teleport: {
                img: 'icons/magic/light/explosion-star-glow-silhouette.webp',
            },
            'Teleport Other': {
                img: 'icons/magic/light/explosion-star-glow-silhouette.webp',
            },
            'Astral Projection': {
                img: 'icons/magic/symbols/triangle-glow-purple.webp',
            },
            'Dimensional Door': {
                img: 'icons/magic/light/beam-deflect-path-yellow.webp',
            },
            'Dimension Walk': {
                img: 'icons/magic/air/wind-vortex-swirl-purple.webp',
            },
            'Dream Travel': {
                img: 'icons/magic/perception/orb-crystal-ball-scrying-blue.webp',
            },
            'Teleport Trigger': {
                img: 'icons/magic/light/explosion-star-glow-silhouette.webp',
            },
            'Time Shift': {
                img: 'icons/magic/time/clock-spinning-gold-pink.webp',
            },
            'Time/Space Anchor': {
                img: 'icons/magic/time/clock-stopwatch-white-blue.webp',
            },
            Domination: {
                img: 'icons/magic/control/silhouette-hold-change-green.webp',
            },
            Ejection: {
                img: 'icons/magic/light/circle-window-clock-blue.webp',
            },
            'Fate Link': {
                img: 'icons/magic/time/arrows-circling-green.webp',
            },
            'Mass Domination': {
                img: 'icons/magic/control/hypnosis-mesmerism-pendulum.webp',
            },
            Mindlink: {
                img: 'icons/magic/perception/hand-eye-fire-blue.webp',
            },
            Mindwipe: {
                img: 'icons/magic/lightning/orb-ball-blue.webp',
            },
            Probe: {
                img: 'icons/magic/perception/mask-stone-eyes-orange.webp',
            },
            'Psionic Blast': {
                img: 'icons/magic/lightning/bolt-strike-beam-pink.webp',
            },
            'Superior Invisibility': {
                img: 'icons/magic/perception/shadow-stealth-eyes-purple.webp',
            },
            'Switch Personality': {
                img: 'icons/skills/social/diplomacy-handshake.webp',
            },
            'Tower of Iron Will': {
                img: 'icons/magic/lightning/barrier-shield-crackling-orb-pink.webp',
            },
            Attraction: {
                img: 'icons/magic/life/heart-glowing-red.webp',
            },
            Aversion: {
                img: 'icons/magic/death/mouth-teeth-fangs-vampire.webp',
            },
            Awe: {
                img: 'icons/magic/control/fear-fright-white.webp',
            },
            'Conceal Thoughts': {
                img: 'icons/magic/defensive/barrier-shield-dome-deflect-teal.webp',
            },
            Contact: {
                img: 'icons/magic/lightning/bolt-strike-explosion-blue.webp',
            },
            Daydream: {
                img: 'icons/magic/light/hand-sparks-glow-yellow.webp',
            },
            'Ego Whip': {
                img: 'icons/magic/light/beam-rays-magenta-large.webp',
            },
            Empathy: {
                img: 'icons/magic/light/beam-rays-orange-small.webp',
            },
            ESP: {
                img: 'icons/magic/perception/third-eye-blue-red.webp',
            },
            'False Sensory Input': {
                img: 'icons/magic/perception/hand-eye-pink.webp',
            },
            'Id Insinuation': {
                img: 'icons/magic/light/beams-rays-orange-purple.webp',
            },
            'Identity Penetration': {
                img: 'icons/magic/perception/eye-slit-red-orange.webp',
            },
            'Incarnation Awareness': {
                img: 'icons/magic/perception/eye-tendrils-web-purple.webp',
            },
            'Inflict Pain': {
                img: 'icons/magic/death/hand-undead-skeleton-fire-pink.webp',
            },
            'Intellect Fortress': {
                img: 'icons/magic/lightning/barrier-shield-orb-pink.webp',
            },
            'Invincible Foes': {
                img: 'icons/magic/perception/silhouette-stealth-shadow.webp',
            },
            Invisibility: {
                img: 'icons/magic/perception/shadow-stealth-eyes-purple.webp',
            },
            'Life Detection': {
                img: 'icons/magic/life/cross-explosion-burst-green.webp',
            },
            'Mental Barrier': {
                img: 'icons/magic/lightning/orb-ball-purple.webp',
            },
            'Mind Bar': {
                img: 'icons/magic/lightning/orb-ball-spiral-blue.webp',
            },
            'Mind Blank': {
                img: 'icons/magic/lightning/projectile-tendrils-teal.webp',
            },
            'Mind Thrust': {
                img: 'icons/magic/lightning/projectiles-tendril-salvo-pink.webp',
            },
            'Phobia Amplification': {
                img: 'icons/magic/death/skull-energy-light-purple.webp',
            },
            'Post-Hypnotic Suggestion': {
                img: 'icons/magic/perception/eye-ringed-glow-angry-teal.webp',
            },
            'Psychic Crush': {
                img: 'icons/magic/lightning/bolt-strike-embers-teal.webp',
            },
            'Psychic Impersonation': {
                img: 'icons/magic/air/air-smoke-casting.webp',
            },
            'Psychic Messenger': {
                img: 'icons/magic/sonic/projectile-sound-rings-wave.webp',
            },
            Repugnance: {
                img: 'icons/magic/death/projectile-skull-fire-orange-red.webp',
            },
            'Send Thoughts': {
                img: 'icons/magic/perception/orb-eye-scrying.webp',
            },
            'Sight Link': {
                img: 'icons/magic/perception/eye-ringed-green.webp',
            },
            'Sound Link': {
                img: 'icons/magic/sonic/explosion-impact-shock-wave.webp',
            },
            'Synaptic Static': {
                img: 'icons/magic/light/explosion-impact-purple.webp',
            },
            'Taste Link': {
                img: 'icons/consumables/food/soup-broth-bowl-wooden-yellow.webp',
            },
            'Telempathic Projection': {
                img: 'icons/magic/perception/orb-crystal-ball-scrying-blue.webp',
            },
            'Thought Shield': {
                img: 'icons/magic/lightning/bolt-strike-blue-white.webp',
            },
            Truthear: {
                img: 'icons/magic/perception/eye-slit-pink.webp',
            },
            Appraise: {
                img: 'icons/magic/perception/eye-slit-orange.webp',
            },
            'Aura Alteration': {
                img: 'icons/magic/control/sihouette-hold-beam-green.webp',
            },
            Empower: {
                img: 'icons/weapons/swords/sword-gold-holy.webp',
            },
            'Psychic Clone': {
                img: 'icons/magic/control/energy-stream-link-blue.webp',
            },
            'Psychic Surgery': {
                img: 'icons/skills/wounds/anatomy-organ-brain-pink-red.webp',
            },
            'Split Personality': {
                img: 'icons/magic/control/mouth-smile-deception-purple.webp',
            },
            Ultrablast: {
                img: 'icons/magic/sonic/explosion-shock-sound-wave.webp',
            },
            Cannibalize: {
                img: 'icons/magic/death/hand-withered-gray.webp',
            },
            Convergence: {
                img: 'icons/magic/perception/third-eye-blue-red.webp',
            },
            Enhancement: {
                img: 'icons/magic/light/orbs-smoke-pink.webp',
            },
            Gird: {
                img: 'icons/magic/symbols/ring-circle-smoke-blue.webp',
            },
            Intensify: {
                img: 'icons/magic/lightning/barrier-shield-crackling-orb-pink.webp',
            },
            Magnify: {
                img: 'icons/magic/lightning/orb-ball-spiral-blue.webp',
            },
            'Martial Trance': {
                img: 'icons/magic/light/orb-shadow-blue.webp',
            },
            Prolong: {
                img: 'icons/magic/time/hourglass-brown-orange.webp',
            },
            'Psionic Inflation': {
                img: 'icons/magic/unholy/beams-impact-pink.webp',
            },
            'Psionic Sense': {
                img: 'icons/magic/perception/orb-crystal-ball-scrying-blue.webp',
            },
            'Psychic Drain': {
                img: 'icons/magic/control/energy-stream-link-spiral-teal.webp',
            },
            Receptacle: {
                img: 'icons/sundries/misc/key-ring-long-silver.webp',
            },
            Retrospection: {
                img: 'icons/magic/perception/orb-crystal-ball-scrying.webp',
            },
            Splice: {
                img: 'icons/magic/time/arrows-circling-pink.webp',
            },
            'Stasis Field': {
                img: 'icons/magic/defensive/barrier-shield-dome-blue-purple.webp',
            },
            Wrench: {
                img: 'icons/magic/control/silhouette-grow-shrink-blue.webp',
            },
        };

        console.log('--------------------------------------------- create powers ---------------------------------------------');

        // Load the compendium
        const compendium = game.packs.get(compendiumName);
        if (!compendium) {
            ui.notifications.error(`Compendium with name ${compendiumName} not found.`);
            return;
        }

        // Load the Journal Entry from the compendium
        const journalEntry = await compendium.getDocument(journalId);
        // const journalEntry = game.journal.get(journalId // world journal version
        if (!journalEntry) {
            ui.notifications.error(`Journal Entry with ID ${journalId} not found in the compendium.`);
            return;
        }

        const hasStartPageId = startPageId !== '';
        const hasEndPageId = endPageId !== '';

        let startProcessing = !hasStartPageId; // Start immediately if no start page ID is given
        let endProcessing = false;

        // Loop through each page of the journal
        for (let page of journalEntry.pages.contents) {
            // Skip pages until we reach the start page if startPageId is provided
            if (hasStartPageId && page.id === startPageId) {
                startProcessing = true;
            }

            // Process only if we are in the valid range
            if (startProcessing && !endProcessing) {
                const powerName = page.name.trim(); // Use the page title as the power name
                const pageContent = page.text.content.trim(); // Content of the page

                // Create a DOM parser to turn the HTML into a traversable document
                const parser = new DOMParser();
                const doc = parser.parseFromString(pageContent, 'text/html');

                const defaultData = {
                    discipline,
                };

                const powerData = {
                    name: powerName,
                    type: 'power',
                    img: 'icons/magic/perception/third-eye-blue-red.webp', // Default image path
                    data: defaultData,
                };

                // Check if the power name exists in the lookup and assign the image if found
                if (lookup[powerName]) {
                    powerData.img = lookup[powerName].img;
                }

                // Search for an existing world item and update icon/action groups if found
                const existingPower = game.items.find((i) => i.name === powerName && i.type === 'power');
                if (existingPower) {
                    // Copy the properties to powerData if needed
                    powerData.img = existingPower.img;
                    powerData.data.actionGroups = existingPower.system.actionGroups;
                    console.log(`Found existing power: ${powerName}. Using img: ${powerData.img}`);
                }

                let captureDescription = false; // Flag to start capturing description after 'Type' field

                // Parse the content of the page
                let currentElement = doc.body.firstChild;
                let descriptionHTML = ''; // For storing the description data
                let hasMaintain = false;

                // Loop through all elements of the page content
                while (currentElement) {
                    if (currentElement.tagName === 'P') {
                        const content = currentElement.textContent.trim();

                        if (!captureDescription) {
                            if (content.startsWith('Power Score:') && !powerData.data.ability) {
                                // Updated regex to handle space between sign and number (e.g., "- 5")
                                // Updated regex to handle both "-" and "–" (en dash), and any space between the sign and number
                                const match = content.match(/Power Score:\s*(\w+)\s*[–-]?\s*(\d+)?/i);

                                if (match) {
                                    powerData.data.ability = match[1].toLowerCase();

                                    // Clean up any spaces in the ability modifier (e.g., "– 5" or "- 5" -> "-5")
                                    if (match[2]) {
                                        powerData.data.abilityMod = parseInt(`-${match[2].replace(/\s+/g, '')}`, 10);
                                    } else {
                                        powerData.data.abilityMod = 0;
                                    }
                                }
                            }

                            if (content.startsWith('Initial Cost:') && !powerData.data.powercost) {
                                powerData.data.powercost = parseInt(content.replace('Initial Cost:', '').trim());
                                if (isNaN(powerData.data.powercost)) powerData.data.powercost = 0;
                            }

                            if (content.startsWith('Maintenance Cost:') && !powerData.data.maintenance) {
                                const maintenance = content.replace('Maintenance Cost:', '').trim().toLowerCase();
                                powerData.data.maintenance = maintenance;
                                if (!/^(0|na|n\/a|none)$/.test(maintenance)) {
                                    hasMaintain = true;
                                }
                            }

                            if (content.startsWith('Range:') && !powerData.data.range) {
                                powerData.data.range = content.replace('Range:', '').trim().toLowerCase();
                            }

                            if (content.startsWith('Preparation Time:') && !powerData.data.prepTime) {
                                powerData.data.prepTime = content.replace('Preparation Time:', '').trim().toLowerCase();
                            }

                            if (content.startsWith('Area of Effect:') && !powerData.data.areaOfEffect) {
                                powerData.data.areaOfEffect = content.replace('Area of Effect:', '').trim().toLowerCase();
                            }

                            if (content.startsWith('Prerequisite:') && !powerData.data.prerequisites) {
                                powerData.data.prerequisites = content.replace('Prerequisite:', '').trim().toLowerCase();
                            }

                            if (content.startsWith('Type:') && !powerData.data.powerCategory) {
                                powerData.data.powerCategory = content.replace('Type:', '').trim().toLowerCase();
                                // Once 'Type' is found, start capturing the description
                                captureDescription = true;
                            }
                        }
                    }

                    if (captureDescription) {
                        // Append all remaining content as part of the description
                        descriptionHTML += currentElement.outerHTML;
                    }

                    // Move to the next sibling
                    currentElement = currentElement.nextSibling;
                }

                // Use the current page to construct the @Embed reference dynamically
                const embedCode = `@Embed[Compendium.${compendiumName}.JournalEntry.${journalId}.JournalEntryPage.${page.id}]{ }`;

                // Set the description to be the @Embed reference
                powerData.data.description = embedCode;

                let changes = [];
                changes.push({
                    key: 'special.status',
                    mode: 0,
                    value: powerData.name,
                });

                if (hasMaintain) {
                    let maintenance = powerData.data.maintenance;

                    // Extract number from maintenance (if any)
                    const diceMatch = maintenance.match(/\b\d+d\d+\b/);
                    const numberMatch = maintenance.match(/\d+/);
                    let formula = numberMatch ? parseInt(numberMatch[0], 10) : 0;
                    if (diceMatch) formula = diceMatch;

                    formula = formula + '';

                    // Set cycle based on keywords in the maintenance string
                    let cycle = 'round';
                    if (maintenance.includes('day')) {
                        cycle = 'day';
                    } else if (maintenance.includes('hour')) {
                        cycle = 'hour';
                    } else if (maintenance.includes('round')) {
                        cycle = 'round';
                    } else if (maintenance.includes('turn')) {
                        cycle = 'turn';
                    }

                    changes.push({
                        key: 'special.ongoing',
                        mode: 0,
                        value: JSON.stringify({
                            type: 'pspmaintain',
                            rate: '1',
                            cycle: cycle,
                            dmgType: '',
                            formula: formula,
                        }),
                    });
                }

                if (!powerData.data.actionGroups) {
                    powerData.data.actionGroups = [
                        {
                            name: powerData.name,
                            description: '',
                            actions: [
                                {
                                    sort: 0,
                                    name: powerData.name,
                                    type: 'cast',
                                    saveCheck: {
                                        formula: '',
                                        type: 'none',
                                    },
                                    successAction: 'none',
                                },
                                {
                                    sort: 1,
                                    name: powerData.name,
                                    type: 'effect',
                                    targeting: '',
                                    successAction: '',
                                    formula: '',
                                    otherdmg: [],
                                    effectList: [],
                                    effect: {
                                        duration: {
                                            formula: '',
                                            type: 'round',
                                        },
                                        changes: changes,
                                        system: {
                                            applyself: true,
                                            visibility: 'default',
                                        },
                                    },
                                },
                            ],
                        },
                    ];
                }

                // Create the item in Foundry VTT inside the folder
                const name = powerData.name.toLowerCase();

                if (!/devotions|sciences|chapter/.test(name)) {
                    const attackModes = ['ego whip', 'id insinuation', 'mind thrust', 'psionic blast', 'psychic crush'];
                    const defenseModes = [
                        'intellect fortress',
                        'mental barrier',
                        'mind blank',
                        'thought shield',
                        'tower of iron will',
                    ];

                    const attackMatch = attackModes.find((mode) => name.includes(mode));
                    const defenseMatch = defenseModes.find((mode) => name.includes(mode));

                    if (attackMatch) {
                        powerData.data.isAttackMode = true;
                        powerData.data.atkDefType = attackMatch.replace(/\s+/g, ''); // Set to the matched attack mode
                    } else if (defenseMatch) {
                        powerData.data.isDefenseMode = true;
                        powerData.data.atkDefType = defenseMatch.replace(/\s+/g, ''); // Set to the matched defense mode
                    }

                    const newPower = await Item.create({
                        name: powerData.name,
                        type: 'power',
                        img: powerData.img, // Set image based on matching item or default
                        hasDescription: true,
                        system: powerData.data,
                        folder: folder.id, // Store the item inside the folder
                    });
                }

                // If you want to save this item into a specific compendium, import it into the compendium
                // const targetCompendium = game.packs.get(compendiumName);
                // if (targetCompendium) {
                //     await targetCompendium.importDocument(newItem);
                //     console.log(`Item '${powerData.name}' saved to compendium '${compendiumName}'`);
                // } else {
                //     console.log(`Compendium '${compendiumName}' not found. Item saved to folder instead.`);
                // }

                // Mark the end of processing if this is the end page
                if (hasEndPageId && page.id === endPageId) {
                    endProcessing = true;
                }
            }
        }

        // console.log(lookup);
    }

    // update all powers for the complete psionics
    function updateAllPowers() {
        window.createPowersFromJournal(
            'agAQF6hmObr1tkw2',
            'Clairsentience',
            'clairsentience',
            '2e-complete-psionics-handbook.2e-complete-psionics-journals',
            'gtOOkI0UlwchA9KC',
            '0OINJX2ceOB3Jfnv'
        );

        window.createPowersFromJournal(
            'agAQF6hmObr1tkw2',
            'Psychokinesis',
            'psychokinesis',
            '2e-complete-psionics-handbook.2e-complete-psionics-journals',
            '0OINJX2ceOB3Jfnv',
            '7uVcA3JiEzVEUacp'
        );

        window.createPowersFromJournal(
            'agAQF6hmObr1tkw2',
            'Psychometabolism',
            'psychometabolism',
            '2e-complete-psionics-handbook.2e-complete-psionics-journals',
            '7uVcA3JiEzVEUacp',
            'eUkH8RoalU7G7dot'
        );

        window.createPowersFromJournal(
            'agAQF6hmObr1tkw2',
            'Psychoportation',
            'psychoportation',
            '2e-complete-psionics-handbook.2e-complete-psionics-journals',
            'eUkH8RoalU7G7dot',
            'Sk4SGkbR9mI2mSwg'
        );

        window.createPowersFromJournal(
            'agAQF6hmObr1tkw2',
            'Telepathy',
            'telepathy',
            '2e-complete-psionics-handbook.2e-complete-psionics-journals',
            'Sk4SGkbR9mI2mSwg',
            'z1mRmyEg7HDcTl6F'
        );

        window.createPowersFromJournal(
            'agAQF6hmObr1tkw2',
            'Metapsionics',
            'metapsionics',
            '2e-complete-psionics-handbook.2e-complete-psionics-journals',
            'z1mRmyEg7HDcTl6F',
            'Z11NCUXzkmgJmSo3'
        );
    }

    // used for cph - generates a beautiful summary table for all powers
    async function generatePowerSummary() {
        window.powerSummaryHtmlOutput = ''; // Initialize the global variable to store the HTML output

        // Load the compendium
        let compendium = game.packs.get('2e-complete-psionics-handbook.2e-complete-psionics-items'); // Use the actual compendium name
        if (!compendium) {
            ui.notifications.error('Compendium not found');
            return;
        }

        // Load all items from the compendium
        let items = await compendium.getDocuments();

        // Filter items that are of type 'power'
        let powers = items.filter((item) => item.type === 'power');

        // Group powers by discipline and by sciences/devotions
        let groupedPowers = powers.reduce((grouped, power) => {
            let discipline = power.system.discipline || 'Unknown Discipline'; // Replace with your field name
            let category = power.system.powerCategory || 'devotion'; // Assume devotions if not specified

            // Initialize the discipline object if it doesn't exist
            if (!grouped[discipline]) {
                grouped[discipline] = { sciences: [], devotions: [] };
            }

            // Add power to the appropriate category
            if (category === 'science') {
                grouped[discipline].sciences.push(power);
            } else {
                grouped[discipline].devotions.push(power);
            }

            return grouped;
        }, {});

        // Generate HTML structure, sorting disciplines alphabetically
        let html = '';

        Object.keys(groupedPowers)
            .sort() // Sort disciplines alphabetically
            .forEach((discipline) => {
                // Add discipline title
                html += `<br><h2>${discipline.toUpperCase()}</h2>`;

                // Sort sciences and devotions by name within each discipline
                if (groupedPowers[discipline].sciences.length > 0) {
                    groupedPowers[discipline].sciences.sort((a, b) => a.name.localeCompare(b.name));
                    html += `<h3>Sciences</h3>`;
                    html += buildTable(groupedPowers[discipline].sciences);
                }

                if (groupedPowers[discipline].devotions.length > 0) {
                    groupedPowers[discipline].devotions.sort((a, b) => a.name.localeCompare(b.name));
                    html += `<h3>Devotions</h3>`;
                    html += buildTable(groupedPowers[discipline].devotions);
                }
            });

        // Store the complete HTML in the global variable for external use
        window.powerSummaryHtmlOutput = `${html}`;

        // Send the HTML to chat
        ChatMessage.create({
            content: window.powerSummaryHtmlOutput,
            speaker: ChatMessage.getSpeaker(),
        });

        // Helper function to build a table for a group of powers
        function buildTable(powers) {
            let tableHTML = `<table border="1">
                 <tr>
                     <th>Power</th>
                     <th>Score</th>
                     <th>Cost</th>
                     <th>Maintain</th>
                     <th>Range</th>
                     <th>Prep</th>
                     <th>Area of Effect</th>
                 </tr>`;

            powers.forEach((power) => {
                const powerScore = `${power.system.ability} ${power.system.abilityMod}`;
                tableHTML += `<tr>
                     <td>${power.name}</td>
                     <td>${powerScore}</td>
                     <td>${power.system.powercost}</td>
                     <td>${power.system.maintenance || 'n/a'}</td>
                     <td>${power.system.range || 'n/a'}</td>
                     <td>${power.system.prepTime || 'n/a'}</td>
                     <td>${power.system.areaOfEffect || 'n/a'}</td>
                 </tr>`;
            });

            tableHTML += `</table>`;

            // Append the generated table to the global HTML output
            window.powerSummaryHtmlOutput += tableHTML;

            return tableHTML;
        }
    }

    // output all compendium pack names - useful for getting the correct path
    function outputPackNames() {
        game.packs.forEach((pack) => {
            console.log(`Compendium Name: ${pack.metadata.label} (ID: ${pack.collection})`);
        });
    }

    // skeletonn - modify for what you need -
    async function pageDataFixer(
        journalId,
        compendiumName = '2e-complete-psionics-handbook.2e-complete-psionics-journals', // Use the compendium name instead of a direct journal ID
        startPageId = '',
        endPageId = ''
    ) {
        // Load the compendium
        const compendium = game.packs.get(compendiumName);
        if (!compendium) {
            ui.notifications.error(`Compendium with name ${compendiumName} not found.`);
            return;
        }

        // Load the Journal Entry from the compendium
        const journalEntry = await compendium.getDocument(journalId);
        if (!journalEntry) {
            ui.notifications.error(`Journal Entry with ID ${journalId} not found in the compendium.`);
            return;
        }

        const hasStartPageId = startPageId !== '';
        const hasEndPageId = endPageId !== '';

        let startProcessing = !hasStartPageId; // Start immediately if no start page ID is given
        let endProcessing = false;

        // Loop through each page of the journal
        for (let page of journalEntry.pages.contents) {
            // Skip pages until we reach the start page if startPageId is provided
            if (hasStartPageId && page.id === startPageId) {
                startProcessing = true;
            }

            // Process only if we are in the valid range
            if (startProcessing && !endProcessing) {
                const pageContent = page.text.content.trim(); // Content of the page

                // Create a DOM parser to turn the HTML into a traversable document
                const parser = new DOMParser();
                const doc = parser.parseFromString(pageContent, 'text/html');

                // Parse the content of the page
                let currentElement = doc.body.firstChild;

                // Loop through all elements of the page content
                while (currentElement) {
                    if (currentElement.tagName === 'P') {
                        const content = currentElement.textContent.trim();
                        // do things with content here
                    }

                    // Move to the next sibling
                    currentElement = currentElement.nextSibling;
                }

                // Mark the end of processing if this is the end page
                if (hasEndPageId && page.id === endPageId) {
                    endProcessing = true;
                }
            }
        }
    }

    // dialog wrapper for createNPCFromJournal
    function openNPCCreationDialog() {
        // Create the dialog structure
        new Dialog({
            title: 'Create NPC from Journal',
            content: `
                <form>
                    <div class="form-group">
                        <label for="journalId">Journal ID:</label>
                        <input type="text" id="journalId" name="journalId" value="agAQF6hmObr1tkw2" placeholder="Enter Journal ID" required/>
                    </div>
                    <div class="form-group">
                        <label for="folderName">Folder Name:</label>
                        <input type="text" id="folderName" name="folderName" placeholder="Enter Folder Name" value="" />
                    </div>
                    <div class="form-group">
                        <label for="compendiumName">Compendium Name:</label>
                        <input type="text" id="compendiumName" name="compendiumName" placeholder="Enter Compendium Name" value="2e-complete-psionics-handbook.2e-complete-psionics-journals" required/>
                    </div>
                    <div class="form-group">
                        <label for="startPageId">Start Page ID (optional):</label>
                        <input type="text" id="startPageId" name="startPageId" value="5eKh6j8uuAfZwBug" placeholder="Enter Start Page ID"/>
                    </div>
                    <div class="form-group">
                        <label for="endPageId">End Page ID (optional):</label>
                        <input type="text" id="endPageId" name="endPageId" placeholder="Enter End Page ID"/>
                    </div>
                </form>
            `,
            buttons: {
                submit: {
                    icon: '<i class="fas fa-check"></i>',
                    label: 'Create NPC',
                    callback: async (html) => {
                        const journalId = html.find('[name="journalId"]').val();
                        const folderName = html.find('[name="folderName"]').val() || 'NEW NPCS - GENERATED';
                        const compendiumName = html.find('[name="compendiumName"]').val();
                        const startPageId = html.find('[name="startPageId"]').val() || '';
                        const endPageId = html.find('[name="endPageId"]').val() || '';

                        if (journalId && compendiumName) {
                            // Call the method to create the NPC from the journal entry
                            await createNPCFromJournal(journalId, folderName, compendiumName, startPageId, endPageId);
                            ui.notifications.info('NPC creation process has started.');
                        } else {
                            ui.notifications.error('Please enter both the Journal ID and Compendium Name.');
                        }
                    },
                },
                cancel: {
                    icon: '<i class="fas fa-times"></i>',
                    label: 'Cancel',
                },
            },
            default: 'submit',
            close: () => {
                console.log('NPC creation dialog closed');
            },
        }).render(true);
    }

    // npc parser from journal - not useful anymore because A) mike has a good parser, and b- it requires a very specific structure - however, leaving for science purposes, you never know
    async function createNPCFromJournal(
        journalId,
        folderName = '',
        compendiumName = '2e-complete-psionics-handbook.2e-complete-psionics-journals',
        startPageId = '',
        endPageId = ''
    ) {
        // Get the folder where the actor will be stored, or create it if it doesn't exist
        let folder = game.folders.find((f) => f.name === folderName && f.type === 'Actor');
        if (!folder) {
            folder = await Folder.create({
                name: folderName,
                type: 'Actor',
                parent: null,
            });
        }

        // Load the compendium
        const compendium = game.packs.get(compendiumName);
        if (!compendium) {
            ui.notifications.error(`Compendium with name ${compendiumName} not found.`);
            return;
        }

        // Load the Journal Entry from the compendium
        const journalEntry = await compendium.getDocument(journalId);
        if (!journalEntry) {
            ui.notifications.error(`Journal Entry with ID ${journalId} not found in the compendium.`);
            return;
        }

        const hasStartPageId = startPageId !== '';
        const hasEndPageId = endPageId !== '';

        let startProcessing = !hasStartPageId; // Start immediately if no start page ID is given
        let endProcessing = false;

        // Loop through each page of the journal
        for (let page of journalEntry.pages.contents) {
            // if (window.exit) {
            //     delete window.exit;
            //     return;
            // }

            // Skip pages until we reach the start page if startPageId is provided
            if (hasStartPageId && page.id === startPageId) {
                startProcessing = true;
            }

            // Process only if we are in the valid range
            if (startProcessing && !endProcessing) {
                const pageContent = page.text.content.trim(); // Content of the page

                // Create a DOM parser to turn the HTML into a traversable document
                const parser = new DOMParser();
                const doc = parser.parseFromString(pageContent, 'text/html');

                // Extract stats
                const statBlock = doc.querySelectorAll('.npc-statblock p');
                let npcStats = {};
                statBlock.forEach((stat) => {
                    const statName = stat.querySelector('strong').getAttribute('data-statname');
                    const statValue = stat.querySelector('strong').getAttribute('data-statvalue');
                    npcStats[statName] = statValue;
                });

                if (!statBlock.length) continue;

                // Parse NPC stats into variables, cleaning up values where necessary
                const climate = (npcStats['CLIMATE/TERRAIN'] || 'Unknown').replace(/\[\[\/r\s*|\]\]/g, '').trim();
                const frequency = (npcStats['FREQUENCY'] || 'Unknown').replace(/\[\[\/r\s*|\]\]/g, '').trim();
                const organization = (npcStats['ORGANIZATION'] || 'Unknown').replace(/\[\[\/r\s*|\]\]/g, '').trim();
                const activity = (npcStats['ACTIVITY CYCLE'] || 'Unknown').replace(/\[\[\/r\s*|\]\]/g, '').trim();
                const diet = (npcStats['DIET'] || 'Unknown').replace(/\[\[\/r\s*|\]\]/g, '').trim();
                const intelligence = (npcStats['INTELLIGENCE'] || 'Unknown').replace(/\[\[\/r\s*|\]\]/g, '').trim();
                const treasureType = (npcStats['TREASURE'] || 'None').replace(/\[\[\/r\s*|\]\]/g, '').trim();
                let alignment = (npcStats['ALIGNMENT'] || 'Neutral').replace(/\[\[\/r\s*|\]\]/g, '').trim();
                const alignmentMap = {
                    neutral: 'n',
                    neutralgood: 'ng',
                    neutralevil: 'ne',
                    chaoticneutral: 'cn',
                    chaoticgood: 'cg',
                    chaoticevil: 'ce',
                    lawfulneutral: 'ln',
                    lawfulgood: 'lg',
                    lawfulevil: 'le',
                };

                // Normalize the alignment input by removing whitespace and making it lowercase
                const tempAlignment = alignment.toLowerCase().replace(/\s+/g, '');

                // Convert the alignment string to its shorthand value using the modified map
                alignment = alignmentMap[tempAlignment] || 'n'; // Default to "n" (Neutral) if no match is found

                const numberAppearing = (npcStats['No. APPEARING'] || '1').replace(/\[\[\/r\s*|\]\]/g, '').trim();
                let acValue = parseInt((npcStats['ARMOR CLASS'] || '10').replace(/[^\d\s-]/g, '').trim());
                if (isNaN(acValue)) acValue = 10;

                const movement = (npcStats['MOVEMENT'] || '0').replace(/\[\[\/r\s*|\]\]/g, '').trim();
                const hitdice = (npcStats['HIT DICE'] || '1').replace(/\[\[\/r\s*|\]\]/g, '').trim();
                let thaco = parseInt((npcStats['THAC0'] || '20').replace(/\D/g, '').trim()); // Removing non-digits
                if (isNaN(thaco)) thaco = 10;
                const numberAttacks = parseInt((npcStats['NO. OF ATTACKS'] || '1').replace(/\D/g, '').trim());
                const damage = (npcStats['DAMAGE/ATTACK'] || '1d6').replace(/\[\[\/r\s*|\]\]/g, '').trim();
                const specialAttacks = (npcStats['SPECIAL ATTACKS'] || 'None').replace(/\[\[\/r\s*|\]\]/g, '').trim();
                const specialDefenses = (npcStats['SPECIAL DEFENSES'] || 'None').replace(/\[\[\/r\s*|\]\]/g, '').trim();
                const magicresist = (npcStats['MAGIC RESISTANCE'] || 'None').replace(/\[\[\/r\s*|\]\]/g, '').trim();
                const sizenote = (npcStats['SIZE'] || 'Medium').replace(/\[\[\/r\s*|\]\]/g, '').trim();
                let size = 'medium';
                if (sizenote.includes('T (')) {
                    size = 'tiny';
                } else if (sizenote.includes('S (')) {
                    size = 'small';
                } else if (sizenote.includes('M (')) {
                    size = 'medium';
                } else if (sizenote.includes('L (')) {
                    size = 'large';
                } else if (sizenote.includes('H (')) {
                    size = 'huge';
                } else if (sizenote.includes('G (')) {
                    size = 'gargantuan';
                }

                const morale = (npcStats['MORALE'] || 'Steady').replace(/\[\[\/r\s*|\]\]/g, '').trim();
                const xp = parseInt((npcStats['XP VALUE'] || '0').replace(/\D/g, '').trim()); // Removing non-digits for XP

                // Create a description embed
                const embedCode = `@Embed[Compendium.${compendiumName}.JournalEntry.${journalId}.JournalEntryPage.${page.id}]{ }`;

                // Use the page title as the name of the NPC
                const npcName = page.name || 'Unnamed NPC'; // Fetch the page title or use a fallback

                // Set up actor data with parsed stats
                const npcData = {
                    name: npcName, // Page title used as the name
                    type: 'npc',
                    img: 'icons/svg/mystery-man.svg', // Default image
                    system: {
                        armorClass: {
                            armor: acValue,
                        },
                        attributes: {
                            ac: { value: acValue },
                            hp: {
                                max: 0,
                                value: 0,
                            },
                            movement: { value: movement },
                            thaco: { value: thaco },
                            size: size,
                        },
                        climate: climate,
                        frequency: frequency,
                        organization: organization,
                        activity: activity,
                        diet: diet,
                        intelligence: intelligence,
                        treasureType: treasureType,
                        numberAppearing: numberAppearing,
                        numberAttacks: numberAttacks,
                        damage: damage, // Parsed damage string without the [[/r...]] formula
                        specialAttacks: specialAttacks,
                        specialDefenses: specialDefenses,
                        magicresist: magicresist,
                        sizenote: sizenote,
                        morale: morale,
                        movement: movement,
                        xp: {
                            value: xp,
                        },
                        hitdice: hitdice,
                        details: {
                            alignment: alignment,
                            source: 'Complete Psionics Handbook',
                            biography: { value: embedCode, public: true },
                        },
                    },
                    folder: folder.id, // Store the actor inside the folder
                };

                // Create the actor in Foundry VTT
                await Actor.create(npcData);

                // Mark the end of processing if this is the end page
                if (hasEndPageId && page.id === endPageId) {
                    endProcessing = true;
                }

                // window.exit = true;
            }
        }
    }

    // update an item in a compendium - modify as needed to anything
    async function updateSomethingInCompendium(
        compendiumName = `2e-complete-psionics-handbook.2e-complete-psionics-items`,
        type
    ) {
        // Get the compendium
        const compendium = game.packs.get(compendiumName);
        if (!compendium) {
            ui.notifications.error(`Compendium with name '${compendiumName}' not found.`);
            return;
        }

        // Unlock the compendium to make it editable
        if (compendium.locked) {
            await compendium.configure({ locked: false });
        }

        // Load all documents in the compendium
        const content = await compendium.getDocuments();

        // Filter items that are of type
        const obj = content.filter((item) => item.type === type);

        // If there are no powers, exit the function
        if (obj.length === 0) {
            console.log(`No items found in compendium '${compendiumName}'.`);
            return;
        }

        for (let power of obj) {
        }
    }

    // dialog wrapper for page builder
    function openCompendiumBuilder() {
        new Dialog({
            title: 'Format Compendium',
            content: `
          <form>
            <div class="form-group">
              <label for="journal-id">Enter Journal ID:</label>
              <input type="text" id="journal-id" name="journal-id" placeholder="Enter Journal Entry ID">
            </div>
            <div class="form-group">
              <label for="start-page-id">Enter Page ID (Optional):</label>
              <input type="text" id="start-page-id" name="start-page-id" placeholder="Enter Page ID">
            </div>
            <div class="form-group">
              <label for="only-current-page">Process Only This Page:</label>
              <input type="checkbox" id="only-current-page" name="only-current-page">
            </div>
            <div class="form-group">
              <label for="delete-original-page">Delete Original Page After Processing:</label>
              <input type="checkbox" id="delete-original-page" name="delete-original-page">
            </div>
          </form>
        `,
            buttons: {
                ok: {
                    label: 'Format Compendium',
                    callback: async (html) => {
                        // Get the entered journal ID, starting page ID, and checkbox values
                        let journalId = html.find('[name="journal-id"]').val().trim();
                        let startPageId = html.find('[name="start-page-id"]').val().trim();
                        let onlyCurrentPage = html.find('[name="only-current-page"]').is(':checked');
                        let deleteOriginalPage = html.find('[name="delete-original-page"]').is(':checked');

                        // Call the method to process the journal
                        createPagesFromJournal(journalId, startPageId, onlyCurrentPage, deleteOriginalPage);
                    },
                },
                cancel: {
                    label: 'Cancel',
                },
            },
            default: 'ok',
        }).render(true);
    }

    // make individual pages from a standard journal header style - supports ranges to scan/create and other feaures
    async function createPagesFromJournal(journalId, startPageId = '', onlyCurrentPage = false, deleteOriginalPage = false) {
        // Get the journal entry by its ID
        let journal = game.journal.get(journalId);

        if (!journal) {
            ui.notifications.error(`Journal Entry with ID ${journalId} not found.`);
            return;
        }

        const hasPageId = startPageId !== '';
        let startProcessing = hasPageId ? false : true; // Start immediately if no start page ID is given

        // Loop over each existing page in the journal
        for (let page of journal.pages.contents) {
            if (hasPageId && page.id === startPageId) {
                startProcessing = true;
            }

            // Skip processing until we reach the start page
            if (!startProcessing) continue;

            // Create a new page for the current journal page with level 1 title
            const currentPageTitle = page.name;
            const newParentPage = await journal.createEmbeddedDocuments('JournalEntryPage', [
                {
                    name: currentPageTitle,
                    title: { show: true, level: 1 },
                    text: { content: '' }, // No content for the main chapter page, subpages will hold the content
                    type: 'text',
                },
            ]);

            console.log(`Created new parent page: ${currentPageTitle} (Level 1)`);

            // Get the content of the page
            let content = page.text.content || '';

            // Regex to find all H1, H2, H3 and the content until the next tag
            // let sections = content.split(/(<h1[^>]*>.*?<\/h1>|<h2[^>]*>.*?<\/h2>|<h3[^>]*>.*?<\/h3>)/g);
            let sections = content.split(/(<h1[^>]*>.*?<\/h1>|<h2[^>]*>.*?<\/h2>)/g);

            let currentLevel = 2; // Start creating subpages at level 2 (for H2)

            // Iterate over the sections found by the split
            for (let i = 0; i < sections.length; i++) {
                let section = sections[i];

                // Check if the section is an H1, H2, or H3
                if (section.startsWith('<h1') || section.startsWith('<h2') || section.startsWith('<h3')) {
                    // Extract the title from the H1/H2/H3 tag, stripping out any attributes or inline styles
                    let title = section.replace(/<\/?h[123][^>]*>/g, '').trim();

                    // Remove any remaining HTML tags from the title
                    title = title.replace(/<[^>]+>/g, '').trim();

                    // Set the level based on whether it's an H1, H2, or H3
                    if (section.startsWith('<h1')) {
                        currentLevel = 2; // Reset to level 2 when an H1 is encountered
                    } else if (section.startsWith('<h2')) {
                        currentLevel = 2; // Level 2 for H2
                    } else if (section.startsWith('<h3')) {
                        currentLevel = 3; // Level 3 for H3
                    }

                    // The next section will be the content for this title (i+1)
                    let pageContent = sections[i + 1] || ''; // Get the content after the heading or empty if none

                    // Create a new subpage with title and content at the correct level (2 for H2, 3 for H3)
                    await journal.createEmbeddedDocuments('JournalEntryPage', [
                        {
                            name: title,
                            title: { show: true, level: currentLevel },
                            text: { content: pageContent },
                            type: 'text',
                            parent: newParentPage[0].id, // Assign this subpage to the parent page
                        },
                    ]);

                    console.log(`Created subpage with title: ${title} (Level ${currentLevel})`);
                }
            }

            // If "Only Process Current Page" is checked, break after processing the current page
            if (onlyCurrentPage) {
                if (deleteOriginalPage) {
                    await page.delete(); // Delete the original page
                    console.log(`Deleted original page: ${page.name}`);
                }
                break;
            }

            // If "Delete Original Page After Processing" is checked, delete the original page after processing
            if (deleteOriginalPage) {
                await page.delete(); // Delete the original page
                console.log(`Deleted original page: ${page.name}`);
            }
        }
    }

    async function createNPCsFromObjects(npcArray, folderName = '', journalId) {
        // Utility function for alignment shorthand mapping
        function getAlignmentShorthand(alignmentString) {
            const alignments = {
                'lawful good': 'lg',
                'lawful neutral': 'ln',
                'lawful evil': 'le',
                'neutral good': 'ng',
                'neutral evil': 'ne',
                neutral: 'n',
                'chaotic good': 'cg',
                'chaotic neutral': 'cn',
                'chaotic evil': 'ce',
            };

            alignmentString = alignmentString?.toLowerCase();

            for (const [alignment, shorthand] of Object.entries(alignments)) {
                if (alignmentString?.includes(alignment)) {
                    return shorthand;
                }
            }

            return 'n'; // Default to neutral if no match is found
        }

        // Get or create the folder to store actors
        let folder = game.folders.find((f) => f.name === folderName && f.type === 'Actor');
        if (!folder) {
            folder = await Folder.create({
                name: folderName,
                type: 'Actor',
                parent: null,
            });
        }

        // Retrieve the specified Journal Entry by ID
        const journal = game.journal.get(journalId);
        if (!journal) {
            ui.notifications.error(`Journal Entry with ID ${journalId} not found.`);
            return;
        }

        // Iterate over each NPC object in the array
        for (const npcObject of npcArray) {
            const { actorname, page, stats = {} } = npcObject;

            // Step 1: Create a minimal journal page
            let newPage = await journal.createEmbeddedDocuments('JournalEntryPage', [
                {
                    name: actorname,
                    type: 'text',
                    text: {
                        format: 1,
                    },
                },
            ]);

            // Access the created page
            newPage = newPage[0];

            // Step 2: Update the page with the HTML content
            await newPage.update({ 'text.content': page });

            // Debugging check to ensure content is set correctly
            console.log('Updated Journal Page with HTML Content:', newPage);

            // Step 3: Map NPC stats to Actor data structure and create the Actor
            const alignment = getAlignmentShorthand(stats.alignment || '');

            const npcData = {
                name: actorname,
                type: 'npc',
                img: 'icons/svg/mystery-man.svg',
                folder: folder.id,
                system: {
                    armorClass: { value: parseInt(stats.armorclass) || 10 },
                    attributes: {
                        ac: { value: parseInt(stats.armorclass) || 10 },
                        hp: { max: 0, value: 0 },
                        movement: { value: stats.movement || '0' },
                        thaco: { value: parseInt(stats.thac) || 20 },
                        size: stats.size || 'medium',
                    },
                    climate: stats.climateterrain || 'Unknown',
                    frequency: stats.frequency || 'Unknown',
                    organization: stats.organization || 'Unknown',
                    activity: stats.activitycycle || 'Unknown',
                    diet: stats.diet || 'Unknown',
                    intelligence: stats.intelligence || 'Unknown',
                    treasureType: stats.treasure || 'None',
                    numberAppearing: stats.noappearing || '1',
                    numberAttacks: parseInt(stats.noofattacks) || 1,
                    damage: stats.damageattack || '1d6',
                    specialAttacks: stats.specialattacks || 'None',
                    specialDefenses: stats.specialdefenses || 'None',
                    magicresist: stats.magicresistance || 'None',
                    morale: stats.morale || 'Steady',
                    xp: { value: parseInt(stats.xpvalue?.replace(/,/g, '')) || 0 },
                    hitdice: stats.hitdice || '1',
                    details: {
                        alignment: alignment,
                        source: 'Complete Psionics Handbook',
                    },
                },
            };

            // Create the Actor for each NPC
            await Actor.create(npcData);
        }
    }

    // Open a dialog to collect inputs for the folder path, journal ID, actor folder name, and compendium names
    function openImportDialog() {
        new Dialog({
            title: 'Import Monsters',
            content: `
        <form>
            <div class="form-group">
                <label>Module Name:</label>
                <input type="text" name="moduleName" placeholder="Enter module name" value="mc-planescape">
            </div>
            <div class="form-group">
                <label>Folder Path (e.g., modules/your-module-name/monsters):</label>
                <input type="text" name="path" placeholder="Enter folder path" value="testing">
            </div>
            <div class="form-group">
                <label>Journal Compendium Name:</label>
                <input type="text" name="journalCompendium" placeholder="Enter Journal Compendium Name" value="mc-planescape.mc-planescape-journals">
            </div>
            <div class="form-group">
                <label>Journal Entry ID (optional):</label>
                <input type="text" name="journalId" placeholder="Enter Journal ID">
            </div>
            <div class="form-group">
                <label>Actor Compendium Name:</label>
                <input type="text" name="actorCompendium" placeholder="Enter Actor Compendium Name" value="mc-planescape.mc-planescape-actors">
            </div>
            <div class="form-group">
                <label>Folder Name for Actors:</label>
                <input type="text" name="folderName" placeholder="Enter Actor Folder Name" value="Actors Folder from Automation">
            </div>
        </form>
        `,
            buttons: {
                import: {
                    label: 'Import',
                    callback: async (html) => {
                        const moduleName = html.find('input[name="moduleName"]').val();
                        const folderPath = html.find('input[name="path"]').val();
                        const journalCompendium = html.find('input[name="journalCompendium"]').val();
                        const journalId = html.find('input[name="journalId"]').val();
                        const actorCompendium = html.find('input[name="actorCompendium"]').val();
                        const folderName = html.find('input[name="folderName"]').val();

                        if (!moduleName || !folderPath || !journalCompendium || !actorCompendium || !folderName) {
                            return ui.notifications.warn('All fields are required.');
                        }

                        // Start the import process with the provided folder name
                        await importMonsters(folderPath, folderName, journalCompendium, journalId, actorCompendium, moduleName);
                    },
                },
                cancel: { label: 'Cancel' },
            },
        }).render(true);
    }
    // Recursive function to browse subdirectories and collect HTML files
    async function browseSubdirectories(basePath) {
        const htmlFiles = [];
        const directory = await FilePicker.browse('data', basePath);

        for (const entry of directory.dirs) {
            const subFiles = await browseSubdirectories(entry);
            htmlFiles.push(...subFiles);
        }

        const filesInDir = directory.files.filter((file) => file.endsWith('.html'));
        htmlFiles.push(...filesInDir);

        return htmlFiles;
    }

    // Main function to import monsters
    async function importMonsters(basePath, folderName, journalCompendium, journalId, actorCompendium, moduleName) {
        const htmlFiles = await browseSubdirectories(basePath);

        if (htmlFiles.length === 0) {
            return ui.notifications.warn('No HTML files found in the specified folder structure.');
        }

        const npcArray = [];
        for (const file of htmlFiles) {
            const response = await fetch(file);
            const htmlContent = await response.text();
            const parsedMonsters = extractMonsters(htmlContent, moduleName); // Pass moduleName for image path setup
            npcArray.push(...parsedMonsters);
        }

        // Call the NPC creation function with parsed NPC array and target compendiums
        await createNPCsFromObjects(npcArray, folderName, journalCompendium, journalId, actorCompendium);
    }

    // Process HTML content with specified modifications
    function processHtmlSection(htmlContent, moduleName, actorName) {
        const $content = $('<div>').html(htmlContent);

        $content.find('[class]').removeAttr('class');
        $content.find('img').each((_, img) => {
            $(img).attr('src', `modules/${moduleName}/assets/images/${actorName}.webp`);
        });

        $content.find('a, hr').remove();
        $content.find('[name], [id]').removeAttr('name id');
        $content.find('th').css('text-align', 'left');
        $content.find('h1, h2, h3, h4, h5, h6').before('<p></p>');
        $content.find('table tr').each((_, row) => {
            const label = $(row)
                .find('th')
                .text()
                .toLowerCase()
                .replace(/[^a-z]/g, '');
            if (label) $(row).addClass(label);
        });

        return $content.html();
    }

    // Parse stats from the table; handle single or multiple columns
    function parseStatsTable(tableHtml, actorName) {
        const $table = $('<div>').html(tableHtml).find('table');
        const headers = $table
            .find('tr:first-child th')
            .slice(1)
            .map((_, th) => $(th).text().trim())
            .get();
        const isMultiColumn = headers.length > 0;

        const statsArray = [];
        if (isMultiColumn) {
            headers.forEach((headerName, index) => {
                const stats = { name: headerName };
                $table.find('tr').each((_, row) => {
                    const statLabel = $(row).find('th').text().trim();
                    const statValue = $(row).find('td').eq(index).text().trim();
                    if (statLabel && statValue) {
                        stats[statLabel.toLowerCase().replace(/[^a-z]/g, '')] = statValue;
                    }
                });
                statsArray.push(stats);
            });
        } else {
            const stats = {};
            $table.find('tr').each((_, row) => {
                const statLabel = $(row).find('th').text().trim();
                const statValue = $(row).find('td').text().trim();
                if (statLabel && statValue) {
                    stats[statLabel.toLowerCase().replace(/[^a-z]/g, '')] = statValue;
                }
            });
            statsArray.push(stats);
        }

        return [{ name: actorName, stats: statsArray }];
    }

    // Extract monster information from HTML content
    function extractMonsters(htmlContent, moduleName) {
        const $content = $('<div>').html(htmlContent);
        const startElement = $content.find(`div[class*="monsterpage-module--top-header-"]`).first();

        // Get actor name and format it for the src path
        const actorName = startElement.find('h1').text().trim() || 'Unknown Actor';
        const formattedActorName = actorName
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, '') // Remove special characters
            .replace(/\s+/g, '_'); // Replace spaces with underscores

        // Set the image src with the formatted actor name
        const imageElement = startElement.find('img').first();
        if (imageElement.length) {
            imageElement.attr('src', `modules/${moduleName}/assets/images/${formattedActorName}.webp`);
        }

        // Remove the h1 to exclude it from the HTML content
        startElement.find('h1').remove();

        // Get the HTML content from the specified start element to the end
        const extractedHtmlElements = startElement.nextUntil(`div[class*="monsterpage-module--source-list-"]`).addBack();
        const extractedHtml = extractedHtmlElements
            .map((_, el) => $(el).prop('outerHTML'))
            .get()
            .join('');

        const processedHtml = processHtmlSection(extractedHtml, moduleName, formattedActorName);
        const table = $(processedHtml).find('table').first();

        // Parse the table or create a single NPC object if no table is found
        const npcArray = table.length
            ? parseStatsTable(table.prop('outerHTML'), actorName)
            : [{ name: actorName, page: processedHtml, stats: [{}] }];

        return npcArray.map((variation) => ({
            actorname: variation.name,
            page: processedHtml,
            stats: variation.stats,
        }));
    }

    // Modify the `createNPCsFromObjects` function to target compendiums with folder organization
    async function createNPCsFromObjects(npcArray, folderName, journalCompendium, journalId, actorCompendium) {
        function getAlignmentShorthand(alignmentString) {
            const alignments = {
                'lawful good': 'lg',
                'lawful neutral': 'ln',
                'lawful evil': 'le',
                'neutral good': 'ng',
                'neutral evil': 'ne',
                neutral: 'n',
                'chaotic good': 'cg',
                'chaotic neutral': 'cn',
                'chaotic evil': 'ce',
            };
            alignmentString = alignmentString?.toLowerCase();
            for (const [alignment, shorthand] of Object.entries(alignments)) {
                if (alignmentString?.includes(alignment)) return shorthand;
            }
            return 'n';
        }

        const journalPack = game.packs.get(journalCompendium);
        const actorPack = game.packs.get(actorCompendium);

        if (!journalPack) {
            ui.notifications.error(`Journal Compendium "${journalCompendium}" not found.`);
            return;
        }
        if (!actorPack) {
            ui.notifications.error(`Actor Compendium "${actorCompendium}" not found.`);
            return;
        }

        // Try to get the existing Journal Entry by ID
        let journalEntry;
        if (journalId) {
            journalEntry = await journalPack.getDocument(journalId);
        }

        // If Journal Entry doesn't exist, create a new one in the compendium
        if (!journalEntry) {
            journalEntry = await JournalEntry.create({ name: 'Imported Monsters' }, { pack: journalCompendium });
        }

        let folder = game.folders.find((f) => f.name === folderName && f.type === 'Actor');
        if (!folder) {
            folder = await Folder.create({ name: folderName, type: 'Actor', parent: null });
        }

        for (const npcObject of npcArray) {
            const { actorname, page, stats = [] } = npcObject;

            // Create a Journal Page in the compendium
            let newPage = await journalEntry.createEmbeddedDocuments('JournalEntryPage', [
                { name: actorname, type: 'text', text: { content: page, format: 1 } },
            ]);
            newPage = newPage[0];

            for (const stat of stats) {
                const alignment = getAlignmentShorthand(stat.alignment || '');
                const name = stat.name ? `${actorname}, ${stat.name}` : `${actorname}`;

                // Create a description embed
                const embedCode = `@Embed[Compendium.${journalCompendium}.JournalEntry.${journalEntry.id}.JournalEntryPage.${newPage.id}]{ }`;

                const npcData = {
                    name: name,
                    type: 'npc',
                    img: 'icons/svg/mystery-man.svg',
                    folder: folder.id,
                    system: {
                        armorClass: { value: parseInt(stat.armorclass) || 10 },
                        attributes: {
                            ac: { value: parseInt(stat.armorclass) || 10 },
                            hp: { max: 0, value: 0 },
                            movement: { value: stat.movement || '0' },
                            thaco: { value: parseInt(stat.thac) || 20 },
                            size: stat.size || 'medium',
                        },
                        climate: stat.climateterrain || 'Unknown',
                        frequency: stat.frequency || 'Unknown',
                        organization: stat.organization || 'Unknown',
                        activity: stat.activitycycle || 'Unknown',
                        diet: stat.diet || 'Unknown',
                        intelligence: stat.intelligence || 'Unknown',
                        treasureType: stat.treasure || 'None',
                        numberAppearing: stat.noappearing || '1',
                        numberAttacks: parseInt(stat.noofattacks) || 1,
                        damage: stat.damageattack || '1d6',
                        specialAttacks: stat.specialattacks || 'None',
                        specialDefenses: stat.specialdefenses || 'None',
                        magicresist: stat.magicresistance || 'None',
                        morale: stat.morale || 'Steady',
                        xp: { value: parseInt(stat.xpvalue?.replace(/,/g, '')) || 0 },
                        hitdice: stat.hitdice || '1',
                        details: {
                            alignment: alignment,
                            source: '',
                            biography: { value: embedCode, public: true },
                        },
                    },
                };

                // Save the NPC Actor in the specified compendium pack with the folder name
                await Actor.create(npcData);
            }
        }
    }

    async function compendiumDeletion(compendiumName = '') {
        // Get the compendium pack
        const compendium = game.packs.get(compendiumName);
        if (!compendium) {
            return ui.notifications.error(`Compendium "${compendiumName}" not found.`);
        }

        // Load all documents in the compendium
        const documents = await compendium.getDocuments();

        for (const document of documents) {
            await document.delete();
            console.log(`Deleted document: ${document.name}`);
        }

        ui.notifications.info(`Deleted ${documents.length} documents from compendium ${compendiumName}.`);
    }

    return {
        setActorTokenImages,
        updateActorProperties,
        outputPackNames,
        generatePowerSummary,
        pageDataFixer,
        openNPCCreationDialog,
        createNPCFromJournal,
        updateSomethingInCompendium,
        openPowersBuilderDialog,
        createPowersFromJournal,
        updateAllPowers,
        openCompendiumBuilder,
        createPagesFromJournal,
        createNPCsFromObjects,
        openImportDialog,
        compendiumDeletion,
    };
};
