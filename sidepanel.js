const HISTORY_KEY = 'history';
const TOAST_DURATION_MS = 1500;

const listEl = document.getElementById('list');
const searchEl = document.getElementById('search');
const clearAllEl = document.getElementById('clear-all');
const emptyEl = document.getElementById('empty-state');
const toastEl = document.getElementById('toast');
const modalOverlay = document.getElementById('modalOverlay');
const modalClose = document.getElementById('modalClose');
const modalText = document.getElementById('modalText');
const modalMeta = document.getElementById('modalMeta');
const modalCopy = document.getElementById('modalCopy');

const confirmOverlay = document.getElementById('confirmOverlay');
const confirmText = document.getElementById('confirmText');
const confirmOk = document.getElementById('confirmOk');
const confirmCancel = document.getElementById('confirmCancel');

let allEntries = [];
let toastTimer = null;
let currentDomainFilter = null;

function applyI18n() {
    document.querySelectorAll('[data-i18n]').forEach((el) => {
        const key = el.getAttribute('data-i18n');
        el.textContent = chrome.i18n.getMessage(key);
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
        const key = el.getAttribute('data-i18n-placeholder');
        el.placeholder = chrome.i18n.getMessage(key);
    });
}

function formatTime(ts) {
    return new Intl.DateTimeFormat(undefined, {
        dateStyle: 'short',
        timeStyle: 'short'
    }).format(new Date(ts));
}

function getDomain(url) {
    if (!url) {
        return '';
    }
    try {
        return new URL(url).hostname;
    } catch (e) {
        return '';
    }
}

function buildEntryElement(entry) {
    const li = document.createElement('li');
    li.dataset.id = entry.id;

    const contentEl = document.createElement('div');
    contentEl.className = 'entry-content';
    contentEl.textContent = entry.content;

    const metaEl = document.createElement('div');
    metaEl.className = 'entry-meta';
    metaEl.textContent = formatTime(entry.ts) + ' · ' + getDomain(entry.url);

    const actionsEl = document.createElement('div');
    actionsEl.className = 'entry-actions';

    const domain = getDomain(entry.url);
    const domainBtn = document.createElement('button');
    domainBtn.type = 'button';
    const isActive = currentDomainFilter === domain;
    domainBtn.dataset.tooltip = chrome.i18n.getMessage(isActive ? 'domainFilterActiveTooltip' : 'domainFilterTooltip');
    domainBtn.setAttribute('aria-label', domainBtn.dataset.tooltip);

    const domainImg = document.createElement('img');
    domainImg.src = isActive ? '/icons/domain-active.svg' : '/icons/domain.svg';
    domainImg.alt = '';
    domainImg.style.filter = 'var(--button-icon-filter)';
    domainBtn.appendChild(domainImg);
    if (isActive) {
        domainBtn.classList.add('active');
    }
    domainBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (currentDomainFilter === domain) {
            currentDomainFilter = null;
        } else {
            currentDomainFilter = domain;
        }
        render();
    });

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.dataset.tooltip = chrome.i18n.getMessage('copyTooltip');
    copyBtn.setAttribute('aria-label', chrome.i18n.getMessage('copyTooltip'));
    
    const copyImg = document.createElement('img');
    copyImg.src = '/icons/copy.svg';
    copyImg.alt = '';
    copyBtn.appendChild(copyImg);
    copyBtn.addEventListener('click', () => {
        copyEntry(entry);
    });

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.dataset.tooltip = chrome.i18n.getMessage('deleteTooltip');
    deleteBtn.setAttribute('aria-label', chrome.i18n.getMessage('deleteTooltip'));

    const deleteImg = document.createElement('img');
    deleteImg.src = '/icons/delete.svg';
    deleteImg.alt = '';
    deleteBtn.appendChild(deleteImg);
    deleteBtn.addEventListener('click', () => {
        deleteEntry(entry.id);
    });

    actionsEl.appendChild(domainBtn);
    actionsEl.appendChild(copyBtn);
    actionsEl.appendChild(deleteBtn);

    const textContainer = document.createElement('div');
    textContainer.className = 'entry-text';
    textContainer.appendChild(contentEl);
    textContainer.appendChild(metaEl);
    textContainer.addEventListener('click', () => {
        openModal(entry);
    });

    li.appendChild(textContainer);
    li.appendChild(actionsEl);

    return li;
}

function render() {
    const query = searchEl.value.toLowerCase();
    let filtered = allEntries;
    if (currentDomainFilter) {
        filtered = filtered.filter((item) => getDomain(item.url) === currentDomainFilter);
    }
    if (query) {
        filtered = filtered.filter((item) => item.content.toLowerCase().includes(query));
    }

    listEl.textContent = '';

    if (filtered.length === 0) {
        emptyEl.hidden = false;
    } else {
        emptyEl.hidden = true;
        const frag = document.createDocumentFragment();
        filtered.forEach((entry) => {
            frag.appendChild(buildEntryElement(entry));
        });
        listEl.appendChild(frag);
    }
}

