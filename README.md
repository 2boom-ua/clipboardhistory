<div align="center">  
    <img src="https://github.com/2boom-ua/clipboardhistory/blob/main/icons/icon_128.png?raw=true" alt="" width="128" height="128">
</div>

# Clipboard History — Chromium Side Panel Extension

A lightweight extension for Chromium-based browsers (Chrome, Edge, Brave, Opera) that keeps a searchable history of the text you copy or cut in the browser and shows it in the browser's side panel. Everything is stored locally on your device — nothing is sent anywhere.

> **Note:** replace the name above with your final extension name (it is defined in `_locales/en/messages.json` as `extName`).

![Version](https://img.shields.io/badge/version-1.0.5-green.svg)

## Features

- **Automatic capture** — text copied or cut on any web page is saved to the history.
- **Formatting is preserved** — bold, lists, links and tables are saved and shown in the list and in the preview. Copying an entry back puts both plain text and formatted HTML into the clipboard.
- **Side panel UI** — click the extension icon to open the history next to the page you are browsing.
- **Instant search** — filter entries as you type.
- **Filter by domain** — show only entries copied from a specific website.
- **Site icons** — the website icon is shown next to the domain (taken from the browser's own cache, no extra network requests).
- **One-click copy** — copy any entry back to the clipboard.
- **Full-text preview** — click an entry (or press Enter on it) to open it in a modal with the full content and timestamp.
- **Delete / Clear all** — remove single entries or wipe the whole history (with confirmation).
- **Keyboard friendly** — entries and actions are reachable with Tab, modals keep the focus inside and return it on close.
- **Light & dark theme** — follows the system `prefers-color-scheme`.
- **Localization** — English and Ukrainian, chosen automatically from the browser language; time format follows system settings.
- **Automatic cleanup** — old entries are removed in the background and every time the panel is opened.

## Privacy

- All data is kept in `chrome.storage.local` on your machine.
- No servers, no analytics, no network requests.
- Text copied from `<input type="password">` fields is **never** captured.
- You can delete individual entries or clear everything at any time from the side panel.
- The extension does not run in incognito windows (default browser behavior).

> The content script runs on `http://*/*`, `https://*/*` and `file://*/*` (in all frames) in order to listen for `copy` / `cut` events. Be aware that anything you copy on those pages (except password fields) will be stored in the history. For `file://` pages, enable **Allow access to file URLs** in the extension settings.

## Limits and rules

| Setting | Value | Defined in |
| --- | --- | --- |
| History retention | 7 days | `RETENTION_MS` in `background.js` |
| Max entries | 1000 | `MAX_ENTRIES` in `background.js` |
| Max length of one entry | 10 000 characters (longer text is truncated) | `MAX_CONTENT_LENGTH` in `background.js` |
| Max size of saved formatting | 50 000 characters (if larger, the entry keeps plain text only) | `MAX_HTML_LENGTH` in `background.js` and `content.js` |
| Minimum length | 2 words (a single word or letter is not saved) | `MIN_WORDS` in `background.js` |
| Cleanup interval | every 60 minutes and on panel open | `CLEANUP_PERIOD_MINUTES` in `background.js` |

Consecutive identical copies are de-duplicated: the latest entry just gets its timestamp refreshed.

## Installation (from source)

1. Clone the repository:
   ```bash
   git clone https://github.com/<your-username>/<your-repo>.git
   ```
2. Open the extensions page of your browser (`chrome://extensions`, `edge://extensions`, `brave://extensions` or `opera://extensions`).
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the project folder.
5. Pin the extension and click its icon to open the side panel.

**Requirements:** a Chromium-based browser version 116 or newer (Manifest V3 + Side Panel API).

## Usage

1. Copy or cut some text on any web page (`Ctrl/Cmd + C` / `Ctrl/Cmd + X`).
2. Click the extension icon to open the side panel.
3. Hover over an entry (or focus it with Tab) to reveal its actions:
   - **Domain filter** — show only entries from that website (click again to reset)
   - **Copy** — put the text back into your clipboard
   - **Delete** — remove the entry
4. Click an entry (or press Enter) to see the full content in a modal.
5. Use **Clear all** to remove the whole history.

## Project structure

```
.
├── manifest.json        # Manifest V3 configuration
├── background.js        # Service worker: queued storage writes, de-duplication, retention, cleanup alarm
├── content.js           # Content script: listens for copy/cut, collects text and formatting, sends them to the background
├── sidepanel.html       # Side panel markup
├── sidepanel.css        # Side panel styles (light/dark theme)
├── sidepanel.js         # Side panel logic: rendering, search, filters, modals, HTML sanitizer
├── icons/               # Extension icons (16/32/48/128 px) and UI icons (SVG)
└── _locales/
    ├── en/messages.json # English strings (default)
    └── uk/messages.json # Ukrainian strings
```

## How it works

1. `content.js` listens for `copy` and `cut` events (capture phase). It reads the selected text, including selections inside `<input>` and `<textarea>`, skips password fields, builds the formatted HTML from the selection (scripts, styles and embedded content are removed, links and images are made absolute) and sends everything with the page URL and title to the service worker.
2. `background.js` validates the payload, skips entries with fewer than two words, trims them to the length limit, de-duplicates and saves them to `chrome.storage.local`. All changes to the history (adding, deleting, clearing, cleanup) go through a single queue in the service worker, so they cannot overwrite each other. An hourly `chrome.alarms` alarm and every panel opening remove entries older than the retention period.
3. `sidepanel.js` loads the history, renders it, and live-updates through `chrome.storage.onChanged`. Saved HTML is sanitized before it is displayed: only a safe set of tags and attributes is kept, links open in a new tab.

## Permissions

| Permission | Why it is needed |
| --- | --- |
| `storage` | Store the clipboard history locally |
| `unlimitedStorage` | Avoid hitting the default storage quota |
| `sidePanel` | Display the history in the browser side panel |
| `alarms` | Schedule periodic cleanup of old entries |
| `clipboardWrite` | Copy entries back to the clipboard |
| `favicon` | Show website icons from the browser's cache |

## Known limitations

- Only text is supported (no images or files). Formatting is limited to structure (bold, lists, links, tables); colors and fonts are not kept.
- Only copy/cut events inside web pages are captured. Text placed in the clipboard programmatically (for example by a site's own "Copy" button using `navigator.clipboard.writeText`), by other extensions, or copied outside the browser is not recorded.
- Text copied from a password manager is stored like any other text (it cannot be told apart from ordinary copying).
- Site icons are shown only for sites the browser already has cached; otherwise the icon is hidden.
- Pages where content scripts cannot run (e.g. `chrome://`, `edge://`, `brave://`, `opera://` pages, the web store, the built-in PDF viewer) are not supported.

## Localization

UI strings are loaded with `chrome.i18n`. To add a language, create `_locales/<lang>/messages.json` with the following keys:

`extName`, `extDescription`, `actionTitle`, `searchPlaceholder`, `clearAll`, `clearAllConfirm`, `emptyState`, `noResults`, `domainFilterTooltip`, `domainFilterActiveTooltip`, `copyTooltip`, `deleteTooltip`, `copiedToast`, `closeTooltip`, `confirmOk`, `confirmCancel`

## Contributing

Issues and pull requests are welcome. For larger changes, please open an issue first to discuss what you would like to change.

## License

Copyright © 2026 2boom.
