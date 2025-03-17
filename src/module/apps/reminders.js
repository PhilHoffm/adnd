import { ARS } from '../config.js';
import * as utilitiesManager from '../utilities.js';
import * as dialogManager from '../dialog.js';
import * as debug from '../debug.js';

const { ApplicationV2, HandlebarsApplicationMixin, TemplateApplication } = foundry.applications.api;

export class ReminderManagerApp extends HandlebarsApplicationMixin(ApplicationV2) {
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

    static PARTS = {
        reminders: { template: 'systems/ars/templates/apps/reminders-sheet.hbs' },
        footer: { template: 'templates/generic/form-footer.hbs' },
    };

    #reminders = game.settings.get('ars', 'reminderData') || [];

    _prepareContext(options) {
        return {
            reminders: this.#reminders,
            durationTypes: ARS.actions.durationTypes,
            buttons: [{ type: 'submit', icon: 'fa-solid fa-save', label: 'SETTINGS.Save' }],
        };
    }

    _onRender(context, options) {
        const html = $(this.element);
        html.find('.add-reminder').on('click', () => this.addReminder());
        html.find('.delete-reminder').on('click', (event) => this.deleteReminder(event));
        html.find('.toggle-reminder').on('change', (event) => this.toggleReminder(event));
        html.find('.update-reminder').on('change', (event) => this.updateReminder(event));
    }

    static async #onSubmit(event, form, formData) {
        // const reminders = foundry.utils.expandObject(formData.object).reminders;
        // await game.settings.set('ars', 'reminderData', reminders);
    }

    static async reset() {
        await game.settings.set('ars', 'reminderData', []);
    }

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

    async deleteReminder(event) {
        const index = Number(event.currentTarget.dataset.index);
        this.#reminders.splice(index, 1);
        await game.settings.set('ars', 'reminderData', this.#reminders);
        this.render();
    }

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

    async updateReminder(event) {
        const index = Number(event.currentTarget.dataset.index);
        const field = event.currentTarget.dataset.field;
        this.#reminders[index][field] = event.currentTarget.value;
        await game.settings.set('ars', 'reminderData', this.#reminders);
        this.render();
    }
}