async function loadHistory() {
    const stored = await chrome.storage.local.get(HISTORY_KEY);
    allEntries = Array.isArray(stored[HISTORY_KEY]) ? stored[HISTORY_KEY] : [];
    render();
}

async function copyEntry(entry) {
    try {
        await navigator.clipboard.writeText(entry.content);
    } catch (e) {
        const ta = document.createElement('textarea');
        ta.value = entry.content;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
    }
    showToast();
}

async function deleteEntry(id) {
    const stored = await chrome.storage.local.get(HISTORY_KEY);
    let history = Array.isArray(stored[HISTORY_KEY]) ? stored[HISTORY_KEY] : [];
    history = history.filter((item) => item.id !== id);
    await chrome.storage.local.set({ [HISTORY_KEY]: history });
}

async function clearAll() {
    const confirmed = await showConfirmDialog(chrome.i18n.getMessage('clearAllConfirm'));
    if (!confirmed) {
        return;
    }
    await chrome.storage.local.set({ [HISTORY_KEY]: [] });
}

function showToast() {
    toastEl.textContent = chrome.i18n.getMessage('copiedToast');
    toastEl.classList.add('show');
    if (toastTimer) {
        clearTimeout(toastTimer);
    }
    toastTimer = setTimeout(() => {
        toastEl.classList.remove('show');
        toastTimer = null;
    }, TOAST_DURATION_MS);
}

let modalEntry = null;

function openModal(entry) {
    modalEntry = entry;
    modalText.textContent = entry.content;
    modalMeta.textContent = formatTime(entry.ts) + ' · ' + getDomain(entry.url);
    modalOverlay.hidden = false;
    modalClose.focus();
}

function closeModal() {
    modalEntry = null;
    modalOverlay.hidden = true;
}

modalClose.addEventListener('click', closeModal);
modalOverlay.addEventListener('click', (e) => {
    if (e.target === modalOverlay) {
        closeModal();
    }
});
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modalOverlay.hidden) {
        closeModal();
    }
});
modalCopy.addEventListener('click', () => {
    if (modalEntry) {
        copyEntry(modalEntry);
    }
});

function showConfirmDialog(message) {
    return new Promise((resolve) => {
        confirmText.textContent = message;
        confirmOverlay.hidden = false;
        confirmCancel.focus();

        function cleanup() {
            confirmOverlay.hidden = true;
            confirmOk.removeEventListener('click', onOk);
            confirmCancel.removeEventListener('click', onCancel);
            confirmOverlay.removeEventListener('click', onOverlay);
            document.removeEventListener('keydown', onKey);
        }

        function onOk() {
            cleanup();
            resolve(true);
        }

        function onCancel() {
            cleanup();
            resolve(false);
        }

        function onOverlay(e) {
            if (e.target === confirmOverlay) {
                onCancel();
            }
        }

        function onKey(e) {
            if (e.key === 'Escape') {
                onCancel();
            }
        }

        confirmOk.addEventListener('click', onOk);
        confirmCancel.addEventListener('click', onCancel);
        confirmOverlay.addEventListener('click', onOverlay);
        document.addEventListener('keydown', onKey);
    });
}

chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[HISTORY_KEY]) {
        const next = changes[HISTORY_KEY].newValue;
        allEntries = Array.isArray(next) ? next : [];
        render();
    }
});

searchEl.addEventListener('input', render);

const clearSearchBtn = document.getElementById('clearSearchBtn');

function updateClearSearchVisibility() {
    if (searchEl.value) {
        clearSearchBtn.classList.add('visible');
    } else {
        clearSearchBtn.classList.remove('visible');
    }
}

searchEl.addEventListener('input', updateClearSearchVisibility);
clearSearchBtn.addEventListener('click', () => {
    searchEl.value = '';
    updateClearSearchVisibility();
    render();
});
updateClearSearchVisibility();
clearAllEl.addEventListener('click', clearAll);

applyI18n();
loadHistory();
modalCopy.setAttribute('aria-label', chrome.i18n.getMessage('copyTooltip'));
modalCopy.setAttribute('data-tooltip', chrome.i18n.getMessage('copyTooltip'));
modalClose.setAttribute('aria-label', chrome.i18n.getMessage('closeTooltip'));

confirmOk.textContent = chrome.i18n.getMessage('confirmOk');
confirmCancel.textContent = chrome.i18n.getMessage('confirmCancel');