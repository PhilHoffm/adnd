import * as utilitiesManager from "../utilities.js";
import * as effectManager from "../effect/effects.js";
import * as combatManager from "../combat/combat.js";
import * as debug from "../debug.js";

// export { default as DamageRoll } from "./damage.js";


/**
 * 
 * Dicer object to simplify data in attack/damage functions
 * 
 */
export class OSRICDicer {
    constructor() {
        // super(...args);
    } // constructor

    static create(
        {
            event = null,
            sourceActor = null,
            targetToken = null,
            sourceItem = null,
            sourceAction = null,
        },
        {
            isDamage = true,
            isCastSpell = false,

            acLoation = 'normal',
            dmgAdjustment = 'normal',

            flavor = '',
            flavorDamage = '',

            slotIndex = -1,
            slotType = null,
            slotLevel = -1,

            label = '',
            formula = '',

            targetNumber = '',
            rollAscending = true,
            rollDecending = false,
        }
    ) {
        const dd = new OSRICDicer();

        dd.options = {
            isDamage: isDamage,
            isCastSpell: isCastSpell,

            acLoation: acLoation,
            dmgAdjustment: dmgAdjustment,

            flavor: flavor,
            flavorDamage: flavorDamage,

            slotIndex: slotIndex,
            slotType: slotType,
            slotLevel: slotLevel,

            label: label,
            formula: formula,

            targetNumber: targetNumber,
            rollAscending: rollAscending,
            rollDecending: rollDecending,
        };

        dd.data = {
            event: event,

            sourceActor: sourceActor,
            // used for damage functions, not atk
            targetToken: targetToken,

            sourceItem: sourceItem,
            sourceAction: sourceAction,

            targets: game.user.targets || undefined,

            dmgFormulas: [],
            rolled: [],
            roll: null,
        };

        return dd;
    } // create

    // options
    get slotIndex() {
        return this.options.slotIndex;
    }
    get slotType() {
        return this.options.slotType;
    }
    get slotLevel() {
        return this.options.slotLevel
    }
    get label() {
        return this.options.label;
    }
    get formula() {
        return this.options.formula;
    }
    get ac() {
        return this.options.acLoation;
    }
    get dmgAdj() {
        return this.options.dmgAdjustment;
    }
    get isDamage() {
        return this.options.isDamage;
    }
    get isCastSpell() {
        return this.options.isCastSpell;
    }


    //data
    get event() {
        return this.data.event;
    }
    get source() {
        return this.data.sourceActor;
    }

    get target() {
        return this.data.targetToken;
    }
    get targetActor() {
        if (this.data.targetToken) {
            return this.data.targetToken.actor;
        } else {
            return null;
        }
    }
    get item() {
        return this.data.sourceItem;
    }
    get action() {
        return this.data.sourceAction;
    }
    get targets() {
        return this.data.targets;
    }

    //other
    get hasTarget() {
        if (this.data.targetToken) {
            return true;
        } else {
            return false;
        }
    }
    get hasTargets() {
        return (this.data.targets.size > 0);
    }
    get isWeapon() {
        return this.data.sourceItem ? this.data.sourceItem.type === 'weapon' : false;
    }
}
//----------------------------------------------------------------------------



/**
 * 
 * Process the ability check
 * 
 * @param {*} dd 
 */
async function processAbilityCheck(dd) {
    // const aTargets = game.user.targets;         // these are "targeted"
    const abilityType = dd.action.abilityCheck.type;
    const bAbilityCheck = dd.action.abilityCheck.type !== 'none';

    if (dd.targets > 0 && bAbilityCheck) {
        dd.targets.forEach(token => {
            const targetActor = token.actor;
            const nTarget = targetActor.data.data.abilities[abilityType].value;

            let promise = new Promise(function (resolve, reject) {
                resolve(osricRoll(targetActor, targetActor.getRollData(),
                    game.i18n.localize('OSRIC.chat.check') + ` against ` + game.i18n.localize(`OSRIC.abilityTypes.${abilityType}`) + `, target ${nTarget}`,
                    sFormula, nTarget, false));
            });

            promise.then(
                roll => {
                    dd.data.roll = roll;
                    if (roll.bSuccess) {
                        //TODO add sound for success
                        switch (dd.action.successAction) {

                            case "remove":
                                game.user.targets.delete(token);
                                game.user.updateTokenTargets([]);
                                break;
                        }

                    } else {
                        //TODO add sound for failure
                        // console.log("dice.js processAbilityCheck FAILED Ability CHECK!");
                    }
                }
            );
        });


    } else {
        // we really need a target to cast on...
        ui.notifications.error(`A target is required to force a ability check.`);
    }
}

