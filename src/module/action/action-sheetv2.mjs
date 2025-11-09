/**
 * @fileoverview Action Sheet V2 - ApplicationV2 Implementation
 *
 * The ActionSheet class provides action editing functionality including:
 * - Tab-based interface for main configuration and description
 * - Dynamic form updates based on action type selection
 * - CodeMirror integration for macro/script editing
 * - Modern event handling using DOM methods
 * - Integration with ARSActionGroup for persistent storage
 *
 * @requires foundry-vtt ^13.0.0
 */

import { ARSActionGroup } from './action.js';
import * as utilitiesManager from '../utilities.js';
import * as uiUtilities from '../utilities/ui.mjs';

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;

/**
 * ApplicationV2 version of the ARS Action Sheet
 * Provides a modern interface for editing action configurations
 */
export class ActionSheet extends HandlebarsApplicationMixin(ApplicationV2) {
    /**
     * Constructs a new ActionSheet instance
     * @param {ARSAction} action - The action object being edited
     * @param {Object} options - Configuration options for the application
     */
    constructor(action = {}, options = {}) {
        super(options);
        this.action = action;
    }

    /**
     * ApplicationV2 configuration options
     * @type {Object}
     */
    static DEFAULT_OPTIONS = {
        classes: ['ars', 'sheet', 'action-sheet'],
        tag: 'form',
        window: {
            title: 'Action',
            resizable: true,
            icon: 'fas fa-hand-fist',
        },
        position: {
            width: 500,
            height: 'auto',
        },
        form: {
            submitOnChange: true,
            submitOnClose: true,
            closeOnSubmit: false,
            handler: ActionSheet.#onSubmitForm,
        },
        actions: {
            editImage: ActionSheet.#editImage,
        },
    };

    /**
     * Template parts for the action sheet
     * @type {Object}
     */
    static PARTS = {
        // navbar: {
        //     template: 'systems/ars/templates/apps/actionv2/action-navbar.hbs',
        // },
        navbar: { template: 'systems/ars/templates/actor/parts/tab-navigation.hbs' },
        main: {
            template: 'systems/ars/templates/apps/actionv2/action-tab-main.hbs',
            scrollable: ['.tab.main'],
        },
        description: {
            template: 'systems/ars/templates/apps/actionv2/action-tab-description.hbs',
            scrollable: ['.tab.description'],
        },

        footer: {
            template: 'systems/ars/templates/apps/actionv2/action-footer.hbs',
        },
    };

    /**
     * Tab configuration for the action sheet
     * @type {Object}
     */
    static TABS = {
        primary: {
            tabs: [
                {
                    id: 'main',
                    icon: 'fas fa-dice-d20',
                    label: 'ARS.tabs.main',
                    tooltip: 'ARS.tabs.main',
                },
                {
                    id: 'description',
                    icon: 'fas fa-feather',
                    label: 'ARS.tabs.description',
                    tooltip: 'ARS.tabs.description',
                },
            ],
            initial: 'main',
        },
    };

    /**
     * Get the dynamic ID for this application instance
     * @returns {string}
     */
    get id() {
        return `action-sheet-${this.action.id}`;
    }

    /**
     * Minimum width for effect-type actions
     * @type {number}
     * @private
     */
    static _MIN_EFFECT_WIDTH = 550;

    /**
     * Prepare context data for template rendering
     * @param {Object} options - Render options
     * @returns {Promise<Object>} Template context data
     */
    async _prepareContext(options) {
        const context = await super._prepareContext(options);

        // Enrich description and misc fields
        // const enrichedDesc = await foundry.applications.ux.TextEditor.enrichHTML(this.action?.description || '', {
        //     async: true,
        // });
        // const enrichedMisc = await foundry.applications.ux.TextEditor.enrichHTML(this.action?.misc || '', {
        //     async: true,
        // });

        let enrichedMisc = '';

        try {
            enrichedMisc = await foundry.applications.ux.TextEditor.enrichHTML(this.action.misc || '', {
                async: true,
                secrets: this.action.source?.isOwner,
                relativeTo: this.action?.source,
            });
        } catch (error) {
            console.error('Error enriching misc:', error);
        }

        let enrichedDesc = '';

        try {
            enrichedDesc = await foundry.applications.ux.TextEditor.enrichHTML(this.action.description || '', {
                async: true,
                secrets: this.action.source?.isOwner,
                relativeTo: this.action?.source,
            });
        } catch (error) {
            console.error('Error enriching description:', error);
        }

        // Build comprehensive context
        const sheetContext = {
            ...context,
            isDM: game.user.isDM,
            isGM: game.user.isGM,
            item: this.action,
            action: this.action,
            actor: this.action.source?.actor,
            config: CONFIG.ARS,
            const: CONST,
            enrichedDesc,
            enrichedMisc,
            htmlField: new foundry.data.fields.HTMLField(),
            selectEffectKeys: game.ars.config.selectEffectKeys,
            isEditable: this.action.source?.isOwner ?? true,
            isOwner: this.action.source?.isOwner ?? true,
            owner: this.action.source?.isOwner ?? true,
            misc: this.action.misc || '',
            description: this.action.description || '',
        };

        return sheetContext;
    }

