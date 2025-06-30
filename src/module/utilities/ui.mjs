/**
 * @file UI & DOM Utilities Module
 * @description This module provides utility functions for user interface elements, DOM manipulation, 
 * user interactions, inventory management, tooltips, and code editor functionality.
 * 
 * @exports {Function} filterHelper - Filters inventory items by type, location, or magic status
 * @exports {Function} searchHelper - Searches inventory items by name within filtered results
 * @exports {Function} initInfoTooltips - Initializes dynamic tooltips for game elements with detailed information
 * @exports {Function} initCodeMirror - Initializes CodeMirror editor instances for script editing
 * 
 * @since v2024.04.20

 * @author ARS Development Team
 * 
 * @overview
 * This module contains utility functions for:
 * - Inventory filtering and searching (filterHelper, searchHelper)
 * - Dynamic tooltip system for game elements (initInfoTooltips)
 * - Code editor initialization and management (initCodeMirror)
 * 
 * The module handles various UI interactions including item filtering based on type, magic status,
 * identification state, and equipment location. It also provides a comprehensive tooltip system
 * that displays detailed information about items, spells, effects, skills, and actions without
 * requiring users to open separate dialogs.
 */

export async function filterHelper(html, filter) {
    const items = html.find('.item-list.inventory .item-entry');
    const isGM = game.user.isGM;

    if (filter === 'none') {
        items.show();
    } else {
        items.hide();
        items.each(function () {
            const row = $(this);
            const type = (row.attr('data-type') || '').trim().toLowerCase();
            const isMagicItem = row.attr('data-magic') === 'true';
            const isSpell = row.attr('data-type') === 'spell';
            const location = (row.attr('data-location') || '').trim().toLowerCase();
            const identified = row.attr('data-identified') === 'true';

            // dont show unidentified magic or items to players who dont know what they're yet!
            if (!isGM) {
                if ((isMagic && row.attr('data-identified') === 'false') || !identified) {
                    return;
                }
            }

            if (
                (filter === 'magic' && isMagicItem) ||
                (filter === 'spells' && isSpell) ||
                (filter === 'indentified' && identified) ||
                (filter === 'unidentified' && !identified) ||
                (filter === 'equipped' && location === 'equipped') ||
                (filter === 'carried' && location === 'carried') ||
                filter === type
            ) {
                row.parents('.in-container').show();
                row.show();
            }
        });
    }
}

/**
 * @summary Drives inventory searching
 * @param {*} html - Container context
 * @param {*} searchQuery - Search string
 * @param {*} filter - Filter value
 */
export async function searchHelper(html, searchQuery, filter) {
    let items = html.find('.item-list.inventory .item-entry');

    if (filter !== 'none') {
        switch (filter) {
            case 'spells':
                if (game.user.isGM) {
                    items = items.filter('[data-type="spell"]');
                } else {
                    items = items.filter('[data-type="spell"][data-identified="true"]');
                }
                break;
            case 'magic':
                if (game.user.isGM) {
                    items = items.filter('[data-magic="true"]');
                } else {
                    items = items.filter('[data-magic="true"][data-identified="true"]');
                }
                break;
            case 'indentified':
                items = items.filter('[data-identified="true"]');
                break;
            case 'unidentified':
                if (game.user.isGM) {
                    items = items.filter('[data-identified="false"]');
                }
                break;
            case 'equipped':
                items = items.filter('[data-location="equipped"]');
                break;
            case 'carried':
                items = items.filter('[data-location="carried"]');
                break;
            default:
                items = items.filter(`[data-type="${filter}"]`);
                break;
        }
    }

    if (searchQuery === '') {
        items.show();
    } else {
        items.hide();

        items.each(function () {
            const row = $(this);
            const name = (row.attr('data-name') || '').trim().toLowerCase();

            if (name.includes(searchQuery)) {
                row.parents('.in-container').show();
                row.show();
            }
        });
    }
}

