/**
 * A custom implementation of the CompendiumDirectory sidebar tab that allows the popout window to be resizable.
 * Extends the default Foundry VTT CompendiumDirectory class.
 */
export class ARSCompendiumDirectory extends foundry.applications.sidebar.tabs.CompendiumDirectory {
    /**
     * Override the default options to enable window resizing for the popout.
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
     * Ensures that the popout window is resizable and sets its initial dimensions.
     *
     * @param {object} context - The rendering context.
     * @param {object} options - The options provided to the application.
     * @returns {Promise<void>} A promise that resolves once the render logic is complete.
     */
    async _onFirstRender(context, options) {
        console.log('ARSCompendiumDirectory _onFirstRender', { context, options });
        await super._onFirstRender(context, options);
        if (this.isPopout) {
            let { width, height } = this.element.getBoundingClientRect();
            // Set actual pixel values
            this.setPosition({ width, height });
        }
    }
}
