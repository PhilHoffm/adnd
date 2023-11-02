import * as debug from '../debug.js';

/**
 * Class for token-hud
 *
 */

export class ARSCombatHUD extends Application {
    constructor(token, options = {}) {
        super(options);
        this.token = token;
        this.actor = token.actor;
        token.actor.apps[this.appId] = this;

        console.log('token-hud-class.js CREATED');
    } // end constructor

    /** @override */
    // static documentName = 'ARSCombatHUD';

    /** @override */
    static get defaultOptions() {
        return foundry.utils.mergeObject(super.defaultOptions, {
            id: 'ars-combathud',
            classes: ['ars'],
            template: 'systems/ars/templates/apps/combat-hud-mini.hbs',
            title: 'CombatHUD',
            height: 'auto',
            width: 600,
            resizable: true,
        });
    } // end defaultOptions

    getData() {
        const context = {
            token: this.token,
            actor: this.actor,
            system: this.actor.system,
            actions: this.actor.system.actions,
            actionList: this.actor.system.actionList,
            actionCount: Object.keys(this.actor.system.actionList).length,
        };

        return context;
    } // end getData

    activateListeners(html) {
        super.activateListeners(html);

        console.log('activateListeners=>>>>>>>>>>>>>', html[0]);
        //listeners for button clicks
        // weapon/skills
        // const chatCardRoll = html[0].querySelectorAll('.chatCard-roll');
        // chatCardRoll.forEach((chatCard) => {
        //     chatCard.addEventListener('click', (event) => {
        //         this.actor.sheet._itemChatRoll.bind(this.actor.sheet)(event);
        //     });
        //     // chatCard.addEventListener("contextmenu", function (event) { actor.sheet.combatItemContext });
        // });

        // Attach click event listeners to elements with the 'chatCard-roll' class

        const chatCardRoll = html.find('.chatCard-roll');
        chatCardRoll.each((i, chatCard) => {
            chatCard.addEventListener('click', (event) => {
                // Assuming `_itemChatRoll` is a method on this.actor.sheet that handles the event
                this.actor.sheet._itemChatRoll.bind(this.actor.sheet)(event);
            });
        });

        // Attach click event listeners to elements with the 'spellCard-roll' class
        const spellCardRoll = html.find('.spellCard-roll');
        spellCardRoll.each((i, spellCard) => {
            $(spellCard).on('click', (event) => {
                this.actor.sheet._itemChatRoll.bind(this.actor.sheet)(event);
            });
        });

        // Attach click event listeners to elements with the 'actionCard-roll' class
        const actionCardRoll = html.find('.actionCard-roll');
        actionCardRoll.each((i, actionCard) => {
            $(actionCard).on('click', (event) => {
                this.actor.sheet._actionChatRoll.bind(this.actor.sheet)(event);
            });
        });
    } // end activateListeners

    createHud() {
        const token = this.token;
        const actor = this.actor;
        if (!actor || (!actor.isOwner && !game.user.isGM)) return;

        // position the hud below the selected token
        const viewportWidth = document.documentElement.clientWidth;
        const viewportHeight = document.documentElement.clientHeight;

        let hudTopPosition, hudLeftPostion;
        if (game.settings.get('ars', 'floatingHudStaticPosition')) {
            const hudBottomOffset = 100;
            const element = document.getElementById('ui-bottom');
            const position = element.getBoundingClientRect();

            hudTopPosition = position.top - hudBottomOffset;
            hudLeftPostion = position.left;
            let hudTop = undefined,
                hudLeft = undefined;
            const saveKey = `${game.user.id}-token-hud-location`;
            try {
                [hudTop, hudLeft] = JSON.parse(localStorage.getItem(saveKey));
            } catch (err) {}

            console.log('OPENING.....localStorage', { hudTop, hudLeft });

            if (hudTop || hudLeft) {
                // if previous setting is good, we use it, otherwise we use default
                if (hudLeft > 0 && hudLeft < viewportWidth && hudTop < viewportHeight) {
                    hudTopPosition = hudTop;
                    hudLeftPostion = hudLeft;
                }
            }
        } else {
            const tokenWidth = Math.round(token.w * canvas.stage.scale.x),
                tokenHeight = Math.round(token.h * canvas.stage.scale.y),
                left = Math.round(token.worldTransform.tx),
                top = Math.round(token.worldTransform.ty),
                right = left + tokenWidth,
                bottom = top + tokenHeight;

            const tokenHudOffset = 35;
            hudTopPosition = bottom + tokenHudOffset;
            hudLeftPostion = left;

            //to far down
            if (bottom + tokenHudOffset > viewportHeight) {
                hudTopPosition = top + tokenHudOffset;
            }
            //to far left
            if (left < 0) {
                hudLeftPostion = right;
            }
            //to far right
            if (left + 100 > viewportWidth) {
                hudLeftPostion = Math.round(viewportWidth / 2);
            }
        }
        console.log('OPENING.....WINDOW', { hudLeftPostion, hudTopPosition });
        this.element.css({ left: hudLeftPostion, top: hudTopPosition });
        // this.setPosition({ left: hudLeftPostion, top: hudTopPosition, height: 'auto', width: 600, zIndex: 100, scale: 1 });
        this.position.left = hudLeftPostion;
        this.position.top = hudTopPosition;

        this.render(true);
        return this;
    } // end createHud

    #saveWindowPosition() {
        if (this.rendered) {
            const windowX = this.position.left;
            const windowY = this.position.top;

            console.log('Saving Window Position...', { windowX, windowY }, this.position);
            const saveKey = `${game.user.id}-token-hud-location`;
            localStorage.setItem(saveKey, JSON.stringify([windowY, windowX]));
        }
    }

    close() {
        // const windowX = parseFloat(getComputedStyle(this.element[0]).left);
        // const windowY = parseFloat(getComputedStyle(this.element[0]).top);
        this.#saveWindowPosition();
        super.close();
    }

    closeHud() {
        delete this.token.actor.apps[this.appId];
        this.#saveWindowPosition();
        // this.close();
    }
}