/**
 * @summary Drives powerful generic/dynamic tooltip which display verious useful mechanical information, saving the need to have to drill into something for details
 * @param {*} infoContainer - static contain - enabled via special class - see .info-helper-enabled
 * @param {*} delay - optional delay calibration
 * @returns
 */
export async function initInfoTooltips(infoContainer, { delay = 900 } = {}) {
    const useInfoHelper = game.settings.get('ars', 'useInfoHelper');

    if (!useInfoHelper) return;

    let tooltipTimeout;
    let activeTooltip = null;

    // Ensure all previously bound events in this namespace are removed
    infoContainer.off('.infoHelper');

    // Attach event handlers
    infoContainer.on('mouseover.infoHelper', '.info-helper-enabled .info-item', async function (event) {
        clearTimeout(tooltipTimeout);

        const infoItem = $(this);
        const container = infoItem.closest('.info-helper-enabled');
        const type = container.data('info-type');
        let _name = '',
            _img = '';

        const addRow = (label, value, playerHide, stack) => {
            if (!value || value === '<p></p>') return '';

            const hideClass = playerHide ? 'player-hide' : '';
            const formattedLabel = cap(label);

            if (stack) {
                return `
                <tr class="${hideClass}">
                    <td class="ars-info-helper__label">${formattedLabel}:</td>
                    <td class="ars-info-helper__value"></td>
                </tr>
                <tr class="${hideClass}">
                    <td colspan="2" class="ars-info-helper__value">${value}</td>
                </tr>
                `;
            }

            const formattedValue = label.includes('changes') ? value : cap(value);

            return `
            <tr class="${hideClass}">
                <td class="ars-info-helper__label">${formattedLabel}:</td>
                <td class="ars-info-helper__value">${formattedValue}</td>
            </tr>
            `;
        };
        const renderChanges = (changes) => {
            // Define the mode mapping
            const effectModes = {
                0: 'Custom',
                1: 'Multiply',
                2: 'Add',
                3: 'Downgrade',
                4: 'Upgrade',
                5: 'Override',
            };
            if (!changes || !changes.length) return '';

            return `
                <tr><td colspan="2" class="ars-info-helper__subheader" style="padding: 5px !important;">Effects:</td></tr>
                ${changes
                    .map(
                        (change) => `
                            <tr>                                            
                                <td colspan="2" class="ars-info-helper__value">
                                    ${change.key} (${effectModes[change.mode] || 'Unknown'}) ${change.value}
                                </td>
                            </tr>
                        `
                    )
                    .join('')}
            `;
        };
        const renderDuration = (duration) => {
            if (!duration?.type || duration.type === 'none') return '';

            const totalRounds = duration.seconds ? (duration.seconds / 60).toFixed(0) : 'N/A';
            let remainingRounds = 'N/A';

            if (duration.type === 'seconds' && duration.startTime) {
                const worldTime = game.time.worldTime;
                const timePassed = worldTime - duration.startTime;
                const leftOver = duration.seconds - timePassed;
                remainingRounds = (leftOver / 60).toFixed(0);
            }

            return `
                <tr>
                    <td class="ars-info-helper__label">Total Duration:</td>
                    <td class="ars-info-helper__value">${totalRounds} Rounds</td>
                </tr>
                <tr>
                    <td class="ars-info-helper__label">Remaining Duration:</td>
                    <td class="ars-info-helper__value">${remainingRounds} Rounds</td>
                </tr>
            `;
        };
        const renderEffects = async (effects) => {
            if (!Array.isArray(effects) || !effects.length) return '';

            let tooltipContent = '';

            // Loop through each effect and build the tooltip
            for (const effect of effects) {
                const {
                    name = 'Unknown',
                    description = 'No description available.',
                    img,
                    duration = {},
                    changes = [],
                } = effect;

                // Enrich description HTML
                const enrichedDescription = await foundry.applications.ux.TextEditor.enrichHTML(description, {
                    async: true,
                });
                const durationDisplay = renderDuration(duration);

                tooltipContent += `
                    <tr class="ars-info-helper__wrapper">       
                        <td class="ars-info-helper__header">${cap(name)}</td>      
                        <td class="ars-info-helper__label image">
                            ${img ? `<img src="${img}" alt="${cap(name)}" class="tooltip-image smaller">` : ''}
                        </td>                                                                                        
                    </tr>  
                    ${enrichedDescription !== '' ? addRow('Desc', enrichedDescription) : ''}
                    ${durationDisplay}
                    ${changes.length ? renderChanges(changes) : ''}
                `;
            }

            return tooltipContent;
        };
        const renderActions = async (infoItem, actionGroup, justRows) => {
            const sourceItemId = infoItem.data('sourceitem-uuid');
            const sourceObject = await fromUuid(sourceItemId);
            const actionGroupId = infoItem.attr('data-action-group-id');
            actionGroup = actionGroup || sourceObject?.actionGroups?.get(actionGroupId);

            if (!actionGroup || !(actionGroup.actions instanceof Map)) return;

            const actions = Array.from(actionGroup.actions.values()); // Convert Map values to array
            let actionRows = '';

            // Helper to create a resource row
            const buildResourceRow = (resource) => {
                `Type: ${cap(resource.type)},
                 Reuse Time: ${cap(resource.reusetime || 'N/A')},
                 Cost: ${resource.count?.cost || 'N/A'},
                 Value: ${resource.count?.value || 'N/A'},
                 Max: ${resource.count?.max || 'N/A'}`;
            };

            for (const action of actions) {
                const {
                    type = 'N/A',
                    name = 'Unknown',
                    img,
                    ability = 'N/A',
                    abilityCheck = { type: 'none', formula: '' },
                    damagetype = 'N/A',
                    effect = {},
                    formula = 'N/A',
                    resource = { type: 'none', count: {}, reusetime: '' },
                    saveCheck = { type: 'none', formula: '' },
                    speed = 0,
                    successAction = 'None',
                    otherdmg = [],
                    misc = '',
                    macro = { script: 'N/A' },
                    properties = [], // Properties array
                } = action;

                // Start with the action type, name, and misc
                let actionContent = `
                    <tr class="ars-info-helper__wrapper">
                        <td class="ars-info-helper__header">${cap(type)} : ${cap(name)}</td>
                        <td class="ars-info-helper__label image">
                            ${img ? `<img src="${img}" class="tooltip-image">` : ''}
                        </td>
                    </tr>
                    ${addRow('Type', type)}
                `;

                // Add misc (description) if present
                if (misc) {
                    actionContent += addRow('Desc', misc);
                }

                // Add properties row if not empty
                if (properties.length) {
                    const propertiesRow = properties.map((prop) => cap(prop)).join(', ');
                    actionContent += addRow('Properties', propertiesRow);
                }

                // Add type-specific rows
                switch (type) {
                    case 'damage':
                        actionContent += `
                            ${addRow('Ability', ability)}
                            ${addRow('Damage Type', damagetype)}
                            ${addRow('Formula', formula)}
                        `;
                        if (otherdmg.length > 0) {
                            actionContent += `
                                <tr><td class="ars-info-helper__label">Additional Damage:</td><td class="ars-info-helper__value">
                                ${otherdmg.map((dmg) => `Formula: ${cap(dmg.formula)}, Type: ${cap(dmg.type)}`).join('<br>')}
                                </td></tr>
                            `;
                        }
                        break;
                    case 'cast':
                        actionContent += `
                            ${addRow('Success Action', successAction)}
                            ${addRow('Speed', speed)}
                        `;
                        if (resource.type !== 'none') {
                            actionContent += addRow('Resource', buildResourceRow(resource));
                        }
                        if (saveCheck.type !== 'none') {
                            actionContent += `
                                ${addRow('Save Type', saveCheck.type)}
                                ${addRow('Save Formula', saveCheck.formula)}
                            `;
                        }
                        if (abilityCheck.type !== 'none') {
                            actionContent += `
                                ${addRow('Ability Check Type', abilityCheck.type)}
                                ${addRow('Ability Check Formula', abilityCheck.formula)}
                            `;
                        }
                        break;
                    case 'effect':
                    case 'item-effect': {
                        const {
                            duration = { formula: 'N/A', type: 'N/A' },
                            changes = [],
                            system = { applyself: false, visibility: 'N/A' },
                        } = effect;

                        actionContent += `
                            ${addRow('Duration', `${duration.formula} (${duration.type})`)}
                            ${addRow('Apply Self', system.applyself ? 'Yes' : 'No')}
                            ${addRow('Visibility', system.visibility)}
                        `;

                        if (changes.length > 0) {
                            actionContent += renderChanges(changes);
                        }

                        break;
                    }
                    case 'heal':
                        actionContent += `
                            ${addRow('Formula', formula)}
                        `;
                        break;
                    case 'use':
                        if (resource.type !== 'none') {
                            actionContent += addRow('Resource', buildResourceRow(resource));
                        }
                        break;
                    case 'macro':
                        actionContent += addRow('Macro', macro.script);
                        break;
                    case 'melee':
                    case 'ranged':
                    case 'thrown':
                        actionContent += `
                            ${addRow('Ability', ability)}
                            ${addRow('Speed', speed)}
                            ${addRow('Formula', formula)}
                        `;
                        break;
                    default:
                        break;
                }

                actionRows += actionContent;
            }

            return actionRows;
        };
        const cap = (str) => {
            str = str.toString();
            return str ? str.charAt(0).toUpperCase() + str.slice(1) : '';
        };

        // tooltip - small delay
        tooltipTimeout = setTimeout(async () => {
            let tooltipContent = '';
            const existingTooltip = $('.ars-info-helper');
            existingTooltip.remove();

            switch (type) {
                case 'effect': {
                    const itemId = infoItem.data('effect-uuid');
                    const effect = await fromUuid(itemId);

                    if (!effect) return;

                    const {
                        name = 'Unknown',
                        description = 'No description available.',
                        img,
                        duration = {},
                        changes = [],
                    } = effect;

                    _name = name;
                    _img = img;

                    // description
                    const enrichedDescription = await foundry.applications.ux.TextEditor.enrichHTML(description, {
                        async: true,
                    });

                    // duration
                    const durationDisplay = renderDuration(duration);

                    tooltipContent = `                    
                    ${enrichedDescription !== '' ? addRow('Desc', enrichedDescription) : ''}
                    ${durationDisplay}
                    ${changes.length ? renderChanges(changes) : ''}
                    `;
                    break;
                }
                case 'skill': {
                    const itemId = infoItem.data('skill-uuid');
                    const data = await fromUuid(itemId);

                    if (!data) return;

                    const { name = 'Unknown', img = '', system = {} } = data;
                    const { description = '', features = {} } = system;
                    const { ability = 'N/A', formula = 'N/A' } = features;
                    const target = infoItem.find('.target-info').html() || 'N/A';
                    const enrichedDescription = await foundry.applications.ux.TextEditor.enrichHTML(description, {
                        async: true,
                    });

                    _name = name;
                    _img = img;

                    tooltipContent = `
                    ${addRow('Type', 'Skill')}
                    ${addRow('Name', name)}
                    ${addRow('Description', enrichedDescription, false, true)}
                    ${addRow('Ability', ability)}
                    ${addRow('Target', target)}
                    ${addRow('Formula', formula)}
                    `;
                    break;
                }
                case 'action': {
                    tooltipContent = await renderActions(infoItem);
                    break;
                }
                case 'item':
                case 'spell':
                case 'power': {
                    const itemId = infoItem.data('uuid');
                    const item = await fromUuid(itemId);

                    if (!item) return;

                    const { name = 'Unknown', type = 'N/A', img = '', system = {} } = item;

                    const {
                        alias = '',
                        attack = {},
                        damage = {},
                        description = '',
                        dmonlytext = '',
                        weaponstyle = '',
                        armorstyle = '',
                        weight = '',
                        xp = '',
                        cost = {},
                        protection = {},
                    } = system;

                    // Add a default range object inside the attack structure
                    attack.range = attack.range || { short: '', medium: '', long: '' };

                    const playerHide = !system.attributes?.identified && !game.user.isGM;
                    const enrichedDescription = await foundry.applications.ux.TextEditor.enrichHTML(description, {
                        async: true,
                    });
                    const enrichedGMText = await foundry.applications.ux.TextEditor.enrichHTML(dmonlytext, {
                        async: true,
                    });

                    _name = playerHide ? alias : name;
                    _img = img;

                    // Function to render attack properties, passing playerHide conditionally for specific keys
                    const renderAttack = (attackData, playerHide) => {
                        const hideKeys = ['magic', 'magicpotency', 'magicbonus']; // Keys to pass playerHide as 3rd parameter to addRow

                        return Object.entries(attackData)
                            .filter(([_, value]) => value) // Skip invalid values
                            .map(([key, value]) => {
                                if (typeof value === 'object' && value !== null) {
                                    // Handle nested objects
                                    return Object.entries(value)
                                        .filter(
                                            ([_, subValue]) => subValue !== '' && subValue !== null && subValue !== undefined
                                        )
                                        .map(([subKey, subValue]) => {
                                            const shouldHide = hideKeys.includes(key.toLowerCase());
                                            return addRow(
                                                `${cap(key)} ${cap(subKey)}`,
                                                subValue,
                                                shouldHide ? playerHide : false
                                            );
                                        })
                                        .join('');
                                }

                                // For top-level properties
                                const shouldHide = hideKeys.includes(key.toLowerCase());
                                return addRow(cap(key.replace(/_/g, ' ')), value, shouldHide ? playerHide : false);
                            })
                            .join('');
                    };

                    // Function to render damage properties under a single "Damage" header
                    const renderDamageProperties = (damageData, playerHide) => {
                        const excludeKeys = ['magicbonus', 'magic']; // Keys to exclude if playerHide is true

                        const rows = Object.entries(damageData)
                            .filter(([key, value]) => value !== '' && value !== null && value !== undefined) // Filter out empty or null values
                            .flatMap(([key, value]) => {
                                const formattedKey = cap(key.replace(/_/g, ' '));

                                if (key.toLowerCase() === 'otherdmg' && Array.isArray(value) && value.length > 0) {
                                    // Special handling for 'otherdmg' array
                                    return value.map((damageObj) => {
                                        // Build a comma-separated string for each damage object
                                        const damageDescription = Object.entries(damageObj)
                                            .filter(
                                                ([_, objValue]) =>
                                                    objValue !== '' && objValue !== null && objValue !== undefined
                                            )
                                            .map(([objKey, objValue]) => `${cap(objKey)}: ${objValue}`)
                                            .join(', ');

                                        return addRow(formattedKey, damageDescription, false); // Never hide rows from 'otherdmg'
                                    });
                                }

                                // General handling for all other keys
                                const shouldHide = playerHide && excludeKeys.includes(key.toLowerCase());
                                return addRow(formattedKey, value, shouldHide);
                            })
                            .join('');

                        if (!rows) return ''; // No valid damage rows, skip entirely

                        // Return the unified "Damage" section with rows below it
                        return `
                            <tr>
                                <td class="ars-info-helper__label">Damage</td>
                                <td></td>
                            </tr>
                            ${rows}
                        `;
                    };

                    // Function to render attributes as individual rows, with "magic" and "identified" hidden when playerHide is true
                    const renderAttributes = (attributesData, playerHide) => {
                        const excludeKeys = ['magic', 'identified']; // Keys to exclude when playerHide is true

                        return Object.entries(attributesData)
                            .filter(([key, value]) => {
                                if (value === '' || value === null || value === undefined) return false; // Skip invalid values
                                if (playerHide && excludeKeys.includes(key.toLowerCase())) return false; // Hide specific keys if playerHide
                                if (key.toLowerCase() === 'infiniteammo' && value === false) return false; // Hide infiniteammo if false
                                return true;
                            })
                            .map(([key, value]) => {
                                // If the value is an array, join it into a single comma-separated string
                                if (Array.isArray(value)) {
                                    const joinedValues = value.filter((v) => v).join(', '); // Remove empty values and join
                                    return joinedValues ? addRow(cap(key.replace(/_/g, ' ')), joinedValues) : '';
                                }
                                // If the value is an object (like skillsMod), join its values into a single comma-separated string
                                if (typeof value === 'object' && value !== null) {
                                    const joinedValues = Object.values(value)
                                        .filter((v) => v !== '' && v !== null && v !== undefined) // Filter out invalid values
                                        .join(', ');
                                    return joinedValues ? addRow(cap(key.replace(/_/g, ' ')), joinedValues) : '';
                                }
                                // Standard key-value rendering
                                return addRow(cap(key.replace(/_/g, ' ')), value);
                            })
                            .filter((row) => row) // Filter out empty rows
                            .join('');
                    };

                    // Common tooltip content
                    const sharedRows = `
                        ${addRow('Type', cap(type))}
                        ${!playerHide ? addRow('Description', enrichedDescription, playerHide, true) : ''}
                        ${addRow('GM Notes', enrichedGMText, true, true)}
                        ${addRow('Weight', weight)}
                        ${addRow('XP', xp, playerHide)}
                        ${addRow('Cost', `${cost?.value || ''} ${cost?.currency || ''}`.trim(), playerHide)}
                    `;

                    // ${renderAttributes(system.attributes, playerHide)}

                    // Type-specific content
                    const itemSpecificRows = (() => {
                        if (type === 'weapon') {
                            return `
                                ${addRow('Weapon Style', cap(weaponstyle))}
                                ${renderAttack(attack, playerHide)}
                                ${renderDamageProperties(damage, playerHide)}
                            `;
                        }
                        if (type === 'armor') {
                            return `
                                ${addRow('Armor Style', cap(armorstyle))}
                                ${addRow('AC', protection?.ac)}
                                ${addRow('AC Modifier', protection?.modifier, playerHide)}
                            `;
                        }
                        return ''; // Fallback for generic items
                    })();

                    // actions
                    const actionGroups = item.actionGroups;
                    let actions = '';
                    if (actionGroups instanceof Map && !playerHide) {
                        for (const [groupId, groupData] of actionGroups.entries()) {
                            actions += await renderActions(infoItem, groupData, true);
                        }
                    }

                    // effects
                    const itemEffects = Array.from(item.effects);
                    const effectsRows = !playerHide ? await renderEffects(itemEffects) : '';

                    // Final tooltip content
                    tooltipContent = `
                    ${sharedRows}
                    ${itemSpecificRows}
                    ${actions ? actions : ''}
                    ${effectsRows ? effectsRows : ''}
                    `;
                    break;
                }
                default:
                    return;
            }

            if (activeTooltip) activeTooltip.remove();

            tooltipContent = `
            <div class="ars-info-helper">
                <table class="ars-info-helper__table">
                    <tr class="ars-info-helper__wrapper">
                        <td class="ars-info-helper__header">${cap(_name)}</td>
                        <td class="ars-info-helper__label image main-image">
                        ${_img ? `<img src="${_img}" class="tooltip-image">` : ''}
                        </td>
                    </tr>
                    ${tooltipContent}
                </table>
            </div>
            `;

            $('body').append(tooltipContent);
            activeTooltip = $('.ars-info-helper');

            const rect = infoItem[0].getBoundingClientRect();
            const tooltipRect = activeTooltip[0].getBoundingClientRect();
            if (!rect.x && !rect.y) {
                activeTooltip.remove();
                console.log('row is no longer available');
                return;
            }

            activeTooltip.css({
                position: 'absolute',
                top: `${rect.bottom + window.scrollY - tooltipRect.height / 2}px`,
                left: `${rect.right + window.scrollX}px`,
                opacity: 0,
                transition: 'opacity 0.3s ease-in-out',
            });

            activeTooltip.draggable({
                containment: 'window',
                scroll: false,
            });

            requestAnimationFrame(() => {
                activeTooltip.css('opacity', 1);
            });

            activeTooltip.on('mouseover', () => {
                clearTimeout(tooltipTimeout);
            });

            activeTooltip.on('mouseout', () => {
                tooltipTimeout = setTimeout(() => {
                    if (activeTooltip) {
                        activeTooltip.css('opacity', 0);
                        setTimeout(() => {
                            if (activeTooltip) {
                                activeTooltip.remove();
                                activeTooltip = null;
                            }
                        }, 300);
                    }
                }, delay);
            });
        }, delay);
    });

    infoContainer.on('mouseout.infoHelper', '.info-helper-enabled .info-item', function () {
        clearTimeout(tooltipTimeout);

        tooltipTimeout = setTimeout(() => {
            if (activeTooltip) {
                activeTooltip.css('opacity', 0);
                setTimeout(() => {
                    if (activeTooltip) {
                        activeTooltip.remove();
                        activeTooltip = null;
                    }
                }, 300);
            }
        }, delay);
    });
}

