/**
 * @file This script is dedicated to managing all event listeners and handlers
 * for the ARSActorSheetV2. It serves as the central hub for user interactions
 * with an actor's character sheet.
 *
 * The primary export, `registerSheetEvents`, orchestrates the attachment of
 * various event handlers to the sheet's HTML elements. These handlers manage a
 * wide array of functionalities including, but not limited to:
 * - Ability, skill, and saving throw checks.
 * - Item and action management (creation, deletion, rolling).
 * - Psionics and magic systems interactions.
 * - Character progression (experience application, leveling).
 * - Inventory management and UI interactions (collapsible sections, drag-and-drop).
 *
 * The script is structured to differentiate between events available to all users
 * and those restricted to owners of the actor, ensuring proper permissions are
 * respected.
 */
import { ARS } from '../../config.js';
import * as utilitiesManager from '../../utilities.js';
import * as dialogManager from '../../dialog.js';
import { ARSDice } from '../../dice/dice.js';
import { ARSItem } from '../../item/item.js';
import { ARSItemBrowserV2 } from '../../apps/item-browserv2.mjs';
import { isControlActive } from '../../utilities.js';
import { onManageActiveEffect } from '../../effect/effects.js';
import { ActorHelperUtils } from '../actor-helper-utils.mjs';
import { SpellHelpers } from './sheet-spells.mjs';
import * as LootableHelpers from './sheet-helper-lootables.mjs';
import { ARSPsionics } from '../../psionics/psionics.js';
import { ViewState } from '../../viewstate.js';
import {
    manageActionGroups,
    manageActions,
    toggleActionView,
    onDragActionStart,
    onDropAction,
    ARSActionGroup,
} from '../../action/action.js';

/**
 * Register all event listeners for the ARSActorSheetV2.
 * @param {ARSActorSheetV2} sheet - The sheet instance.
 * @param {HTMLElement} rootElement - The sheet's root HTML element.
 */
export function registerSheetEvents(sheet, rootElement) {
    const actor = sheet.actor;

    // Psionics input
    const psiInputs = rootElement.querySelectorAll('.psi-inputs, .psp-points-value');
    psiInputs.forEach((input) => {
        const handlePsiInput = async (event) => {
            const element = event.currentTarget;
            const value = parseFloat(element.value);
            const path = element.name;
            const propDisplayName = element.getAttribute('data-prop-display');
            const originalValue = foundry.utils.getProperty(actor, path);

            if (event.type === 'keypress' && event.key !== 'Enter') return;
            if (originalValue === value) return;

            const finalMessage = `${propDisplayName} changed from ${originalValue} to ${value}`;
            utilitiesManager.chatMessage(ChatMessage.getSpeaker({ actor: actor }), 'Psionic Adjustment', finalMessage);

            // #psionics 1e - re-callibrate / record base psp for all psionic combatants
            if (typeof ARSPsionics !== 'undefined') ARSPsionics.initPsionicCombatTracking(actor);
        };

        input.addEventListener('blur', handlePsiInput);
        input.addEventListener('keypress', handlePsiInput);
    });

    if (!game.user.isGM) {
        psiInputs.forEach((input) => input.setAttribute('readonly', true));
    }

    // Reset closed mind
    rootElement.querySelectorAll('.reset-closed-mind').forEach((btn) => {
        btn.addEventListener('click', (event) => {
            ui.notifications.info('Closed Mind State is now reset');
            actor.update({ 'system.psionics.closedMind': 3 });
        });
    });

    // Register common event handlers for all users
    registerCommonEvents(sheet, rootElement);

    // Register owner-specific event handlers
    if (actor.isOwner) {
        registerOwnerEvents(sheet, rootElement);
    }
}

/**
 * Register common event handlers for all users
 * @param {ARSActorSheetV2} sheet - The sheet instance
 * @param {HTMLElement} rootElement - The sheet's root HTML element
 */
