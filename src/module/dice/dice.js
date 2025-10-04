import { ARS } from '../config.js';
import { ARSItem } from '../item/item.js';
import { ARSActor } from '../actor/actor.js';
import { ARSToken, ARSTokenDocument } from '../token/token.js';
import * as utilitiesManager from '../utilities.js';
import { isControlActive, isAltActive, isShiftActive } from '../utilities.js';
import * as effectManager from '../effect/effects.js';
import { CombatManager } from '../combat/combat.js';
import * as dialogManager from '../dialog.js';
import { ARSDamage } from './damage.js';
import * as debug from '../debug.js';
import {
    ARSRoll,
    ARSRollAttack,
    ARSRollBase,
    ARSRollCombat,
    ARSRollDamage,
    ARSRollSave,
    ARSRollInitiative,
    ARSRollSkill,
    ARSRollPower,
    ARSRollAbilityCheck,
    ARSRollGeneric,
} from './rolls.js';
import { ARSPsionics } from '../psionics/psionics.js';

/**
 *
 * Attack with weapon, action, make save, check, cast spell
 *
 * Had to try and make this work as best I could without
 * token/target for folks that dont play with maps. It will
 * allow rolls from sheets and general messages in chat.
 *
 */
export class ARSDice {
    /**
     *
     * @param {*} token
     * @param {*} attackObject
     * @param {*} options
     */
    constructor(actorOrToken, attackObject, options = {}) {
        // console.log('dice.js ARSDice constructor', { actorOrToken, attackObject, options });

        if (actorOrToken instanceof ARSActor) {
            this.token = actorOrToken?.getToken()?.object || undefined;
            this.actor = actorOrToken;
        } else if (actorOrToken instanceof ARSTokenDocument) {
            this.token = actorOrToken.object;
            this.actor = actorOrToken.actor;
        } else if (actorOrToken instanceof ARSToken) {
            this.token = actorOrToken;
            this.actor = actorOrToken.actor;
        } else {
            // ui.notifications.error(`dice.js ARSDice Unknown actor or token instance for [${actorOrToken?.name}]`);
            // throw new Error(`dice.js ARSDice Unknown actor or token instance for [${actorOrToken?.name}]`);
            this.token = actorOrToken.object;
            this.actor = actorOrToken.actor;
        }

        this.options = options;

        this.weapon = attackObject instanceof ARSItem && attackObject.type === 'weapon' ? attackObject : undefined;
        // if it's not a item then it has to be Action.
        this.action = attackObject instanceof ARSItem ? undefined : attackObject;
        this.item = attackObject?.parentuuid ? fromUuidSync(attackObject.parentuuid) : this.weapon;
        this.skill = attackObject instanceof ARSItem && attackObject.type === 'skill' ? attackObject : undefined;
        this.power = attackObject instanceof ARSItem && attackObject.type === 'power' ? attackObject : undefined;

        this.roll = undefined;
        this.dmgRoll = undefined;
        this.dmgOther = [];
        // console.log('dice.js ARSDice constructor', this);
    }

    /**
     * Cast a spell from a item/action
     *
     * @param {*} isSpell
     * @param {*} slotInfo
     * @returns
     */
    async makeCast(slotInfo) {
        // console.log('dice.js makeCast', { slotInfo });
        const isSpellSlot = slotInfo != null;
        const forceSaveCheck = this.action.saveCheck.type !== 'none';
        const forceAbilityCheck = this.action.abilityCheck.type !== 'none';

        if (
            isSpellSlot &&
            utilitiesManager.isMemslotUsed(this.actor, slotInfo.slotType, slotInfo.slotLevel, slotInfo.slotIndex)
        ) {
            console.log('dice.js makeCast spell slot used already!');
            ui.notifications.warn(`OUT OF SPELL USES: ${this.item.name} cannot be cast, has no more uses left.`);
            if (!game.user.isGM) return;
        }

        if (
            // !isSpellSlot &&
            this.action &&
            game.ars.config.chargedActions.includes(this.action.type) &&
            this.action.resource.type != 'none'
        ) {
            if (!(await utilitiesManager.useActionCharge(this.actor, this.action, this.item))) {
                let resourceUsed = 'uses';
                switch (this.item.type) {
                    case 'weapon':
                        resourceUsed = 'ammunition';
                        break;
                }
                // const resourceUsed = game.i18n.localize(game.ars.config.consumed[this.action.resource.type] ?? 'uses');
                console.log(`dice.js makeCast ${this.action.name} has no more ${resourceUsed} left.`);
                ui.notifications.warn(`OUT OF RESOURCES: ${this.action.name} has no more ${resourceUsed} left.`);
                if (!game.user.isGM) return;
            }
        }

        if (forceSaveCheck) {
            const autoSaveOnAttack = new ARSDice(this.actor, this.action, this.options).makeSaveRoll(true);
        } else if (forceAbilityCheck) {
            let abilityCheckFormula = this.action.abilityCheck.formula
                ? (await utilitiesManager.evaluateFormulaValue(this.action.abilityCheck.formula, this.actor.getRollData())) ||
                  'd20'
                : 'd20';
            const autoAbilityCheckOnAttack = new ARSDice(this.actor, this.action, this.options).makeAbilityCheckRoll(
                this.action.abilityCheck.type,
                abilityCheckFormula,
                true
            );
        } else if (this.action.successAction == 'self') {
            // Remove all current targets for the user
            game.user.targets.forEach((target) => {
                target.setTarget(false, {
                    user: game.user,
                    releaseOthers: false,
                    groupSelection: true,
                });
            });
            // Set the new target to the actor's token
            if (this.token) await this.token.setTarget(true, { user: game.user });
        }

        if (isSpellSlot) {
            utilitiesManager.memslotSetUse(this.actor, slotInfo.slotType, slotInfo.slotLevel, slotInfo.slotIndex, true);
        }

        // no save or ability, at least throw up a "this was cast"
        if ((!forceSaveCheck && !forceAbilityCheck) || this?.action?.misc) {
            const speaker = ChatMessage.getSpeaker({ actor: this.actor });
            const isFriendly = this.actor.getToken()?.disposition === game.ars.const.TOKEN_DISPOSITIONS.FRIENDLY;
            ChatMessage.create({
                speaker: speaker,
                content:
                    `<div class="flexcol" > ` +
                    `<div class="${isFriendly ? '' : 'gm-only-view'}" style = "text-align: center;" > <b>Cast ${
                        this.action.name
                    }</b></div> ` +
                    (this?.action?.misc
                        ? `<div class="${isFriendly ? '' : 'gm-only-view'}" ><div class="action-misc-text">${
                              this.action.misc
                          }</div></div> `
                        : '') +
                    `<div class="non-owner-only-view" > ${game.i18n.localize('ARS.unknownAction')}</div> ` +
                    `</div> `,
                flags: {
                    world: {
                        context: {
                            action: this.action,
                            actorUuid: this.actor.uuid,
                            itemUuid: this.item.uuid,
                        },
                    },
                },
            });
        }
        //sound triggered using spell sound if configured
        if (this?.item?.system?.audio?.file) {
            this.item.playAudio();
        } else {
            this._playAudioCast(true, 'publicroll', false);
        }
    }