/**
 * 
 * Cast and get a ability check
 * 
 * @param {*} sdd 
 */
export async function rollCastAbility(sdd) {
    // console.log("dice.js", "rollCastAbility", "dataset", { sourceActor, sourceItem, sourceAction });
    dd.options.formula = "d20" + (dd.action.abilityCheck.formula ? `+ ${dd.source.abilityCheck.formula}` : '');

    processAbilityCheck(dd);
}


/**
 * 
 * This process save checks from spell/actions issued from chat cards.
 * 
 * @param {*} sourceActor 
 * @param {*} sourceItem 
 * @param {*} action 
 * @param {*} sFormula 
 */
// async function processSave(sourceActor, sourceItem, action, sFormula) {
async function processSave(dd) {
    // let aTargets = game.user.targets;         // these are "targeted"
    const saveType = dd.action.saveCheck.type;
    const bSaveCheck = saveType !== 'none';

    // console.log("dice.js processSave", { sourceActor, sourceItem, action, sFormula });

    if (dd.targets.size > 0 && bSaveCheck) {
        for (let token of dd.targets) {
            // console.log("dice.js processSave token", { token });
            utilitiesManager.deleteSaveCache(token);

            const targetActor = token.actor;
            const nTarget = targetActor.data.data.saves[saveType].value;

            /**
             * 
             * Special save modifiers, look for data.mods.saves.{type} with value \d+ (fire,cold,acid property optional)
             * 
             */
            let sEffectMods = "";
            const modes = game.osric.const.ACTIVE_EFFECT_MODES;
            for (const effect of targetActor.data.effects) {
                // console.log("dice.js processSave save effect mods ", effect)
                if (!effect.data.disabled) {
                    let nModifier = 0;
                    for (const change of effect.data.changes) {
                        // console.log("dice.js processSave save effect mods ", change)
                        if (change.mode == modes.CUSTOM && (change.key === `data.mods.saves.${saveType}` || change.key === `data.mods.saves.all`)) {
                            const [match, amount, remaining] = change.value.match(/^(\d+)( (.*))?/);
                            // console.log("dice.js processSave save effect mods ===>", { change, match, amount, remaining })
                            if (!remaining) { // this is a simple single value, no properties
                                nModifier += parseInt(amount);
                            } else if (amount && remaining) { // has amount and property(s)
                                if (dd.action && dd.action.properties.length) {
                                    const actionProperties = dd.action.properties.split(",").map(function (entry) {
                                        return entry.trim().toLowerCase();
                                    });
                                    const effectProperties = remaining.split(",").map(function (entry) {
                                        return entry.trim().toLowerCase();
                                    });
                                    // console.log("dice.js processSave save effect mods ", { actionProperties, effectProperties })
                                    for (const actionProperty of actionProperties) {
                                        if (effectProperties.includes(actionProperty.toLowerCase())) {
                                            nModifier += parseInt(amount);
                                            break;
                                        }
                                    }
                                }
                            }
                        }
                    }
                    if (nModifier) {
                        sEffectMods += (sEffectMods.length ? '+' : '') + `${nModifier}`
                    }
                }
            }
            if (sEffectMods.length) sFormula += `+${sEffectMods}`;
            // ------- end effect save modifers 

            let promise = new Promise(function (resolve, reject) {
                resolve(osricRoll(targetActor, targetActor.getRollData(), `Save versus ` + game.i18n.localize(`OSRIC.saveTypes.${saveType}`), dd.formula, nTarget, true));
            });

            promise.then(
                roll => {
                    dd.data.roll = roll;
                    if (roll.bSuccess) {
                        //TODO add sound for success
                        switch (dd.action.successAction) {

                            case "halve":
                                // console.log("dice.js processSave SAVED", token);
                                utilitiesManager.setSaveCache(dd.source, token);
                                break;

                            case "remove":
                                // console.log("dice.js processSave removing target:", { token });
                                game.user.targets.forEach((saved) => {
                                    if (saved.id === token.id) {
                                        saved.setTarget(false, { user: game.user, releaseOthers: false, groupSelection: true });
                                    }
                                });
                                break;
                        }

                    } else {
                        //TODO add sound for failure
                        // console.log("dice.js processSave FAILED SAVE!", token);
                    }
                });
        }// end for token


    } else {
        // we really need a target to cast on...
        ui.notifications.error(`A target is required to force a save check.`);
    }
}