function registerCommonEvents(sheet, rootElement) {
    const actor = sheet.actor;

    // Ability checks
    rootElement.querySelectorAll('.ability-check').forEach((btn) => {
        btn.addEventListener('click', (event) => {
            event.preventDefault();
            const abilityType = event.target.getAttribute('data-ability-type')?.toLowerCase() || 'str';
            new ARSDice(actor, undefined, {
                event: event,
            }).makeAbilityCheckRoll(abilityType, 'd20', false, true);
        });
    });

    // Ability skill checks
    rootElement.querySelectorAll('.ability-skill-check').forEach((btn) => {
        btn.addEventListener('click', (event) => {
            const systemVariant = parseInt(game.ars.config.settings.systemVariant);
            let targetValue = event.currentTarget.getAttribute('data-value');
            let rollFormula = 'd100';
            let rollType = 'descending';
            let name = '';
            let icon = '';
            const field = event.currentTarget.getAttribute('data-field');

            switch (field) {
                case 'bendbars':
                    name = 'Bend Bars';
                    icon = `icons/environment/settlement/city-gate.webp`;
                    break;
                case 'open':
                    name = 'Open Doors';
                    icon = `icons/environment/wilderness/tomb-entrance.webp`;
                    const strengthValue = actor.computedStrengthValue;
                    const strengthData = ARS.strengthTable[systemVariant][strengthValue];
                    const openDoorData = strengthData[4];

                    // osric and variant 1
                    if (systemVariant !== 2) {
                        rollFormula = openDoorData[0];
                        targetValue = openDoorData[1];
                    }
                    // variant 2
                    else {
                        rollFormula = 'd20';
                        targetValue = openDoorData[0];
                    }
                    break;
                case 'survival':
                    name = 'Resurrection Survival';
                    icon = `icons/magic/holy/angel-winged-humanoid-blue.webp`;
                    break;
                case 'shock':
                    name = 'System Shock';
                    icon = `icons/skills/wounds/injury-pain-body-orange.webp`;
                    break;
                case 'chance':
                    name = 'Learn Spell';
                    icon = `icons/skills/trades/academics-book-study-purple.webp`;
                    break;
            }

            if (isNaN(targetValue)) return;

            // Prepare the temp skill item
            const itemData = {
                name: name,
                type: 'skill',
                img: icon,
                system: {
                    features: {
                        type: rollType,
                        target: targetValue,
                        ability: 'none',
                        formula: rollFormula,
                    },
                },
            };

            const tempItem = new ARSItem(itemData, { temporary: true });

            new ARSDice(actor, tempItem, {
                event: event,
            }).makeSkillRoll();
        });
    });

    // Action controls
    rootElement.querySelectorAll('.action-controlsV2').forEach((control) => {
        control.addEventListener('click', (event) => manageActions(event, actor));
    });

    // Action group controls
    rootElement.querySelectorAll('.action-group-controlsV2').forEach((control) => {
        control.addEventListener('click', (event) => manageActionGroups(event, actor));
    });

    // Action toggle view
    rootElement.querySelectorAll('.action-toggle-view').forEach((control) => {
        control.addEventListener('click', toggleActionView.bind(sheet));
    });

    // Action card roll
    rootElement.querySelectorAll('.actionCard-roll-V2').forEach((btn) => {
        btn.addEventListener('click', (event) => actionChatRoll(sheet, event));
    });

    // Effect control buttons
    rootElement.querySelectorAll('.effect-control').forEach((btn) => {
        btn.addEventListener('click', (event) => onManageActiveEffect(event, actor));
    }); // Collapsible sections
    rootElement.querySelectorAll('.ars_clps').forEach((header) => {
        header.addEventListener('click', function (event) {
            // Don't collapse if the click came from a button or interactive element
            if (event.target.matches('button, input, select, textarea, a, i, [data-action]')) {
                return;
            }

            let container = header.nextElementSibling;
            // Check if currently collapsed by looking at the header class
            let isCurrentlyCollapsed = header.classList.contains('ars_clps_on');
            let control = header.getAttribute('data-vs-control');

            // Toggle the collapsed state
            if (isCurrentlyCollapsed) {
                header.classList.remove('ars_clps_on');
            } else {
                header.classList.add('ars_clps_on');
            }

            // Update viewState data - store the NEW state (after toggle)
            ViewState.updateViewState(actor, 'collapsed', control, !isCurrentlyCollapsed);

            // Prevent bubbling
            event.preventDefault();
            return false;
        });
    });

    // Learn magic button
    rootElement.querySelectorAll('.btn-learn-magic').forEach((button) => {
        button.addEventListener('click', async function (event) {
            event.stopImmediatePropagation();

            const element = event.currentTarget;
            const li = element.closest('li');
            const itemId = li.dataset.id;
            const rollFormula = 'd100';
            const rollType = 'descending';
            const targetValue = actor.system.abilities.int.chance;
            const item = await actor.getEmbeddedDocument('Item', itemId);

            const spellName = item.name;
            const name = `Learn Magic ( ${spellName} )`;

            // Prepare the temp skill item
            const itemData = {
                name: name,
                type: 'skill',
                img: 'icons/skills/trades/academics-book-study-purple.webp',
                system: {
                    features: {
                        type: rollType,
                        target: targetValue,
                        ability: 'none',
                        formula: rollFormula,
                    },
                },
            };

            const tempItem = new ARSItem(itemData, { temporary: true });
            const skillCheck = await new ARSDice(actor, tempItem, {
                event: event,
            }).makeSkillRoll();

            if (skillCheck.success) {
                item.update({
                    'system.learned': true,
                });
            }
        });
    });

    // Character browser director
    rootElement.querySelectorAll('.character-browser').forEach((button) => {
        button.addEventListener('click', (event) => characterBrowserDirector(sheet, event));
    });

    // Item chat roll
    rootElement.querySelectorAll('.chatCard-roll').forEach((btn) => {
        btn.addEventListener('click', (event) => itemChatRoll(sheet, event));
    });

    // Class control
    rootElement.querySelectorAll('.class-control').forEach((control) => {
        control.addEventListener('click', (event) => classControl(sheet, event));
    });

    // Reveal hidden elements
    rootElement.querySelectorAll('.reveal-hidden').forEach((element) => {
        element.addEventListener('mouseover', (event) => onToggleHidden(sheet, event));
        element.addEventListener('mouseout', (event) => onToggleHidden(sheet, event));
    });

    // Roll initiative
    rootElement.querySelectorAll('.roll-initiative').forEach((btn) => {
        btn.addEventListener('click', (event) => initiativeRoll(sheet, event));
    });

    // Save check
    rootElement.querySelectorAll('.save-check').forEach((btn) => {
        btn.addEventListener('click', (event) => {
            event.preventDefault();
            const saveType = event.target.getAttribute('data-save-type') || 'spell';
            new ARSDice(actor, undefined, {
                event: event,
            }).makeSaveRoll(false, saveType, true);
        });
    });

    // Spell card roll
    rootElement.querySelectorAll('.spellCard-roll').forEach((btn) => {
        btn.addEventListener('click', (event) => itemChatRoll(sheet, event));
    });

    // Weapon metal controls
    rootElement.querySelectorAll('.weapon-metal-controls').forEach((control) => {
        control.addEventListener('click', (event) => manageWeaponMetals(sheet, event));
    });
}

