import { isControlActive, isAltActive, isShiftActive } from '../utilities.js';

export class ARSRollTable extends RollTable {
    /**
     * flagData
     *
     * results: [
     *  {
     *   parentResultId: string, // The ID of the result this is extended from
     *   formula: string,        // the specific formula for this result (for random number of items/actors)
     *  },
     *  ...
     *  ]
     * }
     */

    /**
     * Get the flag data for this roll table.
     * @returns {object} The flag data for this roll table.
     *
     */
    _getFlagData() {
        return this.getFlag('ars', 'flagData') || {};
    }

    /**
     *
     * @param {*} flagData
     * @returns
     */
    async _saveFlagData(flagData) {
        if (!flagData) {
            return;
        }

        // TODO: Validate flagData structure and remove non-existing parentResultIds

        await this.setFlag('ars', 'flagData', flagData);
    }

    /**
     *
     * @OVERRIDE: So we can increase the maximum roll depth for nested tables.
     *
     * Evaluate a RollTable by rolling its formula and retrieving a drawn result.
     *
     * Note that this function only performs the roll and identifies the result, the RollTable#draw function should be
     * called to formalize the draw from the table.
     *
     * @param {object} [options={}]       Options which modify rolling behavior
     * @param {Roll} [options.roll]                   An alternative dice Roll to use instead of the default table formula
     * @param {boolean} [options.recursive=true]   If a RollTable document is drawn as a result, recursively roll it
     * @param {number} [options._depth]            An internal flag used to track recursion depth
     * @returns {Promise<RollTableDraw>}  The Roll and results drawn by that Roll
     *
     * @example Draw results using the default table formula
     * ```js
     * const defaultResults = await table.roll();
     * ```
     *
     * @example Draw results using a custom roll formula
     * ```js
     * const roll = new Roll("1d20 + @abilities.wis.mod", actor.getRollData());
     * const customResults = await table.roll({roll});
     * ```
     */
    async roll({ roll, recursive = true, _depth = 0 } = {}) {
        // console.log('overrides.js ARSRollTable roll()', { roll, _depth });
        const _MAX_DEPTH = 100;
        // Prevent excessive recursion
        if (_depth > _MAX_DEPTH) {
            throw new Error(`Maximum recursion depth (${_depth}) exceeded when attempting to draw from RollTable ${this.id}`);
        }

        // If there is no formula, automatically calculate an even distribution
        if (!this.formula) {
            await this.normalize();
        }

        // Reference the provided roll formula
        roll = roll instanceof Roll ? roll : Roll.create(this.formula);
        let results = [];

        // Ensure that at least one non-drawn result remains
        const available = this.results.filter((r) => !r.drawn);
        if (!available.length) {
            ui.notifications.warn(game.i18n.localize('TABLE.NoAvailableResults'));
            return { roll, results };
        }

        // Ensure that results are available within the minimum/maximum range
        const minRoll = (await roll.reroll({ minimize: true })).total;
        const maxRoll = (await roll.reroll({ maximize: true })).total;
        const availableRange = available.reduce(
            (range, result) => {
                const r = result.range;
                if (!range[0] || r[0] < range[0]) range[0] = r[0];
                if (!range[1] || r[1] > range[1]) range[1] = r[1];
                return range;
            },
            [null, null]
        );
        if (availableRange[0] > maxRoll || availableRange[1] < minRoll) {
            ui.notifications.warn('No results can possibly be drawn from this table and formula.');
            return { roll, results };
        }

        // Continue rolling until one or more results are recovered
        const _MAX_ITERATIONS = 10000;
        let iter = 0;
        while (!results.length) {
            if (iter >= _MAX_ITERATIONS) {
                ui.notifications.error(
                    `Failed to draw an available entry from Table ${this.name}, maximum iteration reached (${_MAX_ITERATIONS})`
                );
                break;
            }
            roll = await roll.reroll();
            results = this.getResultsForRoll(roll.total);
            iter++;
        }

        // Draw results recursively from any inner Roll Tables
        if (recursive) {
            const inner = [];
            for (const result of results) {
                const { type, documentUuid } = result;
                const documentName = foundry.utils.parseUuid(documentUuid)?.type;
                if (type === 'document' && documentName === 'RollTable') {
                    const innerTable = await fromUuid(documentUuid);
                    if (innerTable) {
                        const innerRoll = await innerTable.roll({ _depth: _depth + 1 });
                        inner.push(...innerRoll.results);
                    }
                } else inner.push(result);
            }
            results = inner;
        }

        // Return the Roll and the results
        return { roll, results };
    }
    /**
     *
     * @override allows shift/alt to hide roll
     *
     * shift = blind-gm
     * alt = private gm roll
     *
     * @param {*} param0
     * @returns
     */
    async draw({ roll, recursive = true, results = [], displayChat = true, rollMode } = {}) {
        if (!rollMode && displayChat) {
            if (isShiftActive()) {
                rollMode = 'blindroll';
            } else if (isAltActive()) {
                rollMode = 'gmroll';
            }
        }
        return super.draw({ roll, recursive, results, displayChat, rollMode });
    }
} // ARSRollTable

/**
 * @override to add tooltip to draw result button
 */
export class ARSRollTableConfig extends foundry.applications.sheets.RollTableSheet {
    async _onRender(context, options) {
        await super._onRender(context, options);
        const html = $(this.element);
        const rollButton = html.find('button[data-action="drawResult"]');
        if (rollButton.length) {
            rollButton.attr('data-tooltip', 'SHIFT+CLICK = Blind GM Roll, ALT+CLICK = Private GM Roll');
        }
    }
} //ARSRollTableConfig
