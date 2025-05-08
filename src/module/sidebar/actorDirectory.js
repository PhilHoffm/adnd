/**
 * Allow ActorDirectory sidebar popout to resize
 */
export class ARSActorDirectory extends foundry.applications.sidebar.tabs.ActorDirectory {
    static get DEFAULT_OPTIONS() {
        const defaultOptions = foundry.utils.deepClone(super.DEFAULT_OPTIONS);
        defaultOptions.window ??= {};
        defaultOptions.window.resizable = true;
        return defaultOptions;
    }
    async _onFirstRender(context, options) {
        console.log('ARSActorDirectory _onFirstRender', { context, options });
        await super._onFirstRender(context, options);
        if (this.isPopout) {
            // this.options.window.resizable = true;
            // options.window.resizable = true;
            const width = Math.round(this.element.offsetWidth);
            const height = Math.round(this.element.offsetHeight);
            // Set actual pixel values
            this.setPosition({ width, height });
        }
    }
}