/**
 * Initialize codeMirror dynamically on (n) textareas within a given scope
 * @param {$element} container - scope
 */
export async function initCodeMirror(container) {
    // delegate button launch event to the container
    container.not('.cm-initialized').on('click', '.cm-launch', function (e) {
        const modal = $(this).closest('.window-app');
        const effectContainer = $(this).closest('.effect-change');
        const textarea = effectContainer.find('.effect-editor')[0];
        const toolbar = effectContainer.find('.cm-toolbar');
        const btnFormat = toolbar.find('#format-code');
        const btnClose = toolbar.find('#close');

        // if toggling instance - change back to textarea and destroy
        if (textarea.codemirrorInstance) {
            textarea.codemirrorInstance.toTextArea();
            textarea.codemirrorInstance = null;
            toolbar.hide();
            return;
        }

        // whack w/h to show entire editor when opening the fucking thing, i have to drag resize this shit everytime i open - this auto-sizes
        modal.css('height', '');
        modal.css('width', '640px');

        // expose toolbar
        toolbar.show();

        // initialization
        const cmInstance = CodeMirror.fromTextArea(textarea, {
            mode: 'javascript',
            lineNumbers: true,
            theme: 'default',
        });

        // on change - update source textarea
        cmInstance.on('change', (cm) => {
            textarea.value = cm.getValue();
        });

        // format
        btnFormat.click((e) => {
            try {
                const code = cmInstance.getValue();
                const formattedCode = js_beautify(code);
                cmInstance.setValue(formattedCode);
            } catch (e) {
                // console.error('JSON formatting error:', e);
                return false;
            }
            return false;
        });

        // destroy codemirror instance
        btnClose.click(() => {
            textarea.value = cmInstance.getValue();
            cmInstance.toTextArea();
            textarea.codemirrorInstance = null;
            toolbar.hide();
            return false;
        });

        // set instance to node
        textarea.codemirrorInstance = cmInstance;

        // format on open
        btnFormat.click();
    });

    // tag as completed so that it never double initializes
    container.addClass('cm-initialized');
}
