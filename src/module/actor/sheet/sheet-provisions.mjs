/**
 * Helper functions related to provisions management in ARS character sheets
 */
import * as dialogManager from '../../dialog.js';

export class ProvisionHelpers {
    /**
     * Handles provision-related click events
     * @param {ARSActorSheetV2} sheet - The sheet instance
     * @param {Event} event - The triggering event
     * @returns {Promise<void>}
     */
    static async handleProvisionEvent(sheet, event) {
        const element = event.currentTarget;
        const li = element.closest('li');
        const type = li?.dataset?.type || element.dataset?.type;

        if (!type) return;

        if (element.classList.contains('item-provisions-delete')) {
            if (await dialogManager.confirm(`Remove daily ${type} item`, 'Confirm')) {
                await sheet.actor.update({
                    [`system.details.provisions.${type}`]: null,
                });
            }
        } else if (element.classList.contains('item-provisions-edit')) {
            const item = sheet.actor.getEmbeddedDocument('Item', li.dataset.id);
            if (!item) {
                ui.notifications.error(`Item cannot be found in inventory.`);
                return;
            }
            item.sheet.render(true);
        } else if (element.classList.contains('item-provisions-select')) {
            const itemId = await dialogManager.getInventoryItem(sheet.actor, `Select ${type}`, `${type} Item`, {
                inventory: sheet.actor.provisions,
            });
            const item = sheet.actor.getEmbeddedDocument('Item', itemId);
            if (item) {
                sheet.actor.update({
                    [`system.details.provisions.${type}`]: item.id,
                });
            } else {
                ui.notifications.error(`'${type}' was not selected`);
            }
        }
    }

    /**
     * Register provision-related event handlers
     * @param {ARSActorSheetV2} sheet - The sheet instance
     * @param {HTMLElement} rootElement - The root element
     */
    static registerProvisionHandlers(sheet, rootElement) {
        // Use event delegation for all provision-related controls
        const provisionControls = ['.item-provisions-delete', '.item-provisions-edit', '.item-provisions-select'];

        provisionControls.forEach((selector) => {
            rootElement.querySelectorAll(selector).forEach((element) => {
                element.addEventListener('click', (event) => this.handleProvisionEvent(sheet, event));
            });
        });
    }
}
