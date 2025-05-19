import { ARS } from '../config.js';
import * as utilitiesManager from '../utilities.js';
import * as dialogManager from '../dialog.js';
import * as debug from '../debug.js';

const { ApplicationV2, HandlebarsApplicationMixin, TemplateApplication } = foundry.applications.api;

/**
 * ReminderManagerApp is an application for managing reminders in the ARS system.
 * It provides functionality to add, delete, toggle, and update reminders.
 * Extends the HandlebarsApplicationMixin for templating support.
 */
export class ReminderManagerApp extends HandlebarsApplicationMixin(ApplicationV2) {
    /**
     * Default options for the ReminderManagerApp.
     * @type {object}
     * @property {string} id - The unique ID of the application.
     * @property {object} form - Configuration for form submission.
     * @property {object} position - Default dimensions of the application window.
     * @property {string} tag - The HTML tag used for the form.
     * @property {object} window - Window configuration including icon, title, and resizability.
     * @property {object} actions - Actions available for the application.
     */
    static DEFAULT_OPTIONS = {
        id: 'reminder-manager',
        form: {
            handler: ReminderManagerApp.#onSubmit,
            closeOnSubmit: true,
        },
        position: {
            width: 1040,
            height: 'auto',
        },
        tag: 'form',
        window: {
            icon: 'fas fa-clock',
            title: 'ARS.reminders.title',
            contentClasses: ['standard-form'],
            resizable: true,
        },
        actions: {
            reset: ReminderManagerApp.reset,
        },
    };

    /**
     * Templates used in the application.
     * @type {object}
     * @property {object} reminders - Template for the reminders sheet.
     * @property {object} footer - Template for the form footer.
     */
    static PARTS = {
        reminders: { template: 'systems/ars/templates/apps/reminders-sheet.hbs' },
        footer: { template: 'templates/generic/form-footer.hbs' },
    };

    /**
     * Stores the current reminders data.
     * @type {Array<object>}
     * @private
     */
    #reminders = game.settings.get('ars', 'reminderData') || [];

    /**
     * Prepares the context for rendering the application.
     * @param {object} options - Options passed to the application.
     * @returns {object} The context object for rendering.
     */
    _prepareContext(options) {
        return {
            reminders: this.#reminders,
            durationTypes: ARS.actions.durationTypes,
            buttons: [{ type: 'submit', icon: 'fa-solid fa-save', label: 'SETTINGS.Save' }],
        };
    }

    /**
     * Handles rendering logic for the application.
     * Sets up event listeners for various actions.
     * @param {object} context - The rendering context.
     * @param {object} options - Options passed to the application.
     */
    async _onRender(context, options) {
        await super._onRender(context, options);
        const html = $(this.element);
        html.find('.add-reminder').on('click', () => this.addReminder());
        html.find('.delete-reminder').on('click', (event) => this.deleteReminder(event));
        html.find('.toggle-reminder').on('change', (event) => this.toggleReminder(event));
        html.find('.update-reminder').on('change', (event) => this.updateReminder(event));
    }