/**
 * Register event handlers for owner-only actions
 * @param {ARSActorSheetV2} sheet - The sheet instance
 * @param {HTMLElement} rootElement - The sheet's root HTML element
 */
function registerOwnerEvents(sheet, rootElement) {
    const actor = sheet.actor;

    // Longrest buttons
    const longrestButtons = Array.from(rootElement.querySelectorAll('.actor-longrest'));
    longrestButtons.forEach((btn) => {
        btn.addEventListener('click', async (event) => {
            if (await dialogManager.confirm('Perform long rest?', 'Rest')) {
                actor.longRest(await dialogManager.confirm('Consume provisions for this rest?', 'Consume Daily'));
            }
        });
    });

    // Apply experience
    rootElement.querySelectorAll('button.apply-experience').forEach((btn) => {
        btn.addEventListener('click', (event) => applyExperience(sheet, event));
    });

    // Add for missing weapon prof
    rootElement.querySelectorAll('.click-prof-missing').forEach((btn) => {
        btn.addEventListener('click', (event) => onMissingProficiency(sheet, event));
    });

    // Add for missing weapon prof
    rootElement.querySelectorAll('.click-ammunition-recover').forEach((btn) => {
        btn.addEventListener('click', (event) => onAmmunitionRecovery(sheet, event));
    });

    // Toggle magic item status
    rootElement.querySelectorAll('.item-show-magic').forEach((btn) => {
        btn.addEventListener('click', (event) => toggleItemMagic(sheet, event));
    });
    // Item identification toggle
    rootElement.querySelectorAll('.item-show-identified').forEach((btn) => {
        btn.addEventListener('click', (event) => toggleItemIdentification(sheet, event));
    });

    // set item count for inventory item
    rootElement.querySelectorAll('.item-quantity-control').forEach((btn) => {
        btn.addEventListener('click', (event) => setItemQuantity(sheet, event));
    });
}

/**
 *
 * Register events for lootable actors.
 *
 * @param {*} sheet
 * @param {*} rootElement
 */
export function registerLootableEvents(sheet, rootElement) {
    const actor = sheet.actor;

    // Bind the takeLootableItem event to the item-take buttons
    rootElement.querySelectorAll('.item-take').forEach((button) => {
        button.addEventListener('click', (event) => LootableHelpers.takeLootableItem(event, sheet));
    });

    rootElement.querySelectorAll('.item-split').forEach((button) => {
        button.addEventListener('click', (event) => LootableHelpers.splitLootableItemsWithParty(event, sheet));
    });
}
/**
 * Roll initiative for the actor.
 * @param {ARSActorSheetV2} sheet - The sheet instance.
 * @param {Event} event - The triggering event.
 */
export function initiativeRoll(sheet, event) {
    event.preventDefault();
    sheet.actor.rollInitiative({ createCombatants: true });
}

/**
 * Handle creating a new item.
 * @param {ARSActorSheetV2} sheet - The sheet instance.
 * @param {Event} event - The triggering event.
 */
export async function onItemCreate(sheet, event) {
    event.stopImmediatePropagation();
    const header = event.currentTarget;
    const type = header.dataset.type;
    const name = `New ${type.capitalize()}`;
    const itemData = { name, type };
    const items = await sheet.actor.createEmbeddedDocuments('Item', [itemData]);
    items[0].sheet.render(true);
}

