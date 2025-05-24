import { ARS } from '../config.js';
import * as utilitiesManager from '../utilities.js';
import * as dialogManager from '../dialog.js';
import { ARSDice } from '../dice/dice.js';
import { isControlActive, isAltActive, isShiftActive } from '../utilities.js';
import * as debug from '../debug.js';
import { ARSNPCSheetV2 } from './actor-sheet-npcv2.mjs';

/**
 * This class will be used as chests, bags/etc
 */
export class ARSLootableSheetV2 extends ARSNPCSheetV2 {
    static DEFAULT_OPTIONS = {
        classes: ['ars', 'sheet', 'actor', 'lootable', 'lootable-sheet'],
        window: {
            icon: 'fas fa-treasure-chest',
            title: 'ARS Lootable Sheet',
            width: 550,
            height: 'auto',
            resizable: true,
            minimizable: true,
        },
        // tabs: [{ navSelector: '.sheet-tabs', contentSelector: '.sheet-body', initial: 'main' }],
    };

    static PARTS = {
        body: { template: 'systems/ars/templates/actor/lootable-sheet.hbs' },
        // body: { template: this.getTemplate() },
    };

    get template() {
        if (!this.actor.isOwner && !game.user.isGM) {
            if (this.canLoot) {
                return 'systems/ars/templates/actor/lootable-sheet.hbs';
            } else {
                return `systems/ars/templates/actor/lootable-limited-sheet.hbs`;
            }
        }
        return `systems/ars/templates/actor/lootable-sheet.hbs`;
    }

    get title() {
        const actorName = this.token?.name ?? this.actor.name;
        if (this.canLoot) return `${actorName} [LOOT]`;
        return super.title;
    }

    get canLoot() {
        return this.actor.isLootable && !this.actor.isOwner;
    }

    get permission() {
        if (game.user.isGM || !this.actor.isLootable) {
            return super.permission;
        }
        return Math.max(super.permission, 1);
    }

    /** @override to clean up lock states */
    async close() {
        this.actor.unLockLootable();
        return super.close();
    }

    /** @override to apply/manage locking lootable npc */
    async render(force, options) {
        const lockedBy = this.actor.isLockedLootable();
        if (
            this.object.type === 'lootable' &&
            force &&
            !game.user.isGM &&
            !game.paused &&
            (!lockedBy || lockedBy.id === game.user.id)
        ) {
            this.actor.lockLootable(game.user);
            utilitiesManager.chatMessage(
                ChatMessage.getSpeaker({ actor: game.user?.character }),
                'Looting Item',
                `${game.user.character?.name ?? game.user.name} is looting ${this.object?.token?.name}`,
                this.object?.token?.img
            );
            return super.render(force, options);
        } else if ((this.object.type === 'lootable' && lockedBy && lockedBy.id === game.user.id) || game.user.isGM) {
            return super.render(force, options);
        } else if (this.object.type === 'lootable') {
            if (lockedBy) {
                ui.notifications.error(`${lockedBy.name} is already looting ${this.object.name}`);
            } else if (game.paused) {
                ui.notifications.error(`${this.object?.token?.name} cannot be looted while game is paused.`);
                console.warn(`${this.object?.token?.name} cannot be looted while game is paused.`);
            }
            return undefined;
        }
    }

    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        context.actor = this.actor;
        context.isOwner = this.actor.isOwner;
        context.isLootable = this.actor.isLootable;
        context.canLoot = this.canLoot;
        context.config = CONFIG.ARS;
        context.game = game;
        return context;
    }

    async _onRender(context, options) {
        await super._onRender(context, options);
        // Add any event listeners or logic here if needed
    }
}
