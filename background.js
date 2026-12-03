const HISTORY_KEY = 'history';
const ALARM_NAME = 'cleanup';
const CLEANUP_PERIOD_MINUTES = 60;
const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 1000;
const MAX_CONTENT_LENGTH = 10000;

// [ADDED]
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error) => console.error("Error init sidebar:", error));

chrome.runtime.onInstalled.addListener(() => {
    ensureAlarm();
});

chrome.runtime.onStartup.addListener(() => {
    ensureAlarm();
});

function ensureAlarm() {
    chrome.alarms.get(ALARM_NAME, (alarm) => {
        if (!alarm) {
            chrome.alarms.create(ALARM_NAME, {
                periodInMinutes: CLEANUP_PERIOD_MINUTES
            });
        }
    });
}

chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === ALARM_NAME) {
        cleanupHistory();
    }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || message.type !== 'clipboard-capture') {
        return false;
    }
    addEntry(message.payload).then(() => {
        sendResponse({ ok: true });
    }).catch(() => {
        sendResponse({ ok: false });
    });
    return true;
});

async function addEntry(payload) {
    if (!payload || typeof payload.content !== 'string') {
        return;
    }
    const content = payload.content;
    if (content.trim() === '') {
        return;
    }
    const trimmed = content.length > MAX_CONTENT_LENGTH
        ? content.slice(0, MAX_CONTENT_LENGTH)
        : content;

    const stored = await chrome.storage.local.get(HISTORY_KEY);
    let history = Array.isArray(stored[HISTORY_KEY]) ? stored[HISTORY_KEY] : [];

    const now = Date.now();

    if (history.length > 0 && history[0].content === trimmed) {
        history[0].ts = now;
        await chrome.storage.local.set({ [HISTORY_KEY]: history });
        return;
    }

    const entry = {
        id: crypto.randomUUID(),
        type: 'text',
        content: trimmed,
        ts: now,
        url: typeof payload.url === 'string' ? payload.url : '',
        title: typeof payload.title === 'string' ? payload.title : ''
    };

    history.unshift(entry);

    history = history.filter((item) => now - item.ts <= RETENTION_MS);

    if (history.length > MAX_ENTRIES) {
        history = history.slice(0, MAX_ENTRIES);
    }

    await chrome.storage.local.set({ [HISTORY_KEY]: history });
}

async function cleanupHistory() {
    const stored = await chrome.storage.local.get(HISTORY_KEY);
    let history = Array.isArray(stored[HISTORY_KEY]) ? stored[HISTORY_KEY] : [];
    const now = Date.now();
    const filtered = history.filter((item) => now - item.ts <= RETENTION_MS);
    if (filtered.length !== history.length) {
        await chrome.storage.local.set({ [HISTORY_KEY]: filtered });
    }
}