/**
 * 
 * Roll a save for a cast from chatCard
 * 
 * @param {*} dd 
 */
export async function rollCastSave(dd) {
    // console.log("dice.js", "rollCastSave", { sourceActor, sourceItem, sourceAction });
    dd.options.formula = `d20` + (dd.action.saveCheck.formula ? `+ ${dd.action.saveCheck.formula}` : ``);

    processSave(dd);
}


/**
 * 
 * This is run when the "cast" option in a chat card is pressed
 * 
 */
// export async function rollCast(sourceActor, sourceItem, bCastSpell = false,
// slotIndex = undefined, slotType = undefined, slotLevel = undefined, sourceAction = undefined) {
export async function rollCast(dd) {

    // console.log("dice.js rollCast", { sourceActor, sourceItem, bCastSpell, slotIndex, slotType, slotLevel, sourceAction });
    const bSaveCheck = dd.action.saveCheck.type !== 'none';
    const bAbilityCheck = dd.action.abilityCheck.type !== 'none';

    dd.options.formula = "d20";
    if (dd.isCastSpell && utilitiesManager.isMemslotUsed(dd.source, dd.slotType, dd.slotLevel, dd.slotIndex)) {
        console.log("dice.js rollCast spell slot used already!");
        ui.notifications.error(`${dd.item.name} has no more uses left.`);
        if (!game.user.isGM) return;
    }
    else if (!dd.isCastSpell && dd.action && game.osric.config.chargedActions.includes(dd.action.type) && dd.action.resource.type != 'none') {
        if (!await utilitiesManager.useActionCharge(dd.source, dd.action)) {
            const resourceUsed = game.i18n.localize(game.osric.config.consumed[dd.action.resource.type] ?? 'uses');
            console.log(`dice.js rollAttack ${dd.action.name} has no more ${resourceUsed} left.`);
            ui.notifications.error(`${dd.action.name} has no more ${resourceUsed} left.`);
            if (!game.user.isGM) return;
        }
    }

    if (bSaveCheck) {
        dd.options.formula = `${dd.formula} + ${dd.action.saveCheck.formula}`;
        processSave(dd);
    }
    if (bAbilityCheck) {
        dd.options.formula = `${dd.formula} + ${dd.action.abilityCheck.formula}`;
        processAbilityCheck(dd);
    }

    //TODO processCheck here?

    if (dd.isCastSpell) {
        utilitiesManager.memslotSetUse(dd.data.sourceActor, dd.slotType, dd.slotLevel, dd.slotIndex, true);
    }

    // no save or ability, at least throw up a "this was cast"
    if (!bSaveCheck && !bAbilityCheck) {
        ChatMessage.create({
            speaker: { actor: dd.source, },
            //speaker: { actor: {}, alias: 'Turn Marker' },
            content:
                `<div class="flexrow" style="text-align: center;">
                  <div><h3>Cast <b>${dd.action.name}</b></h3></div>
                 </div>`

        });
    }

    //TODO add sound triggered using spell sound if configured
}

/**
 * 
 * Roll damage
 * 
 * @param {*} sourceActor 
 * @param {*} sourceItem 
 * @param {*} sourceAction 
 * @param {*} bDamage 
 * @param {*} target 
 * @returns 
 */
export async function rollDamage(sourceActor, sourceItem, sourceAction, bDamage = true, targetToken = undefined, dmgAdjustment = 'normal') {

    const aTargets = targetToken ? { targetToken } : game.user.targets;         // these are "targeted"
    //const aTargets =canvas.tokens.controlled; // these are "selected"

    if (aTargets.size > 0 && (sourceItem && sourceItem.type === 'weapon')) {
        for (let target of aTargets) {
            const bLargeDMG = !game.osric.config.notLargeCreature.includes(target.actor.data.data.attributes.size);

            const meleeDmg = await combatManager.getDamageFormulas(sourceActor, target, sourceItem, sourceAction);
            let damageFlavor = meleeDmg.damageFlavor;
            const damageFormulas = meleeDmg.damageFormulas;
            const largeDamageFormulas = meleeDmg.largeDamageFormulas;

            if (sourceItem && bDamage) damageFlavor = bLargeDMG ? "[LARGE]" : "";


            if (bDamage && sourceItem && bLargeDMG) {
                adjustHPRoll(sourceActor, sourceItem, sourceAction, damageFlavor, target, largeDamageFormulas, bDamage, dmgAdjustment);
            } else {
                adjustHPRoll(sourceActor, sourceItem, sourceAction, damageFlavor, target, damageFormulas, bDamage, dmgAdjustment);
            }
        }
    } else {
        // Cast spell or no targets.
        const meleeDmg = await combatManager.getDamageFormulas(sourceActor, null, sourceItem, sourceAction);
        const damageFlavor = meleeDmg.damageFlavor;
        const damageFormulas = meleeDmg.damageFormulas;

        return adjustHPRoll(sourceActor, sourceItem, sourceAction, damageFlavor, null, damageFormulas, bDamage, dmgAdjustment);
    }

}

