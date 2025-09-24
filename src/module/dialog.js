import { ARS } from './config.js';
import * as effectManager from './effect/effects.js';
import * as utilitiesManager from './utilities.js';
import * as debug from './debug.js';

/**
 * Registers dialog queries for remote calls between users in Foundry VTT.
 * This function configures handlers for specific types of dialog interactions
 * that can be triggered remotely by other users or the system.
 *
 * Currently registers:
 * - 'readycheck': Displays a ready check dialog that asks users if they are ready
 *   with "Ready" and "Not Ready" buttons, and plays a notification sound.
 *
 * Usage example:
 * const result = await game.user.query('readycheck', { question, title }, { timeout });
 *
 * await game.user.query("readycheck", {question: "Are you ready to begin?", title: "Combat Starting"})
 *
 * Can be extended to register additional remote dialog handlers as needed.
 */
export function registerDialogQueries() {
    // Register dialog queries for remote calls

    //TESTING
    // await game.user.query("CONFIRM",{'question':'Duh...?','title':'Well?'},{timeout:5000})
    // CONFIG.queries['CONFIRM'] = dialogManager.confirmRemote;

    CONFIG.queries['readycheck'] = readyCheckRemote;
}

/**
 * prompt dialog for a quantity of something
 * @param {*} mincount
 * @param {*} maxcount
 * @param {*} default_amount
 * @param {*} question
 * @param {*} title
 * @param {*} confirmLabel
 * @param {*} cancelLabel
 * @param {*} options
 * @returns
 */
