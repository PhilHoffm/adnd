import { ARSPsionics } from '../../psionics/psionics.js';
/**
 * Psionics logic for ARSActorSheetV2 and descendants.
 */
export const ARSPsionicsHelper = {
    /**
     * Reconfigure psionics for class/level change.
     * @param {Actor} actor
     * @returns {Promise<void>}
     */
    // async reconfigurePsionics(actor) {
    //     let curPSP = actor.system.psionics.psp.base || 0;
    //     let curPSP_Atk = actor.system.psionics.pspattack.base || 0;
    //     let curPSP_Def = actor.system.psionics.pspdefense.base || 0;
    //     let newPSP = 0;
    //     let disciplines = 0;
    //     let sciences = 0;
    //     let devotions = 0;
    //     let defenseModes = 0;
    //     let isPsionic = false;
    //     const usePsionicsV1 = game.settings.get('ars', 'usePsionicsV1');
    //     for (const classEntry of actor.classes) {
    //         const ranks = foundry.utils.deepClone(classEntry.system.ranks);
    //         const maxLevelIndex = classEntry.system.advancement.length - 1;
    //         const index = Math.max(0, maxLevelIndex);
    //         const curRank = ranks[index];
    //         isPsionic = classEntry.system.isPsionic;
    //         if (!isPsionic) continue;
    //         const generateStartingPSP = ranks[0]?.psionic?.psp === 0;
    //         const resetPSP = curRank?.psionic?.psp !== 0;
    //         disciplines += Number(curRank?.psionic?.disciplines || 0);
    //         sciences += Number(curRank?.psionic?.sciences || 0);
    //         devotions += Number(curRank?.psionic?.devotions || 0);
    //         defenseModes += Number(curRank?.psionic?.defenseModes || 0);
    //         if (resetPSP) {
    //             curPSP = curRank?.psionic?.psp || curPSP;
    //         } else {
    //             // 1e
    //             if (usePsionicsV1) {
    //                 const psiStrength = generateStartingPSP
    //                     ? (await ARSPsionics.generatePsionicStrength(actor)).psionicStrength
    //                     : curPSP_Atk;
    //                 curPSP_Atk = psiStrength;
    //                 curPSP_Def = psiStrength;
    //             }
    //             // 2e
    //             else {
    //                 newPSP = generateStartingPSP
    //                     ? ARSPsionics.getInherentPotential(actor)
    //                     : ARSPsionics.gainPSPsOnLevelUp(actor);
    //                 curPSP += newPSP;
    //             }
    //         }
    //         ranks[index].psionic.psp = usePsionicsV1 ? curPSP_Atk : curPSP;
    //         await classEntry.update({ 'system.ranks': ranks });
    //     }
    //     // Update actor's psionic data
    //     await actor.update({
    //         'system.psionics.isPsionic': isPsionic,
    //         'system.psionics.psp.base': curPSP,
    //         'system.psionics.psp.value': curPSP,
    //         'system.psionics.pspattack.base': curPSP_Atk,
    //         'system.psionics.pspattack.value': curPSP_Atk,
    //         'system.psionics.pspdefense.base': curPSP_Def,
    //         'system.psionics.pspdefense.value': curPSP_Def,
    //         'system.psionics.disciplines': disciplines,
    //         'system.psionics.sciences': sciences,
    //         'system.psionics.devotions': devotions,
    //         'system.psionics.defenseModes': defenseModes,
    //     });
    // },

    /**
     * Reconfigure psionic attributes for class/level change
     *
     * @param {Actor} actor The actor to update
     */
    async _reconfigurePsionics(actor) {
        // #psionic
        let curPSP = actor.system.psionics.psp.base || 0;
        let curPSP_Atk = actor.system.psionics.pspattack.base || 0;
        let curPSP_Def = actor.system.psionics.pspdefense.base || 0;
        let newPSP = 0;
        let disciplines = 0;
        let sciences = 0;
        let devotions = 0;
        let defenseModes = 0;
        let isPsionic = false;
        const usePsionicsV1 = game.settings.get('ars', 'usePsionicsV1');

        // Iterate through the actor's classes
        for (const classEntry of actor.classes) {
            const ranks = foundry.utils.deepClone(classEntry.system.ranks);
            const maxLevelIndex = classEntry.system.advancement.length - 1;
            const index = Math.max(0, maxLevelIndex);
            const curRank = ranks[index];
            isPsionic = classEntry.system.isPsionic;

            if (!isPsionic) continue;

            const generateStartingPSP = ranks[0]?.psionic?.psp === 0;
            const resetPSP = curRank?.psionic?.psp !== 0;

            disciplines += Number(curRank?.psionic?.disciplines || 0);
            sciences += Number(curRank?.psionic?.sciences || 0);
            devotions += Number(curRank?.psionic?.devotions || 0);
            defenseModes += Number(curRank?.psionic?.defenseModes || 0);

            if (resetPSP) {
                curPSP = curRank?.psionic?.psp || curPSP;
            } else {
                // 1e
                if (usePsionicsV1) {
                    const psiStrength = generateStartingPSP
                        ? (await ARSPsionics.generatePsionicStrength(actor)).psionicStrength
                        : curPSP_Atk;
                    curPSP_Atk = psiStrength;
                    curPSP_Def = psiStrength;
                }
                // 2e
                else {
                    newPSP = generateStartingPSP
                        ? ARSPsionics.getInherentPotential(actor)
                        : ARSPsionics.gainPSPsOnLevelUp(actor);
                    curPSP += newPSP;
                }
            }

            ranks[index].psionic.psp = usePsionicsV1 ? curPSP_Atk : curPSP;
            await classEntry.update({ 'system.ranks': ranks });
        }

        // Update actor's psionic data
        await actor.update({
            'system.psionics.isPsionic': isPsionic,
            'system.psionics.psp.base': curPSP,
            'system.psionics.psp.value': curPSP,
            'system.psionics.pspattack.base': curPSP_Atk,
            'system.psionics.pspattack.value': curPSP_Atk,
            'system.psionics.pspdefense.base': curPSP_Def,
            'system.psionics.pspdefense.value': curPSP_Def,
            'system.psionics.disciplines': disciplines,
            'system.psionics.sciences': sciences,
            'system.psionics.devotions': devotions,
            'system.psionics.defenseModes': defenseModes,
        });
    },
};