/**
 * Handle deleting an item with an animation.
 * @param {ARSActorSheetV2} sheet - The sheet instance.
 * @param {Event} event - The triggering event.
 */
export async function onItemDelete(sheet, event) {
    const li = event.currentTarget.closest('.item');
    try {
        await sheet.actor.deleteEmbeddedDocuments('Item', [li.dataset.id]);
        // Animate removal and re-render
        const animation = li.animate(
            [
                { opacity: 1, height: li.offsetHeight + 'px' },
                { opacity: 0, height: 0 },
            ],
            { duration: 200 }
        );
        animation.onfinish = () => sheet.render(false);
    } catch (e) {
        console.error('Failed to delete item:', e);
        ui.notifications.error(`Failed to delete item: ${e.message}`);
    }
}

/**
 * Confirm item deletion, handling single and bulk deletion.
 * @param {ARSActorSheetV2} sheet - The sheet instance.
 * @param {Event} event - The triggering event.
 */
export async function confirmItemDelete(sheet, event) {
    const li = event.currentTarget.closest('.item');
    const item = sheet.actor.getEmbeddedDocument('Item', li.dataset.id);
    if (!item) {
        ui.notifications.error('Item not found');
        return;
    }

    // Use of dialogManager confirm is correct if dialogManager is already using DialogV2
    if (
        await dialogManager.confirm(
            `<b>Delete ${item?.name} ${item?.system?.itemList?.length ? ' (and its contents)' : ''}</b><p/>Are you sure?`,
            'Confirm Delete'
        )
    ) {
        if (sheet.bulkItemSelection?.length) {
            for (const itemId of sheet.bulkItemSelection) {
                try {
                    await sheet.actor.deleteEmbeddedDocuments('Item', [itemId]);
                } catch (e) {
                    console.error('Failed to delete item:', e);
                    ui.notifications.warn(`Failed to delete item: ${e.message}`);
                }
            }
            sheet.bulkItemSelection = [];
        } else {
            try {
                await sheet.actor.deleteEmbeddedDocuments('Item', [li.dataset.id]);
            } catch (e) {
                console.error('Failed to delete item:', e);
                ui.notifications.warn(`Failed to delete item: ${e.message}`);
            }
        }
    }
}

/**
 * Toggle visibility of item controls on hover.
 * @param {ARSActorSheetV2} sheet - The sheet instance.
 * @param {Event} event - The triggering event (mouseover or mouseout).
 */
export function onToggleHidden(sheet, event) {
    const li = event.currentTarget.closest('li');
    let hidden = Array.from(event.currentTarget.querySelectorAll('.item-control'));
    if (!hidden.length) {
        hidden = Array.from(li.parentNode.querySelectorAll('.item-control'));
    }
    hidden.forEach((element) => {
        element.classList.toggle('hidden');
    });
}

/**
 * Add or remove generic properties from an item/actor.
 * @param {ARSActorSheetV2} sheet - The sheet instance.
 * @param {Event} event - The triggering event.
 */
export async function manageProperties(sheet, event) {
    event.preventDefault();
    event.stopImmediatePropagation();
    const element = event.currentTarget;
    const dataset = element.dataset;
    const li = element.closest('li');
    const index = li?.dataset?.index || undefined;
    const action = dataset.action;

    const propertiesBundle = foundry.utils.deepClone(Object.values(sheet.object.system.properties || []));
    switch (action) {
        case 'create':
            propertiesBundle.push('');
            await sheet.object.update({
                'system.properties': propertiesBundle,
            });
            break;
        case 'remove':
            if (index) {
                propertiesBundle.splice(index, 1);
                await sheet.object.update({
                    'system.properties': propertiesBundle,
                });
            }
            break;
    }
}

/**
 * Add or remove weapon metal resistances for the actor.
 * @param {ARSActorSheetV2} sheet - The sheet instance.
 * @param {Event} event - The triggering event.
 */
export async function manageWeaponMetals(sheet, event) {
    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;
    const action = dataset.action;

    const metalBundle = foundry.utils.deepClone(Object.values(sheet.actor.system.resistances.weapon.metals) || []);
    switch (action) {
        case 'create':
            metalBundle.push({
                type: 'Silver',
                protection: 'full',
            });
            await sheet.actor.update({
                'system.resistances.weapon.metals': metalBundle,
            });
            break;
        case 'remove':
            const li = element.closest('li');
            const index = li.dataset.index;
            metalBundle.splice(index, 1);
            await sheet.actor.update({
                'system.resistances.weapon.metals': metalBundle,
            });
            break;
    }
}

/**
 * Set the quantity of an inventory item after prompting the user.
 * @param {ARSActorSheetV2} sheet - The sheet instance.
 * @param {Event} event - The triggering event.
 */
