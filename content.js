document.addEventListener('copy', handleCopyOrCut, true);
document.addEventListener('cut', handleCopyOrCut, true);

function handleCopyOrCut(event) {
    const text = extractSelectedText(event);
    if (!text || text.trim() === '') {
        return;
    }
    try {
        chrome.runtime.sendMessage({
            type: 'clipboard-capture',
            payload: {
                content: text,
                url: location.href,
                title: document.title
            }
        });
    } catch (e) {
        // extension context invalidated
    }
}

function extractSelectedText(event) {
    const active = document.activeElement;

    if (active && active.tagName === 'INPUT') {
        if (active.type === 'password') {
            return '';
        }
        const start = active.selectionStart;
        const end = active.selectionEnd;
        if (typeof start === 'number' && typeof end === 'number' && end > start) {
            return active.value.slice(start, end);
        }
        return '';
    }

    if (active && active.tagName === 'TEXTAREA') {
        const start = active.selectionStart;
        const end = active.selectionEnd;
        if (typeof start === 'number' && typeof end === 'number' && end > start) {
            return active.value.slice(start, end);
        }
        return '';
    }

    const selection = window.getSelection();
    if (selection) {
        return selection.toString();
    }

    return '';
}
// [REMOVED] polling moved to offscreen document