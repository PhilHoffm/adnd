/**
 * Helper utilities for the Advanced Roleplay System.
 * @module utilities/helperUtils
 */
export const HelperUtils = {
    /**
     * Computes the difference between two Item documents.
     * @param {Item} sourceItem - The original Item document.
     * @param {Item} tempItem - The modified Item document.
     * @param {object} [options] - Options for the diff operation.
     * @returns {object} - An object containing the differences between the two items.
     */
    diffItems(sourceItem, tempItem, options = {}) {
        const original = sourceItem.toObject();
        const other = tempItem.toObject();
        return foundry.utils.diffObject(original, other, options);
    },
};
