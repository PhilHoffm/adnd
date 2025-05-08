/**
 * Allow CompendiumDirectory sidebar popout to resize
 */
export class ARSCompendiumDirectory extends foundry.applications.sidebar.tabs.CompendiumDirectory {
    static get DEFAULT_OPTIONS() {
        const defaultOptions = foundry.utils.deepClone(super.DEFAULT_OPTIONS);
        defaultOptions.window ??= {};
        defaultOptions.window.resizable = true;
        return defaultOptions;
    }
    async _onFirstRender(context, options) {
        console.log('ARSCompendiumDirectory _onFirstRender', { context, options });
        await super._onFirstRender(context, options);
        if (this.isPopout) {
            // this.options.window.resizable = true;
            // options.window.resizable = true;
            let { width, height } = this.element.getBoundingClientRect();
            // Set actual pixel values
            this.setPosition({ width, height });
        }
    }
}
