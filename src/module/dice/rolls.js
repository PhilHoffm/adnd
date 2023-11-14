import { ARSItem } from '../item/item.js';
import * as utilitiesManager from '../utilities.js';
import * as dialogManager from '../dialog.js';

/**
 *  Roll extended entries
 */

/**
 * ARS Base Roll
 */
export class ARSRollBase extends Roll {
    constructor(formula, data = {}, options = {}) {
        super(formula, data, options);

        this.rawformula = formula;
        console.log('rolls.js class ARSRollBase constructor()', { formula, data, options });
    }
}

/**
 * ARSRoll defaul
 */
export class ARSRoll extends ARSRollBase {
    static CHAT_TEMPLATE = 'systems/ars/templates/dice/dice-roll.hbs';
    static TOOLTIP_TEMPLATE = 'systems/ars/templates/dice/tooltip.hbs';

    async getTooltip() {
        const parts = this.dice.map((d) => d.getTooltipData());
        console.log('rolls.js class ARSRoll getTooltip()', { parts }, this);
        return renderTemplate(this.constructor.TOOLTIP_TEMPLATE, { parts, rawformula: this.rawformula });
    }

    /**
     * Render a Roll instance to HTML
     * @param {object} [options={}]               Options which affect how the Roll is rendered
     * @param {string} [options.flavor]             Flavor text to include
     * @param {string} [options.template]           A custom HTML template path
     * @param {boolean} [options.isPrivate=false]   Is the Roll displayed privately?
     * @returns {Promise<string>}                 The rendered HTML template as a string
     */

    async render({ flavor, template = this.constructor.CHAT_TEMPLATE, isPrivate = false } = {}) {
        if (!this._evaluated) await this.evaluate({ async: true });
        const chatData = {
            formula: isPrivate ? '???' : this._formula,
            flavor: isPrivate ? null : flavor,
            user: game.user.id,
            rawformula: this.rawformula,
            tooltip: isPrivate ? '' : await this.getTooltip(),
            total: isPrivate ? '?' : Math.round(this.total * 100) / 100,
        };

        console.log('rolls.js class ARSRoll render()', { flavor, template, chatData }, this);
        return renderTemplate(template, chatData);
    }
}

/**
 *
 * Roll Attack
 *
 */
export class ARSRollAttack extends ARSRollBase {
    constructor(token, weapon, target, formula, rollData = {}, options = {}) {
        super(formula, rollData, options);

        this.variant = parseInt(game.ars.config.settings.systemVariant) ?? 0;

        this.actor = token?.actor;
        this.token = token;
        this.thaco = token.actor.system.attributes?.thaco?.value ?? 20;

        // this.formula = formula;
        this.rawformula = formula;
        // this.rollData = rollData;
        this.rollOptions = options;
        this.rollMode = '';
        this.weapon = weapon instanceof ARSItem ? weapon : undefined;
        this.action = weapon instanceof ARSItem ? undefined : weapon;
        this.attackType = this.weapon ? this.weapon.system.attack.type : this.action.type;

        this.label = this.weapon
            ? `<div style="display: inline;" data-type='item' data-id="${this.weapon.id}" class="secure-name">${this.weapon.name}</div> attack`
            : `(Action) ${this.action?.name}`;

        this.targets = game.user.targets;
        this.target = target;
        this.situationalMod = 0;
    }

    get isWeaponValid() {
        return this.weapon && this.weapon.type === 'weapon';
    }
    get hasTarget() {
        return this.target != null;
    }

    /**
     * Get the target ac to hit
     *
     * @returns {Number} targetAc
     */
    getTargetAc(target) {
        let targetAC = 10;
        if (target) {
            const statusEffects = this.getStatusMods(target);
            targetAC = target.actor.system.armorClass[this.targetAcLocation];
            switch (this.targetAcLocation) {
                case 'rear':
                    if (['ranged', 'thrown'].includes(this.attackType)) {
                        targetAC =
                            target.actor.system.armorClass[`ranged${this.targetAcLocation}`] +
                            parseInt(statusEffects.target.acRanged.mod);
                    } else {
                        // melee is default rear ac
                    }
                    break;

                default: // normal
                    if (['ranged', 'thrown'].includes(this.attackType)) {
                        targetAC = target.actor.system.armorClass['ranged'] + parseInt(statusEffects.target.acRanged.mod);
                    }
                    break;
            }
            //apply modifiers to AC if status mods exist for it
            targetAC += parseInt(statusEffects.target.ac.mod);
        }
        return targetAC;
    }

