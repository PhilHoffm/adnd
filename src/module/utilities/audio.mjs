/**
 * @fileoverview Audio Utilities Module
 *
 * This module provides utility functions for playing audio triggers and sound effects
 * within the Advanced Roleplay System (ARS). It handles conditional audio playback
 * based on game settings and provides audio feedback for various game events.
 *
 * @module utilities/audio

 *
 * @exports {Function} playAudioDeath - Plays death audio trigger when conditions are met
 * @exports {Function} playAudioUnconscious - Plays unconscious audio trigger when conditions are met
 */

/**
 * Plays death audio trigger when conditions are met.
 *
 * Checks if audio triggers are enabled in game settings and plays the configured
 * death audio file at the specified volume. Used to provide audio feedback when
 * characters or NPCs die during gameplay.
 *
 * @param {string} [rollMode='publicroll'] - The roll mode context for the death event
 * @returns {void}
 *
 * @example
 * // Play death audio with default roll mode
 * playAudioDeath();
 *
 * @example
 * // Play death audio with specific roll mode
 * playAudioDeath('blindroll');
 *
 * @since v1.0.0
 */
export function playAudioDeath(rollMode = 'publicroll') {
    const audioPlayTriggers = game.settings.get('ars', 'audioPlayTriggers');
    const audioTriggersVolume = game.settings.get('ars', 'audioTriggersVolume');
    console.log('utilities/audio.mjs playAudioDeath', {
        rollMode,
        audioPlayTriggers,
        audioTriggersVolume,
    });
    if (audioPlayTriggers) {
        const audioTriggerDeath = game.settings.get('ars', 'audioTriggerDeath');
        foundry.audio.AudioHelper.play(
            {
                src: audioTriggerDeath,
                volume: audioTriggersVolume,
            },
            false
        );
    }
}

/**
 * Plays unconscious audio trigger when conditions are met.
 *
 * Checks if audio triggers are enabled in game settings and plays the configured
 * unconscious audio file at the specified volume. Used to provide audio feedback
 * when characters or NPCs become unconscious during gameplay.
 *
 * @param {string} [rollMode='publicroll'] - The roll mode context for the unconscious event
 * @returns {void}
 *
 * @example
 * // Play unconscious audio with default roll mode
 * playAudioUnconscious();
 *
 * @example
 * // Play unconscious audio with specific roll mode
 * playAudioUnconscious('gmroll');
 *
 * @since v1.0.0
 */
export function playAudioUnconscious(rollMode = 'publicroll') {
    const audioPlayTriggers = game.settings.get('ars', 'audioPlayTriggers');
    const audioTriggersVolume = game.settings.get('ars', 'audioTriggersVolume');
    console.log('utilities/audio.mjs playAudioUnconscious', {
        rollMode,
        audioPlayTriggers,
        audioTriggersVolume,
    });
    if (audioPlayTriggers) {
        const audioTriggerUnconscious = game.settings.get('ars', 'audioTriggerUnconscious');
        foundry.audio.AudioHelper.play(
            {
                src: audioTriggerUnconscious,
                volume: audioTriggersVolume,
            },
            false
        );
    }
}