    /**
     * Actions performed after any render of the Application
     * Sets up event listeners using modern DOM methods
     * @param {Object} context - The prepared context data
     * @param {Object} options - Render options
     */
    async _onRender(context, options) {
        await super._onRender(context, options);

        // Only attach listeners if editable
        if (!this.action.source?.isOwner) return;

        this._attachEventListeners();
        this._initializeCodeMirror();
    }

    /**
     * Attach event listeners using modern DOM methods
     * @private
     */
    _attachEventListeners() {
        const rootElement = this.element;
        if (!rootElement) return;

        // Action type select - triggers re-render
        const actionTypeSelect = rootElement.querySelector('.action-type-select');
        if (actionTypeSelect) {
            actionTypeSelect.addEventListener('change', async (event) => {
                this.action.type = event.target.value;
                await this.render();
            });
        }

        // Target shape select - triggers re-render
        const targetShapeSelect = rootElement.querySelector('.action-targetShape-type');
        if (targetShapeSelect) {
            targetShapeSelect.addEventListener('change', async (event) => {
                this.action.castShape.shape.type = event.target.value;
                await this.render();
            });
        }

        // Cone shape select - triggers re-render
        const coneShapeSelect = rootElement.querySelector('.action-coneShape-type');
        if (coneShapeSelect) {
            coneShapeSelect.addEventListener('change', async (event) => {
                this.action.castShape.coneShape.type = event.target.value;
                await this.render();
            });
        }

        // Resource type select - triggers re-render
        const resourceTypeSelect = rootElement.querySelector('.action-resource-type');
        if (resourceTypeSelect) {
            resourceTypeSelect.addEventListener('change', async (event) => {
                this.action.resource.type = event.target.value;
                await this.render();
            });
        }

        // Action controls (add/delete damage)
        const actionControls = rootElement.querySelectorAll('.action-control');
        actionControls.forEach((control) => {
            control.addEventListener('click', (event) => this._onActionDamageOtherControl(event));
        });

        // Effect controls (add/delete changes)
        const effectControls = rootElement.querySelectorAll('.effect-control:not(.cm-launch)');
        effectControls.forEach((control) => {
            control.addEventListener('click', (event) => this._onEffectControl(event));
        });

        // General properties controls
        const propertyControls = rootElement.querySelectorAll('.general-properties-controls');
        propertyControls.forEach((control) => {
            control.addEventListener('click', (event) => this._manageProperties(event));
        });

        // Effect change key select - updates default values
        const effectChangeKeys = rootElement.querySelectorAll('.changes-list .effect-change .effect-change-key');
        effectChangeKeys.forEach((select) => {
            select.addEventListener('change', (event) => this._updateEffectChangeProperties(event));
        });

        // Save button - closes the sheet
        const saveButton = rootElement.querySelector('button.save-action');
        if (saveButton) {
            saveButton.addEventListener('click', async (event) => {
                await this.close();
            });
        }

        // NOTE: Alternative approach using actions configuration in DEFAULT_OPTIONS
        // Could convert these event listeners to declarative action handlers:
        // static DEFAULT_OPTIONS = {
        //     actions: {
        //         editImage: ActionSheet.#editImage,
        //         addDamage: ActionSheet.#addDamage,
        //         deleteDamage: ActionSheet.#deleteDamage,
        //         addEffectChange: ActionSheet.#addEffectChange,
        //         deleteEffectChange: ActionSheet.#deleteEffectChange,
        //         etc...
        //     }
        // }
        // This would require updating templates to use data-action attributes
    }