    /**
     * Make a power check roll and results
     *
     * @param {Boolean} skipSituational
     */
    async makePowerRoll(skipSituational) {
        const actor = this.actor;
        const power = this.power;
        const isDefenseMode = power.system.isDefenseMode;
        const name = power.name;
        const img = power.img;
        const usePsionicsV1 = game.settings.get('ars', 'usePsionicsV1');
        const powerCost = await utilitiesManager.evaluateFormulaValue(power.system.powercost, actor.getRollData());
        const powerCostAttack = usePsionicsV1
            ? await utilitiesManager.evaluateFormulaValue(power.system.powerCostAttack, actor.getRollData())
            : 0;
        const powerCostDefense = usePsionicsV1
            ? await utilitiesManager.evaluateFormulaValue(power.system.powerCostDefense, actor.getRollData())
            : 0;
        const maintenance = await utilitiesManager.evaluateFormulaValue(power.system.maintenance, actor.getRollData());
        const currentPSP = actor.system.psionics.psp.value;
        const skipSitiational = usePsionicsV1 || isControlActive;
        const powerCheck = new ARSRollPower(this.token ? this.token : actor, power, undefined, '', this.actor.getRollData(), {
            event: this.options?.event,
            skipSitiational: skipSitiational,
        });

        const powerRolled = await powerCheck.getMods(skipSituational);
        if (!powerRolled) {
            return;
        }

        const bypassCost = isShiftActive();

        // use power @ cost message and IF you have suffecient to even try to use the power
        ARSPsionics.broadcastUsePower(actor, {
            name,
            img,
            powerCost,
            powerCostAttack,
            powerCostDefense,
            maintenance,
            bypassCost,
        });

        // sound triggered using spell sound if configured
        if (this?.power?.system?.audio?.file) {
            this.power.playAudio();
        } else {
            this._playAudioCast(true, 'publicroll', false);
        }

        // first edition psionics, there is no roll
        if (usePsionicsV1) {
            // attack psp cost
            const currentPSPAttack = actor.system.psionics.pspattack.value;
            const newValueAttack = Math.max(0, currentPSPAttack - powerCostAttack);

            // defense psp cost
            const currentPSPDefense = actor.system.psionics.pspdefense.value;
            const newDefenseAttack = Math.max(0, currentPSPDefense - powerCostDefense);

            await actor.update({
                'system.psionics.pspattack.value': newValueAttack,
                'system.psionics.pspdefense.value': newDefenseAttack,
            });

            // add defense mode power if applicable
            if (isDefenseMode) ARSPsionics.addDefensePowerEffect(actor, power);

            return;
        }

        // make power check
        const result = await powerCheck.rollPower();

        // result psp drain
        const path = `system.psionics.psp.value`;
        let cost = result.success ? powerCost : powerCost / 2;

        // bypass cost when shift is held down, useful for powers that can be activated multiple times in a round, at a single
        if (isShiftActive()) cost = 0;

        const newValue = Math.max(0, currentPSP - cost);
        actor.update({ [path]: newValue });

        // add defense mode power automatically on success of a defense power check
        const addDefense = isDefenseMode && result.success;
        if (addDefense) {
            ARSPsionics.addDefensePowerEffect(actor, power);
        }

        this._playAudioCheck(powerCheck.success, powerCheck.rollMode);

        this._sendCheckResultsMessage(powerCheck);

        // #psionic debug power check
        console.log('dice.js makePowerRoll', { powerCheck });

        return powerCheck;
    }

    /**
     * Make a psychic content roll and results
     *
     * @param {Boolean} skipSituational
     */
    async makePsychicContentRoll(skipSituational) {
        // instance of roll power
        const powerCheck = new ARSRollPower(
            this.token ? this.token : this.actor,
            this.power,
            undefined,
            '',
            this.actor.getRollData(),
            {
                event: this.options?.event,
                skipSitiational: isControlActive,
            }
        );

        const powerRolled = await powerCheck.getMods(skipSituational);
        if (!powerRolled) {
            return;
        }

        // audio
        if (this?.power?.system?.audio?.file) {
            this.power.playAudio();
        } else {
            this._playAudioCast(true, 'publicroll', false);
        }

        return powerCheck.resolvePsychicContest();
    }