export async function setItemQuantity(sheet, event) {
    const li = event.currentTarget.closest('.item');
    const item = sheet.actor.items.get(li.dataset.itemId);
    const oldValue = item.system.quantity;
    const newValue = await dialogManager.getQuantity(
        0,
        Infinity,
        oldValue,
        `New Quantity`,
        `Quantity for ${item.name}`,
        'Update',
        'Cancel'
    );
    if (newValue == undefined) return;
    item.update({ 'system.quantity': newValue });
    console.warn(`${game.user.name} changed quantity of ${item.name} from ${oldValue} to ${newValue} on ${item.actor.name}`, {
        item,
    });
}

/**
 * Toggle the magic status of an item. GM only.
 * @param {ARSActorSheetV2} sheet - The sheet instance.
 * @param {Event} event - The triggering event.
 */
export async function toggleItemMagic(sheet, event) {
    if (!game.user.isGM) return;
    const li = event.currentTarget.closest('.item');
    const item = sheet.actor.items.get(li.dataset.itemId);
    const oldValue = item.system.attributes.magic;
    if (await dialogManager.confirm(`Toggle magic state for ${item.name}?`, 'Toggle Magic'))
        item.update({ 'system.attributes.magic': !oldValue });
}

/**
 * Toggle the identified status of an item. GM only.
 * @param {ARSActorSheetV2} sheet - The sheet instance.
 * @param {Event} event - The triggering event.
 */
export async function toggleItemIdentification(sheet, event) {
    if (!game.user.isGM) return;
    const li = event.currentTarget.closest('.item');
    const item = sheet.actor.items.get(li.dataset.itemId);
    const oldValue = item.system.attributes.identified;
    if (await dialogManager.confirm(`Toggle identified state for ${item.name}?`, 'Toggle Magic'))
        item.update({ 'system.attributes.identified': !oldValue });
}

/**
 * Handle clicks on item images, specifically for containers to toggle their expanded state.
 * @param {ARSActorSheetV2} sheet - The sheet instance.
 * @param {Event} event - The triggering event.
 * @param {HTMLElement} rootElement - The sheet's root HTML element.
 */
export async function onItemImageClicked(sheet, event, rootElement) {
    const parentElement = event.currentTarget.parentElement;
    const parentData = parentElement?.dataset;

    // if (['container', 'bundle', 'weapon'].includes(parentData?.type)) {
    // const rootHtml = event.currentTarget.closest('.app');
    const itemId = parentData.itemId;
    const item = itemId ? sheet.actor.items.get(itemId) : null;
    if (item && item.contains) {
        const containerExpandId = `inventory-container-expand-${itemId}`;
        const containerExpand = rootElement.querySelector(`#${containerExpandId}`);

        if (containerExpand) {
            const containerId = containerExpand.dataset.containerId;
            if (containerId) {
                sheet.toggleInventoryCollapseable(rootElement, containerId);
            }
        }
    }
    // }
}

/**
 * Open the item browser with a specific filter based on the button clicked (class, race, background).
 * This is used to guide new character creation.
 * @param {ARSActorSheetV2} sheet - The sheet instance.
 * @param {Event} event - The triggering event.
 */
export function characterBrowserDirector(sheet, event) {
    const type = event.currentTarget.dataset.type;
    let filterString = '';
    switch (type) {
        case 'class':
            if (sheet.actor.classes.length < 1) filterString = 'class';
            break;
        case 'race':
            if (sheet.actor.races.length < 1) filterString = 'race';
            break;
        case 'background':
            if (sheet.actor.backgrounds.length < 1) filterString = 'background';
            break;
        default:
            ui.notifications.warn(`Unknown data-type for #characterBrowserDirector (${type})`);
            break;
    }
    if (filterString) {
        if (!game.ars.ui.itembrowser) game.ars.ui.itembrowser = new ARSItemBrowserV2();
        game.ars.ui.itembrowser.filters.type = filterString;
        game.ars.ui.itembrowser.render(true);
    }
}

/**
 * Apply experience points to the actor's active classes.
 * @param {ARSActorSheetV2} sheet - The sheet instance.
 * @param {Event} event - The triggering event.
 */
export async function applyExperience(sheet, event) {
    const xpToApply = sheet.actor.system.details.applyxp;
    const classCount = sheet.actor.getActiveClassCount();
    if (!classCount) ui.notifications.error(`No class to apply experience towards.`);
    if (xpToApply > 0 && classCount > 0) {
        const xpPerClass = Math.round(xpToApply / classCount);
        sheet.actor.classes.forEach((classEntry) => {
            if (classEntry.system.active) {
                const xpBonus = classEntry.system.xpbonus;
                const xpModifiedPerClass = xpBonus ? xpPerClass + Math.round(xpPerClass * (xpBonus * 0.01)) : xpPerClass;
                const newXPTotal = classEntry.system.xp + xpModifiedPerClass;
                classEntry.update({ 'system.xp': newXPTotal });
                let chatData = {
                    content: `
                    <div><h2>Applied Experience</h2></div>    
                    <div>${sheet.actor.name} applied ${xpModifiedPerClass} experience to ${classEntry.name}</div>
                `,
                    author: game.user.id,
                    speaker: ChatMessage.getSpeaker({ actor: sheet.actor }),
                    style: game.ars.const.CHAT_MESSAGE_STYLES.OTHER,
                };
                ChatMessage.create(chatData);
            }
        });
        sheet.actor.update({ 'system.details.applyxp': 0 });
    }
}

