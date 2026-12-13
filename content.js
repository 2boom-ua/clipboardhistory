const MAX_HTML_LENGTH = 50000;

document.addEventListener('copy', handleCopyOrCut, true);
document.addEventListener('cut', handleCopyOrCut, true);

function handleCopyOrCut(event) {
    const text = extractSelectedText();
    if (!text || text.trim() === '') {
        return;
    }
    let html = '';
    try {
        html = extractSelectedHtml(event);
    } catch (e) {
        console.error('[clipboard-history] html extraction failed:', e);
    }
    // [CHANGED] avoid unhandled promise rejection when extension context is invalid
    if (chrome.runtime && chrome.runtime.id) {
        try {
            chrome.runtime.sendMessage({
                type: 'clipboard-capture',
                payload: {
                    content: text,
                    html: html,
                    url: location.href,
                    title: document.title
                }
            });
        } catch (e) {
            // extension context invalidated
        }
    }
}

function isTextField(el) {
    return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA');
}

function extractSelectedText() {
    const active = document.activeElement;

    if (isTextField(active)) {
        if (active.type === 'password') {
            return '';
        }
        const start = active.selectionStart;
        const end = active.selectionEnd;
        if (typeof start === 'number' && typeof end === 'number' && end > start) {
            return active.value.slice(start, end);
        }
        if (start === null) {
            // types like email/number do not expose selection offsets
            const selection = window.getSelection();
            return selection ? selection.toString() : '';
        }
        return '';
    }

    const selection = window.getSelection();
    return selection ? selection.toString() : '';
}

function extractSelectedHtml(event) {
    const active = document.activeElement;
    if (isTextField(active)) {
        return '';
    }

    // 1) HTML set by the page itself (rarely available in copy event)
    let html = '';
    try {
        if (event && event.clipboardData) {
            html = event.clipboardData.getData('text/html') || '';
        }
    } catch (e) {
        html = '';
    }

    // 2) HTML built from the current selection
    if (!html) {
        html = selectionToHtml();
    }

    if (!html || html.length > MAX_HTML_LENGTH) {
        // never cut markup in the middle of a tag
        return '';
    }
    return html;
}

function selectionToHtml() {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
        return '';
    }

    const container = document.createElement('div');
    // [CHANGED] sort ranges to keep document order when multiple ranges are selected
    const ranges = Array.from({ length: selection.rangeCount }, (_, i) => selection.getRangeAt(i));
    ranges.sort((a, b) => {
        if (a.compareBoundaryPoints(Range.START_TO_START, b) !== 0) {
            return a.compareBoundaryPoints(Range.START_TO_START, b);
        }
        return a.compareBoundaryPoints(Range.END_TO_END, b);
    });
    for (const range of ranges) {
        container.appendChild(range.cloneContents());
    }

    container.querySelectorAll('script, style, noscript, template, iframe, object, embed').forEach((el) => {
        el.remove();
    });

    // drop elements the page keeps hidden (tooltips, popups, collapsed blocks)
    container.querySelectorAll(
        '[hidden], [style*="display:none" i], [style*="display: none" i], ' +
        '[style*="visibility:hidden" i], [style*="visibility: hidden" i]'
    ).forEach((el) => {
        el.remove();
    });

    // make relative links and images absolute
    container.querySelectorAll('a[href]').forEach((el) => {
        try {
            el.setAttribute('href', new URL(el.getAttribute('href'), location.href).href);
        } catch (e) {
            el.removeAttribute('href');
        }
    });
    container.querySelectorAll('img[src]').forEach((el) => {
        try {
            el.setAttribute('src', new URL(el.getAttribute('src'), location.href).href);
        } catch (e) {
            el.removeAttribute('src');
        }
    });

    // plain text without any markup is not worth storing twice
    if (container.children.length === 0) {
        return '';
    }
    return container.innerHTML;
}