    /**
     *
     * @param {*} abilityType
     * @param {*} formula
     * @param {*} automatedCheck
     * @param {*} selfCheck
     * @returns
     */
    async makeAbilityCheckRoll(abilityType, formula, automatedCheck = false, selfCheck = false) {
        async function _makeAbilityCheck(target) {
            const abilityRollCheck = new ARSRollAbilityCheck(
                this.token ? this.token : this.actor,
                abilityType,
                target,
                formula || 'd20',
                target ? target.actor.getRollData() : this.actor.getRollData(),
                {
                    event: this.options?.event,
                    skipSitiational: isControlActive(),
                }
            );
            const checkRolled = await abilityRollCheck.getMods(automatedCheck);
            if (!checkRolled) return;
            await abilityRollCheck.rollAbilityCheck();

            this._playAudioCheck(abilityRollCheck.success, abilityRollCheck.rollMode);

            this._sendCheckResultsMessage(abilityRollCheck);

            // console.log('dice.js makeAbilityCheckRoll', { abilityRollCheck });
        }

        if (!game.user.targets.size) {
            if (automatedCheck) {
                ui.notifications.error(`A target is required to force a ability check.`);
                return;
            }
            _makeAbilityCheck.bind(this)(undefined);
        } else {
            if (selfCheck) {
                _makeAbilityCheck.bind(this)(undefined);
            } else {
                for (const target of game.user.targets) {
                    _makeAbilityCheck.bind(this)(target);
                }
            }
        }
        return this;
    }

    /**
     * make an async, promise based ability check for self ... meaning you're waiting for a real result from the roll
     * @returns promise
     */
    async makeAbilityCheckRollAsync(abilityType, formula) {
        async function _makeAbilityCheck(target) {
            const abilityRollCheck = new ARSRollAbilityCheck(
                this.token ? this.token : this.actor,
                abilityType,
                target,
                formula || 'd20',
                target ? target.actor.getRollData() : this.actor.getRollData(),
                {
                    event: this.options?.event,
                    skipSitiational: isControlActive(),
                }
            );
            const checkRolled = await abilityRollCheck.getMods();

            if (!checkRolled) return;

            const result = await abilityRollCheck.rollAbilityCheck();

            this._playAudioCheck(abilityRollCheck.success, abilityRollCheck.rollMode);

            this._sendCheckResultsMessage(abilityRollCheck);

            return result;
        }
        return _makeAbilityCheck.bind(this)(undefined);
    }

    /**
     * Make a skill check roll and results
     *
     * @param {Boolean} skipSituational
     */
    async makeSkillRoll(skipSituational) {
        const skillCheck = new ARSRollSkill(
            this.token ? this.token : this.actor,
            this.skill,
            undefined,
            '',
            this.actor.getRollData(),
            {
                event: this.options?.event,
                skipSitiational: isControlActive(),
            }
        );
        const skillRolled = await skillCheck.getMods(skipSituational);
        if (!skillRolled) return;
        await skillCheck.rollSkill();

        this._playAudioCheck(skillCheck.success, skillCheck.rollMode);
        this._sendCheckResultsMessage(skillCheck);
        // console.log('dice.js makeSkillRoll', { skillCheck });
        return skillCheck;
    }

    /**
     * Make a save check
     *
     * @param {Boolean} automatedSave, this is a save forced by spell casting/etc
     * @param {String} saveType
     * @param {Boolean} selfSave save is for self?
     * @returns
     */
    async makeSaveRoll(automatedSave = false, saveType = undefined, selfSave = false) {
        // Create a debounced to rate limit saving throw alerts
        const debouncedPlayAudioCheck = foundry.utils.debounce((success, rollMode) => {
            this._playAudioCheck(success, rollMode);
        }, 50);

        async function _makeSave(target) {
            const saveRollCheck = new ARSRollSave(
                this.token ? this.token : this.actor,
                saveType ? saveType : this.action,
                target,
                'd20',
                target ? target.actor.getRollData() : this.actor.getRollData(),
                {
                    event: this.options?.event,
                    skipSitiational: isControlActive(),
                }
            );
            const saveRolled = await saveRollCheck.getMods(automatedSave);
            if (!saveRolled) return;
            await saveRollCheck.rollSave();

            // this._playAudioCheck(saveRollCheck.success, saveRollCheck.rollMode);
            debouncedPlayAudioCheck(saveRollCheck.success, saveRollCheck.rollMode);

            if (target && automatedSave) {
                if (saveRollCheck.success) {
                    switch (this.action.successAction) {
                        // set save cache up for half damage
                        case 'halve':
                            utilitiesManager.setSaveCache(this.actor, target);
                            break;

                        // remove targets that saved
                        case 'remove':
                            game.user.targets.forEach((saved) => {
                                if (saved.id === target.id) {
                                    saved.setTarget(false, {
                                        user: game.user,
                                        releaseOthers: false,
                                        groupSelection: true,
                                    });
                                }
                            });
                            break;
                    }
                } else {
                    // this removed any cache that might be lingering
                    utilitiesManager.deleteSaveCache(target);

                    // if you fail a save you also get interrupted if casting
                    if (target.document.combatant && target.document.combatant.getFlag('world', 'initCasting')) {
                        utilitiesManager.chatMessage(
                            ChatMessage.getSpeaker({ actor: target.actor }),
                            'Casting Interrupted',
                            `${target.name} has casting interrupted`,
                            target.img
                        );
                    }
                }
            }

            this._sendCheckResultsMessage(saveRollCheck);
            // console.log('dice.js makeSaveRoll', { saveRollCheck });
        }

        if (!game.user.targets.size) {
            if (automatedSave) {
                ui.notifications.error(`A target is required to force a save check.`);
                return;
            }
            await _makeSave.bind(this)(undefined);
        } else {
            if (selfSave) {
                await _makeSave.bind(this)(undefined);
            } else {
                for (const target of game.user.targets) {
                    await _makeSave.bind(this)(target);
                }
            }
        }
        return this;
    }

    /**
     * make an async, promise based save for self ... meaning you're waiting for a real result from the roll
     * @returns promise
     */
    async makeSaveRollAsync(saveType = undefined) {
        async function _makeSave(target) {
            const saveRollCheck = new ARSRollSave(
                this.token ? this.token : this.actor,
                saveType ? saveType : this.action,
                target,
                'd20',
                target ? target.actor.getRollData() : this.actor.getRollData(),
                {
                    event: this.options?.event,
                    skipSitiational: isControlActive(),
                }
            );
            const saveRolled = await saveRollCheck.getMods();
            if (!saveRolled) return;

            const result = await saveRollCheck.rollSave();

            this._playAudioCheck(saveRollCheck.success, saveRollCheck.rollMode);

            this._sendCheckResultsMessage(saveRollCheck);

            return result;
        }

        return _makeSave.bind(this)(undefined);
    }

