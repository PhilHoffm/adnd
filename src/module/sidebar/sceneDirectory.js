/**
 * Extends the SceneDirectory to allow the sidebar popout to be resizable.
 */
export class ARSSceneDirectory extends foundry.applications.sidebar.tabs.SceneDirectory {
    /**
     * Override the default options to make the window resizable.
     * @returns {object} The modified default options.
     */
    static get DEFAULT_OPTIONS() {
        const defaultOptions = foundry.utils.deepClone(super.DEFAULT_OPTIONS);
        defaultOptions.window ??= {};
        defaultOptions.window.resizable = true;
        return defaultOptions;
    }

    /**
     * Handles the first render of the SceneDirectory.
     * Ensures the popout window is resizable and sets its initial dimensions.
     *
     * @param {object} context - The rendering context.
     * @param {object} options - The rendering options.
     */
    async _onFirstRender(context, options) {
        console.log('ARSSceneDirectory _onFirstRender', { context, options });
        await super._onFirstRender(context, options);
        if (this.isPopout) {
            let { width, height } = this.element.getBoundingClientRect();
            // Set actual pixel values
            this.setPosition({ width, height });
        }
    }
}
