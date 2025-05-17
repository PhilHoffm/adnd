/**
 * Display a ready check dialog to all active users except GMs, with a 1-minute timeout.
 * The GM (or user who triggered) gets a live status window showing all player names,
 * with a red X if not ready, and a green check when ready.
 */
export async function readyCheckAllPlayers() {
    const users = game.users.filter((u) => u.active && !u.isGM);
    const question = 'Are you ready?';
    const title = 'Ready Check';
    const timeout = 60000; // 60 seconds

    if (users.length === 0) {
        ui.notifications.warn('No active players to send a ready check.');
        return;
    }

    // Track status: { userId: {name, status: "pending"|"ready"|"notback"|"timeout"} }
    const statusMap = {};
    users.forEach((u) => {
        statusMap[u.id] = { name: u.name, status: 'pending' };
    });

    // Helper to render the status window
    let statusDialog;
    function renderStatusDialog() {
        const statusRows = Object.entries(statusMap)
            .map(([userId, { name, status }]) => {
                let icon;
                if (status === 'ready') icon = `<span style="color:green;"><i class="fas fa-check"></i></span>`;
                else if (status === 'notback') icon = `<span style="color:orange;"><i class="fas fa-times"></i></span>`;
                else if (status === 'timeout') icon = `<span style="color:red;"><i class="fas fa-times-circle"></i></span>`;
                else icon = `<span style="color:red;"><i class="fas fa-times"></i></span>`;

                // Get the user avatar/icon
                const user = game.users.get(userId);
                const avatar = user?.avatar
                    ? `<img src="${user.avatar}" style="width:24px;height:24px;border-radius:50%;margin-right:8px;vertical-align:middle;">`
                    : '';

                return `
                    <div class="readycheck-row" style="display:flex;align-items:center;justify-content:space-between;padding:4px 0;">
                        <div style="display:flex;align-items:center;">
                            ${avatar}
                            <span>${name}</span>
                        </div>
                        <div style="margin-left:12px;">${icon}</div>
                    </div>
                `;
            })
            .join('');
        const html = `
            <div style="display:flex;flex-direction:column;gap:2px;">
                <div style="display:flex;justify-content:space-between;font-weight:bold;padding-bottom:4px;border-bottom:1px solid #888;">
                    <span>Player</span>
                    <span>Status</span>
                </div>
                ${statusRows}
            </div>
        `;
        if (statusDialog) {
            statusDialog.updateContent(`<div class="readycheck-status-table">${html}</div>`);
        } else {
            statusDialog = new foundry.applications.api.DialogV2({
                window: { title: 'Ready Check Status' },
                content: `<div class="readycheck-status-table">${html}</div>`,
                modal: false,
                buttons: [
                    {
                        action: 'close',
                        label: 'Close',
                        icon: 'fas fa-times',
                        callback: () => {
                            statusDialog = null;
                        },
                    },
                ],
            });
            statusDialog.render(true);
        }
    }

    renderStatusDialog();

    // For each user, send the ready check in parallel
    for (const user of users) {
        (async () => {
            try {
                const result = await user.query('readycheck', { question, title }, { timeout });
                if (result === true) {
                    statusMap[user.id].status = 'ready';
                    ChatMessage.create({
                        content: `<b>${user.name}</b> is back!`,
                        whisper: [],
                    });
                } else {
                    statusMap[user.id].status = 'notback';
                    ChatMessage.create({
                        content: `<b>${user.name}</b> is not back.`,
                        whisper: [],
                    });
                }
            } catch (err) {
                statusMap[user.id].status = 'timeout';
                ChatMessage.create({
                    content: `<b>${user.name}</b> did not respond in time (request timed out).`,
                    whisper: [],
                });
            }
            renderStatusDialog();
        })();
    }
}