    /**
     * make a simple custom, generic dice roll - supports multiple parameters
     * @param {*} formula
     * @param {*} checkTarget
     * @param {*} diceType
     * @param {*} skipSituational
     * @returns
     */
    async makeGenericRoll(formula, checkTarget, diceType, skipSituational) {
        const genericCheck = new ARSRollGeneric(
            this.token ? this.token : this.actor,
            formula,
            checkTarget,
            diceType,
            this.actor.getRollData(),
            {
                event: this.options?.event,
                skipSitiational: isControlActive(),
            }
        );

        genericCheck.genericRoll = true;

        await genericCheck.getMods(skipSituational);

        await genericCheck.rollGenericCheck(skipSituational);

        if (!checkTarget) {
            genericCheck.success = true;
            genericCheck.checkTarget = 'N/A';
        }

        this._playAudioCheck(genericCheck.success, genericCheck.rollMode);

        this._sendCheckResultsMessage(genericCheck);

        return genericCheck;
    }

    /**
     *
     * Send chat card with results of check (ability/save/skill/power)
     *
     * @param {*} roll
     */
    async _sendCheckResultsMessage(roll) {
        const sourceSpeaker = ChatMessage.getSpeaker({ actor: this.actor });
        const checkTarget = roll.target ? roll.target : roll.actor;
        let rogueSkill = this.skill?.getIsRogueSkill;
        let checkAgainstName = roll.action?.name || '';

        if (rogueSkill) roll.checkTargetFormula = roll.rawformula;

        roll.diceToolTip = await roll.getTooltip();

        // card data for ability/save/skill checks
        let cardData = {
            isCheckResult: true,
            isGM: game.user.isGM,
            isDM: game.user.isDM,
            speaker: sourceSpeaker,
            total: roll.total,
            checkTarget,

            // todo: delete me
            flavor: `<div data-id="${checkTarget.id}" class="check-flavor-name secure-name">${
                checkTarget.name
            }</div><div class="check-flavor-label">${roll.label}</div>${
                checkAgainstName ? `<div class="check-flavor-against"><b>${checkAgainstName}</b></div>` : ''
            }`,
            passedcheck: roll.success,
            targetnumber: roll.checkTarget,
            rolledcheck: roll.total,
            difference: roll.checkDiff,
            fumble: roll.fumble,
            critical: roll.critical,
            powerScoreRoll: roll.powerScoreRoll,
            tooltip: await roll.getTooltip(),
            roll: roll,
            source: roll.actor,
            // type: CONST.CHAT_MESSAGE_TYPES.ROLL,
            // data: data,
        };

        const content = await foundry.applications.handlebars.renderTemplate(
            'systems/ars/templates/chat/parts/chatCard-check.hbs',
            cardData
        );
        let chatData = {
            content: content,
            author: game.user.id,
            speaker: sourceSpeaker,
            rolls: [roll],
            rollMode: roll.rollMode,
            style: game.ars.const.CHAT_MESSAGE_STYLES.IC,
            flags: {
                world: {
                    context: {
                        action: this?.action?.serialize(),
                        actorUuid: roll.actor.uuid,
                        itemUuid: this.actionSource?.uuid,
                    },
                },
            },
        };
        ChatMessage.applyRollMode(chatData, roll.rollMode ?? game.settings.get('core', 'rollMode'));
        return ChatMessage.create(chatData);
    }
    /**
     *
     * Roll and apply damage
     *
     * @param {Boolean} isDamage
     * @returns
     */
    async makeDamageRoll(isDamage) {
        async function _makeDamage(target) {
            // get action parent item record
            const actionItemParent = this.action ? await fromUuid(this.action.parentuuid) : undefined;

            // default rollData to item triggering action
            let rollData = actionItemParent ? actionItemParent.getRollData() : this.actor.getRollData();

            // check if actionParent is a spell and if so use actor rollData
            if (actionItemParent && actionItemParent.type === 'spell' && !actionItemParent.isScroll) {
                rollData = this.actor.getRollData();
            }
            const damageDiceRoll = this.roll
                ? this.roll
                : new ARSRollDamage(
                      this.token ? this.token : this.actor,
                      this.weapon ? this.weapon : this.action,
                      target,
                      '',
                      rollData,
                      {
                          event: this.options?.event,
                          skipSitiational: isControlActive(),
                      }
                  );
            if (!this.roll) {
                const rolledDamage = await damageDiceRoll.rollDamage(isDamage);
                if (!rolledDamage) return;
                this.roll = damageDiceRoll;
            }
            // console.log('dice.js makeDamageRoll', { damageDiceRoll });

            const damagetype = damageDiceRoll.formulas[0].damageType;
            const arsdmg = new ARSDamage(
                isDamage,
                this.token ? this.token : this.actor,
                target,
                this.weapon ? this.weapon : this.action,
                damagetype,
                damageDiceRoll,
                this.options
            );
            await arsdmg.applyDamageAdjustments();
            // console.log('dice.js makeDamageRoll', { arsdmg });
            const diff = await arsdmg.applyDamageToActor();
            // send damage chat message
            let weaponDmgFlavor = damageDiceRoll.damageStyle != 'normal' ? damageDiceRoll.damageStyle : '';
            await arsdmg.sendDamageChatCard(diff, { flavor: weaponDmgFlavor, showRolls: false });

            // if we have other damage on weapon process with simple rolls
            if (damageDiceRoll.formulas.length > 1) {
                for (let i = 1; i < damageDiceRoll.formulas.length; i++) {
                    const _rolledOtherDMG = this.dmgOther?.[i]
                        ? this.dmgOther[i]
                        : new ARSRoll(damageDiceRoll.formulas[i].formula, this.actor.getRollData(), this.options);
                    if (!this.dmgOther?.[i]) {
                        this.dmgOther[i] = _rolledOtherDMG;
                        await _rolledOtherDMG.roll();
                        // if (game.dice3d)
                        //     await game.dice3d.showForRoll(
                        //         _rolledOtherDMG,
                        //         game.user,
                        //         utilitiesManager.diceRollModeVisibility(this.rollMode)
                        //     );
                    }

                    const otherDmgType = damageDiceRoll.formulas[i].damageType;
                    const dmgOther = new ARSDamage(
                        isDamage,
                        this.token ? this.token : this.actor,
                        target,
                        this.weapon ? this.weapon : this.action,
                        otherDmgType,
                        _rolledOtherDMG,
                        this.options
                    );
                    await dmgOther.applyDamageAdjustments();
                    const otherDiff = await dmgOther.applyDamageToActor();
                    await dmgOther.sendDamageChatCard(otherDiff, { flavor: 'Other', showRolls: false });
                }
            }
        }

        if (!game.user.targets.size) {
            await _makeDamage.bind(this)(undefined);
        } else {
            for (const target of game.user.targets) {
                await _makeDamage.bind(this)(target);
            }
        }
        return this;
    }
    /**
     * wrapper function to fire off generic Action attack with parameters in right place
     */
    async makeActionAttack(slotInfo) {
        this.makeGenericAttack(slotInfo, this.action, utilitiesManager.useActionCharge, ARSRollAttack.prototype.rollAttack);
    }

