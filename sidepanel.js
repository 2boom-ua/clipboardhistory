const HISTORY_KEY = 'history';
const TOAST_DURATION_MS = 1500;
const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

const ALLOWED_TAGS = ['B','I','U','S','STRONG','EM','P','BR','UL','OL','LI','A','CODE','PRE','BLOCKQUOTE','H1','H2','H3','H4','H5','H6','SPAN','DIV','TABLE','THEAD','TBODY','TR','TD','TH','IMG'];
const ALLOWED_ATTRS = {
    'A': ['href', 'title'],
    'IMG': ['src', 'alt', 'title']
};
const REMOVE_TAGS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'IFRAME', 'OBJECT', 'EMBED',
    'LINK', 'META', 'TITLE', 'SVG', 'CANVAS', 'AUDIO', 'VIDEO'
]);

function sanitizeHtml(html) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    walkAndSanitize(doc.body);
    return doc.body.innerHTML;
}

function walkAndSanitize(node) {
    const children = Array.from(node.childNodes);
    for (const child of children) {
        if (child.nodeType === Node.COMMENT_NODE) {
            child.remove();
            continue;
        }
        if (child.nodeType !== Node.ELEMENT_NODE) {
            continue;
        }
        const tag = child.tagName.toUpperCase();

        if (REMOVE_TAGS.has(tag)) {
            child.remove();
            continue;
        }

        if (ALLOWED_TAGS.indexOf(tag) === -1) {
            // unknown tag: keep its (sanitized) content, drop the tag itself
            walkAndSanitize(child);
            while (child.firstChild) {
                node.insertBefore(child.firstChild, child);
            }
            child.remove();
            continue;
        }

        const allowed = ALLOWED_ATTRS[tag] || [];
        for (const attr of Array.from(child.attributes)) {
            if (allowed.indexOf(attr.name) === -1) {
                child.removeAttribute(attr.name);
            } else if (attr.name === 'href' || attr.name === 'src') {
                const val = attr.value.trim().toLowerCase();
                if (!(val.startsWith('http://') || val.startsWith('https://') || val.startsWith('mailto:') || val.startsWith('data:image/'))) {
                    child.removeAttribute(attr.name);
                }
            }
        }
        if (tag === 'A' && child.hasAttribute('href')) {
            child.setAttribute('target', '_blank');
            child.setAttribute('rel', 'noopener noreferrer');
        }
        walkAndSanitize(child);
    }
}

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

const htmlCache = new Map();

function getSanitized(entry) {
    let value = htmlCache.get(entry.id);
    if (value === undefined) {
        value = sanitizeHtml(entry.html);
        htmlCache.set(entry.id, value);
    }
    return value;
}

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

function getFaviconUrl(pageUrl) {
    if (!pageUrl || !/^https?:/i.test(pageUrl)) {
        return '';
    }
    const url = new URL(chrome.runtime.getURL('/_favicon/'));
    url.searchParams.set('pageUrl', pageUrl);
    url.searchParams.set('size', '32');
    return url.toString();
}

function renderMeta(container, entry) {
    container.textContent = '';
    const domainText = getDomain(entry.url);

    const timeSpan = document.createElement('span');
    timeSpan.textContent = formatTime(entry.ts) + (domainText ? ' ·' : '');
    container.appendChild(timeSpan);

    const faviconSrc = getFaviconUrl(entry.url);
    if (faviconSrc) {
        const faviconImg = document.createElement('img');
        faviconImg.className = 'entry-favicon';
        faviconImg.alt = '';
        faviconImg.src = faviconSrc;
        faviconImg.addEventListener('error', () => {
            faviconImg.remove();
        });
        container.appendChild(faviconImg);
    }

    if (domainText) {
        const domainSpan = document.createElement('span');
        domainSpan.textContent = domainText;
        container.appendChild(domainSpan);
    }
}

function buildEntryElement(entry) {
    const li = document.createElement('li');
    li.dataset.id = entry.id;

    const contentEl = document.createElement('div');
    contentEl.className = 'entry-content';
    if (entry.html) {
        contentEl.classList.add('rich');
        contentEl.innerHTML = getSanitized(entry);
    } else {
        contentEl.textContent = entry.content;
    }

    const metaEl = document.createElement('div');
    metaEl.className = 'entry-meta';
    
    // [CHANGED] removed dead code; renderMeta builds the timeSpan itself
    renderMeta(metaEl, entry);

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

    if (domain) {
        actionsEl.appendChild(domainBtn);
    }
    actionsEl.appendChild(copyBtn);
    actionsEl.appendChild(deleteBtn);

    const textContainer = document.createElement('div');
    textContainer.className = 'entry-text';
    textContainer.appendChild(contentEl);
    textContainer.appendChild(metaEl);
    textContainer.tabIndex = 0;
    textContainer.setAttribute('role', 'button');
    textContainer.setAttribute('aria-haspopup', 'dialog');
    textContainer.addEventListener('click', () => {
        openModal(entry);
    });
    textContainer.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openModal(entry);
        }
    });

    li.appendChild(textContainer);
    li.appendChild(actionsEl);

    return li;
}

