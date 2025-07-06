import * as dialogManager from '../../dialog.js';
import * as utilitiesManager from '../../utilities.js';
import * as SheetEvents from './sheet-events.mjs';

/**
 * Inventory-related helpers for ARSActorSheetV2 and descendants.
 */
export const InventoryHelpers = {
    /**
     * Open item modify context menu.
     */
    openItemModifyContextMenu(sheet, event, item) {
        if (!item) return;
        let menuHtml = `
            <div class="modify-context-menu">
                <div class="action" data-action="edit"><i class="fas fa-edit"></i> Edit</div>
                <div class="action" data-action="delete"><i class="fas fa-trash"></i> Delete</div>
                <div class="action" data-action="duplicate"><i class="fas fa-copy"></i> Duplicate</div>
                ${
                    item.system.quantity > 1
                        ? '<div class="action" data-action="split"><i class="fa-solid fa-arrows-left-right"></i> Split</div>'
                        : ''
                }
                <div class="action" data-action="cancel"><i class='fa-solid fa-circle-xmark'></i></i> Cancel</div>                
            </div>
        `;
        // Create element from HTML string
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = menuHtml.trim();
        const menu = tempDiv.firstChild;
        document.body.appendChild(menu);

        // Position the menu
        menu.style.top = `${event.clientY - 15}px`;
        menu.style.left = `${event.clientX - 15}px`;

        // Add click event listener with delegation
        menu.addEventListener('click', async (e) => {
            const actionElement = e.target.closest('div[data-action]');
            if (!actionElement) return;

            const action = actionElement.dataset.action;
            switch (action) {
                case 'edit':
                    item.sheet.render(true);
                    break;
                case 'delete':
                    if (
                        await dialogManager.confirm(
                            `<b>Delete ${item?.name} ${
                                item?.system?.itemList?.length ? ' (and its contents)' : ''
                            }</b><p/>Are you sure?`,
                            'Confirm Delete'
                        )
                    ) {
                        if (sheet.bulkItemSelection?.length) {
                            for (const itemId of sheet.bulkItemSelection) {
                                try {
                                    await sheet.actor.deleteEmbeddedDocuments('Item', [itemId]);
                                } catch (e) {}
                            }
                            sheet.bulkItemSelection = [];
                        } else {
                            sheet.actor.deleteEmbeddedDocuments('Item', [item.id]);
                        }
                    }
                    break;
                case 'duplicate':
                    if (item.contains.length) {
                        ui.notifications.error(`${item.name} contains items and cannot be duplicated.`);
                    } else if (
                        await dialogManager.confirm(
                            `<b>Duplicate ${item?.name} ${
                                item?.system?.itemList?.length ? ' (and its contents)' : ''
                            }</b><p/>Are you sure?`,
                            'Confirm Duplication'
                        )
                    ) {
                        item.clone({}, { save: true }).then((duplicated) =>
                            console.log(`${sheet.actor.name} duplicated item ${duplicated.name}`)
                        );
                    }
                    break;
                case 'split':
                    {
                        const count = await dialogManager.getQuantity(
                            0,
                            item.system.quantity,
                            1,
                            `Split ${item.name} by how much?`,
                            'Split Item',
                            'Split',
                            'Cancel'
                        );
                        if (count > 0) {
                            if (count >= item.system.quantity) {
                                ui.notifications.error(`There are only ${item.system.quantity}`);
                            } else {
                                const itemData = item.toObject();
                                const leftOver = item.system.quantity - count;
                                itemData.system.quantity = count;
                                if (leftOver > 0) {
                                    item.update({
                                        'system.quantity': item.system.quantity - count,
                                    });
                                } else {
                                    sheet.actor.deleteEmbeddedDocuments('Item', [item.id]);
                                }
                                sheet.actor.createEmbeddedDocuments('Item', [itemData]);
                            }
                        }
                    }
                    break;
                case 'cancel':
                    // document.body?.removeChild(menu);
                    break;
            }
            // document.body.removeChild(menu);
        });

        menu.addEventListener('mouseleave', () => {
            document.body.removeChild(menu);
        });
    },

    /**
     * Open item location context menu.
     */
    openItemLocationContextMenu(sheet, event, item) {
        if (!item) return;
        async function helper_container(item, location = 'carried') {
            if (item.contains.length) {
                for (const subItem of item.contains) {
                    await subItem.update({ 'system.location.state': location });
                }
            }
        }
        let menuHtml = `
            <div class="modify-context-menu">
                <div class="action" data-action="notcarried"><i class="fas fa-exclamation-circle"></i> Not-Carried</div>
                <div class="action" data-action="carried"><i class="fas fa-box"></i> Carried</div>
                <div class="action" data-action="equipped"><i class="fas fa-shield-halved"></i> Equipped</div>
                <div class="action" data-action="cancel"><i class='fa-solid fa-circle-xmark'></i></i> Cancel</div>                
            </div>
        `;
        // Create element from HTML string
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = menuHtml.trim();
        const menu = tempDiv.firstChild;
        document.body.appendChild(menu);

        // Position the menu
        menu.style.top = `${event.clientY + 5}px`;
        menu.style.left = `${event.clientX + 10}px`;

        menu.addEventListener('click', async (e) => {
            const actionElement = e.target.closest('div[data-action]');
            if (!actionElement) return;

            const action = actionElement.dataset.action;
            const currentLocationState = item.system.location.state;
            switch (action) {
                case 'notcarried':
                    if (currentLocationState !== 'nocarried') await item.update({ 'system.location.state': 'nocarried' });
                    helper_container(item, 'nocarried');
                    break;
                case 'carried':
                    if (currentLocationState !== 'carried') await item.update({ 'system.location.state': 'carried' });
                    helper_container(item);
                    break;
                case 'equipped':
                    if (currentLocationState !== 'equipped') await item.update({ 'system.location.state': 'equipped' });
                    helper_container(item);
                    break;
                case 'cancel':
                    // document.body.removeChild(menu);
                    break;
            }
            document.body.removeChild(menu);
        });

        menu.addEventListener('mouseleave', () => {
            document.body.removeChild(menu);
        });
    },

    /**
     * Attach drag-and-drop handlers for inventory items and loot coins.
     * @param {ARSActorSheetV2} sheet - The sheet instance.
     * @param {HTMLElement} rootElement - The HTML element.
     */

    // dont use this as it blocked our ability to stop drag for certain situations (players dragging out of lootable/npcs/etc)
    // moved it to actor-sheetv2.mjs for .draggable selector

    // attachDragHandlers(sheet, rootElement) {
    //     const invItems = rootElement.querySelectorAll('li.item');
    //     const invLootCoins = rootElement.querySelectorAll('li.coin-loot');
    //     let _dragHandler = (ev) => SheetEvents.onDragItemStart(sheet, ev);

    //     invItems.forEach((item) => {
    //         item.setAttribute('draggable', true);
    //         item.addEventListener('dragstart', _dragHandler, false);
    //     });
    //     invLootCoins.forEach((coin) => {
    //         coin.setAttribute('draggable', true);
    //         coin.addEventListener('dragstart', _dragHandler, false);
    //     });
    // },
};