    /**
     *
     * wrapper function to fire off generic Weapon attack with parameters in right place
     *
     */
    async makeWeaponAttack() {
        this.makeGenericAttack(undefined, this.weapon, utilitiesManager.useWeaponAmmo, ARSRollAttack.prototype.rollAttack);
    }

    /**
     * Make an attack by either weapon or action
     * @param {*} slotInfo spellslot info if any
     * @param {*} weaponOrAction weapon or action used
     * @param {*} useResourceFunction useActionCharge() or useWeaponAmmo()
     * @param {*} rollFunction rollAttack()
     */
    async makeGenericAttack(slotInfo, weaponOrAction, useResourceFunction, rollFunction) {
        // const isSpellSlot = slotInfo != null;

        async function _makeAttack(target) {
            // console.log('dice.js makeGenericAttack', this.token, { weaponOrAction, target }, this);

            // if (
            //     !isSpellSlot &&
            //     this.action &&
            //     game.ars.config.chargedActions.includes(this.action.type) &&
            //     this.action.resource.type != 'none'
            // ) {
            //     if (!(await utilitiesManager.useActionCharge(this.actor, this.action, this.item))) {
            //         // const resourceUsed = game.i18n.localize(game.ars.config.consumed[this.action.resource.type] ?? 'uses');
            //         let resourceUsed = 'uses';
            //         switch (this.item.type) {
            //             case 'weapon':
            //                 resourceUsed = 'ammunition';
            //                 break;
            //         }
            //         console.log(`dice.js rollAttack ${this.action.name} has no more ${resourceUsed} left.`);
            //         ui.notifications.warn(`${this.action.name} has no more ${resourceUsed} left.`);
            //         if (!game.user.isGM) return;
            //     }
            // }

            // #martial combat - v2 only if the attack is tagged with data specifying it is a martial based attack - set bit
            weaponOrAction.sMartialCombat = await CombatManager.martialCombat().getMartialProperties(weaponOrAction);

            // #attacks tracking - random validation inside this method pre-committing to the attack
            await CombatManager.attacksPerRoundTracker().makeAttack(this, target);

            // Create dice roll object
            const attackRoll = new ARSRollAttack(
                this.token ? this.token : this.actor,
                weaponOrAction,
                target,
                'd20',
                this.actor.getRollData(),
                {
                    skipSitiational: isControlActive(),
                    event: this.options?.event,
                }
            );

            // get attack modifiers and situation input dialog values
            const attackRolled = await attackRoll.getAttackMods(this.roll ? true : false);
            if (!attackRolled) return;
            if (!this.roll) this.roll = attackRoll;

            // check has ammo/charges
            if (!(await useResourceFunction(this.actor, weaponOrAction, this.item))) {
                let resourceUsed = 'uses';
                switch (this.item.type) {
                    case 'weapon':
                        resourceUsed = 'ammunition';
                        break;
                }
                console.log(`dice.js makeGenericAttack ${weaponOrAction.name} has no more ${resourceUsed} left.`);
                ui.notifications.warn(`${weaponOrAction.name} has no more ${resourceUsed} left.`);
                if (!game.user.isGM) return;
            }

            /**
             * disabled for now, attack (melee/range/throw)
             * will not trigger a "used" spell.
             * The action set should have a "cast" or
             * "use" action to trigger the spell "used"
             * and then allow them to attack/save as often
             * as they like for the various manual situations.
             *
             */
            // if (isSpellSlot) {
            //     utilitiesManager.memslotSetUse(this.actor, slotInfo.slotType, slotInfo.slotLevel, slotInfo.slotIndex, true);
            // }

            //
            // roll the attack!
            //
            await rollFunction.call(attackRoll);

            // #attacks tracking - the roll has been made - update attacks per round object if applicable
            CombatManager.attacksPerRoundTracker().updateTracking(this.actor);

            // deal with stoneskin/mirror image/displacement
            const { label, hitSuccess, sound } = await this._handleOnHitSpecials(target, attackRoll);

            // on hit miss, if ammoItem, check if it can be recovered.
            if (!hitSuccess) {
                const ammoItem = weaponOrAction?.ammo;
                if (ammoItem) {
                    // Roll 1-100; if >= 50 increment recoverable count
                    if (ammoItem.isAmmo) {
                        const roll = Math.floor(Math.random() * 100) + 1;
                        if (roll >= 50) {
                            const currentRecoverable =
                                foundry.utils.getProperty(ammoItem.system, 'ammunition.recoverable') || 0;
                            const updates = { 'system.ammunition.recoverable': currentRecoverable + 1 };
                            await ammoItem.update(updates);
                        }
                    }
                }
            }

            // play audio/show message
            this._playAttackSounds(attackRoll);
            await this._sendAttackMessage(attackRoll, label, hitSuccess, sound);

            if (target) {
                // auto checks/saves/damage
                const autoDamage = game.settings.get('ars', 'autoDamage');
                const autoCheck = game.settings.get('ars', 'autoCheck');
                // #martial combat - v2 only on successful attack perform operations - see method for details
                if (attackRoll.success && weaponOrAction?.sMartialCombat) {
                    await CombatManager.martialCombat().makeAttack(this, target);
                } else if (attackRoll.success && attackRoll.isWeapon && autoDamage) {
                    const autoWeaponDamage = await new ARSDice(this.token ? this.token : this.actor, this.weapon, {
                        event: this.options.event,
                    }).makeDamageRoll(true);
                } else if (attackRoll.success && autoDamage && (this.action.type === 'damage' || this.action.type === 'heal')) {
                    const autoActionDamage = await new ARSDice(this.token ? this.token : this.actor, this.action, {
                        event: this.options.event,
                    }).makeDamageRoll(this.action.type === 'damage');
                } else if (attackRoll.success && this.action && autoCheck && this.action.saveCheck.type !== 'none') {
                    const autoSaveOnAttack = new ARSDice(this.actor, this.action, this.options).makeSaveRoll(true);
                } else if (attackRoll.success && this.action && autoCheck && this.action.abilityCheck.type !== 'none') {
                    let abilityCheckFormula = this.action.abilityCheck.formula
                        ? (await utilitiesManager.evaluateFormulaValueSync(
                              this.action.abilityCheck.formula,
                              this.actor.getRollData()
                          )) || 'd20'
                        : 'd20';
                    const autoAbilityCheckOnAttack = new ARSDice(this.actor, this.action, this.options).makeAbilityCheckRoll(
                        this.action.abilityCheck.type,
                        abilityCheckFormula,
                        true
                    );
                }
            }

            // automatic macro execution based on result - if defined
            if (weaponOrAction.type === 'weapon') {
                this.execWeaponMacros(weaponOrAction, attackRoll, this.actor);
            }
        }

        if (!game.user.targets.size) {
            await _makeAttack.bind(this)(undefined);
        } else {
            for (const target of game.user.targets) {
                await _makeAttack.bind(this)(target);
            }
        }
    }