/**
 * Handle recovery of expended ammunition for an item on the actor sheet.
 *
 * Triggers when the user clicks the "recover ammunition" control.
 * If the item has a non-zero recoverable count (system.ammunition.recoverable),
 * the value is added back to the item's quantity and the recoverable counter
 * is reset to zero. A notification is shown summarizing the recovery.
 *
 * Assumes the clicked element resides within an <li> that has a dataset.id
 * corresponding to the embedded Item UUID on the actor.
 *
 * @async
 * @param {ARSActorSheetV2} sheet - The owning actor sheet instance.
 * @param {Event} event - The originating click event.
 * @returns {Promise<void>}
 */
export async function onAmmunitionRecovery(sheet, event) {
    event.preventDefault();
    const element = event.currentTarget;
    const itemId = element.dataset.id;
    const itemSource = sheet.actor.getEmbeddedDocument('Item', itemId);
    if (itemSource && itemSource.system.ammunition.recoverable) {
        const currentQty = itemSource.system.quantity;
        const recovered = itemSource.system.ammunition.recoverable;
        const newQty = currentQty + recovered;
        if (await dialogManager.recoverOrDiscardAmmo()) {
            await itemSource.update({ 'system.quantity': newQty, 'system.ammunition.recoverable': 0 });
            // Chat message output
            try {
                await ChatMessage.create({
                    content: `<div><strong>${sheet.actor.name}</strong> recovered ${recovered} ${itemSource.name}(s).</div>`,
                    speaker: ChatMessage.getSpeaker({ actor: sheet.actor }),
                    style: game.ars.const?.CHAT_MESSAGE_STYLES?.OTHER,
                });
            } catch (e) {
                console.warn('Failed to create recovery chat message', e);
            }
            ui.notifications.info(`Recovered ${recovered} ${itemSource.name}(s). New quantity: ${newQty}`);
        }
        await itemSource.update({ 'system.ammunition.recoverable': 0 });
    }
}

/**
 * Create a proficiency item for a weapon if one is missing, after user confirmation.
 * @param {ARSActorSheetV2} sheet - The sheet instance.
 * @param {Event} event - The triggering event.
 */
export async function onMissingProficiency(sheet, event) {
    event.preventDefault();
    const element = event.currentTarget;
    const li = element.closest('li');
    const itemId = li.dataset.id;
    const itemSource = sheet.actor.getEmbeddedDocument('Item', itemId);
    if (itemSource) {
        if (await dialogManager.confirm(`Create proficiency for ${itemSource.name}?`, 'Auto-Create Weapon Proficiency')) {
            let itemData = {
                name: itemSource.name,
                type: 'proficiency',
                system: {
                    proficiencies: {
                        cost: 1,
                    },
                    appliedto: [{ id: itemSource.id }],
                    description: `Auto-created for ${itemSource.name}`,
                },
            };
            await sheet.actor.createEmbeddedDocuments('Item', [itemData], {
                renderSheet: true,
            });
        }
    }
}

/**
 * Handle adding or removing a level from a class.
 * @param {ARSActorSheetV2} sheet - The sheet instance.
 * @param {Event} event - The triggering event.
 */
export async function classControl(sheet, event) {
    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;
    const actionToPerform = dataset.action;
    const itemId = element.closest('li')?.dataset.id || undefined;
    const actor = sheet.actor;
    const sourceClass = sheet.actor.items.get(itemId);

    if (await dialogManager.confirm(`${actionToPerform === 'addlevel' ? 'Add' : 'Remove'} level for ${sourceClass.name} ? `)) {
        switch (actionToPerform) {
            case 'addlevel':
                await addLevel(sheet, sourceClass);
                break;
            case 'removelevel':
                await removeLevel(sheet, sourceClass);
                break;
            default:
                ui.notifications.warn(`sheet-events.mjs _classControl INVALID ACTION: ${actionToPerform}`);
                break;
        }
    }
}

/**
 * A helper function to add a level to a specified class.
 * @param {ARSActorSheetV2} sheet - The sheet instance.
 * @param {ARSItem} sourceClass - The class item to which a level is being added.
 * @returns {Promise<void>}
 */
export async function addLevel(sheet, sourceClass) {
    return ActorHelperUtils.updateForLevelChange(sheet.actor, sourceClass, true);
}