export async function getQuantity(
    mincount = 0,
    maxcount = 1,
    default_amount = 1,
    question = `Take how many? (max: ${maxcount})`,
    title = 'Taking',
    confirmLabel = 'Aquire',
    cancelLabel = 'Leave',
    options = {}
) {
    // console.log('utilities.js getQuantity', { mincount, maxcount, default_amount });
    // if default set to 0 we set it to maxcount (for loot mode)
    if (!default_amount) default_amount = maxcount;

    const content = await foundry.applications.handlebars.renderTemplate('systems/ars/templates/dialogs/dialog-quantity.hbs', {
        question,
        mincount,
        maxcount,
        default_amount,
    });

    return new Promise((resolve) => {
        new foundry.applications.api.DialogV2(
            {
                window: { title },
                content,
                buttons: [
                    {
                        action: 'accept',
                        label: 'Accept',
                        icon: 'fas fa-check',
                        default: true,
                        callback: (event, button, dialog) => {
                            let quantity = button.form.elements.quantity.value;
                            quantity = Math.max(mincount, Math.min(maxcount, quantity));
                            resolve(parseInt(quantity) || 0);
                        },
                    },
                    {
                        action: 'cancel',
                        label: game.i18n.localize('ARS.cancel'),
                        icon: 'fas fa-times',
                        callback: () => {
                            resolve(undefined);
                        },
                    },
                ],
            },
            options
        ).render(true);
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
export async function confirm(question = `<p>Are you sure?</p>`, title = 'Confirmation', options = {}) {
    // console.log("utilities.js dialogConfirm", { title, question });
    return foundry.applications.api.DialogV2.confirm({
        window: { title },
        content: question,
        modal: true,
        yes: () => {
            return true;
        },
        no: () => {
            return false;
        },
    });
}
/**
 *
 * @param {*} jsonData
 * @returns
 */
export async function confirmRemote(jsonData) {
    let { question, title, options } = jsonData;
    if (!question) question = `<p>Are you sure?</p>`;
    if (!title) title = 'Confirmation';
    return foundry.applications.api.DialogV2.confirm({
        window: { title },
        content: question,
        modal: true,
        yes: () => {
            return true;
        },
        no: () => {
            return false;
        },
    });
}

/**
 * Remote ready check dialog with "Back:" and "No" buttons.
 * Returns true if "Back:" is clicked, false if "No" is clicked.
 * @param {*} jsonData
 * @returns {Promise<boolean>}
 */
export async function readyCheckRemote(jsonData = {}) {
    let { question, title, options } = jsonData;
    if (!question) question = `<p>Are you Ready?</p>`;
    if (!title) title = 'Ready Check';

    // Play a notification sound for the user
    AudioHelper.play({ src: ARS.sounds.initiative.startCombatSound, volume: 0.8, autoplay: true, loop: false }, true);

    return new Promise((resolve) => {
        new foundry.applications.api.DialogV2({
            window: {
                title,
                zIndex: 99999,
                minimizable: false,
                resizable: false,
            },
            position: { width: 300 },
            content: question,
            buttons: [
                {
                    action: 'back',
                    label: 'ARS.dialog.ready',
                    icon: 'fas fa-undo',
                    default: true,
                    callback: () => {
                        console.log(`READYCHECK: ${game.user.name} clicked BACK`);
                        resolve(true);
                    },
                },
                {
                    action: 'no',
                    label: 'ARS.dialog.notready',
                    icon: 'fas fa-times',
                    callback: () => {
                        console.log(`READYCHECK: ${game.user.name} still away from keyboard`);
                        resolve(false);
                    },
                },
            ],
            ...options,
        }).render(true);
    });
}

/**
 *
 * Confirm long rest and if provisions (food/water) should be consumed.
 *
 * @param {*} title
 * @param {*} options
 * @returns
 */
export async function askLongRest(title = 'Long Rest Options', options = {}) {
    // Create the dialog content with checkboxes
    const content = `
    <form>
        <div>
            <label>
            <input type="checkbox" name="longRest" checked>
            Take a Long Rest
            </label>
        </div>
        <div>
            <label>
            <input type="checkbox" name="consumeProvisions" checked>
            Consume Provisions
            </label>
        </div>
        <hr />
    </form>
    `;

    return new Promise((resolve) => {
        const dialog = new foundry.applications.api.DialogV2({
            window: { title },
            modal: true,
            content,
            buttons: [
                {
                    action: 'confirm',
                    label: 'Confirm',
                    icon: 'fas fa-check',
                    callback: (event, button, dialog) => {
                        const longRest = button.form.elements.longRest.checked;
                        const consumeProvisions = button.form.elements.consumeProvisions.checked;
                        resolve({ longRest, consumeProvisions });
                    },
                },
                {
                    action: 'cancel',
                    icon: 'fas fa-times',
                    label: game.i18n.localize('ARS.cancel'),
                    default: true,
                    callback: () => {
                        resolve({ cancel: true });
                    },
                },
            ],
            ...options,
        });
        dialog.render(true);
    });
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
 * @param {*} flavor
 * @param {*} event
 * @param {*} options
 * @returns { mod, rollMode }
 */
export async function getSituational(
    min = 0,
    max = 1,
    defmod = 0,
    question = 'Situational Modifier:',
    title = 'Modifier',
    flavor = '',
    event = undefined,
    options = {}
) {
    // console.log("dialog.js dialogGetSituational", { min, max, defmod, question, title, flavor })

    const defaultRollMode = game.settings.get('core', 'rollMode');

    // we set a flag on this user that stores this situational value and reuse it if it exists
    const situationalDice = (await game.user.getFlag('world', 'situationalDice')) || [];
    // console.log("dialog.js dialogGetSituational", situationalDice)
    const safeKey = utilitiesManager.safeKey(title);
    if (situationalDice[safeKey]) {
        const mod = parseInt(situationalDice[safeKey].value) || 0;
        if (mod) defmod = mod;
    }
    const content = await foundry.applications.handlebars.renderTemplate(
        'systems/ars/templates/dialogs/dialog-situational-modifier.hbs',
        {
            flavor,
            question,
            min,
            max,
            defmod,
            CONFIG,
            defaultRollMode,
        }
    );
    return new Promise((resolve) => {
        let dialog = new foundry.applications.api.DialogV2(
            {
                window: { title },
                content,
                buttons: [
                    {
                        action: 'apply',
                        label: game.i18n.localize('ARS.apply'),
                        icon: 'fas fa-check',
                        callback: (event, button, dialog) => {
                            const rollMode = button.form.elements.rollMode.value;
                            let modifier = parseInt(button.form.elements.modifier.value) || 0;
                            modifier = Math.max(min, Math.min(max, modifier));

                            situationalDice[safeKey] = { value: modifier };
                            game.user.setFlag('world', 'situationalDice', situationalDice);

                            resolve({ mod: modifier, rollMode: rollMode });
                        },
                    },
                    {
                        action: 'cancel',
                        icon: 'fas fa-times',
                        label: game.i18n.localize('ARS.cancel'),
                        default: true,
                        callback: () => {
                            resolve({ cancel: true });
                        },
                    },
                ],
                // default: 'submit',
                // close: () => resolve({ cancel: true }),
            },
            options
        );
        if (event) {
            dialog.position.left = event.clientX;
            dialog.position.top = event.clientY;
        }
        dialog.render(true);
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
export async function getInventoryItem(actor, question = 'Select Item Resource', title = 'Resource Selection', options = {}) {
    const content = await foundry.applications.handlebars.renderTemplate(
        'systems/ars/templates/dialogs/dialog-inventory-item.hbs',
        {
            actor,
            title,
            question,
            CONFIG,
            type: options?.type ?? '',
            inventoryList: options?.inventory ? options.inventory : actor.inventory,
        }
    );
    return new Promise((resolve) => {
        new foundry.applications.api.DialogV2(
            {
                window: { title },
                content,
                buttons: [
                    {
                        action: 'submit',
                        label: 'Select', // game.i18n.localize('ARS.apply'),
                        icon: 'fas fa-check',

                        default: true,
                        callback: (event, button, dialog) => {
                            const itemId = button.form.inventorySelect.value || undefined;
                            resolve(itemId);
                        },
                    },
                    {
                        action: 'cancel',
                        label: game.i18n.localize('ARS.cancel'),
                        icon: 'fas fa-times',

                        callback: (event, button, dialog) => resolve(''),
                    },
                ],
            },
            options
        ).render(true);
    });
}

/**
 *
 * SHOW a list of items in a dialog
 *
 * @param {*} itemList Array of item Ids
 * @param {*} text
 * @param {*} title
 * @param {*} options
 * @returns
 */
export async function showItems(
    actor = null,
    itemList = [],
    text = 'These items have been added to this character',
    title = 'Items Received',
    options = {}
) {
    let items = [];
    for (const itemId of itemList) {
        let item;
        if (actor) {
            item = actor.items.get(itemId);
        } else {
            item = await utilitiesManager.getItem(itemId);
        }
        // console.log("dialog.js dialogShowItems item", { item })
        if (item) items.push(item);
    }
    // console.log("dialog.js dialogShowItems", { text, itemList, items })
    const content = await foundry.applications.handlebars.renderTemplate(
        'systems/ars/templates/dialogs/dialog-show-items.hbs',
        {
            text,
            items,
            CONFIG,
        }
    );

    return new Promise((resolve) => {
        new foundry.applications.api.DialogV2({
            window: { title: title },
            modal: true,
            content: content,
            buttons: [
                {
                    action: 'submit',
                    label: game.i18n.localize('ARS.close'),
                    default: true,
                    callback: (event, button, dialog) => resolve(undefined),
                },
            ],
        }).render({ force: true });
    });
}

/**
 *
 * Simple notification popup
 *
 * @param {*} content
 * @param {*} buttontext
 * @param {*} title
 * @returns
 */
export async function showNotification(content = 'Empty notice text', buttontext = 'OK', title = 'Notification') {
    const response = await foundry.applications.api.DialogV2.prompt({
        window: { title: `${title}` },
        content: `${content}`,
        modal: true,
        ok: {
            label: `${buttontext}`,
            callback: async (html) => {},
        },
    });

    return response;
}

/**
 *
 * Prompt for a string value
 *
 * @param {*} text
 * @param {*} question
 * @param {*} title
 * @param {*} options
 * @returns
 */
export async function getString(text = '', question = 'Enter the string:', title = 'Get String', options = {}) {
    const content = `<form>
            <div class="flexrow">
                <h3>${question}</h3>
                <div>
                    <input name="enteredText" type="text" value=${text} placeholder="Enter text"/>
                </div>
            </div>
        </form>`;

    return await new Promise((resolve) => {
        new foundry.applications.api.DialogV2({
            window: { title: title },
            content: content,
            modal: true,
            buttons: [
                {
                    action: 'submit',
                    label: game.i18n.localize('ARS.submit'),
                    icon: 'fas fa-check',

                    default: true,
                    callback: (event, button, dialog) => {
                        const enteredText = button.form.elements.enteredText.value;
                        resolve(enteredText);
                    },
                },
                {
                    action: 'cancel',
                    label: game.i18n.localize('ARS.cancel'),
                    icon: 'fas fa-times',
                    callback: (event, button, dialog) => resolve(''),
                },
            ],
        }).render({ force: true });
    });
}

/**
 *
 * @param {*} attackLabel
 * @param {*} cancelLabel
 * @param {*} title
 * @param {*} flavor
 * @param {*} weapon
 * @param {*} event
 * @param {*} options
 * @returns { mod, rollMode, acLocation }
 */
export async function getAttack(
    attackLable = 'Attack',
    cancelLabel = game.i18n.localize('ARS.cancel'),
    title = 'Make Attack',
    flavor = '',
    weapon = undefined,
    event = undefined,
    options = {}
) {
    const defaultRollMode = game.settings.get('core', 'rollMode');
    // console.log("dialog.js getAttack", { attackLable,cancelLabel,title })
    let defmod = 0;
    // we set a flag on this user that stores this situational value and reuse it if it exists
    const attackDice = (await game.user.getFlag('world', 'getAttack')) || [];
    if (attackDice[title.slugify({ strict: true })]) {
        const mod = parseInt(attackDice[title.slugify({ strict: true })].value) || 0;
        if (mod) defmod = mod;
    }

    const content = await foundry.applications.handlebars.renderTemplate(
        'systems/ars/templates/dialogs/dialog-get-attack.hbs',
        {
            flavor,
            defmod,
            CONFIG,
            defaultRollMode,
            weapon,
        }
    );

    return new Promise((resolve) => {
        let dialog = new foundry.applications.api.DialogV2({
            window: { title: title },
            content: content,
            buttons: [
                {
                    action: 'submit',
                    label: attackLable ? attackLable : game.i18n.localize('ARS.apply'),
                    icon: 'fas fa-check',

                    default: true,
                    callback: (event, button, dialog) => {
                        const form = button.form.elements;
                        let modifier = parseInt(form.modifier.value) || 0;
                        const acLocation = form.acLocation.value;
                        const throwRadio = form.acLocation.checked;
                        const rollMode = form.rollMode.value;
                        const throwInstead = throwRadio ? throwRadio.value === 'thrown' : false;

                        attackDice[title.slugify({ strict: true })] = { value: modifier };
                        game.user.setFlag('world', 'getAttack', attackDice);

                        const result = {
                            mod: modifier,
                            rollMode: rollMode,
                            acLocation: acLocation,
                            throwInstead: throwInstead,
                        };

                        resolve(result);
                    },
                },
                {
                    action: 'cancel',
                    label: cancelLabel ? cancelLabel : game.i18n.localize('ARS.cancel'),
                    icon: 'fas fa-times',
                    callback: (event, button, dialog) => resolve({ cancel: true }),
                },
            ],
        });
        if (event) {
            dialog.position.left = event.clientX || event.currentTarget.getBoundingClientRect().x;
            dialog.position.top = event.clientY || event.currentTarget.getBoundingClientRect().y;
        }
        dialog.render(true);
    });
}

/**
 *
 *
 *
 * @param {*} damageLabel
 * @param {*} cancelLabel
 * @param {*} title
 * @param {*} options
 * @returns
 */
export async function getDamage(
    damageLabel = 'Damage',
    cancelLabel = game.i18n.localize('ARS.cancel'),
    title = 'Apply Damage',
    flavor = '',
    event = undefined,
    options = {}
) {
    const defaultRollMode = game.settings.get('core', 'rollMode');
    // console.log("dialog.js getDamage", { damageLabel,cancelLabel,title })
    let defmod = 0;

    // we set a flag on this user that stores this situational value and reuse it if it exists
    const damageDice = (await game.user.getFlag('world', 'getDamage')) || [];
    if (damageDice[title.slugify({ strict: true })]) {
        const mod = parseInt(damageDice[title.slugify({ strict: true })].value) || 0;
        if (mod) defmod = mod;
    }

    const content = await foundry.applications.handlebars.renderTemplate(
        'systems/ars/templates/dialogs/dialog-get-damage.hbs',
        {
            flavor,
            defmod,
            CONFIG,
            defaultRollMode,
        }
    );

    return new Promise((resolve) => {
        let dialog = new foundry.applications.api.DialogV2({
            window: { title },
            content: content,
            buttons: [
                {
                    action: 'submit',
                    label: damageLabel,
                    label: damageLabel ? damageLabel : game.i18n.localize('ARS.apply'),
                    icon: 'fas fa-check',
                    default: true,
                    callback: (event, button, dialog) => {
                        const form = button.form;
                        let modifier = parseInt(form.elements.modifier.value) || 0;
                        const dmgAdjustment = form.dmgAdjustment.value;

                        damageDice[title.slugify({ strict: true })] = { value: modifier };
                        game.user.setFlag('world', 'getDamage', damageDice);

                        const result = {
                            mod: modifier,
                            rollMode: form.elements.rollMode.value,
                            dmgAdjustment: dmgAdjustment,
                        };

                        resolve(result);
                    },
                },
                {
                    action: 'cancel',
                    label: cancelLabel ? cancelLabel : game.i18n.localize('ARS.cancel'),
                    icon: 'fas fa-times',
                    callback: (event, button, dialog) => resolve({ cancel: true }),
                },
            ],
        });

        if (event) {
            dialog.position.left = event.clientX;
            dialog.position.top = event.clientY;
        }

        dialog.render({ force: true });
    });
}

/**
 *
 * @param {*} question
 * @param {*} title
 * @param {*} flavor
 * @param {*} casting
 * @param {*} options
 * @returns
 */
export async function getInitiative(
    question = 'Modifier',
    title = 'Initiative',
    flavor = 'Rolling Initiative',
    casting = false,
    options = {}
) {
    let defmod = 0;

    const defaultRollMode = game.settings.get('core', 'rollMode');
    // we set a flag on this user that stores this situational value and reuse it if it exists
    const situationalDice = (await game.user.getFlag('world', 'situationalInitiative')) || [];
    if (situationalDice[title.slugify({ strict: true })]) {
        const mod = parseInt(situationalDice[title.slugify({ strict: true })].value) || 0;
        if (mod) defmod = mod;
        // casting = situationalDice[title.slugify({ strict: true })].casting;
    }
    const content = await foundry.applications.handlebars.renderTemplate(
        'systems/ars/templates/dialogs/dialog-initiative-modifier.hbs',
        {
            flavor,
            question,
            defmod,
            casting,
            CONFIG,
            actionText: options?.actionText,
            usePower: options?.usePower,
            defaultRollMode,
        }
    );

    return new Promise((resolve) => {
        new foundry.applications.api.DialogV2({
            window: { title: title },
            content: content,
            modal: true,
            buttons: [
                {
                    action: 'submit',
                    label: game.i18n.localize('ARS.apply'),
                    icon: 'fas fa-check',
                    default: true,
                    callback: (event, button, dialog) => {
                        const form = button.form.elements;
                        let actionText = form.actiontext.value ?? '';
                        let modifier = parseInt(form.modifier.value) || 0;
                        let casting = form.casting.checked;

                        situationalDice[title.slugify({ strict: true })] = { value: modifier, casting: casting };
                        game.user.setFlag('world', 'situationalInitiative', situationalDice);

                        const result = {
                            mod: modifier,
                            casting: casting,
                            actionText: actionText,
                            rollMode: form.rollMode.value,
                        };

                        resolve(result);
                    },
                },
                {
                    action: 'cancel',
                    label: game.i18n.localize('ARS.cancel'),
                    icon: 'fas fa-times',
                    callback: (event, button, dialog) => resolve({ mod: undefined, rollMode: undefined }),
                },
            ],
        }).render({ force: true });
    });
}

/**
 * Get action group name and initiative speed
 * @param {*} actionGroup
 * @param {*} title
 * @returns
 */
export async function getActionGroupDetails(actionGroup, title = 'Edit Action Group') {
    const content = `
        <form>
          <div class="form-group">
            <label for="actionGroupName">Name:</label>
            <input type="text" id="actionGroupName" name="actionGroupName" value="${actionGroup.name}" placeholder="e.g. Action Group Name" />
          </div>
        </form>
      `;

    return new Promise((resolve) => {
        new foundry.applications.api.DialogV2({
            window: { title: title },
            content: content,
            modal: true,
            buttons: [
                {
                    action: 'submit',
                    label: game.i18n.localize('ARS.apply'),
                    icon: 'fas fa-check',
                    default: true,
                    callback: (event, button, dialog) => {
                        const form = button.form;
                        let actionGroupName = form.actionGroupName.value ?? actionGroup.name;
                        const result = {
                            name: actionGroupName,
                        };

                        resolve(result);
                    },
                },
                {
                    action: 'cancel',
                    label: game.i18n.localize('ARS.cancel'),
                    icon: 'fas fa-times',
                    callback: (event, button, dialog) => resolve({ name: undefined, speed: undefined }),
                },
            ],
        }).render({ force: true });
    });
}

/**
 * Create a dialog that prompts the user to select an item save type from ARS.itemSaveTypes.
 * @returns {Promise<number>} The index of the selected choice.
 */
export async function promptItemSaveType() {
    const variant = game.ars.config.settings.systemVariant;
    const itemSaveTypes = ARS.itemSaveTypes[variant];
    const selectOptions = itemSaveTypes.map((type, index) => `<option value="${index}">${type}</option>`).join('');

    return new Promise((resolve, reject) => {
        new foundry.applications.api.DialogV2({
            content: `
                <form>
                    <div class="form-group">
                        <label>Select Save Type:</label>
                        <select name="saveType">${selectOptions}</select>
                    </div>
                </form>
            `,
            buttons: [
                {
                    action: 'save',
                    label: 'Save',
                    icon: 'fas fa-check',
                    callback: (event, button, dialog) => {
                        const selectedIndex = parseInt(dialog.element.querySelector("[name='saveType']").value, 10);

                        resolve(selectedIndex);
                    },
                },
                {
                    action: 'cancel',
                    label: 'Cancel',
                    icon: 'fas fa-times',
                    callback: () => resolve(-1),
                },
            ],
            defaultButton: 'save',
            close: () => resolve(-1),
            window: { title: 'Select Item Save Type' },
        }).render(true);
    });
}

/**
 * Dialog to prompt user for actor to trade as
 */
export async function selectTradingActor(merchantSheet) {
    return new Promise((resolve, reject) => {
        // Get the current user
        const user = game.user;

        // Get all actors owned by the user
        const ownedActors = game.user.isGM ? [] : game.actors.filter((actor) => actor.isOwner);

        // If the user is a GM, add tokens on the map and all 'character' actors to the list
        let additionalOptions = [];
        if (user.isGM) {
            // Add all tokens on the map
            const tokensOnMap = canvas.tokens.placeables.filter((token) => token.actor);
            additionalOptions = additionalOptions.concat(
                tokensOnMap.map((token) => ({ id: token.actor.id, name: `Token: ${token.name}` }))
            );

            // Add all actors of type 'character'
            const characterActors = game.actors.filter((actor) => actor.type === 'character');
            additionalOptions = additionalOptions.concat(
                characterActors.map((actor) => ({ id: actor.id, name: `Actor: ${actor.name}` }))
            );
        }

        // Combine owned actors and additional options for GM
        const actorOptions = ownedActors.map((actor) => ({ id: actor.id, name: actor.name })).concat(additionalOptions);

        // Create the dialog using DialogV2
        const dialog = new foundry.applications.api.DialogV2({
            window: {
                title: 'Select Your Character',
                modal: true,
            },
            content: `
                    <form>
                        <div class="form-group">
                            <label for="actor-select">Choose an Actor:</label>
                            <select id="actor-select" name="actor-select">
                                ${actorOptions.map((option) => `<option value="${option.id}">${option.name}</option>`).join('')}
                            </select>
                        </div>
                    </form>
                `,

            buttons: [
                {
                    action: 'select',
                    label: 'Select',
                    default: true,
                    callback: (event, button, dialog) => {
                        // const selectedActorId = dialog.querySelector('[name="actor-select"]').value;
                        const selectedActorId = dialog.element.querySelector('[name="actor-select"]').value;

                        const selectedActor =
                            game.actors.get(selectedActorId) ||
                            canvas.tokens.placeables.find((token) => token.actor?.id === selectedActorId)?.actor;
                        if (selectedActor) {
                            resolve(selectedActor);
                        } else {
                            resolve(undefined);
                        }
                    },
                },
                {
                    action: 'cancel',
                    label: 'Cancel',
                    callback: () => resolve(undefined),
                },
            ],
        });

        dialog.render(true);
    });
}

export async function promptRollMode() {
    const rollModes = CONFIG.Dice.rollModes;
    const selectOptions = Object.entries(rollModes)
        .map(([key, value]) => `<option value="${key}">${game.i18n.localize(value)}</option>`)
        .join('');

    return new Promise((resolve, reject) => {
        new foundry.applications.api.DialogV2({
            content: `
                <form>
                    <div class="form-group">
                        <label>Select Roll Mode:</label>
                        <select name="rollMode">${selectOptions}</select>
                    </div>
                </form>
            `,
            buttons: [
                {
                    action: 'save',
                    label: 'Save',
                    icon: 'fas fa-check',
                    callback: (event, button, dialog) => {
                        const selectedRollMode = dialog.element.querySelector("[name='rollMode']").value;
                        resolve(selectedRollMode);
                    },
                },
                {
                    action: 'cancel',
                    label: 'Cancel',
                    icon: 'fas fa-times',
                    callback: () => resolve(null),
                },
            ],
            defaultButton: 'save',
            close: () => resolve(null),
            window: { title: 'Select Roll Mode' },
        }).render(true);
    });
}

/**
 * Prompt the user to either recover or discard expended ammunition.
 *
 * Shows a modal with two buttons:
 *  - Recover (returns true)
 *  - Discard (returns false)
 *
 * Any cancel/close resolves to false.
 *
 * @param {string} question - HTML question/content to display.
 * @param {string} title - Dialog window title.
 * @param {object} options - Additional DialogV2 options.
 * @returns {Promise<boolean>} True if Recover clicked; otherwise false.
 */
export async function recoverOrDiscardAmmo(
    question = '<p>Recover expended ammunition?</p>',
    title = 'Recover Ammunition',
    options = {}
) {
    return new Promise((resolve) => {
        new foundry.applications.api.DialogV2({
            window: { title },
            modal: true,
            content: question,
            buttons: [
                {
                    action: 'recover',
                    label: 'Recover',
                    icon: 'fas fa-undo',
                    default: true,
                    callback: () => resolve(true),
                },
                {
                    action: 'discard',
                    label: 'Discard',
                    icon: 'fas fa-trash',
                    callback: () => resolve(false),
                },
            ],
            close: () => resolve(false),
            ...options,
        }).render(true);
    });
}
