import * as debug from "../debug.js";

/**
 * 
 * 
 * 
 */

/**
 * 
 * Creates buttons for each action on the character, character's items and spells
 * 
 * @param {*} hud 
 * @param {*} html 
 * @param {*} token 
 */
export async function hudActions(hud, html, token) {
    //TODO let players access this for their own stuff?
    if (!game.user.isGM) return;

    const actor = hud.object.actor;
    debug.log("hooks.js hudActions START", { hud, html, token, actor })
    const doc = html[0].ownerDocument;
    const footer = html[0].ownerDocument.querySelector('#ui-bottom');

    // see if previous actions exist and if so remove them
    const previousActions = footer.querySelector('.action-buttons-menu');
    if (previousActions) previousActions.remove();

    // add weapon & skill section
    const weaponsDisplay = await renderTemplate('systems/osric/templates/parts/actor/weaponlist-block-mini.hbs',
        {
            actor: actor,
            data: actor.data.data,
        })
    const skillsDisplay = await renderTemplate('systems/osric/templates/parts/actor/skills-block-mini.hbs',
        {
            actor: actor,
            data: actor.data.data,
        })

    // add spell memorization section
    const spellsDisplay = await renderTemplate('systems/osric/templates/parts/actor/memorization-block-mini.hbs',
        {
            actor: actor,
            data: actor.data.data,
        })

    // add a action based selection to TokenHUD when right clicked for quick access
    const actionsDisplay = await renderTemplate('systems/osric/templates/parts/actor/actions-block-list-mini.hbs',
        {
            actor: actor,
            data: actor.data.data,
            actions: actor.data.data.actions,
            actionList: actor.data.data.actionList,
            actionCount: Object.keys(actor.data.data.actionList).length
        })

    // add a actorID tag so we can compare. If they click from one token to another display doesnt change
    let actionButtonText = `<div class="action-buttons-menu" data-id="${actor.id}" >`;
    const actionHTMLText = actionButtonText.concat(
        `<li>`, skillsDisplay, `</li>`,
        `<li>`, weaponsDisplay, `</li>`,
        `<li>`, spellsDisplay, `</li>`,
        `<li>`, actionsDisplay, `</li>`,
        `</div>`)
    const allActionsHTML = footer.insertAdjacentHTML('afterbegin', actionHTMLText);

    // weapon/skills
    const charCardRoll = footer.querySelectorAll(".chatCard-roll");
    charCardRoll.forEach(chatCard => {
        chatCard.addEventListener("click", event => {
            actor.sheet._itemChatRoll.bind(actor.sheet)(event);
        });
    });

    // memslots
    const spellCardRoll = footer.querySelectorAll(".spellCard-roll");
    spellCardRoll.forEach(spellCard => {
        spellCard.addEventListener("click", event => {
            actor.sheet._itemChatRoll.bind(actor.sheet)(event)
        });
    });

    // actions
    const actionCardRoll = footer.querySelectorAll(".actionCard-roll");
    actionCardRoll.forEach(actionCard => {
        actionCard.addEventListener("click", event => {
            actor.sheet._actionChatRoll.bind(actor.sheet)(event)
        });
    });

    // store blocks we made so we can remove
    const allActions = footer.querySelector('.action-buttons-menu');
    const actorId = allActions.dataset.id;

    // now we monitor the style for token-hud "display" and if it's set to none we clean up as the token-hud is hidden
    const observer = new MutationObserver(function (mutations) {
        mutations.forEach(function (mutationRecord) {
            const ele = footer.querySelector('.action-buttons-menu');
            const menuList = footer.querySelectorAll(".action-buttons-menu");
            const id = ele.dataset.id;
            // if the new id doesnt match the old, nuke
            const switchedActors = (id != actorId);
            if (
                (mutationRecord.target?.[mutationRecord.attributeName]?.display &&
                    mutationRecord.target[mutationRecord.attributeName].display === 'none')) {
                // debug.log('hooks.js renderTokenHUD style', mutationRecord.target?.[mutationRecord.attributeName]?.display);
                allActions.remove();
                observer.disconnect();
            }
        });
    });
    const tokenHudElement = doc.getElementById('token-hud')
    observer.observe(tokenHudElement, { attributes: true, attributeFilter: ['style'], childList: true, subtree: true });
}