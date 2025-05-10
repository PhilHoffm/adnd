/**
 * Extends the RollTableDirectory to allow the sidebar popout to be resizable.
 */
export class ARSRollTableDirectory extends foundry.applications.sidebar.tabs.RollTableDirectory {
    /**
     * Overrides the default options to enable window resizing.
     * @returns {object} The modified default options for the application.
     */
    static get DEFAULT_OPTIONS() {
        const defaultOptions = foundry.utils.deepClone(super.DEFAULT_OPTIONS);
        defaultOptions.window ??= {};
        defaultOptions.window.resizable = true;
        return defaultOptions;
    }

    /**
     * Handles the first render of the application.
     * Ensures the popout window is resizable and sets its initial dimensions.
     *
     * @param {object} context - The rendering context.
     * @param {object} options - The options passed to the application.
     */
    async _onFirstRender(context, options) {
        console.log('ARSRollTableDirectory _onFirstRender', { context, options });
        await super._onFirstRender(context, options);
        if (this.isPopout) {
            let { width, height } = this.element.getBoundingClientRect();
            this.setPosition({ width, height });
        }
    }
}