    /**
     * Initialize CodeMirror editors for macro/script fields
     * Duplicated from ARSActiveEffectConfig for consistent behavior
     * @private
     */
    _initializeCodeMirror() {
        const rootElement = this.element;
        if (!rootElement) return;

        // Find all "format code" buttons for embedded editors
        const formatButtons = rootElement.querySelectorAll('button.format-code');
        formatButtons.forEach((btn) => {
            btn.addEventListener('click', (event) => {
                const li = btn.closest('li');
                const input = li?.querySelector('.value-input');
                const editorContainer = li?.querySelector('.editor-container');
                const textarea = editorContainer?.querySelector('textarea');

                if (!textarea || !input) return;

                // Show the CodeMirror editor container
                editorContainer.hidden = false;

                // Initialize if not already done
                if (!textarea._codemirror) {
                    // Sync the input value into the textarea before CodeMirror initializes
                    textarea.value = input.value;
                    this._initEmbeddedCodeEditor(textarea, input);
                }
            });
        });

        // Also initialize CodeMirror for any existing embedded-code-editor textareas
        // This handles the macro field in action types that support it
        uiUtilities.initCodeMirror($(rootElement));
    }

    /**
     * Initialize embedded CodeMirror editor
     * Duplicated from ARSActiveEffectConfig for consistency
     * @param {HTMLTextAreaElement} textarea - The textarea element to convert
     * @param {HTMLInputElement} input - The associated input field
     * @private
     */
    _initEmbeddedCodeEditor(textarea, input) {
        // Skip initialization if already active
        if (textarea._codemirror) return;

        // Create a CodeMirror instance bound to the textarea
        const cm = CodeMirror.fromTextArea(textarea, {
            mode: 'application/json',
            autofocus: true,
            matchBrackets: true,
            styleActiveLine: true,
            autoCloseBrackets: true,
            lineNumbers: false,
            lineWrapping: true,
            viewportMargin: Infinity,
            gutters: ['CodeMirror-lint-markers'],
            lint: true,
        });

        // Store the editor instance for future access
        textarea._codemirror = cm;

        // Locate the status container and span inside the same value block
        const statusEl = textarea.closest('.value')?.querySelector('.editor-status');
        const statusSpan = statusEl?.querySelector('.valid-status');

        // Helper to update the validation status UI
        function updateStatus(isValid) {
            if (!statusEl || !statusSpan) return;
            statusEl.style.display = 'block';
            if (isValid) {
                statusSpan.textContent = 'VALID JSON';
                statusSpan.style.color = 'green';
                statusSpan.onclick = null;
                statusSpan.style.cursor = 'default';
            } else {
                statusSpan.innerHTML = `<a href="https://jsonlint.com/" target="_blank" rel="noopener noreferrer" style="color: red; text-decoration: underline;">
    <i class="fa-solid fa-triangle-exclamation" style="margin-right: 0.25em;"></i>INVALID JSON FORMAT
</a>`;
                statusSpan.style.cursor = 'pointer';
            }
        }

        // When the input field is manually edited, update CodeMirror with the formatted version if valid
        input.addEventListener('input', () => {
            const current = input.value;
            const editorValue = cm.getValue();

            if (current !== editorValue) {
                try {
                    const formatted = JSON.stringify(JSON.parse(current), null, 2);
                    cm.setValue(formatted);
                    setEditorHeight();
                } catch {
                    // If invalid, just copy the raw text into CodeMirror
                    cm.setValue(current);
                    setEditorHeight();
                }
            }
        });

        // Set the initial CodeMirror content from the input value
        cm.setValue(input.value);

        // Helper to resize the editor based on current line count
        const setEditorHeight = () => {
            const lineCount = cm.lineCount();
            const baseLineHeightEm = 1.4;
            const height = `${Math.max(5, lineCount * baseLineHeightEm)}em`;
            cm.setSize(null, height);
        };

        // Initial height set based on initial content
        setEditorHeight();

        // Handle changes made inside the CodeMirror editor
        cm.on('change', () => {
            const value = cm.getValue();

            // Sync changes to the textarea and input field
            textarea.value = value;
            input.value = value;
            input.dispatchEvent(new Event('change', { bubbles: true }));

            setEditorHeight();

            // Update status to show whether the value is valid JSON
            try {
                JSON.parse(value);
                updateStatus(true);
            } catch {
                updateStatus(false);
            }
        });

        // Attempt to format the initial JSON and reapply the height
        try {
            const formatted = JSON.stringify(JSON.parse(cm.getValue()), null, 2);
            cm.setValue(formatted);
            setEditorHeight();
        } catch {
            // Leave unformatted if JSON is invalid
        }
    }

    /**
     * Handle form submission
     * @param {Event} event - The submit event
     * @param {HTMLFormElement} form - The form element
     * @param {FormData} formData - The form data
     * @returns {Promise<void>}
     * @private
     * @static
     */
    static async #onSubmitForm(event, form, formData) {
        event.preventDefault();