/**
 * Attack roll
 * 
 * @param {*} sourceActor 
 * @param {*} sourceItem 
 */
// export async function rollAttack(sourceActor, sourceItem = undefined, sourceAction = undefined, acLocation = 'normal', dmgAdjustment = 'normal') {
export async function rollAttack(dd) {
    // const aTargets = game.user.targets || undefined; // these are "targeted"

    dd.options.label = dd.item ? `${dd.item.name} attack` : `(Action) ${dd.action.name}`;

    // if this is a weapon with ammo, use it
    if (dd.item && game.osric.config.ammoAttacks.includes(dd.item.data.data.attack.type)) {
        if (!await utilitiesManager.useWeaponAmmo(dd.source, dd.item)) {
            const resourceUsed = game.i18n.localize(game.osric.config.consumed['item']);
            debug.log(`dice.js rollAttack ${dd.item.name} has no more ${resourceUsed} left.`);
            ui.notifications.error(`${dd.item.name} has no more ${resourceUsed} left.`);
            if (!game.user.isGM) return;
        }
    }
    // if this is an action with a "charged" use track it
    else if (dd.action && game.osric.config.chargedActions.includes(dd.action.type) && dd.action.resource.type != 'none') {
        if (!await utilitiesManager.useActionCharge(dd.source, dd.action)) {
            const resourceUsed = game.i18n.localize(game.osric.config.consumed[dd.action.resource.type] ?? 'uses');
            debug.log(`dice.js rollAttack ${dd.action.name} has no more ${resourceUsed} left.`);
            ui.notifications.error(`${dd.action.name} has no more ${resourceUsed} left.`);
            if (!game.user.isGM) return;
        }
    }

    if (dd.targets.size > 0) {
        for (let target of dd.targets) {

            let roll = await osricAttackRoll(dd, target);

            const autoDamage = game.settings.get("osric", "autoDamage");
            const autoCheck = game.settings.get("osric", "autoCheck");
            if (roll.bSuccess && dd.item && autoDamage) {
                rollDamage(dd.source, dd.item, dd.action, true, null, dd.dmgAdj)
            } else if (roll.bSuccess && autoDamage && (dd.action.type === 'damage' || dd.action.type === 'heal')) {
                rollDamage(dd.source, dd.item, dd.action, (dd.action.type === 'damage'), target, dd.dmgAdj)
            }
            else if (roll.bSuccess && dd.action && autoCheck && dd.action.saveCheck.type !== 'none') {
                dd.options.formula = `d20` + (dd.action.saveCheck.formula ? `+ ${dd.action.saveCheck.formula}` : ``);
                processSave(dd);
            } else if (roll.bSuccess && dd.action && autoCheck && dd.action.abilityCheck.type !== 'none') {
                dd.options.formula = `d20 + ${dd.action.abilityCheck.formula}`;
                processAbilityCheck(dd);
            }
            //TODO add processCheck entry here
        }
    } else {
        return osricAttackRoll(dd, null);
    }
}

/**
 * 
 * Roll an attack
 * 
 * @param {*} dd DicerData
 * @param {*} targetToken Token of this target
 * @returns 
 */
