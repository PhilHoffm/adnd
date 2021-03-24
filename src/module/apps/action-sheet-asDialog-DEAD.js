/**
 * A specialized Dialog subclass for ability usage
 * @type {Dialog}
 */
export class ActionSheet extends Dialog {
  constructor(item, dialogData = {}, options = {}) {
    super(dialogData, options);
    this.options.classes = ["osric", "dialog"];

  }

  /* -------------------------------------------- */
  /*  Rendering                                   */
  /* -------------------------------------------- */

  /**
   * A constructor function which displays the Spell Cast Dialog app for a given Actor and Item.
   * Returns a Promise which resolves to the dialog FormData once the workflow has been completed.
   * @param {Item5e} item
   * @return {Promise}
   */
  static async create(item, action, actionId) {
    // console.log('action-sheet.js', "create", "this", this);
    // this.item = item;
    // this.actionId = actionId;
    const data = item.data;
    data.action = action;
    data.config = CONFIG.OSRIC;
    data.actionId = actionId;
    // Render the ability usage template
    const html = await renderTemplate("systems/osric/templates/apps/action-sheet.hbs", data);

    return new Promise((resolve) => {
      const dlg = new this(item, {
        title: `Action Configuration`,
        content: html,
        buttons: {
          use: {
            // icon: `<i class="fas ${icon}"></i>`,
            label: 'SUBMIT',
            callback: html => {
              const fd = new FormDataExtended(html[0].querySelector("form"));
              resolve(fd.toObject());
            }
          }
        },
        default: "use",
        close: () => resolve(null)
      });
      dlg.render(true);
    });
  }

  // getData() {
  //   // console.log('action-sheet.js', "getData", "this", this);
  //   // const formData = duplicate(this.item.data.data.actions[this.actionId]);
  //   // return { action: formData };
  // }

  _updateObject(event, formData) {
    console.log('action-sheet.js', "_updateObject", "event", event);
    console.log('action-sheet.js', "_updateObject", "formData", formData);

  }

  // onSubmit() {

  // }
}
