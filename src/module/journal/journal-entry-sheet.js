import * as utilitiesManager from '../utilities.js';
import * as debug from '../debug.js';

/**
 *
 * @override to allow drag/drop of journal into another
 *
 */
export class ARSJournalEntrySheet extends foundry.applications.sheets.journal.JournalEntrySheet {
    /**
     *
     * @override to allow drag/drop of journal into another
     *
     * @param {*} event
     * @returns
     */
    async _onDrop(event) {
        console.log('ARSJournalEntrySheet _onDrop', { event });
        // Retrieve the dropped Journal Entry Page.
        // const data = TextEditor$1.implementation.getDragEventData(event);
        // const page = await JournalEntryPage$1.implementation.fromDropData(data);
        const data = await foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
        const page = await ARSJournalEntryPage.fromDropData(data);

        if (!page) return;

        // Determine the target that was dropped.
        const target = event.target.closest('[data-page-id]');
        const sortTarget = target ? this.entry.pages.get(target?.dataset.pageId) : null;

        // Prevent dropping a page onto itself.
        if (page === sortTarget) return;

        // Case 1 - Sort Pages
        if (page.parent === this.entry) {
            if (this.locked) return;
            return page.sortRelative({
                sortKey: 'sort',
                target: sortTarget,
                siblings: this.entry.pages.filter((p) => p.id !== page.id),
            });
        }

        // Case 2 - Create Pages
        const pageData = page.toObject();
        if (this.entry.pages.has(page.id)) delete pageData._id;
        pageData.sort = sortTarget
            ? sortTarget.sort
            : this.entry.pages.reduce((max, p) => {
                  return p.sort > max ? p.sort : max;
              }, -CONST.SORT_INTEGER_DENSITY);
        pageData.sort += CONST.SORT_INTEGER_DENSITY;
        // start added block
        if (pageData.pages?.length) {
            // create category with name of the Journal we're copying into here.
            const category = await JournalEntryCategory.implementation.create(
                {
                    name: pageData.name,
                    sort: (this.document.categories.size + 1) * CONST.SORT_INTEGER_DENSITY,
                },
                { parent: this.document }
            );
            for (const onePage of pageData.pages) {
                onePage.category = category.id;
                JournalEntryPage.implementation.create(onePage, { parent: this.entry, keepId: true });
            }
            // end added block
        } else return JournalEntryPage.implementation.create(pageData, { parent: this.entry, keepId: true });
    }
}

/**
 * overrides for drag/drop journals and add new page at selection
 */
export class ARSJournalEntryPage extends JournalEntryPage {
    /**
     * @override so we can force it to accept a full journal to drag/drop into this one
     *
     *
     * @param {*} data
     * @param {*} options
     * @returns
     */
    static async fromDropData(data, options = {}) {
        console.log('ARSJournalEntryPage fromDropData', { data, options });

        // return super.fromDropData(data, options);
        let document = null;

        // Case 1 - Data explicitly provided
        if (data.data) document = new this(data.data);
        // Case 2 - UUID provided
        else if (data.uuid) document = await foundry.utils.fromUuid(data.uuid);

        // Ensure that we retrieved a valid document
        if (!document) {
            throw new Error('Failed to resolve Document from provided DragData. Either data or a UUID must be provided.');
        }
        if (document.documentName === 'JournalEntry' && this.documentName === 'JournalEntryPage') {
            // accept the JournalEntry because we want to write it all there.
        } else if (document.documentName !== this.documentName) {
            throw new Error(`Invalid Document type '${document.type}' provided to ${this.name}.fromDropData.`);
        }

        // Flag the source UUID
        if (document.id && !document._stats?.compendiumSource) {
            document.updateSource({ '_stats.compendiumSource': document.uuid });
        }
        return document;
    }

    /**
     * @override so we can force it to add the new page at the currently
     * selected location (this doesn't work v13)
     *
     * Prompt the user with a Dialog for creation of a new JournalEntryPage.
     */
    createPageDialog() {
        console.log('journal-entry-sheet.js ARSJournalEntryPage createPageDialog');
        const { bottom, left } = this.element.getBoundingClientRect();
        let sort = (Object.values(this._pages).at(-1)?.sort ?? 0) + CONST.SORT_INTEGER_DENSITY;
        const categories = [
            { value: '', label: 'JOURNAL.Uncategorized', rule: true },
            ...this.document.categories
                .map((cat) => {
                    return { ...cat, label: cat.name, value: cat.id };
                })
                .sort(this.document.constructor.sortCategories),
        ];
        //added to put entry where user has selected
        if (this._pages && typeof this.pageIndex === 'number') {
            const currentSort = this._pages[this?.pageIndex]?.sort ?? 0;
            // add it to right after current index, sort order is 10 above it
            sort = currentSort ? currentSort + CONST.SORT_INTEGER_DENSITY / 10000 : currentSort + CONST.SORT_INTEGER_DENSITY;
            title = this._pages[this?.pageIndex]?.title ?? { show: true, level: 1 };
            console.log(`Adding journal entry at ${sort} and current sort is ${currentSort}`);
        } else {
            // Default sort value if _pages or pageIndex is missing
            sort = 0 + CONST.SORT_INTEGER_DENSITY;
        }
        //end added to put entry where user has selected
        return JournalEntryPage.implementation.createDialog(
            { sort },
            { parent: this.entry },
            {
                template: 'templates/journal/pages/create-dialog.hbs',
                context: {
                    categories: {
                        options: categories,
                        show: this.document.categories.size,
                    },
                    fields: {
                        category: new StringField({ label: 'JOURNALENTRYPAGE.Category' }, { name: 'category' }),
                        name: new StringField({ required: true, blank: false, label: 'Name' }, { name: 'name' }),
                        type: new StringField({ required: true, blank: false, label: 'Type' }, { name: 'type' }),
                    },
                },
                position: {
                    width: 320,
                    top: bottom - 200,
                    left: left + 10,
                },
            }
        );
    }
}