    /**
     *
     * macro execution on hit/miss if applicable
     *
     * @param {*} weapon
     * @param {*} attackRoll
     * @param {*} sourceActor
     */
    async execWeaponMacros(weapon, attackRoll, sourceActor) {
        const executeMacro = async (macroScript) => {
            try {
                if (!macroScript) return;
                const macro = await game.macros.get(macroScript);
                if (macro) {
                    macro.execute({ sourceActor, weapon, attackRoll });
                } else {
                    // Create a temporary Macro document and execute it
                    const macroData = {
                        name: `makeGenericAttack: execWeaponMacro: ${weapon.name.name}`,
                        type: 'script',
                        img: 'icons/svg/combat.svg',
                        command: macroScript,
                    };
                    // Create the temporary macro
                    const tempMacro = await new Macro(macroData, { temporary: true });
                    // Execute the temporary macro with the required arguments
                    if (tempMacro) {
                        tempMacro.execute({ sourceActor, weapon, attackRoll });
                    } else {
                        console.warn(`chat.js chatAction(): Unable to create macro for ${sourceAction.name}`);
                    }
                }
            } catch (e) {}
        };

        // hit
        if (attackRoll.success && weapon.system.onHit?.script) {
            await executeMacro(weapon.system.onHit.script);
        }
        // miss
        else if (!attackRoll.success && weapon.system.onMiss?.script) {
            await executeMacro(weapon.system.onMiss.script);
        }
    }

    // Async function to get actor and target, and calculate the hit modifier
    async getHitModifier(actorName, targetName) {
        const actor = await game.actors.getName(actorName);
        const target = await game.actors.getName(targetName);

        if (actor && target) {
            const hitModifier = await calculateHitModifier(actor, target);
            if (hitModifier !== null) {
                console.log(`The hit modifier between ${actor.name} and ${target.name} is: ${hitModifier}`);
            }
        } else {
            console.log('Actor or target not found.');
        }
    }

    /**
     * play success/failure sound with delay so dice have finished rolling
     * non-public rolls wont play sounds for players but will for GM
     *
     * @param {Boolean} success
     * @param {String} rollMode
     */
    _playAudioCheck(success = true, rollMode = 'publicroll') {
        const audioPlayTriggers = game.settings.get('ars', 'audioPlayTriggers');
        const audioTriggersVolume = game.settings.get('ars', 'audioTriggersVolume');
        if (audioPlayTriggers) {
            const audioTriggerCheckFail = game.settings.get('ars', 'audioTriggerCheckFail');
            const audioTriggerCheckSuccess = game.settings.get('ars', 'audioTriggerCheckSuccess');

            if (['publicroll', 'selfroll', 'gmroll'].includes(rollMode)) {
                utilitiesManager.delayExecution(
                    () =>
                        foundry.audio.AudioHelper.play(
                            {
                                src: success ? audioTriggerCheckSuccess : audioTriggerCheckFail,
                                volume: audioTriggersVolume,
                            },
                            rollMode === 'publicroll'
                        ),
                    game.dice3d ? this.constructor.PLAY_AUDIO_DELAY_3D : 0
                );
            }
        }
    }

    _playAudioCast(success = true, rollMode = 'publicroll', crit = false) {
        const audioPlayTriggers = game.settings.get('ars', 'audioPlayTriggers');
        const audioTriggersVolume = game.settings.get('ars', 'audioTriggersVolume');
        if (audioPlayTriggers) {
            const audioTriggerCast = game.settings.get('ars', 'audioTriggerCast');

            if (['publicroll', 'selfroll', 'gmroll'].includes(rollMode)) {
                foundry.audio.AudioHelper.play(
                    { src: audioTriggerCast, volume: audioTriggersVolume },
                    rollMode === 'publicroll'
                );
            }
        }
    }