    /**
     *
     * Dialog: Prompt user for situational attack mods
     *
     * @returns { {Number} mod, {String} rollMode, {String} acLocation }
     */
    async getWeaponAttackSitational() {
        const flavor = this.weapon ? await this.weapon.getStatBlock() : 'Attacking ...';

        const situational = await dialogManager.getAttack(
            game.i18n.localize('ARS.dialog.attack'),
            game.i18n.localize('ARS.dialog.cancel'),
            game.i18n.localize('ARS.dialog.attackdetails'),
            flavor,
            this.options?.event
        );
        this.targetAcLocation = situational.acLocation ?? 'normal';
        this.situationalMod = situational.mod;
        this.rollMode = situational.rollode;

        return situational;
    }

    /**
     *
     * Get the mods from attack effects
     *
     * @returns {Object} attackMods
     */
    getAttackEffectMods(target) {
        const attackMods = {
            effects: {
                self: this.token.actor.getTargetCombatMods(target?.actor, 'attack', this.weapon),
                target: target ? target?.actor.getAttackerCombatMods(this.token.actor, 'attack', this.weapon) : undefined,
            },
            status: {
                self: statusEffects.self.attack,
                target: target ? statusEffects.target.attacked : undefined,
            },
        };

        return attackMods;
    }

    /**
     *
     * Get the mods for status effects
     *
     * @returns {Object} statusEffects
     *
     */
    getStatusMods(target) {
        const statusEffects = {
            self: this.token.actor.statusModifiers(target),
            target: target ? target?.actor.statusModifiers(this.token) : undefined,
        };
        this.statusEffects = statusEffects;

        return statusEffects;
    }

    /**
     *
     * Get formula for attack modifiers
     *
     * @returns {Array} formula
     */
    getAbilityScoreFormula() {
        let bonusFormula = [];
        switch (this.attackType) {
            case 'melee':
                if (this.token.actor.system.abilities.str.hit) bonusFormula.push('@abilities.str.hit');
                break;
            case 'thrown':
            case 'ranged':
                if (this.attackType === 'thrown' && this.token.actor.system.abilities.str.hit)
                    bonusFormula.push('@abilities.str.hit');
                if (this.token.actor.system.abilities.dex.missile) bonusFormula.push('@abilities.dex.missile');
                break;
            default:
                break;
        }
        if (bonusFormula.length) return bonusFormula;
        else return undefined;
    }

    /**
     *
     * Build Weapon formula/rollData for actors proficiencies
     *
     * @returns { {Array} formula, {Object} rollData }
     *
     */
    getWeaponProficiencyFormula() {
        const proficiencyFormula = [];
        let proficiencyRollData = {};

        if (this.isWeaponValid) {
            // Iterate over proficiencies and calculate modifiers
            for (const profItem of this.token.actor.proficiencies) {
                for (const weapon of Object.values(profItem.system.appliedto)) {
                    if (weapon.id === this.weapon.id) {
                        const profName = profItem.name?.slugify();
                        // formula within formula cause issues, such as if "profItem.system.hit" was "@ranks.levels.thief"
                        // so we evaluate formula and add it as a calculated formula under the prof name
                        const weaponHitMod = utilitiesManager.evaluateFormulaValue(
                            profItem.system.hit,
                            this.token.actor.getRollData()
                        );
                        proficiencyFormula.push(`@${profName}`);
                        proficiencyRollData[profName] = weaponHitMod;
                    }
                }
            }

            // Check proficiency with the weapon
            if (!this.isProficientWithWeapon(this.token)) {
                const profPenalty = parseInt(this.token.actor.system?.attributes?.proficiencies?.weapon?.penalty, 10) || 0;
                const profName = `${this.weapon.name?.slugify()}_nonproficient`;
                proficiencyFormula.push(`@${profName}`);
                proficiencyRollData[profName] = profPenalty;
            }
        }

        if (proficiencyFormula.length) return { formula: proficiencyFormula, rollData: proficiencyRollData };
        else return undefined;
    }