async function osricAttackRoll(dd, targetToken) {
    const nTHACO = dd.source.data.data.attributes.thaco.value;
    // let bHasTarget = false;
    let targetActor;
    let nTargetAC = 10;
    let sNameTarget = "Unknown";
    if (targetToken) {
        nTargetAC = targetToken.actor.data.data.armorClass[dd.ac];
        sNameTarget = targetToken.data.name || targetToken.actor.name;
    }

    let bonusFormula = [];
    let profHit = 0;
    if (dd.item) {
        // add in modifier to hit from identified magic items
        if (dd.item.data.data.attributes.identified && dd.item.data.data.attack.magicBonus) {
            bonusFormula.push(`${dd.item.data.data.attack.magicBonus}`);
        }

        // get the modifiers for hit from proficiencies
        for (const profItem of dd.source.data.data.proficiencies) {
            for (const weapon of Object.values(profItem.data.data.appliedto)) {
                if (weapon.id === dd.item.id) {
                    const weaponHitMod = await utilitiesManager.evaluateFormulaValue(profItem.data.data.hit);
                    profHit += weaponHitMod;
                }
            }
        } // end profs check

        switch (dd.item.data.data.attack.type) {
            case "melee":
                bonusFormula.push("@abilities.str.hit");
                bonusFormula.push("@mods.attack.melee");
                bonusFormula.push("@mods.attack.value");
                break
            case "thrown":
                bonusFormula.push("@abilities.str.hit");
                bonusFormula.push("@abilities.dex.missile");
                bonusFormula.push("@mods.attack.thrown");
                bonusFormula.push("@mods.attack.value");
                break
            case "ranged":
                bonusFormula.push("@abilities.dex.missile");
                bonusFormula.push("@mods.attack.range");
                bonusFormula.push("@mods.attack.value");
                break
            default:
                break
        }
    } else if (dd.action) {
        if (dd.action.formula) bonusFormula.push(dd.action.formula);
        switch (dd.action.type) {
            case "melee":
                if (dd.action.ability === 'str') {
                    bonusFormula.push("@abilities.str.hit");
                }
                bonusFormula.push("@mods.attack.melee");
                bonusFormula.push("@mods.attack.value");
                break;
            case "thrown":
                if (dd.action.ability === 'str') {
                    bonusFormula.push("@abilities.str.hit");
                }
                if (dd.action.ability === 'dex') {
                    bonusFormula.push("@abilities.dex.missile");
                }
                bonusFormula.push("@mods.attack.thrown");
                bonusFormula.push("@mods.attack.value");
                break;
            case "ranged":
                if (dd.action.ability === 'dex') {
                    bonusFormula.push("@abilities.dex.missile");
                }
                bonusFormula.push("@mods.attack.range");
                bonusFormula.push("@mods.attack.value");
                break;

            default:
                break;
        }

    }

    // get targeted modifiers if exist
    let targetedFormulas = [];
    if (targetToken) targetedFormulas = await combatManager.getTargedEffectModifiers(dd.source, targetToken.actor, dd.item);
    const targeted = targetedFormulas.filter(c => c.applyToField === 'attack').reduce((partialSum, a) => partialSum + a.modifier, 0) ?? 0;

    let formula = 'd20';
    const _roll = async () => {
        const lastFormula = formula +
            (profHit ? `+ ${profHit}` : '') +
            (bonusFormula.length ? ('+' + bonusFormula.join("+")) : '') +
            (targeted ? `+ ${targeted}` : '');
        let roll;
        try {
            roll = await new Roll(lastFormula, dd.source.getRollData()).roll({ async: true });
        } catch (err) {
            console.error(err);
            ui.notifications.error(`Dice roll evaluation failed: ${err.message}`);
            return null;
        }
        roll.rawformula = formula +
            (profHit ? `+ @proficiency` : '') +
            (bonusFormula.length ? ('+' + bonusFormula.join("+")) : '') +
            (targeted ? `+ @targeted` : '');
        return roll;
    };

    let roll = await _roll();

    // Create a Chat Message
    if (roll) {
        const nACHit = (nTHACO - roll.total);
        const naturalRoll = roll.dice[0].total;
        // console.log("dice.js attack roll natural roll = ", naturalRoll);
        const bFumbled = naturalRoll == 1;
        const bCriticaled = naturalRoll == 20;
        let bSuccess = nACHit <= nTargetAC;

        const itemName = dd.options.label;
        if (targetToken) {
            dd.options.label += " against " + sNameTarget;
            if (bSuccess) {

                //TODO add in checks for displacement here.

                // Mirror image/Stoneskin tests
                let effectsBundle = duplicate(targetToken.actor.data.effects);
                // console.log("dice.js attack mirror image effectsBundle", effectsBundle);
                let depletedEffect = [];
                effectsBundle.forEach((effect, efindex) => {
                    if (!effect.disabled && bSuccess) { // we check success incase we mirrored this already in the loop
                        effect.changes.forEach(change => {
                            if (change.key === 'MIRRORIMAGE' && bSuccess) {
                                const mirrorCount = parseInt(change.value);
                                if (mirrorCount > 0) {
                                    // check to see if hit mirror or target
                                    const checkRoll = Math.floor(Math.random() * (mirrorCount + 1)) + 1;
                                    // console.log("dice.js attack mirror image checkRoll!", checkRoll);
                                    if (checkRoll == 1) {
                                        //PC HIT
                                    } else {
                                        //MIRROR HIT
                                        // console.log("dice.js attack mirror image hit", mirrorCount);
                                        // remove a mirror
                                        change.value -= 1;
                                        bSuccess = false;
                                        dd.options.label += ' STRUCK MIRROR ';
                                        if (change.value <= 0) depletedEffect.push(effect._id);
                                    }
                                }
                            } else if (change.key === 'STONESKIN' && bSuccess) {
                                const stoneCount = parseInt(change.value);
                                if (stoneCount > 0) {
                                    //STONESKIN HIT
                                    // console.log("dice.js attack STONESKIN hit", stoneCount);
                                    // remove a mirror
                                    change.value -= 1;
                                    bSuccess = false;
                                    dd.options.label += ' STRUCK STONESKIN ';
                                    if (change.value <= 0) depletedEffect.push(effect._id);
                                }
                            }
                        });
                    }
                }); // end mirror/stone check
                utilitiesManager.runAsGM({
                    operation: 'tokenActorUpdate',
                    user: game.user.id,
                    targetActorId: targetToken.actor.id,
                    targetTokenId: targetToken.id,
                    sourceActorId: dd.source.id,
                    update: { 'effects': effectsBundle },
                });
                if (depletedEffect.length)
                    utilitiesManager.runAsGM({
                        operation: 'deleteActiveEffect',
                        user: game.user.id,
                        targetActorId: targetToken.actor.id,
                        targetTokenId: targetToken.id,
                        sourceActorId: dd.source.id,
                        effectIds: depletedEffect,
                    });
                // }
            }

            // console.log("config", game.osric.config)
            // check auto-hit/miss for dice
            if (game.osric.config.settings.autohitfail && bFumbled) {
                bSuccess = false;
            } else if (game.osric.config.settings.autohitfail && bCriticaled) {
                bSuccess = true;
            }

            roll.bSuccess = bSuccess;
        } else {
            //sLabel += ", hit AC:" + nACHit;
        }

        // Create a Chat Message
        const sourceSpeaker = ChatMessage.getSpeaker({ actor: dd.source });
        let cardData = {
            isGM: game.user.isGM,
            config: game.osric.config,
            speaker: sourceSpeaker,
            flavor: dd.options.label,
            succeded: bSuccess,
            targetnumber: nTargetAC,
            hitnumber: nACHit,
            rolledcheck: roll.total,
            difference: Math.abs((nTargetAC - nACHit)),
            fumble: bFumbled,
            critical: bCriticaled,
            tooltip: await roll.getTooltip(),
            "roll": roll,
            "source": dd.source,
            "target": targetToken,
            "targetname": sNameTarget,
            "weapon": dd.item ? dd.item : dd.action,
            "weaponname": itemName,
            "action": dd.action
        };

        const content = await renderTemplate("systems/osric/templates/parts/chat/chatCard-attack.hbs", cardData);
        let chatData = {
            content: content,
            user: game.user.id,
            speaker: sourceSpeaker,
            roll: roll,
            type: game.osric.const.CHAT_MESSAGE_TYPES.ROLL,
        };
        ChatMessage.create(chatData);

        // roll.toMessage({ speaker: speaker, flavor: sLabel }, {});
    }
    return roll;
}