    /**
     * Check and play sounds for an attack with weapon
     *
     * @param {Object} roll
     */
    _playAttackSounds(roll) {
        if (this.weapon?.system?.audio?.success && this.weapon?.system?.audio?.failure) {
            this.weapon.playCheck(roll.rollMode, roll.success, roll.critical);
        } else {
            switch (roll.attackType) {
                case 'melee':
                    this._playAudioMelee(roll.success, roll.rollMode, roll.critical);
                    break;

                default:
                    this._playAudioMissile(roll.success, roll.rollMode, roll.critical);
                    break;
            }
        }
    }

    // add a slight delay to playing sound when
    // using DiceSoNice
    static PLAY_AUDIO_DELAY_3D = 1500;
    /**
     *
     * Play melee attack sound
     *
     * @param {*} success
     * @param {*} rollMode
     * @param {*} crit
     */
    _playAudioMelee(success = true, rollMode = 'publicroll', crit = false) {
        const audioPlayTriggers = game.settings.get('ars', 'audioPlayTriggers');
        const audioTriggersVolume = game.settings.get('ars', 'audioTriggersVolume');
        if (audioPlayTriggers) {
            const audioTriggerMeleeHit = game.settings.get('ars', 'audioTriggerMeleeHit');
            const audioTriggerMeleeCrit = game.settings.get('ars', 'audioTriggerMeleeCrit');
            const audioTriggerMeleeMiss = game.settings.get('ars', 'audioTriggerMeleeMiss');

            if (['publicroll', 'selfroll', 'gmroll'].includes(rollMode)) {
                utilitiesManager.delayExecution(
                    () =>
                        foundry.audio.AudioHelper.play(
                            {
                                src: success ? (crit ? audioTriggerMeleeCrit : audioTriggerMeleeHit) : audioTriggerMeleeMiss,
                                volume: audioTriggersVolume,
                            },
                            rollMode === 'publicroll'
                        ),
                    game.dice3d ? this.constructor.PLAY_AUDIO_DELAY_3D : 0
                );
            }
        }
    }
    /**
     *
     * Play missile attack sound
     * @param {*} success
     * @param {*} rollMode
     * @param {*} crit
     */
    _playAudioMissile(success = true, rollMode = 'publicroll', crit = false) {
        const audioPlayTriggers = game.settings.get('ars', 'audioPlayTriggers');
        const audioTriggersVolume = game.settings.get('ars', 'audioTriggersVolume');
        // console.log('dice.js playAudioMissile', {
        //     success,
        //     rollMode,
        //     crit,
        //     audioPlayTriggers,
        //     audioTriggersVolume,
        // });
        if (audioPlayTriggers) {
            const audioTriggerRangeHit = game.settings.get('ars', 'audioTriggerRangeHit');
            const audioTriggerRangeMiss = game.settings.get('ars', 'audioTriggerRangeMiss');
            const audioTriggerRangeCrit = game.settings.get('ars', 'audioTriggerRangeCrit');

            if (['publicroll', 'selfroll', 'gmroll'].includes(rollMode)) {
                utilitiesManager.delayExecution(
                    () =>
                        foundry.audio.AudioHelper.play(
                            {
                                src: success ? (crit ? audioTriggerRangeCrit : audioTriggerRangeHit) : audioTriggerRangeMiss,
                                volume: audioTriggersVolume,
                            },
                            rollMode === 'publicroll'
                        ),
                    game.dice3d ? this.constructor.PLAY_AUDIO_DELAY_3D : 0
                );
            }
        }
    }
    /**
     *
     * Send message for an attack.
     *
     * @param {*} roll
     * @param {*} label
     * @param {*} hitSuccess
     * @param {*} sound
     * @returns
     */
    async _sendAttackMessage(roll, label, hitSuccess, sound = '') {
        // force miss if displaced/mirror/stoneskin even on 20
        const labelLower = label?.toLowerCase();
        const conditionsMiss = ['displaced', 'struck mirror', 'struck stoneskin'];
        const forceMissCondition = conditionsMiss.some((condition) => labelLower?.includes(condition));

        // check auto-hit/miss for dice
        if (game.ars.config.settings.autohitfail && roll.fumble) {
            roll.success = false;
        } else if (game.ars.config.settings.autohitfail && roll.critical && !forceMissCondition) {
            roll.success = true;
        }

        roll.success = hitSuccess;
        roll.diceToolTip = await roll.getTooltip();

        // experimental - ascending AC - all this does is tweak the output after all the math is already done.
        const useAscendingAC = game.ars.config.settings.useAscendingAC;
        if (useAscendingAC) {
            // a characters BaB for thac0
            const thacoBonus = 20 - roll.thaco;

            // get the targets AC by subtracting 20 from their current AC
            roll.targetAc = 20 - roll.targetAc;
            roll.acHit = 20 - roll.acHit;
            roll.adjustedFormula = roll.formula + ` + ${thacoBonus}`;
            roll.rawformula += ` + @thac0Bonus ${thacoBonus}`;
            roll._total = roll._total + thacoBonus;
        }

        // console.log(roll);

        // Create a Chat Message
        const sourceSpeaker = ChatMessage.getSpeaker({ actor: this.actor });
        let cardData = {
            isGM: game.user.isGM,
            isDM: game.user.isDM,
            config: game.ars.config,
            speaker: sourceSpeaker,
            flavor: `${roll.label}${label}`,
            succeeded: roll.success,
            targetnumber: roll.targetAc,
            hitnumber: roll.acHit,
            rolledcheck: roll.total,
            difference: Math.abs(roll.targetAc - roll.acHit),
            fumble: roll.fumble,
            critical: roll.critical,
            tooltip: await roll.getTooltip(),
            roll: roll,
            source: this.actor,
            target: roll.target,
            weapon: this.weapon ? this.weapon : this.action,
            // action: dd.action,
        };

        const content = await foundry.applications.handlebars.renderTemplate(
            'systems/ars/templates/chat/parts/chatCard-attack.hbs',
            cardData
        );
        let chatData = {
            content: content,
            author: game.user.id,
            speaker: sourceSpeaker,
            rolls: [roll],
            rollMode: roll.rollMode ?? game.settings.get('core', 'rollMode'),
            sound: sound,
            style: game.ars.const.CHAT_MESSAGE_STYLES.IC,
            flags: {
                world: {
                    context: {
                        actorUuid: this.actor.uuid,
                        targetTokenUuid: roll.target?.document ? roll.target.document.uuid : undefined,
                        itemUuid: this.weapon?.uuid,
                        criticaled: roll.critical,
                        fumbled: roll.fumble,
                        // action: dd.data.sourceAction,
                    },
                },
            },
        };
        ChatMessage.applyRollMode(chatData, roll.rollMode ?? game.settings.get('core', 'rollMode'));
        return ChatMessage.create(chatData);
    }

