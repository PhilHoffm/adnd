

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

    console.log("chat.js", "-------------------setVisibilityChatActionButtons chatCard-----------------------", { chatCard });
    console.log("chat.js", "-------------------setVisibilityChatActionButtons chatCard-----------------------", chatCard.length);

    if (chatCard.length > 0) {
        console.log("chat.js", "setVisibilityChatActionButtons", "data.message.speaker.actor", data.message.speaker.actor);
        let actor = game.actors.get(data.message.speaker.actor);

        const isOwner = (actor && actor.Isowner);
        // const isAuthor = (actor && (actor._id == data.author.id));
        const isGM = (game.user.isGM);// || (data.author.id === game.user.id));

        // Otherwise conceal action buttons except for saving throw
        const buttons = chatCard.find("button[data-action]");
        console.log("chat.js", "setVisibilityChatActionButtons", { chatCard, buttons, isOwner, isGM });
        buttons.each((i, btn) => {
            // console.log("chat.js", "setVisibilityChatActionButtons", "btn", btn);
            // console.log("chat.js", "setVisibilityChatActionButtons", "btn.dataset", btn.dataset.action);
            const buttonAction = btn.dataset.action || "";

            console.log("chat.js", "setVisibilityChatActionButtons", "buttonAction:", buttonAction);
            switch (buttonAction) {

                case "undo-action-effect":
                case "undo-healthadjust":
                    if (!isGM) btn.style.display = "none";
                    console.log("chat.js", "setVisibilityChatActionButtons", "!isGM");
                    break;

                default:
                    if (!isGM && !isOwner) btn.style.display = "none";
                    console.log("chat.js", "setVisibilityChatActionButtons", "!isGM !Owner");
                    break;
            }

        });

    }
}
