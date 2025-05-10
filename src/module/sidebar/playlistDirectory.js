/**
 * A custom implementation of the PlaylistDirectory sidebar tab that allows the popout window to be resizable.
 * Extends the default PlaylistDirectory provided by Foundry VTT.
 */
export class ARSPlaylistDirectory extends foundry.applications.sidebar.tabs.PlaylistDirectory {
    /**
     * Override the default options for the PlaylistDirectory to enable window resizing.
     * @returns {object} The modified default options.
     */
    static get DEFAULT_OPTIONS() {
        const defaultOptions = foundry.utils.deepClone(super.DEFAULT_OPTIONS);
        defaultOptions.window ??= {};
        defaultOptions.window.resizable = true;
        return defaultOptions;
    }

    /**
     * Handle the first render of the PlaylistDirectory.
     * Ensures that the popout window is resizable and sets its initial dimensions.
     * 
     * @param {object} context - The rendering context.
     * @param {object} options - The options used for rendering.
     */
    async _onFirstRender(context, options) {
        console.log('ARSPlaylistDirectory _onFirstRender', { context, options });
        await super._onFirstRender(context, options);
        if (this.isPopout) {
            let { width, height } = this.element.getBoundingClientRect();
            // Set actual pixel values
            this.setPosition({ width, height });
        }
    }
}