/**
 * A helper function to remove a level from a specified class.
 * @param {ARSActorSheetV2} sheet - The sheet instance.
 * @param {ARSItem} sourceClass - The class item from which a level is being removed.
 * @returns {Promise<void>}
 */
export async function removeLevel(sheet, sourceClass) {
    return ActorHelperUtils.updateForLevelChange(sheet.actor, sourceClass, false);
}

/**
 * A wrapper for ActorHelperUtils.updateForLevelChange to handle level changes.
 * @param {ARSActorSheetV2} sheet - The sheet instance.
 * @param {ARSItem} sourceClass - The class item being changed.
 * @param {boolean} levelup - True if leveling up, false if leveling down.
 * @param {boolean} [processingDrop=false] - Is this part of a drop operation.
 * @returns {Promise<void>}
 */
export async function updateForLevelChange(sheet, sourceClass, levelup, processingDrop = false) {
    return ActorHelperUtils.updateForLevelChange(sheet.actor, sourceClass, levelup, processingDrop);
}

/**
 * Handle dropping a bundle item, copying its currency and items to the actor.
 * @param {ARSActorSheetV2} sheet - The sheet instance.
 * @param {object} bundle - The bundle item data that was dropped.
 */
export async function handleDroppedBundle(sheet, bundle) {
    await handleCurrencyCopy(sheet, bundle.system.currency);
    let itemList = bundle.system.itemList;
    if (itemList.length) {
        let itemsData = await Promise.all(
            itemList.map(async (i) => {
                return {
                    item: await utilitiesManager.getItem(i.id),
                    quantity: i.count,
                };
            })
        );
        itemsData = itemsData.filter((i) => i.item);
        await handleItemsCopy(sheet, itemsData);
    }
}

/**
 * Handle dropping a lootable actor, copying its currency and items to the actor.
 * @param {ARSActorSheetV2} sheet - The sheet instance.
 * @param {ARSActor} lootable - The lootable actor that was dropped.
 */
export async function handleDroppedLootable(sheet, lootable) {
    await handleCurrencyCopy(sheet, lootable.system.currency);
    let itemsData = lootable.inventory.map((i) => {
        return {
            item: i,
            quantity: i.system.quantity,
        };
    });
    await handleItemsCopy(sheet, itemsData);
}

/**
 * A helper function to copy an array of items to the actor.
 * @param {ARSActorSheetV2} sheet - The sheet instance.
 * @param {Array<object>} itemsData - An array of objects, each containing an item and quantity.
 */
export async function handleItemsCopy(sheet, itemsData) {
    const createSubItems = [];
    if (itemsData.length) {
        itemsData.map((i) => {
            const newItemData = foundry.utils.deepClone(i.item.toObject());
            newItemData.system.quantity = parseInt(i.quantity);
            newItemData.system.sourceUuid = i.item.uuid;
            if (newItemData) createSubItems.push(newItemData);
        });

        if (createSubItems.length) {
            await sheet.actor.createEmbeddedDocuments('Item', createSubItems);
        }
    }
}

/**
 * A helper function to copy currency to the actor.
 * @param {ARSActorSheetV2} sheet - The sheet instance.
 * @param {object} currency - An object representing currency amounts (e.g., { pp: 0, gp: 10 }).
 */
export async function handleCurrencyCopy(sheet, currency) {
    Object.keys(currency).forEach((coin) => {
        if (currency[coin] > 0) {
            let currentCoin = parseInt(sheet.actor.system.currency[coin]);
            if (isNaN(currentCoin)) {
                currentCoin = 0;
            }
            sheet.actor.update({
                [`system.currency.${coin}`]: currentCoin + parseInt(currency[coin]),
            });
        }
    });
}

/**
 * Set up the dataTransfer object for a drag operation on an item.
 * @param {ARSActorSheetV2} sheet - The sheet instance.
 * @param {DragEvent} event - The drag start event.
 */
