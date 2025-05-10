/**
 * A custom implementation of the JournalDirectory sidebar tab that allows the popout window to be resizable.
 * Extends the default Foundry VTT JournalDirectory functionality.
 */
export class ARSJournalDirectory extends foundry.applications.sidebar.tabs.JournalDirectory {
    /**
     * Override the default options to make the popout window resizable.
     * @returns {object} The modified default options for the application.
     */
    static get DEFAULT_OPTIONS() {
        const defaultOptions = foundry.utils.deepClone(super.DEFAULT_OPTIONS);
        defaultOptions.window ??= {};
        defaultOptions.window.resizable = true;
        return defaultOptions;
    }

    /**
     * Handle the first render of the application.
     * Adjusts the size of the popout window if applicable.
     *
     * @param {object} context - The rendering context.
     * @param {object} options - The options provided to the application.
     * @returns {Promise<void>} A promise that resolves once the rendering logic is complete.
     */
    async _onFirstRender(context, options) {
        console.log('ARSJournalDirectory _onFirstRender', { context, options });
        await super._onFirstRender(context, options);
        if (this.isPopout) {
            let { width, height } = this.element.getBoundingClientRect();
            height += 80;
            this.setPosition({ width, height });
        }
    }
}