/**
 * 
 * Roll formulas and adjust health
 * 
 * @param {*} sourceActor 
 * @param {*} sourceItem 
 * @param {*} sourceAction 
 * @param {*} damageFlavor 
 * @param {*} targetToken 
 * @param {*} damageFormulas 
 * @param {*} bDamage 
 * @param {*} dmgAdjustment 
 */
async function adjustHPRoll(sourceActor, sourceItem = undefined, sourceAction = undefined, damageFlavor = "", targetToken = undefined, damageFormulas = {}, bDamage = true, dmgAdjustment = 'normal') {

    const sourceName = sourceAction ? sourceAction.name : sourceItem.name;
    // console.log("dice.js adjustHPRoll", { sourceActor, sourceItem, sourceAction, damageFlavor, sourceName, targetToken, damageFormulas, bDamage });

    let dmgDone, rolled;
    const damageData = await combatManager.getRolledDamage(sourceActor, targetToken, damageFormulas, dmgAdjustment = 'normal');
    dmgDone = damageData.dmgDone;
    rolled = damageData.rolled;

    let aTargets = game.user.targets;
    // if someone is using a weapon, flush and set to only that one target
    // since they roll damage for each target individually
    if (targetToken) aTargets = new Set().add(targetToken);
    if (!aTargets.size > 0) {

        const rdmg = await combatManager.applyDamageAdjustments(sourceActor, targetToken, sourceItem, sourceAction, bDamage, dmgDone);
        await combatManager.sendHealthAdjustChatCard(sourceActor, targetToken, bDamage, rolled, rdmg.total, rdmg.types, damageFlavor, sourceName);
    } else {
        for (let targetToken of aTargets) {
            const rdmg = await combatManager.applyDamageAdjustments(sourceActor, targetToken, sourceItem, sourceAction, bDamage, dmgDone);
            await combatManager.sendHealthAdjustChatCard(sourceActor, targetToken, bDamage, rolled, rdmg.total, rdmg.types, damageFlavor), sourceName;
        } // end for targetToken
    }
}


