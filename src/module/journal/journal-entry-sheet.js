import * as utilitiesManager from '../utilities.js';
import * as debug from '../debug.js';

/**
 *
 *
 * Doesnt work, yet, v13 changed this and I'll come back to it some other time
 *
 *
 * so we can put the new page entry below where we are currently selected
 *
 */
export class ARSJournalEntrySheet extends foundry.applications.sheets.journal.JournalEntrySheet {
    // static get DEFAULT_OPTIONS() {
    //     let options = super.DEFAULT_OPTIONS;
    //     options.actions.createPage = this.createPageDialog;
    //     return options;
    // }
    /**
     * Prompt the user with a Dialog for creation of a new JournalEntryPage
     *
     * override so we can put the new page entry below where we are currently selected
     *
     */
    // createPage() {
    //     const bounds = this.element[0].getBoundingClientRect();
    //     const options = { position: {width: 320, top: bounds.bottom - 200, left: bounds.left + 10} };
    //     const sort = (this._pages.at(-1)?.sort ?? 0) + SORT_INTEGER_DENSITY;
    //     return JournalEntryPage.implementation.createDialog({sort}, {parent: this.object}, options);
    //   }
    // async createPage() {
    //     const bounds = this.element[0].getBoundingClientRect();
    //     const options = { parent: this.object, width: 320, top: bounds.bottom - 200, left: bounds.left + 10 };
    //     let sort;
    //     let title = { show: true, level: 1 };
    //     if (this._pages && typeof this.pageIndex === 'number') {
    //         const currentSort = this._pages[this?.pageIndex]?.sort ?? 0;
    //         // add it to right after current index, sort order is 10 above it
    //         sort = currentSort ? currentSort + CONST.SORT_INTEGER_DENSITY / 10000 : currentSort + CONST.SORT_INTEGER_DENSITY;
    //         title = this._pages[this?.pageIndex]?.title ?? { show: true, level: 1 };
    //         console.log(`Adding journal entry at ${sort} and current sort is ${currentSort}`);
    //     } else {
    //         // Default sort value if _pages or pageIndex is missing
    //         sort = 0 + CONST.SORT_INTEGER_DENSITY;
    //     }
    //     const entry = await JournalEntryPage.implementation.createDialog({ sort }, { parent: this.object }, options);
    //     if (entry) {
    //         console.log(`Added journal entry ${entry.name} at ${entry.sort}`);
    //         entry.update({ title });
    //     }
    // }
    /**
     * Prompt the user with a Dialog for creation of a new JournalEntryPage.
     */
    // createPageDialog() {
    //     console.log('journal-entry-sheet.js ARSJournalEntrySheet createPageDialog');
    //     const { bottom, left } = this.element.getBoundingClientRect();
    //     let sort = (Object.values(this._pages).at(-1)?.sort ?? 0) + CONST.SORT_INTEGER_DENSITY;
    //     const categories = [
    //         { value: '', label: 'JOURNAL.Uncategorized', rule: true },
    //         ...this.document.categories
    //             .map((cat) => {
    //                 return { ...cat, label: cat.name, value: cat.id };
    //             })
    //             .sort(this.document.constructor.sortCategories),
    //     ];
    //     //added to put entry where user has selected
    //     if (this._pages && typeof this.pageIndex === 'number') {
    //         const currentSort = this._pages[this?.pageIndex]?.sort ?? 0;
    //         // add it to right after current index, sort order is 10 above it
    //         sort = currentSort ? currentSort + CONST.SORT_INTEGER_DENSITY / 10000 : currentSort + CONST.SORT_INTEGER_DENSITY;
    //         title = this._pages[this?.pageIndex]?.title ?? { show: true, level: 1 };
    //         console.log(`Adding journal entry at ${sort} and current sort is ${currentSort}`);
    //     } else {
    //         // Default sort value if _pages or pageIndex is missing
    //         sort = 0 + CONST.SORT_INTEGER_DENSITY;
    //     }
    //     //end added to put entry where user has selected
    //     return JournalEntryPage.implementation.createDialog(
    //         { sort },
    //         { parent: this.entry },
    //         {
    //             template: 'templates/journal/pages/create-dialog.hbs',
    //             context: {
    //                 categories: {
    //                     options: categories,
    //                     show: this.document.categories.size,
    //                 },
    //                 fields: {
    //                     category: new StringField({ label: 'JOURNALENTRYPAGE.Category' }, { name: 'category' }),
    //                     name: new StringField({ required: true, blank: false, label: 'Name' }, { name: 'name' }),
    //                     type: new StringField({ required: true, blank: false, label: 'Type' }, { name: 'type' }),
    //                 },
    //             },
    //             position: {
    //                 width: 320,
    //                 top: bottom - 200,
    //                 left: left + 10,
    //             },
    //         }
    //     );
    // }
}