    /**
     *
     * Checks for specials like stoneskin/mirror/displacement that adjust
     * whether hit actually hit or not
     *
     * @param {*} target
     * @param {*} roll
     * @returns { label, hitSuccess, sound }
     */
    async _handleOnHitSpecials(target, roll) {
        let label = '';
        let sound = '';
        let hitSuccess = roll.success;

        if (!target) return { label, hitSuccess, sound };

        /**
         *
         * Reduce the change value for chindex by 1
         *
         * @param {*} effect
         * @param {*} chindex
         *
         */
        function effectChangeReductionHelper(effect, chindex) {
            const changeBundle = foundry.utils.duplicate(effect.changes);
            changeBundle[chindex].value -= 1;
            effect.update({ changes: changeBundle });
        }

        /**
         * if has stoneskin and roll hits, remove 1 stoneskin and divert attack
         *
         * @param {*} effect
         * @param {*} change
         * @param {*} chindex
         * @param {*} depletedEffect
         *
         */
        function handleStoneskin(effect, change, chindex, depletedEffect) {
            if (hitSuccess) {
                const stoneCount = parseInt(change.value);
                if (stoneCount > 0) {
                    //STONESKIN HIT
                    hitSuccess = false;
                    label += ' STRUCK STONESKIN ';
                    sound = game.settings.get('ars', 'audioTriggerStoneSkin');
                    if (change.value - 1 <= 0) depletedEffect.push(effect.id);
                    else effectChangeReductionHelper(effect, chindex);
                }
            }
        }

        /**
         *
         * If has mirror image and roll hits, check if it hit mirror, divert attack and remove one
         *
         * @param {*} effect
         * @param {*} change
         * @param {*} chindex
         * @param {*} depletedEffect
         */
        function handleMirrorImage(effect, change, chindex, depletedEffect) {
            if (hitSuccess) {
                const mirrorCount = parseInt(change.value);
                if (mirrorCount > 0) {
                    // check to see if hit mirror or target
                    const checkRoll = Math.floor(Math.random() * (mirrorCount + 1)) + 1;
                    // console.log("dice.js attack mirror image checkRoll!", checkRoll);
                    if (checkRoll == 1) {
                        //PC HIT
                    } else {
                        //MIRROR HIT
                        // remove a mirror
                        hitSuccess = false;
                        label += ' STRUCK MIRROR ';
                        sound = game.settings.get('ars', 'audioTriggerMirrorImage');
                        if (change.value - 1 <= 0) depletedEffect.push(effect.id);
                        else effectChangeReductionHelper(effect, chindex);
                    }
                }
            }
        }
        /**
         *
         * if has displacement and first attack this combat, it's ignored
         *
         * @param {*} targetToken
         *
         */
        function handleDisplacement(targetToken) {
            if (targetToken?.combatant && !targetToken?.combatant?.getFlag('world', `displaced.${this.actor.uuid}`)) {
                targetToken?.combatant?.setFlag('world', `displaced.${this.actor.uuid}`, true);
                hitSuccess = false;
                label += ' DISPLACED ';
                sound = game.settings.get('ars', 'audioTriggerDisplacement');
            }
            if (!targetToken?.combatant) {
                if (game.user.isGM)
                    ui.notifications.warn(
                        `${targetToken.name} has displacement but not in combat, GM must track occurance manually.`,
                        { permanent: true }
                    );
                console.warn(
                    `dice.js: handleDisplacement: ${targetToken.name} has displacement but not in combat, GM must track occurance manually.`
                );
            }
        }

        label += `<span data-id="${target.id}" class="hit-specials secure-name">${target.name}</span> `;

        // Displacement/Mirrorimage/Stoneskin tests
        let depletedEffect = [];
        for (const [efindex, effect] of target.actor.getActiveEffects().entries()) {
            for (const [chindex, change] of effect.changes.entries()) {
                const changeKey = change.key.toLowerCase().trim();
                switch (changeKey) {
                    case 'special.displacement':
                        {
                            handleDisplacement.bind(this)(target);
                        }
                        break;
                    case 'special.mirrorimage':
                        {
                            handleMirrorImage.bind(this)(effect, change, chindex, depletedEffect);
                        }
                        break;
                    case 'special.stoneskin':
                        {
                            handleStoneskin.bind(this)(effect, change, chindex, depletedEffect);
                        }
                        break;
                }
            }
            // }
        } // end mirror/stone check
        if (depletedEffect.length)
            await utilitiesManager.runAsGM({
                operation: 'deleteActiveEffect',
                user: game.user.id,
                targetActorId: target.actor.id,
                targetActorUuid: target.actor.uuid,
                targetTokenId: target.id,
                sourceActorId: this.actor.id,
                sourceActorUuid: this.actor.uuid,
                effectIds: depletedEffect,
            });
        return { label, hitSuccess, sound };
    }
} // -------------------------------------------------------- END ARSDice