        // Process the form data
        const expandedData = foundry.utils.expandObject(formData.object);

        // Update action properties
        for (const [key, value] of Object.entries(expandedData)) {
            foundry.utils.setProperty(this.action, key, value);
        }

        // Save the action group
        // Note: We save the parent group rather than just the action
        // because the action's effect.changes may not sync properly otherwise
        await ARSActionGroup.saveGroup(this.action.parentGroup);
    }

    /**
     * Handle image editing action
     * @param {Event} event - The click event
     * @param {HTMLElement} target - The clicked element
     * @returns {Promise<void>}
     * @private
     * @static
     */
    static async #editImage(event, target) {
        const attr = target.dataset.edit;
        if (attr !== 'img') return;

        const current = this.action.img || '';
        const fp = new foundry.applications.apps.FilePicker({
            type: 'image',
            current,
            callback: (path) => {
                target.src = path;
                this.action.img = path;
                // Trigger form submission to save the change
                const form = this.element.querySelector('form');
                if (form) {
                    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
                }
            },
            top: this.position.top + 40,
            left: this.position.left + 10,
        });
        return fp.browse();
    }

    /**
     * Handle additional damage control buttons (add/delete)
     * @param {Event} event - The click event
     * @private
     */
    async _onActionDamageOtherControl(event) {
        event.preventDefault();
        const element = event.currentTarget;
        const dataset = element.dataset;
        const index = Number(dataset.index);

        if (element.classList.contains('add-damage')) {
            let newDMG = {};
            newDMG.type = 'slashing';
            newDMG.formula = '1d4';
            newDMG.id = foundry.utils.randomID(16);
            this.action.otherdmg.push(newDMG);
        }

        if (element.classList.contains('delete-damage')) {
            this.action.otherdmg.splice(index, 1);
        }

        await this.action.save();
        await this.render();
    }

    /**
     * Handle effect control buttons (add/delete changes)
     * @param {Event} event - The click event
     * @private
     */
    async _onEffectControl(event) {
        event.preventDefault();
        const element = event.currentTarget;
        const index = element.closest('li')?.dataset?.index;

        switch (element.dataset.action) {
            case 'add':
                this.action.effect.changes.push({ mode: 0, key: '', value: '' });
                await this.action.save();
                break;
            case 'delete':
                this.action.effect.changes.splice(index, 1);
                await this.action.save();
                break;
        }
        await this.render();
    }

    /**
     * Handle property management (add/remove)
     * @param {Event} event - The click event
     * @private
     */
    async _manageProperties(event) {
        event.preventDefault();
        const element = event.currentTarget;
        const dataset = element.dataset;
        const li = element.closest('li');
        const index = li?.dataset?.index;
        const actionCommand = dataset.action;

        switch (actionCommand) {
            case 'create':
                this.action.properties.push('');
                break;
            case 'remove':
                if (index) {
                    this.action.properties.splice(index, 1);
                }
                break;
        }
        await this.render();
    }

    /**
     * Update effect change properties when a known key is selected
     * Auto-populates mode and value based on predefined configurations
     * @param {Event} event - The change event
     * @private
     */
    async _updateEffectChangeProperties(event) {
        const element = event.currentTarget;
        const value = element.value;
        const li = element.closest('li');
        const index = li.dataset.index;

        if (value) {
            const findObjectByName = (arr, name) => {
                return arr.find((obj) => obj.name === name);
            };

            const details = findObjectByName(game.ars.config.selectEffectKeys, value);
            if (details) {
                this.action.effect.changes[index] = {
                    key: details.name,
                    mode: details.mode,
                    value: details.value,
                };
                await this.render();
            }
        }
    }

    /**
     * Configure render options before rendering
     * Handles dynamic width adjustments for effect types
     * @param {Object} options - Render options
     * @returns {Object} Modified render options
     * @override
     */
    _configureRenderOptions(options) {
        options = super._configureRenderOptions(options);

        // Ensure minimum width for effect types
        // if (this.action.type === 'effect') {
        //     options.position = options.position || {};
        //     options.position.width = Math.max(options.position.width || 0, ActionSheet._MIN_EFFECT_WIDTH);
        // }

        return options;
    }
}

/**
 * ApplicationV2 version of the ARS Action Group Sheet
 * Provides a simple editor for action group metadata (name, description, etc.)
 */
export class ActionGroupSheet extends HandlebarsApplicationMixin(ApplicationV2) {
    /**
     * Constructs a new ActionGroupSheet instance
     * @param {Object} context - Context containing the actionGroup
     * @param {ARSActionGroup} context.actionGroup - The action group being edited
     * @param {Object} options - Configuration options for the application
     */
    constructor(context = {}, options = {}) {
        super(options);
        this.actionGroup = context.actionGroup;
    }