export async function onDragItemStart(sheet, event) {
    console.log(`sheet-events.mjs onDragItemStart`, event);
    const rootAttr = event.currentTarget.getAttribute('root');
    const element = event.currentTarget;
    const li = element.closest('li');
    const itemId = li.dataset.id;
    const itemUuid = li.dataset.uuid;
    let type = li.dataset?.type ?? 'Item';
    const owned = li.dataset?.owned === 'true' || false;
    const loot = li.dataset?.loot === 'true' || false;
    const controlType = li.dataset.controlType;
    const index = li.dataset.index;
    const level = li.dataset.level;

    // if we dont do this type could be "weapon" or "spell" etc... we just want "Item" for those.
    if (type !== 'Actor' && type !== 'ActiveEffect') {
        type = 'Item';
    }

    if (itemUuid) {
        const actor = sheet.actor;
        const itemSource = await fromUuid(itemUuid);
        const itemData = {
            type,
            id: itemSource.id,
            uuid: itemSource.uuid,
            loot: loot,
            actorId: itemSource.parent?.id,
            actorUuid: itemSource.parent?.uuid,
            tokenId: actor?.token?.id,
            sceneId: actor?.token?.parent.documentName === 'Scene' ? actor.token.parent.id : '',
            root: rootAttr,
        };
        event.dataTransfer.setData('text/plain', JSON.stringify({ ...itemData }));
    } else if (controlType === 'memorization') {
        const itemSource = owned
            ? await sheet.actor.getEmbeddedDocument('Item', itemId)
            : await utilitiesManager.getItem(itemId);
        const item = itemSource.toObject();

        event.dataTransfer.setData(
            'text/plain',
            JSON.stringify({
                type: 'Memorization',
                actorId: sheet.actor.id,
                actorUuid: sheet.actor.uuid,
                id: itemId,
                uuid: itemUuid,
                macroData: {
                    type: type,
                    index: index,
                    level: level,
                    img: item.img,
                    name: item.name,
                },
                root: rootAttr,
            })
        );
    } else {
        if (itemId) {
            const itemSource = sheet.actor.getEmbeddedDocument('Item', itemId);
            if (itemSource) {
                const droppedItem = itemSource.toObject();
                event.dataTransfer.setData(
                    'text/plain',
                    JSON.stringify({
                        type: 'Item',
                        id: itemSource.id,
                        uuid: itemSource.uuid,
                        loot: loot,
                        actorId: itemSource.parent?.id,
                        actorUuid: itemSource.parent?.uuid,
                        tokenId: sheet.actor?.token?.id,
                        sceneId: sheet.actor?.token?.parent.documentName === 'Scene' ? sheet.actor.token.parent.id : '',
                        itemUuid: itemSource.uuid,
                        itemId: itemSource.id,
                        root: rootAttr,
                    })
                );
            }
        }
    }
}

/**
 * Handle rolling an action from an action group and sending it to chat.
 * @param {ARSActorSheetV2} sheet - The sheet instance.
 * @param {Event} event - The triggering event.
 */
export async function actionChatRoll(sheet, event) {
    const li = event.currentTarget.closest('li');
    const actionGroupId = li.dataset.actionGroupId;
    const itemId = li.dataset.sourceitemId;
    const sourceUuid = li.dataset.sourceitemUuid;

    const source = await fromUuid(sourceUuid);
    const actionGroup = source.actionGroups.get(actionGroupId);
    const item = source;

    const context = {
        actionGroup,
        type: 'action',
        item,
        event,
    };

    if (!(await utilitiesManager.rollInitiativeWithSpeed(sheet.actor, item, isControlActive(), actionGroup))) {
        sheet.actor._chatRoll(context, source);
    }
}

/**
 * Handle rolling an item from the sheet and sending it to chat.
 * This includes spells from memorization slots.
 * @param {ARSActorSheetV2} sheet - The sheet instance.
 * @param {Event} event - The triggering event.
 * @param {string} [parentAppId=undefined] - The ID of the parent application, if any.
 */
export async function itemChatRoll(sheet, event, parentAppId = undefined) {
    const itemID = event.currentTarget.closest('.item').dataset.id;
    let slotIndex,
        slotType,
        slotLevel,
        slotCast = undefined;

    if (event.currentTarget.closest('.memorization-slot')) {
        slotIndex = event.currentTarget.closest('.memorization-slot').dataset.index || undefined;
        slotType = event.currentTarget.closest('.memorization-slot').dataset.type || undefined;
        slotLevel = event.currentTarget.closest('.memorization-slot').dataset.level || undefined;
        slotCast = true;
    }

    let data = undefined;
    let item = sheet.actor.items.get(itemID);

    if (slotType) {
        if (!item) {
            item = await utilitiesManager.getItem(itemID);
        }
        if (!item) {
            ui.notifications.error(`Spell item is no longer present in this slot.`, { permanent: true });
            return;
        } else {
            data = {
                event: event,
                slotIndex: slotIndex,
                slotType: slotType,
                slotLevel: slotLevel,
                slotCast: slotCast,
                item: item,
                sourceActor: sheet.actor,
                sourceToken: sheet.token,
            };
        }
    } else {
        data = {
            event: event,
            item: item,
            sourceActor: sheet.actor,
            sourceToken: sheet.token,
        };
    }

    try {
        if (!item) {
            ui.notifications.error('Item not found');
            return;
        }

        const rolledInitiative = await utilitiesManager.rollInitiativeWithSpeed(sheet.actor, item);
        if (!rolledInitiative) {
            if (item.type === 'weapon') {
                await sheet.actor._makeAttackWithItem(event, item);
            } else {
                await item._chatRoll(data);
            }
        }
    } catch (error) {
        console.error('Error in itemChatRoll:', error);
        ui.notifications.error('Failed to process item roll');
    }
}
