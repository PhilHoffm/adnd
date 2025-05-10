/**
 * A custom implementation of the ActorDirectory sidebar tab that allows the popout window to be resizable.
 * Extends the default Foundry VTT ActorDirectory functionality.
 */
export class ARSActorDirectory extends foundry.applications.sidebar.tabs.ActorDirectory {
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
     * Adjusts the size of the popout window if applicable.
     *
     * @param {object} context - The rendering context.
     * @param {object} options - The options passed to the application during rendering.
     */
    async _onFirstRender(context, options) {
        console.log('ARSActorDirectory _onFirstRender', { context, options });
        await super._onFirstRender(context, options);
        if (this.isPopout) {
            let { width, height } = this.element.getBoundingClientRect();
            height += 80;
            this.setPosition({ width, height });
        }
    }
}