    /**
     * ApplicationV2 configuration options
     * @type {Object}
     */
    static DEFAULT_OPTIONS = {
        classes: ['ars', 'actionGroup-sheet'],
        tag: 'form',
        window: {
            title: 'Action Group Edit',
            resizable: true,
            icon: 'fas fa-hand',
        },
        position: {
            width: 450,
            height: 'auto',
        },
        form: {
            submitOnChange: true,
            submitOnClose: true,
            closeOnSubmit: false,
            handler: ActionGroupSheet.#onSubmitForm,
        },
        actions: {
            editImage: ActionGroupSheet.#editImage,
        },
    };

    /**
     * Template parts for the action group sheet
     * @type {Object}
     */
    static PARTS = {
        main: {
            template: 'systems/ars/templates/apps/actionv2/action-group-editor.hbs',
        },
        footer: {
            template: 'systems/ars/templates/apps/actionv2/action-group-footer.hbs',
        },
    };

    /**
     * Get the dynamic ID for this application instance
     * @returns {string}
     */
    get id() {
        return `action-group-sheet-${this.actionGroup.id}`;
    }

    /**
     * Prepare context data for template rendering
     * @param {Object} options - Render options
     * @returns {Promise<Object>} Template context data
     */
    async _prepareContext(options) {
        const context = await super._prepareContext(options);

        // Enrich description
        let enrichedDescription = '';

        try {
            enrichedDescription = await foundry.applications.ux.TextEditor.enrichHTML(this.actionGroup.description || '', {
                async: true,
                secrets: this.actionGroup.source?.isOwner,
                relativeTo: this.actionGroup?.source,
            });
        } catch (error) {
            console.error('Error enriching description:', error);
        }

        // const enrichedDescription = await foundry.applications.ux.TextEditor.enrichHTML(this.actionGroup.description || '', {
        //     async: true,
        // });

        const sheetContext = {
            ...context,
            isGM: game.user.isGM,
            isDM: game.user.isDM,
            isOwner: this.actionGroup.source?.isOwner ?? true,
            actionGroup: this.actionGroup,
            speed: this.actionGroup.speed,
            actionGroupField: new foundry.data.fields.HTMLField(),
            enrichedDescription,
        };

        return sheetContext;
    }

    /**
     * Actions performed after any render of the Application
     * Sets up event listeners using modern DOM methods
     * @param {Object} context - The prepared context data
     * @param {Object} options - Render options
     */
    async _onRender(context, options) {
        await super._onRender(context, options);

        // Only attach listeners if editable
        if (!this.actionGroup.source?.isOwner) return;

        // No additional event listeners needed beyond form submission and image editing
        // which are handled by DEFAULT_OPTIONS.actions

        const rootElement = this.element;
        if (!rootElement) return;

        // Submit/Save button - closes the sheet
        const saveButton = rootElement.querySelector('button.save-action-group');
        if (saveButton) {
            saveButton.addEventListener('click', async (event) => {
                await this.close();
            });
        }
    }

    /**
     * Handle form submission
     * @param {Event} event - The submit event
     * @param {HTMLFormElement} form - The form element
     * @param {FormData} formData - The form data
     * @returns {Promise<void>}
     * @private
     * @static
     */
    static async #onSubmitForm(event, form, formData) {
        event.preventDefault();

        // Process the form data
        const expandedData = foundry.utils.expandObject(formData?.object);

        // Update action group properties
        for (const [key, value] of Object.entries(expandedData.actionGroup)) {
            foundry.utils.setProperty(this.actionGroup, key, value);
        }

        // Save the action group
        await this.actionGroup.save();
    }

    /**
     * Handle image editing action
     * @param {Event} event - The click event
     * @param {HTMLElement} target - The clicked element
     * @returns {Promise<void>}
     * @private
     * @static
     */
    static async #editImage(event, target) {
        const attr = target.dataset.edit;
        const current = foundry.utils.getProperty(this.actionGroup, attr);

        const fp = new foundry.applications.apps.FilePicker({
            current,
            type: 'image',
            callback: (path) => {
                target.src = path;
                foundry.utils.setProperty(this.actionGroup, attr, path);
                // Trigger form submission to save the change
                const form = this.element.querySelector('form');
                if (form) {
                    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
                }
            },
            top: this.position.top + 40,
            left: this.position.left + 10,
        });
        return fp.browse();
    }
}