/**
 * 
 * @param {*} event 
 */
export function rollAbility(event) {

    // console.log("dice.js rollAbility");

    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;

    //console.log("dice.js","rollSave","data",JSON.stringify(data));

    if (dataset.roll) {
        let source = this.actor;
        let sFormula = dataset.roll;
        const nTarget = dataset.target;

        let label = `Checking ${dataset.label}`;

        // if (nTarget) {
        //     label += " target " + nTarget;
        // }

        //TODO add @mods.check.*

        return osricRoll(source, source.getRollData(), label, sFormula, nTarget, false);
    }
    return null;
}

/**
 * 
 * @param {*} event 
 */
export function rollSave(event) {

    // console.log("dice.js rollSave", event);

    event.preventDefault();
    const element = event.currentTarget;
    const dataset = element.dataset;

    // console.log("dice.js rollSave", { element, dataset });

    if (dataset.saveType) {
        const saveType = dataset.saveType;
        let sourceActor = this.actor;
        const nTarget = dataset.target;

        const sFormula = `d20 + @mods.saves.all + @mods.saves.${saveType}`;
        let label = `Saving versus ${dataset.label}`;
        // console.log("dice.js rollSave", { sFormula });

        return osricRoll(sourceActor, sourceActor.getRollData(), label, sFormula, nTarget, true);
    }

    return null;
}

/**
 * General use roll for skills or saves. 
 * Give it a target and direction to check. 
 * Ascending means roll >= to target, not ascending means roll <= target.
 * 
 * @param {Object} source   Actor or Item
 * @param {Object} data     Data path of modifiers
 * @param {String} sLabel   Flavor label for roll
 * @param {String} sFormula  Dice formula
 * @param {Number} nTarget   Target of roll
 * @param {Boolean} bAscendingCheck  Target value is ascending/greater|equal?
 */
export async function osricRoll(source = null, data = null, sLabel = "Rolling ", sFormula = "d20", nTarget = 20, bAscendingCheck = true) {

    // console.log("dice.js osricRoll", { source, data, sLabel, sFormula, nTarget, bAscendingCheck });

    const _roll = async () => {
        // Execute the roll
        let roll;
        try {
            roll = await new Roll(sFormula, data).roll({ async: true });
            // if (game.dice3d) await game.dice3d.showForRoll(roll, game.user);
        } catch (err) {
            console.error(err);
            ui.notifications.error(`Dice roll evaluation failed: ${err.message}`);
            return null;
        }
        return roll;
    };

    // Create the Roll instance
    const roll = await _roll();
    //await _d20RollDialog({template, title, parts, data, rollMode: messageOptions.rollMode, dialogOptions, roll: _roll});


    if (roll) {
        roll.rawformula = sFormula;
        let bSuccess = false;
        const naturalRoll = roll.dice[0].total;
        // if (game.osric.config.settings.useAutoHitFailDice)
        const bFumbled = naturalRoll == 1;
        const bCriticaled = naturalRoll == 20;
        if (bAscendingCheck) {
            bSuccess = roll.total >= nTarget;
        } else {
            bSuccess = roll.total <= nTarget;
        }

        // Create a Chat Message
        const sourceSpeaker = ChatMessage.getSpeaker({ actor: source });
        let cardData = {
            isGM: game.user.isGM,
            speaker: sourceSpeaker,
            flavor: sLabel,
            passedcheck: bSuccess,
            targetnumber: nTarget,
            rolledcheck: roll.total,
            difference: bAscendingCheck ? Math.abs((roll.total - nTarget)) : Math.abs((nTarget - roll.total)),
            fumble: bFumbled,
            critical: bCriticaled,
            tooltip: await roll.getTooltip(),
            "roll": roll,
            "source": source,
            "data": data
        };

        const content = await renderTemplate("systems/osric/templates/parts/chat/chatCard-check.hbs", cardData);
        let chatData = {
            content: content,
            user: game.user.id,
            speaker: sourceSpeaker,
            roll: roll,
            type: game.osric.const.CHAT_MESSAGE_TYPES.ROLL,
        };
        ChatMessage.create(chatData);

        roll.bSuccess = bSuccess;
        // await roll.toMessage({ speaker: speaker, flavor: sLabel }, {});
    }


    return roll;
}

