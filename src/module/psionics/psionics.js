import * as utilitiesManager from '../utilities.js';
import { ARS } from '../config.js';
import * as dialogManager from '../dialog.js';
import * as debug from '../debug.js';

// #psionic - Psionics utlity class
export class ARSPsionics {
    // sort powers by discipline, then alphabetically, then sort powers in each discipline by science and devotions
    static sortPowers(powers) {
        const disciplinesMapping = ARS.psionics.disciplines;
    
        // First, group the items by their discipline
        const groupedItems = powers.reduce((acc, power) => {
            let disciplineKey = power.system.discipline.toLowerCase();
            if (disciplinesMapping.hasOwnProperty(disciplineKey)) {
                if (!acc[disciplineKey]) {
                    acc[disciplineKey] = [];
                }
                acc[disciplineKey].push(power);
            }
            return acc;
        }, {});
    
        // Then, sort the keys (disciplines) alphabetically
        const sortedDisciplines = Object.keys(groupedItems).sort();
    
        // Return a new object with the disciplines sorted alphabetically and powers sorted by category
        const sorted = sortedDisciplines.reduce((sortedAcc, discipline) => {
            // Sort the powers within each discipline by science vs. devotion
            sortedAcc[discipline] = groupedItems[discipline].sort((a, b) => {
                if (a.system.powerCategory === b.system.powerCategory) {
                    return 0; // If both are the same category, maintain original order
                } else if (a.system.powerCategory === 'science') {
                    return -1; // Science comes before devotion
                } else {
                    return 1; // Devotion comes after science
                }
            });
            return sortedAcc;
        }, {});

        return sorted;
    }
         
    // get inherent potential - the initial base PSP for a character
    static getInherentPotential(actor) {
        const { wis, con, int } = actor.system.abilities;
        const baseScores = { 15: 20, 16: 22, 17: 24, 18: 26 };
        const abilityModifiers = { 15: 0, 16: 1, 17: 2, 18: 3 };
        const wisdom = Math.max(1, Math.min(18, wis.value));
        const constitution = Math.max(1, Math.min(18, con.value));
        const intelligence = Math.max(1, Math.min(18, int.value));
        const baseScore = baseScores[wisdom] || 0;
        const inherentPotential = baseScore + (abilityModifiers[constitution] || 0) + (abilityModifiers[intelligence] || 0);

        return inherentPotential;
    }

    // compute psp gained on level up
    static gainPSPsOnLevelUp(actor) {
        const { wis } = actor.system.abilities;
        const abilityModifiers = { 15: 0, 16: 1, 17: 2, 18: 3 };
        const wisdom = Math.max(1, Math.min(18, wis.value));
        const modifier = abilityModifiers[wisdom] || 0;
        return 10 + modifier;
    }

    // disabled - manual process now - add an effect to the actor when using a power that contains maintenance cost
    static addMaintainEffectForPower(actor, power) {
        const psp = actor.system.psionics.psp.value;
        const powerName = power.name;
        const maintenance = power.system.maintenance ?? 0;
        const icon = power.img;

        // Check if the effect already exists on the actor and if so, return
        let existingEffect = actor.effects.find((eff) => eff.name === powerName);
        if (existingEffect) return;

        // Check if the power has a maintenance cost
        if (maintenance && psp >= maintenance) {
            let effectData = {
                label: powerName,
                icon: icon,
                origin: actor.uuid,
                disabled: false,
                duration: {
                    rounds: power.duration || undefined,
                    startRound: game.combat ? game.combat.round : 0,
                },
                changes: [],
                flags: {
                    psionics: {
                        maintenance,
                    },
                },
            };
            actor.createEmbeddedDocuments('ActiveEffect', [effectData]);
            ui.notifications.notify(`Add Effect to Maintain Power: ${powerName}`);
        } else {
            ui.notifications.notify(`Insufficient PSP to Maintain Power: ${powerName}`);
        }
    }

    // get all effects on the actor relevant to maintaining the power
    static async getHeldPowerEffects(actor, powers) {
        const sanitizeName = (name) => {
            return name.toLowerCase().replace(/[^a-zA-Z0-9]/g, '');
        };

        // Return an array of effects that match any of the sanitized power names
        return powers
            .map((power) => {
                const sanitizedPowerName = sanitizeName(power.name);
                return actor.effects.find((effect) => {
                    const sanitizedEffectName = sanitizeName(effect.name.replace(/hold/gi, ''));
                    return sanitizedEffectName === sanitizedPowerName;
                });
            })
            .filter((effect) => effect !== undefined);
    }

    // drain maintenance cost if holding a power
    static async performMaintenancePspDrain(actor) {
        const powers = actor.powers;

        const sanitizeName = (name) => {
            return name.toLowerCase().replace(/[^a-zA-Z0-9]/g, '');
        };

        // Loop through each power the actor has
        for (let power of powers) {
            // attempt to find a matching 'hold' effect for the current power
            const powerName = sanitizeName(power.name);
            let effect = actor.effects.find((eff) => sanitizeName(eff.name) === `hold${powerName}`);

            // matching effect
            if (effect) {
                // Retrieve the maintenance cost from the power
                let maintenance = power.system.maintenance;

                // Assume the actor has a PSP pool stored in a data attribute
                let currentPSP = actor.system.psionics.psp.value;

                // Check if the actor has enough PSP to cover the maintenance cost
                if (currentPSP >= maintenance) {
                    // Deduct the maintenance cost from the PSP pool
                    let newPSP = currentPSP - maintenance;

                    // Update the actor's PSP value
                    await actor.update({
                        'system.psionics.psp.value': newPSP,
                    });

                    ui.notifications.notify(`${actor.name} maintains ${effect.name} and spends ${maintenance} PSP.`);
                } else {
                    // If not enough PSP, remove the effect
                    await effect.delete();
                    ui.notifications.notify(`${actor.name} could not maintain ${effect.name} due to insufficient PSP.`);
                }
            }
        }
    }
}