function render() {
    const query = searchEl.value.toLowerCase();
    const alive = allEntries.filter((item) => Date.now() - item.ts <= RETENTION_MS);
    let filtered = alive;
    if (currentDomainFilter) {
        filtered = filtered.filter((item) => getDomain(item.url) === currentDomainFilter);
    }
    if (query) {
        // [CHANGED] search also matches url and title
        filtered = filtered.filter((item) => {
            if (item.content.toLowerCase().includes(query)) {
                return true;
            }
            if (typeof item.url === 'string' && item.url.toLowerCase().includes(query)) {
                return true;
            }
            if (typeof item.title === 'string' && item.title.toLowerCase().includes(query)) {
                return true;
            }
            return false;
        });
    }

    listEl.textContent = '';

    if (filtered.length === 0) {
        emptyEl.textContent = chrome.i18n.getMessage(alive.length === 0 ? 'emptyState' : 'noResults');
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
        if (entry.html) {
            const sanitized = sanitizeHtml(entry.html);
            const item = new ClipboardItem({
                'text/plain': new Blob([entry.content], { type: 'text/plain' }),
                'text/html': new Blob([sanitized], { type: 'text/html' })
            });
            await navigator.clipboard.write([item]);
        } else {
            await navigator.clipboard.writeText(entry.content);
        }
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
    htmlCache.delete(id);
    await chrome.runtime.sendMessage({ type: 'delete-entry', id: id });
}

async function clearAll() {
    const confirmed = await showConfirmDialog(chrome.i18n.getMessage('clearAllConfirm'));
    if (!confirmed) {
        return;
    }
    // [CHANGED] removed duplicate htmlCache.clear()
    htmlCache.clear();
    await chrome.runtime.sendMessage({ type: 'clear-all' });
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
let lastFocused = null;

function getFocusable(container) {
    return Array.from(
        container.querySelectorAll('button, [href], input, [tabindex]:not([tabindex="-1"])')
    ).filter((el) => !el.disabled && el.getClientRects().length > 0);
}

function trapFocus(e) {
    if (e.key !== 'Tab') {
        return;
    }
    let overlay = null;
    if (!confirmOverlay.hidden) {
        overlay = confirmOverlay;
    } else if (!modalOverlay.hidden) {
        overlay = modalOverlay;
    }
    if (!overlay) {
        return;
    }
    const items = getFocusable(overlay);
    if (items.length === 0) {
        e.preventDefault();
        return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    if (!overlay.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
    } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
    }
}

document.addEventListener('keydown', trapFocus);

function openModal(entry) {
    modalEntry = entry;
    if (entry.html) {
        modalText.classList.add('rich');
        modalText.innerHTML = getSanitized(entry);
    } else {
        modalText.classList.remove('rich');
        modalText.textContent = entry.content;
    }
    renderMeta(modalMeta, entry);
    lastFocused = document.activeElement;
    modalOverlay.hidden = false;
    modalClose.focus();
}

function closeModal() {
    modalEntry = null;
    modalOverlay.hidden = true;
    if (lastFocused && document.contains(lastFocused)) {
        lastFocused.focus();
    }
    lastFocused = null;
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
        const previousFocus = document.activeElement;
        confirmText.textContent = message;
        confirmOverlay.hidden = false;
        confirmCancel.focus();

        function cleanup() {
            confirmOverlay.hidden = true;
            if (previousFocus && document.contains(previousFocus)) {
                previousFocus.focus();
            }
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
        // [CHANGED] invalidate HTML cache when history changes
        htmlCache.clear();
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

document.documentElement.lang = chrome.i18n.getUILanguage();
applyI18n();
loadHistory();
chrome.runtime.sendMessage({ type: 'cleanup' }).catch(() => {});
modalCopy.setAttribute('aria-label', chrome.i18n.getMessage('copyTooltip'));
modalCopy.setAttribute('data-tooltip', chrome.i18n.getMessage('copyTooltip'));
modalClose.setAttribute('aria-label', chrome.i18n.getMessage('closeTooltip'));

confirmOk.textContent = chrome.i18n.getMessage('confirmOk');
confirmCancel.textContent = chrome.i18n.getMessage('confirmCancel');