    /**
     *
     * Check if token is prof with this.weapon
     *
     * @returns {Boolean}
     */
    isProficientWithWeapon(token) {
        return token.actor.proficiencies.some((profItem) =>
            Object.values(profItem.system.appliedto).some((weapon) => weapon.id === this.weapon.id)
        );
    }

    /**
     *
     *
     * Helper functions to get weapon v armor
     *
     * Return a modifier formula when using a weapon type versus a armor type
     *
     *
     * @param {Object} sourceActor attacker
     * @param {Object} targetActor target
     * @param {Object} weaponUsed weapon item used to attack
     * @returns
     */
    getWVAMod(sourceActor, targetActor, weaponUsed, actionDmgType = undefined) {
        console.log('getWVAMod', { sourceActor, targetActor, weaponUsed });

        if (weaponUsed) actionDmgType = weaponUsed.system.damage.type;

        // Validate the input to check if all required variables are present
        function isValidInput(sourceActor, targetActor) {
            return sourceActor && targetActor;
        }

        // Find worn armor for the target actor
        function findArmor(targetActor) {
            return targetActor.armors.find((armor) => armor.isWornArmor);
        }

        // Find worn shield for the target actor
        function findShield(targetActor) {
            return targetActor.armors.find((shield) => shield.isWornShield);
        }

        // Calculate damage modifier formula for variant 1
        function getFormulaForVariant1(weaponUsed, armorWorn, shieldWorn) {
            // Get weapon style or default to empty string
            if (!weaponUsed || weaponUsed.type !== 'weapon') return '';

            const weaponStyle = weaponUsed.system?.weaponstyle ?? '';

            // Return empty formula if no armor is worn or weapon style is missing
            if (!armorWorn || !weaponStyle) {
                return 0;
            }

            // Calculate armor class type considering the worn shield
            let acType = shieldWorn ? armorWorn.system.protection.ac - 1 : armorWorn.system.protection.ac;
            acType = Math.max(0, Math.min(10, acType));

            // Fetch damage modifier based on variant, weapon style, and armor class type
            const variant = 1;
            const dmgMod = game.ars.config.weaponVarmor[variant]?.[weaponStyle]?.[acType] ?? 0;

            // Return damage modifier or empty string if no modifier is found
            return dmgMod;
        }

        // Calculate damage modifier formula for variant 2
        function getFormulaForVariant2(weaponUsed, armorWorn, damageType) {
            // Return empty formula if no armor is worn
            if (!armorWorn || !damageType) {
                return 0;
            }

            // Get armor style or default to empty string
            const armorStyle = armorWorn.system?.armorstyle ?? '';
            if (!armorStyle) {
                return 0;
            }

            // Fetch damage modifier based on variant, armor style, and damage type
            const variant = 2;
            const dmgMod = game.ars.config.weaponVarmor[variant]?.[armorStyle]?.[damageType] ?? 0;

            // Return damage modifier or empty string if no modifier is found
            return dmgMod;
        }

        // Check input validity before proceeding
        if (!isValidInput(sourceActor, targetActor)) {
            return '';
        }

        // Fetch the game variant and worn armor and shield
        const variant = parseInt(game.ars.config.settings.systemVariant);
        const wVaEnabled = game.settings.get('ars', 'weaponVarmor');
        const armorWorn = findArmor(targetActor);
        const shieldWorn = findShield(targetActor);

        // Calculate attack modifier based on the game variant
        if (wVaEnabled) {
            if (variant <= 1) {
                return getFormulaForVariant1(weaponUsed, armorWorn, shieldWorn);
            } else if (variant === 2) {
                return getFormulaForVariant2(weaponUsed, armorWorn, actionDmgType);
            }
        }

        return 0;
    }