    /**
     * Handles form submission for the application.
     * @param {Event} event - The form submission event.
     * @param {HTMLFormElement} form - The form element.
     * @param {object} formData - The data submitted in the form.
     * @private
     */
    static async #onSubmit(event, form, formData) {
        // const reminders = foundry.utils.expandObject(formData.object).reminders;
        // await game.settings.set('ars', 'reminderData', reminders);
    }

    /**
     * Resets all reminders by clearing the reminder data.
     * @returns {Promise<void>}
     */
    static async reset() {
        await game.settings.set('ars', 'reminderData', []);
    }

    /**
     * Adds a new reminder to the list.
     * @returns {Promise<void>}
     */
    async addReminder() {
        this.#reminders.push({
            enabled: true,
            alertText: '',
            timeType: 'round',
            count: 1, // New field for tracking duration count
            description: '',
            lastCheckedTime: game.time.worldTime,
        });
        await game.settings.set('ars', 'reminderData', this.#reminders);
        this.render();
    }

    /**
     * Deletes a reminder from the list.
     * @param {Event} event - The click event triggered by the delete button.
     * @returns {Promise<void>}
     */
    async deleteReminder(event) {
        const index = Number(event.currentTarget.dataset.index);
        this.#reminders.splice(index, 1);
        await game.settings.set('ars', 'reminderData', this.#reminders);
        this.render();
    }

    /**
     * Toggles the enabled state of a reminder.
     * @param {Event} event - The change event triggered by the toggle checkbox.
     * @returns {Promise<void>}
     */
    async toggleReminder(event) {
        const index = Number(event.currentTarget.dataset.index);
        this.#reminders[index].enabled = event.currentTarget.checked;
        if (this.#reminders[index].enabled) {
            this.#reminders[index].lastCheckedTime = game.time.worldTime;
        } else {
            this.#reminders[index].lastCheckedTime = undefined;
        }

        await game.settings.set('ars', 'reminderData', this.#reminders);
        this.render();
    }

    /**
     * Toggles the persistence state of a reminder.
     * @param {Event} event - The change event triggered by the persist checkbox.
     * @returns {Promise<void>}
     */
    async togglePersist(event) {
        const index = Number(event.currentTarget.dataset.index);
        this.#reminders[index].persist = event.currentTarget.checked;
        await game.settings.set('ars', 'reminderData', this.#reminders);
        this.render();
    }

    /**
     * Updates a specific field of a reminder.
     * @param {Event} event - The change event triggered by the input field.
     * @returns {Promise<void>}
     */
    async updateReminder(event) {
        const index = Number(event.currentTarget.dataset.index);
        const field = event.currentTarget.dataset.field;
        this.#reminders[index][field] = event.currentTarget.value;
        await game.settings.set('ars', 'reminderData', this.#reminders);
        this.render();
    }

    /**
     * Checks all reminders and triggers notifications if conditions are met.
     * @param {number} worldTime - The current world time.
     * @returns {Promise<void>}
     */
    async checkReminders(worldTime) {
        //---
        const FLAG_SCOPE = 'ars';
        const FLAG_KEY = 'reminderData';

        // Define time conversion values
        const TIME_CONVERSION = {
            round: CONFIG.time.roundTime ?? 60,
            turn: CONFIG.time.turnTime ?? 600,
            hour: CONFIG.time.hourTime ?? 3600,
            day: CONFIG.time.dayTime ?? 86400,
        };

        // Retrieve reminder settings from game settings
        let reminders = (await game.settings.get(FLAG_SCOPE, FLAG_KEY)) ?? [];
        let updated = false;

        for (const reminder of reminders) {
            if (!reminder.enabled) continue; // Skip disabled reminders

            const timeType = reminder.timeType;
            const count = parseInt(reminder.count, 10);
            const alertText = reminder.alertText;

            if (!TIME_CONVERSION[timeType]) continue; // Skip if the time type is invalid

            // Generate a unique reminder key if not already set
            if (!reminder.reminderKey) {
                reminder.reminderKey = foundry.utils.randomID(16);
                updated = true;
            }

            // Initialize lastCheckedTime if not set
            if (reminder.lastCheckedTime === undefined) {
                reminder.lastCheckedTime = worldTime;
                updated = true;
            }

            const triggerTime = TIME_CONVERSION[timeType] * count;

            if (worldTime - reminder.lastCheckedTime >= triggerTime) {
                ui.notifications.info(`${game.i18n.localize('ARS.reminders.tag')} ${alertText}`, {
                    permanent: reminder?.persist ?? false,
                });
                console.log(`Game Reminder | ${alertText}`);

                // Update the last checked time for this specific reminder
                reminder.lastCheckedTime = worldTime;
                updated = true;
            }
        }

        // Persist the updated reminder data
        if (updated) {
            await game.settings.set(FLAG_SCOPE, FLAG_KEY, reminders);
        }
    }
}
