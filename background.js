const HISTORY_KEY = 'history';
const ALARM_NAME = 'cleanup';
const CLEANUP_PERIOD_MINUTES = 60;
const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 1000;
const MAX_CONTENT_LENGTH = 10000;
const MAX_HTML_LENGTH = 50000;

let writeQueue = Promise.resolve();

function enqueue(task) {
    const result = writeQueue.then(task);
    writeQueue = result.catch(() => {});
    return result;
}

const MIN_WORDS = 2;
const wordSegmenter = new Intl.Segmenter(undefined, { granularity: 'word' });

function hasEnoughWords(text) {
    let count = 0;
    for (const part of wordSegmenter.segment(text)) {
        if (part.isWordLike) {
            count++;
            if (count >= MIN_WORDS) {
                return true;
            }
        }
    }
    return false;
}

// [ADDED]
if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    chrome.sidePanel
        .setPanelBehavior({ openPanelOnActionClick: true })
        .catch((error) => console.error('Error init sidebar:', error));
} else {
    // fallback for browsers without sidePanel
    chrome.action.onClicked.addListener(() => {
        chrome.windows.create({
            url: 'sidepanel.html',
            type: 'popup',
            width: 420,
            height: 700
        });
    });
}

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
        enqueue(cleanupHistory);
    }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message) {
        return false;
    }

    let task = null;
    if (message.type === 'clipboard-capture') {
        task = () => addEntry(message.payload);
    } else if (message.type === 'delete-entry') {
        task = () => deleteEntry(message.id);
    } else if (message.type === 'clear-all') {
        task = () => clearHistory();
    } else if (message.type === 'cleanup') {
        task = () => cleanupHistory();
    } else {
        return false;
    }

    enqueue(task).then(() => {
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
    if (!hasEnoughWords(content)) {
        return;
    }
    const trimmed = content.length > MAX_CONTENT_LENGTH
        ? content.slice(0, MAX_CONTENT_LENGTH)
        : content;

    let html = '';
    if (typeof payload.html === 'string' && payload.html.trim() !== '') {
        html = payload.html.length > MAX_HTML_LENGTH
            ? payload.html.slice(0, MAX_HTML_LENGTH)
            : payload.html;
    }

    const stored = await chrome.storage.local.get(HISTORY_KEY);
    let history = Array.isArray(stored[HISTORY_KEY]) ? stored[HISTORY_KEY] : [];

    const now = Date.now();

    if (history.length > 0 && history[0].content === trimmed) {
        history[0].ts = now;
        if (html) {
            history[0].html = html;
        }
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
    if (html) {
        entry.html = html;
    }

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

async function deleteEntry(id) {
    if (typeof id !== 'string') {
        return;
    }
    const stored = await chrome.storage.local.get(HISTORY_KEY);
    const history = Array.isArray(stored[HISTORY_KEY]) ? stored[HISTORY_KEY] : [];
    const filtered = history.filter((item) => item.id !== id);
    if (filtered.length !== history.length) {
        await chrome.storage.local.set({ [HISTORY_KEY]: filtered });
    }
}

async function clearHistory() {
    await chrome.storage.local.set({ [HISTORY_KEY]: [] });
}