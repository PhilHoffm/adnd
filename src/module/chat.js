import * as debug from "./debug.js"
import * as utilitiesManager from "./utilities.js";
import * as effectManager from "./effect/effects.js";
import * as combatManager from "./combat/combat.js";


/**
 * 
 * Hide/show buttons based on user type (isGM/etc)
 * 
 * @param {*} message 
 * @param {*} html 
 * @param {*} data 
 */
export const setVisibilityChatActionButtons = function (message, html, data) {
    console.log("chat.js", "-------------------setVisibilityChatActionButtons-----------------------", { message, html, data });
    const chatCard = html.find(".card-buttons");

    // const chatMsgId = event.target.closest("[data-message-id]")?.dataset.messageId;

    // if (chatCard.length > 0) {
    // console.log("chat.js", "setVisibilityChatActionButtons", "data.message.speaker.actor", data.message.speaker.actor);
    let actor = game.actors.get(message.data.speaker.actor);

    const isOwner = (actor && actor.isOwner);
    // const isAuthor = (actor && (actor.id == data.author.id));
    const isGM = (game.user.isGM);// || (data.author.id === game.user.id));

    // Otherwise conceal action buttons except for saving throw
    const buttons = chatCard.find("button[data-action]");
    buttons.each((i, btn) => {
        const buttonAction = btn.dataset.action || "";
        switch (buttonAction) {
            case "undo-action-effect":
            case "undo-healthadjust":
                if (!isGM) btn.style.display = "none";
                break;

            default:
                if (!isGM && !isOwner) {
                    btn.style.display = "none";
                }
                // console.log("chat.js setVisibilityChatActionButtons", { isGM, isOwner })
                break;
        }
    });
    // const selections = chatCard.find("select");
    // selections.each((i, select) => {
    //     if (!isGM && !isOwner) {
    //         select.style.display = "none";
    //     }
    // });
    const divs = chatCard.find("div.card-buttons");
    divs.each((i, dv) => {
        if (!isGM && !isOwner) {
            dv.style.display = "none";
        }
    });

    /**
     * show safe names to pcs or real names if identified
     * show real names to DMs
     */
    // ChatMessage X.data.speaker.token
    const sceneId = message.data.speaker.scene;
    const tokenId = message.data.speaker.token;
    // debug.log("chat.js setVisibilityChatActionButtons", { sceneId, tokenId })
    if (sceneId) {
        if (tokenId) {
            const scene = game.scenes.get(sceneId)
            if (scene) {
                const token = scene.tokens.find((tk) => tk.id === tokenId);
                if (token) {
                    if (['npc', 'lootable'].includes(token.actor.type)) {
                        const safeNames = html.find(".safe-name");
                        const realNames = html.find(".real-name");
                        debug.log("chat.js setVisibilityChatActionButtons", { safeNames, realNames })
                        if (!game.user.isGM && !token.actor.isIdentified) {
                            debug.log("chat.js setVisibilityChatActionButtons hiding real names")
                            // show safe name
                            realNames.each((i, real) => {
                                real.style.display = "none";
                            });
                            // safeNames.each((i, safe) => {
                            //     safe.style.display = "inline";
                            // });
                        } else {
                            // show real name
                            // realNames.each((i, real) => {
                            //     real.style.display = "inline";
                            // });
                            safeNames.each((i, safe) => {
                                safe.style.display = "none";
                            });

                        }
                    }
                }
            }
        }
    }

    // }
}


// we dont use this but I was testing it out to see how it worked out 
//
// /**
//  * This function is used to hook into the Chat Log context menu to add additional options to each message
//  * These options make it easy to conveniently apply damage to controlled tokens based on the value of a Roll
//  *
//  * @param {HTMLElement} html    The Chat Message being rendered
//  * @param {object[]} options    The Array of Context Menu options
//  *
//  * @returns {object[]}          The extended options Array including new context choices
//  */
// export const addChatMessageContextOptions = function (html, options) {
//     let canApply = li => {
//         const message = game.messages.get(li.data("messageId"));
//         // debug.log("chat.js addChatMessageContextOptions", { message })
//         return message?.isRoll && message?.isContentVisible && game.user.targets.size;
//     };
//     options.push(
//         {
//             name: game.i18n.localize("OSRIC.chatCard.ChatContextDamage"),
//             icon: '<i class="fas fa-user-minus"></i>',
//             condition: canApply,
//             callback: li => applyChatCardDamage(li, 1)
//         },
//         {
//             name: game.i18n.localize("OSRIC.chatCard.ChatContextHealing"),
//             icon: '<i class="fas fa-user-plus"></i>',
//             condition: canApply,
//             callback: li => applyChatCardDamage(li, -1)
//         },
//         {
//             name: game.i18n.localize("OSRIC.chatCard.ChatContextDoubleDamage"),
//             icon: '<i class="fas fa-user-injured"></i>',
//             condition: canApply,
//             callback: li => applyChatCardDamage(li, 2)
//         },
//         {
//             name: game.i18n.localize("OSRIC.chatCard.ChatContextHalfDamage"),
//             icon: '<i class="fas fa-user-shield"></i>',
//             condition: canApply,
//             callback: li => applyChatCardDamage(li, 0.5)
//         }
//     );
//     return options;
// };

// function applyChatCardDamage(li, multiplier) {
//     const message = game.messages.get(li.data("messageId"));
//     const roll = message.roll;
//     return Promise.all(canvas.tokens.controlled.map(t => {
//         const a = t.actor;

//         const rdmg = await combatManager.applyDamageAdjustments(sourceActor, targetToken, sourceItem, sourceAction, bDamage, dmgDone);
//         await combatManager.sendHealthAdjustChatCard(sourceActor, targetToken, bDamage, rolled, rdmg.total, rdmg.types, damageFlavor, sourceName);

//         return a.applyDamage(roll.total, multiplier);
//     }));
// }
