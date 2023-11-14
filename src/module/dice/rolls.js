import { ARSItem } from '../item/item.js';
import * as utilitiesManager from '../utilities.js';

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
        this.rollData = rollData;
        this.rollOptions = options;
        this.weapon = weapon instanceof ARSItem ? weapon : undefined;
        this.action = weapon instanceof ARSItem ? undefined : weapon;
        this.label = this.weapon
            ? `<div style="display: inline;" data-type='item' data-id="${this.weapon.id}" class="secure-name">${this.weapon.name}</div> attack`
            : `(Action) ${this.action?.name}`;

        this.target = target;
        this.targetAcLocation = 'normal';
        this.targetAC = 10;

        this.statusEffects = {};
        this.attackMods = {};
        this.situationalMod = 0;
    }

    /**
     * Get the target ac to hit
     *
     * @returns
     */
    getTargetAc() {
        const attackType = this.weapon ? this.weapon.system.attack.type : this.action.type;
        this.targetAC = this.target.actor.system.armorClass[this.targetAcLocation];
        switch (this.acLocation) {
            case 'rear':
                if (['ranged', 'thrown'].includes(attackType)) {
                    this.targetAC =
                        this.target.actor.system.armorClass[`ranged${this.acLocation}`] +
                        parseInt(this.statusEffects.target.acRanged.mod);
                } else {
                    // melee is default rear ac
                }
                break;

            default: // normal
                if (['ranged', 'thrown'].includes(attackType)) {
                    this.targetAC =
                        this.target.actor.system.armorClass['ranged'] + parseInt(this.statusEffects.target.acRanged.mod);
                }
                break;
        }
        //apply modifiers to AC if status mods exist for it
        this.targetAC += parseInt(this.statusEffects.target.ac.mod);

        return this.targetAC;
    }

    /**
     *
     * Dialog: Prompt user for situational attack mods
     *
     * @returns { mod, rollMode, acLocation }
     */
    async getAttackSitational() {
        const flavor = this.weapon && this.weapon instanceof ARSitem ? await this.item.getStatBlock() : 'Attacking ...';

        const situational = await dialogManager.getAttack(
            game.i18n.localize('ARS.dialog.attack'),
            game.i18n.localize('ARS.dialog.cancel'),
            game.i18n.localize('ARS.dialog.attackdetails'),
            flavor,
            options?.event
        );
        this.targetAcLocation = situational.acLocation;
        this.situationalMod = situational.mod;

        return situational;
    }

    isWeaponValid() {
        return this.weapon && this.weapon.type === 'weapon';
    }

    /**
     *
     * Get the mods from attack effects
     *
     * @returns attackMods
     */
    getAttackEffectMods() {
        const attackMods = {
            effects: {
                self: this.token.actor.getTargetCombatMods(this.target?.actor, 'attack', this.weapon),
                target: this.target
                    ? this.target?.actor.getAttackerCombatMods(this.token.actor, 'attack', this.weapon)
                    : undefined,
            },
            status: {
                self: statusEffects.self.attack,
                target: target ? statusEffects.target.attacked : undefined,
            },
        };

        this.attackMods = attackMods;
        return this.attackMods;
    }

    /**
     *
     * Get the mods for status effects
     *
     * @returns statusEffects
     *
     */
    getStatusMods() {
        const statusEffects = {
            self: this.token.actor.statusModifiers(this.target),
            target: this.target ? this.target?.actor.statusModifiers(this.token.actor.getToken()) : undefined,
        };
        this.statusEffects = statusEffects;

        return this.statusEffects;
    }

    getPositionalMods() {}
    getAbilityScoreMods() {}

    /**
     *
     * Build Weapon formula/rollData for actors proficiencies
     *
     * @returns { formula, rollData }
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

        return { formula: proficiencyFormula, rollData: proficiencyRollData };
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

    getWeaponVersusArmorMods() {}
    getRangedAttackMods() {}

    async getAttackMods() {
        //TODO: calculate weapon profs mods
        const weaponProfData = this.getWeaponProficiencyFormula();
        console.log('roll.js getAttackMods()', { weaponProfData });
        //TODO: get situational mods
        // const situational = await this.getAttackSitational();
        //TODO: get positional attack mods (front/rear/ranged/no-shield/no-dex/etc)
        //TODO: calculate ability score mods
        //TODO: calculate effect mods
        //TODO: calculate weapon v armors mods
        //TODO: calculate ranged mods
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
