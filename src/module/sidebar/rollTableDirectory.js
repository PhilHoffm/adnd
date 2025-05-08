/**
 * Allow RollTableDirectory sidebar popout to resize
 */
export class ARSRollTableDirectory extends foundry.applications.sidebar.tabs.RollTableDirectory {
    static get DEFAULT_OPTIONS() {
        const defaultOptions = foundry.utils.deepClone(super.DEFAULT_OPTIONS);
        defaultOptions.window ??= {};
        defaultOptions.window.resizable = true;
        // defaultOptions.window.height = 400;
        // defaultOptions.window.width = 300;
        return defaultOptions;
    }
    async _onFirstRender(context, options) {
        console.log('ARSRollTableDirectory _onFirstRender', { context, options });
        await super._onFirstRender(context, options);
        if (this.isPopout) {
            // this.options.window.resizable = true;
            // options.window.resizable = true;
            let { width, height } = this.element.getBoundingClientRect();
            // height += 80;
            // Set actual pixel values
            this.setPosition({ width, height });
        }
    }
}