/**
 * 
 * Roll a skill check for actor using skillItem (item)
 * 
 * @param {*} actor  The actor to perform the check
 * @param {*} skillItem  The skill item object
 * @returns 
 */
// export async function rollSkillCheck(actor, skillItem) {
export async function rollSkillCheck(dd) {
    dd.options.rollAscending = (dd.item.data.data.features.type === 'ascending');
    const targetType = dd.options.rollAscending ? "above" : "below";
    dd.options.formula = dd.item.data.data.features.formula;

    let nTarget, checkName;

    // this is an ability check type.
    if (dd.item.data.data.features.ability !== 'none') {
        nTarget = dd.source.data.data.abilities[dd.item.data.data.features.ability].target;
        checkName = game.i18n.localize(`OSRIC.abilityTypes.${dd.item.data.data.features.ability}`);
    } else {
        // this is a skill check, general type
        checkName = dd.item.name;
        target = dd.item.data.data.features.target;
    }
    nTarget = await utilitiesManager.evaluateFormulaValue(nTarget, dd.source.getRollData());
    nTarget = parseInt(nTarget);

    /// apply modifiers, set label, run roll
    let mod = 0;
    // array of all the "direct" modifiers to this skill. These are manually set on the skill for customization
    ['class', 'background', 'ability', 'armor', 'item', 'race', 'other'].forEach(modType => {

        // console.log("dice.js rollSkillCheck", { modType });
        // console.log("dice.js rollSkillCheck skillItem.data.data.features.modifiers[modType]", skillItem.data.data.features.modifiers[modType]);

        mod += parseInt(dd.item.data.data.features.modifiers[modType]);
    });
    // not sure what use the formula will be in future but here it is.

    let modRollResult = 0;
    if (dd.item.data.data.features.modifiers.formula) {
        const roll = await new Roll(String(dd.item.data.data.features.modifiers.formula), dd.source.getRollData()).roll({ async: true });
        modRollResult = roll.total;
        dd.options.roll = roll;
    }
    const modForumula = dd.item.data.data.features.modifiers.formula ? modRollResult : 0;
    // total up all the mods into target. On decending checks we add the "direct" mods to the "target" (the higher the easier to success)
    if (dd.options.rollAscending) {
        nTarget -= mod;
    } else {
        nTarget += mod;
    }
    // console.log("dice.js", "rollSkillCheck", { target, mod, dd.options.rollAscending, modForumula, targetType });
    if (modForumula) dd.options.formula = `${dd.options.formula}+${modForumula}`;

    dd.options.targetNumber = nTarget;
    dd.options.label = `Checking ${checkName}, target at or ${targetType} ${dd.options.targetNumber}`;

    return osricRoll(dd.source, dd.source.getRollData(), dd.label, dd.formula, dd.options.targetNumber, dd.options.rollAscending);
}

/**
 * 
 * This takes a dice string like 2-5 and figures out a way 
 * to make it a dice roll (2d3-1, 1d4+1/etc)
 * 
 * Old NPC entries have this ;(
 * 
 * @param {String} diceString 
 * @returns 
 */
export function diceFixer(diceString) {
    let fixedRoll = "";
    const rollValues = diceString.match(/^(\d+)[\-](\d+)$/);
    let nCount = rollValues[1];
    let nSize = rollValues[2];
    if (nCount === 1) {
        fixedRoll = `${nCount}d${nSize}`
    } else {
        const nSizeAdjusted = Math.floor(nSize / nCount);
        const nRemainder = nSize % nCount; // nSize - (nSizeAdjusted * nCount);

        if (nCount > nSizeAdjusted) {
            fixedRoll = `${nSizeAdjusted}d${nCount}`;
        } else {
            fixedRoll = `${nCount}d${nSizeAdjusted}`;
        }

        if (nRemainder > 0) {
            fixedRoll += `+${nRemainder}`
        } else if (nRemainder < 0) {
            fixedRoll += `${nRemainder}`
        }
    }

    return fixedRoll;
}
