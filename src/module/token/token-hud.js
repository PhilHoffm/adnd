import * as debug from "../debug.js";

/**
 * 
 * On select bring up action hud
 * 
 * @param {Token} token 
 * @param {Boolean} selected 
 * @returns 
 */
export async function actionsHUD(token, selected) {
    console.log("hooks.js actionsHUD START", { token, selected },)

    // location where we place action buttons
    const footer = document.querySelector('#ui-bottom');
    // const tokenElement = document.querySelector(`[data-token-id="${token.id}"]`);
    // const footer = document.querySelector('#token-hud');

    // clean up any/all action buttons
    const _cleanPrevious = () => {
        const allActionHuds = footer.querySelectorAll(".action-buttons-menu");
        allActionHuds.forEach(actionHud => {
            actionHud.remove();
        });
        const allfloatingwindow = document.querySelectorAll("#floatingWindow");
        allfloatingwindow.forEach(floatingHud => {
            floatingHud.remove();
        });
    };
    const previousActions = footer.querySelector('.action-buttons-menu');
    // console.log("hooks.js actionsHUD ===>", { document, footer, previousActions })

    // not selected token, see if the action hud is for them and if so remove it
    if (!selected) {
        const ele = footer.querySelector('.action-buttons-menu');
        const id = ele?.dataset?.id || null;
        if (token.id == id) {
            // if (previousActions) previousActions.remove();
            _cleanPrevious();
        }
        if (!canvas.tokens.controlled.length) {
            _cleanPrevious();
        }
        return;
    }

    const actor = token?.actor;

    if (!actor || (!actor.isOwner && !game.user.isGM)) return;


    // see if previous actions exist and if so remove them
    _cleanPrevious();

    // add weapon & skill section
    const weaponsDisplay = await renderTemplate('systems/osric/templates/parts/actor/weaponlist-block-mini.hbs',
        {
            actor: actor,
            system: actor.system,
        })
    const skillsDisplay = await renderTemplate('systems/osric/templates/parts/actor/skills-block-mini.hbs',
        {
            actor: actor,
            system: actor.system,
        })

    // add spell memorization section
    const spellsDisplay = await renderTemplate('systems/osric/templates/parts/actor/memorization-block-mini.hbs',
        {
            actor: actor,
            system: actor.system,
        })

    // add a action based selection to TokenHUD when clicked for quick access
    const actionsDisplay = await renderTemplate('systems/osric/templates/parts/actor/actions-block-list-mini.hbs',
        {
            actor: actor,
            system: actor.system,
            actions: actor.system.actions,
            actionList: actor.system.actionList,
            actionCount: Object.keys(actor.system.actionList).length
        })

    // add a actorID tag so we can compare. If they click from one token to another display doesnt change
    let actionButtonText = `<div class="action-buttons-menu" style="flex:1" data-id="${token.id}" >`;
    const actionHTMLText = actionButtonText.concat(
        `<div>`, skillsDisplay, `</div>`,
        `<div>`, weaponsDisplay, `</div>`,
        `<div>`, spellsDisplay, `</div>`,
        `<div>`, actionsDisplay, `</div>`,
        `</div>`);

    const hudButtonDisplay = await renderTemplate("systems/osric/templates/actor/hud/hud-mini.hbs",
        {
            actor: actor,
            system: actor.system,
            actions: actor.system.actions,
            actionList: actor.system.actionList,
            actionCount: Object.keys(actor.system.actionList).length
        });
    // const allActionsHTML = footer.insertAdjacentHTML('afterbegin', actionHTMLText);

    // const actionsHUDWindow = document.body.append(actionHTMLText);
    // const tokenWidth = token.w * canvas.stage.scale.x,
    //     tokenHeight = token.h * canvas.stage.scale.y,
    //     left = Math.round(token.worldTransform.tx),
    //     top = Math.round(token.worldTransform.ty),
    //     right = left + tokenWidth,
    //     bottom = top + tokenHeight;
    // actionsHUDWindow.style.setProperty('--left', left);
    // actionsHUDWindow.style.setProperty('--top', top);
    // actionsHUDWindow.style.setProperty('--right', right);
    // actionsHUDWindow.style.setProperty('--bottom', bottom);

    // Create the floating window element
    const floatingWindow = document.createElement('div');

    const tokenWidth = Math.round(token.w * canvas.stage.scale.x),
        tokenHeight = Math.round(token.h * canvas.stage.scale.y),
        left = Math.round(token.worldTransform.tx),
        top = Math.round(token.worldTransform.ty),
        right = left + tokenWidth,
        bottom = top + tokenHeight;

    const hudWidth = 600;
    const hudHeight = 50;
    const tokenHudOffset = 20;

    floatingWindow.id = 'floatingWindow';
    floatingWindow.classList.add('action-buttons-menu');
    // floatingWindow.classList.add('flexrow');
    floatingWindow.style.display = 'flex';
    floatingWindow.style.position = 'absolute';
    floatingWindow.style.width = `${hudWidth}px`;
    floatingWindow.style.height = `${hudHeight}px`;
    // floatingWindow.style.backgroundColor = 'white';
    floatingWindow.style.zIndex = '100';
    floatingWindow.style.setProperty('flex-wrap', `wrap`);
    floatingWindow.style.setProperty('justify-content', `flex-start`);
    floatingWindow.style.setProperty('align-items', `flex-start`);
    // floatingWindow.style.overflow = 'auto';

    // floatingWindow.style.display = 'grid'; // Use grid instead of flex
    // floatingWindow.style.gridTemplateColumns = 'repeat(auto-fit, minmax(0, 1fr))'; // Limit the grid to 2 columns

    // floatingWindow.innerHTML = actionHTMLText;

    floatingWindow.style.setProperty('left', `${left}px`);
    floatingWindow.style.setProperty('top', `${bottom + tokenHudOffset}px`);

    // Add the floating window to the document
    document.body.appendChild(floatingWindow);
    // add button windows
    const allButtons = document.createElement('div');
    allButtons.classList.add('flexrow');
    allButtons.style.setProperty('flex-grow', `0`);
    allButtons.style.setProperty('flex-wrap', `wrap`);
    allButtons.style.setProperty('justify-content', `center`);
    allButtons.style.setProperty('align-items', `flex-start`);
    allButtons.style.setProperty('align-content', `center`);
    allButtons.innerHTML = hudButtonDisplay;
    //
    floatingWindow.appendChild(allButtons);

    // const skills = document.createElement('div');
    // skills.style.setProperty('flex-grow', `0`);
    // skills.style.setProperty('gridArea', `1 / 1 / 3 / 2`);
    // skills.innerHTML = skillsDisplay;
    // floatingWindow.appendChild(skills);

    // const weapons = document.createElement('div');
    // weapons.style.setProperty('flex-grow', `0`);
    // weapons.style.setProperty('gridArea', `1 / 2 / 3 / 3'`);
    // weapons.innerHTML = weaponsDisplay;
    // floatingWindow.appendChild(weapons);

    // const spells = document.createElement('div');
    // spells.style.setProperty('flex-grow', `0`);
    // spells.style.setProperty('gridArea', `3 / 1 / 5 / 2`);
    // spells.innerHTML = spellsDisplay;
    // floatingWindow.appendChild(spells);

    // const actions = document.createElement('div');
    // actions.style.setProperty('flex-grow', `0`);
    // actions.style.setProperty('gridArea', `1 / 4 / 3 / 5`);
    // actions.innerHTML = actionsDisplay;
    // floatingWindow.appendChild(actions);

    //-------------    

    // const allActionsHTML2 = token.actionHTMLText = actionHTMLText;
    // weapon/skills
    const charCardRoll = floatingWindow.querySelectorAll(".chatCard-roll");
    charCardRoll.forEach(chatCard => {
        chatCard.addEventListener("click", event => {
            actor.sheet._itemChatRoll.bind(actor.sheet)(event);
        });
        // chatCard.addEventListener("contextmenu", function (event) { actor.sheet.combatItemContext });
    });

    // memslots
    const spellCardRoll = floatingWindow.querySelectorAll(".spellCard-roll");
    spellCardRoll.forEach(spellCard => {
        spellCard.addEventListener("click", event => {
            actor.sheet._itemChatRoll.bind(actor.sheet)(event)
        });
    });

    // actions
    const actionCardRoll = floatingWindow.querySelectorAll(".actionCard-roll");
    actionCardRoll.forEach(actionCard => {
        actionCard.addEventListener("click", event => {
            actor.sheet._actionChatRoll.bind(actor.sheet)(event)
        });
    });

    // console.log("hooks.js actionsHUD START", { allActionsHTML, charCardRoll, spellCardRoll, actionCardRoll })

}