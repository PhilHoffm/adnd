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
        // const allActionHuds = footer.querySelectorAll(".action-buttons-menu");
        // allActionHuds.forEach(actionHud => {
        //     actionHud.remove();
        // });
        const allfloatingwindow = document.querySelectorAll("#floatingHudWindow");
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

    const hudButtonDisplay = await renderTemplate("systems/osric/templates/actor/hud/hud-mini.hbs",
        {
            actor: actor,
            system: actor.system,
            actions: actor.system.actions,
            actionList: actor.system.actionList,
            actionCount: Object.keys(actor.system.actionList).length
        });

    // Create the floating window element
    const floatingHudWindow = document.createElement('div');

    const tokenWidth = Math.round(token.w * canvas.stage.scale.x),
        tokenHeight = Math.round(token.h * canvas.stage.scale.y),
        left = Math.round(token.worldTransform.tx),
        top = Math.round(token.worldTransform.ty),
        right = left + tokenWidth,
        bottom = top + tokenHeight;

    const hudWidth = 600;
    const hudHeight = 50;
    const tokenHudOffset = 35;
    let hudBottomPosition = bottom + tokenHudOffset;
    let hudLeftPostiion = left;

    // adjust position if it's on the edge
    const viewportWidth = document.documentElement.clientWidth;
    const viewportHeight = document.documentElement.clientHeight;
    if ((bottom + tokenHudOffset) > viewportHeight) {
        hudBottomPosition = top + tokenHudOffset;
    }
    if (left > viewportWidth || left < 0) {
        hudLeftPostiion = right;
    }
    //

    floatingHudWindow.id = 'floatingHudWindow';
    floatingHudWindow.classList.add('action-buttons-menu');
    // floatingHudWindow.style.display = 'flex';
    // floatingHudWindow.style.position = 'absolute';
    floatingHudWindow.style.width = `${hudWidth}px`;
    floatingHudWindow.style.height = `${hudHeight}px`;
    floatingHudWindow.style.zIndex = '100';
    floatingHudWindow.style.setProperty('left', `${hudLeftPostiion}px`);
    floatingHudWindow.style.setProperty('top', `${hudBottomPosition}px`);

    // Add the floating window to the document
    document.body.appendChild(floatingHudWindow);
    // add dragbutton
    const dragHandle = document.createElement('div');
    dragHandle.classList.add('floating-hud-drag-handle');
    // dragHandle.style.setProperty('display', `flex`);
    // dragHandle.style.setProperty('align-items', `center`);
    // dragHandle.style.setProperty('justify-content', `center`);
    // dragHandle.style.setProperty('width', `30px`);
    // dragHandle.style.setProperty('height', `30px`);
    // dragHandle.style.setProperty('background-color', `black`);
    // dragHandle.style.setProperty('color', `white`);
    // dragHandle.style.setProperty('cursor', `move`);
    // dragHandle.style.setProperty('border-radius', `50%`);
    // dragHandle.style.setProperty('box-shadow', `0 0 0 2px white`);
    const dragicon = document.createElement('i')
    dragicon.classList.add('fas');
    dragicon.classList.add('fa-grip-horizontal');
    dragHandle.appendChild(dragicon);
    floatingHudWindow.appendChild(dragHandle);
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
    floatingHudWindow.appendChild(allButtons);

    // manage dragging window around
    let isDragging = false;
    let mouseX = 0;
    let mouseY = 0;
    let windowX = 0;
    let windowY = 0;
    dragHandle.addEventListener('mousedown', function (event) {
        isDragging = true;
        mouseX = event.clientX;
        mouseY = event.clientY;
        windowX = parseFloat(getComputedStyle(floatingHudWindow).left);
        windowY = parseFloat(getComputedStyle(floatingHudWindow).top);
    });
    document.addEventListener('mousemove', function (event) {
        if (isDragging) {
            const deltaX = event.clientX - mouseX;
            const deltaY = event.clientY - mouseY;
            floatingHudWindow.style.left = `${windowX + deltaX}px`;
            floatingHudWindow.style.top = `${windowY + deltaY}px`;
        }
    });
    document.addEventListener('mouseup', function (event) {
        isDragging = false;
    });
    ///

    //listeners for button clicks
    // weapon/skills
    const charCardRoll = floatingHudWindow.querySelectorAll(".chatCard-roll");
    charCardRoll.forEach(chatCard => {
        chatCard.addEventListener("click", event => {
            actor.sheet._itemChatRoll.bind(actor.sheet)(event);
        });
        // chatCard.addEventListener("contextmenu", function (event) { actor.sheet.combatItemContext });
    });

    // memslots
    const spellCardRoll = floatingHudWindow.querySelectorAll(".spellCard-roll");
    spellCardRoll.forEach(spellCard => {
        spellCard.addEventListener("click", event => {
            actor.sheet._itemChatRoll.bind(actor.sheet)(event)
        });
    });

    // actions
    const actionCardRoll = floatingHudWindow.querySelectorAll(".actionCard-roll");
    actionCardRoll.forEach(actionCard => {
        actionCard.addEventListener("click", event => {
            actor.sheet._actionChatRoll.bind(actor.sheet)(event)
        });
    });

    // console.log("hooks.js actionsHUD START", { allActionsHTML, charCardRoll, spellCardRoll, actionCardRoll })

}