    /**
     *
     * Get the formula for weapon versus armor
     *
     * @param {*} target
     * @returns { {Array} formula, {Object} rollData }
     */
    getWeaponVersusArmorFormula(target) {
        let bonusFormula = [];
        let wvaMod = 0;
        if (target) {
            switch (this.variant) {
                case 0:
                case 1:
                    {
                        wvaMod = this.getWVAMod(this.token.actor, target.actor, this.weapon);
                    }
                    break;

                case 2:
                    {
                        let wvAdmgType = 'slashing';
                        if (this.weapon) {
                            wvAdmgType = this.weapon.system?.damage?.type ?? 'slashing';
                        } else if (this.action) {
                            // Normalize the action name by converting it to lower case and trimming whitespace
                            const aName = this.action.name.toLowerCase().trim();
                            // Create a regular expression to match piercing attack types ('bite', 'horn', 'talon')
                            const pierceRegex = /(?:arrow|bolt|spear|bite|horn|pierc|stab|poke|talon)/;
                            // Create a regular expression to match bludgeoning attack types ('tail', 'fist', 'rock', 'stone', 'smash')
                            const bludgeonRegex =
                                /(?:buffet|bludgeon|club|hammer|mace|staff|crush|tail|fist|punch|rock|stone|smash|slam)/;
                            // dont need a huge list here, default is slash. adding "slash" to be able to enforce slashing
                            const slashRegex = /(?:slash)/;

                            if (slashRegex.test(aName)) {
                                wvAdmgType = 'slashing';
                            } else if (pierceRegex.test(aName)) {
                                wvAdmgType = 'piercing';
                            } else if (bludgeonRegex.test(aName)) {
                                wvAdmgType = 'bludgeoning';
                            }
                            // default is slashing
                        }
                        wvaMod = this.getWVAMod(this.token.actor, target.actor, undefined, wvAdmgType);
                    }
                    break;

                default:
                    break;
            }
            if (wvaMod) bonusFormula.push('@WvsA');
        }
        if (wvaMod) return { formula: bonusFormula, rollData: { WvsA: wvaMod } };
        return undefined;
    }

    /**
     *
     * Get ranged attack modifiers
     *
     * @param {*} target
     * @returns { formula, rollData }
     */
    async getRangedAttackFormula(target) {
        let rangeModifier = 0;
        let bonusFormula = [];
        //check range and apply @range
        if (target?.document) {
            const distance = this.token.getDistance(target.document);
            const combatAutomateRangeMods = game.settings.get('ars', 'combatAutomateRangeMods');
            if (combatAutomateRangeMods && distance) {
                const range = await this.weapon.getRange();
                // ARS.rangeModifiers.short/medium/long
                if (distance >= 0 && distance <= range.short) {
                    rangeModifier = ARS.rangeModifiers.short;
                } else if (distance >= range.short && distance <= range.medium) {
                    rangeModifier = ARS.rangeModifiers.medium;
                } else if (distance >= range.medium && distance <= range.long) {
                    rangeModifier = ARS.rangeModifiers.long;
                } else if (distance > range.long) {
                    rangeModifier = ARS.rangeModifiers.long;
                }
                if (rangeModifier) bonusFormula.push('@range');
            }
        }
        if (rangeModifier) return { formula: bonusFormula, rollData: { range: rangeModifier } };
        else return undefined;
    }

    async getAttackMods() {
        console.log('rolls.js getAttackMods() this', this);

        const situational = await this.getWeaponAttackSitational();
        console.log('rolls.js getAttackMods()', { situational });

        const abilityFormula = this.getAbilityScoreFormula();
        console.log('rolls.js getAttackMods() this', { abilityFormula });

        const profFormula = this.getWeaponProficiencyFormula();
        console.log('rolls.js getAttackMods()', { profFormula });

        const wvaFormula = this.getWeaponVersusArmorFormula(this.target);
        console.log('rolls.js getAttackMods()', { wvaFormula });

        const rangedFormula = await this.getRangedAttackFormula(this.target);
        console.log('rolls.js getAttackMods()', { rangedFormula });

        const targetAc = this.getTargetAc(this.target);
        console.log('rolls.js getAttackMods()', { targetAc });

        //TODO: calculate effect mods (this is per target)

        //TODO: calculate weapon v armors mods (per target)

        //TODO: adjust this.formula for calculated adjustments
    }

    /**
     * Evalute (roll is aliased to this)
     *
     * @param {*} param0
     *
     */
    evaluate({ minimize = false, maximize = false, async = true } = {}) {
        return super.evaluate({ minimize, maximize });
    }
}

export class ARSRollWeaponDamage extends ARSRollBase {}

export class ARSRollDamage extends ARSRollBase {}
export class ARSRollInitiative extends ARSRollBase {}
