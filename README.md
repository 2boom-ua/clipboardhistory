<div align="center">  
    <img src="https://github.com/2boom-ua/clipboardhistory/blob/main/icons/icon-128.png?raw=true" alt="" width="128" height="128">
</div>

# Clipboard History — Chrome Side Panel Extension

A lightweight Chrome extension that keeps a searchable history of the text you copy or cut in the browser and shows it in the browser's side panel. Everything is stored locally on your device — nothing is sent anywhere.

> **Note:** replace the name above with your final extension name (it is defined in `_locales/en/messages.json` as `extName`).

![Version](https://img.shields.io/badge/version-1.0.2-green.svg)

## Features

- **Automatic capture** — text copied or cut on any web page is saved to the history.
- **Side panel UI** — click the extension icon to open the history next to the page you are browsing.
- **Instant search** — filter entries as you type.
- **Filter by domain** — show only entries copied from a specific website.
- **One-click copy** — copy any entry back to the clipboard.
- **Full-text preview** — click an entry to open it in a modal with the full text and timestamp.
- **Delete / Clear all** — remove single entries or wipe the whole history (with confirmation).
- **Light & dark theme** — follows the system `prefers-color-scheme`.
- **Localization-ready** — all UI strings go through `chrome.i18n`.
- **Automatic cleanup** — old entries are removed in the background.

## Privacy

- All data is kept in `chrome.storage.local` on your machine.
- No servers, no analytics, no network requests.
- Text copied from `<input type="password">` fields is **never** captured.
- You can delete individual entries or clear everything at any time from the side panel.

> The content script runs on `http://*/*`, `https://*/*` and `file://*/*` (in all frames) in order to listen for `copy` / `cut` events. Be aware that anything you copy on those pages (except password fields) will be stored in the history.

## Limits

| Setting | Value | Defined in |
| --- | --- | --- |
| History retention | 7 days | `RETENTION_MS` in `background.js` |
| Max entries | 1000 | `MAX_ENTRIES` in `background.js` |
| Max length of one entry | 10 000 characters (longer text is truncated) | `MAX_CONTENT_LENGTH` in `background.js` |
| Cleanup interval | every 60 minutes | `CLEANUP_PERIOD_MINUTES` in `background.js` |

Consecutive identical copies are de-duplicated: the latest entry just gets its timestamp refreshed.

## Installation (from source)

1. Clone the repository:
   ```bash
   git clone https://github.com/<your-username>/<your-repo>.git
   ```
2. Open `chrome://extensions` in Chrome.
3. Enable **Developer mode** (top-right corner).
4. Click **Load unpacked** and select the project folder.
5. Pin the extension and click its icon to open the side panel.

**Requirements:** Chrome 116 or newer (Manifest V3 + Side Panel API).

## Usage

1. Copy or cut some text on any web page (`Ctrl/Cmd + C` / `Ctrl/Cmd + X`).
2. Click the extension icon to open the side panel.
3. Hover over an entry to reveal its actions:
   - **Domain filter** — show only entries from that website (click again to reset)
   - **Copy** — put the text back into your clipboard
   - **Delete** — remove the entry
4. Click an entry to see the full text in a modal.
5. Use **Clear all** to remove the whole history.

## Project structure

```
.
├── manifest.json        # Manifest V3 configuration
├── background.js        # Service worker: storage, de-duplication, retention, cleanup alarm
├── content.js           # Content script: listens for copy/cut and sends text to the background
├── sidepanel.html       # Side panel markup
├── sidepanel.css        # Side panel styles (light/dark theme)
├── sidepanel.js         # Side panel logic: rendering, search, filters, modals
├── icons/               # Extension icons (16/32/48/128 px) and UI icons (SVG)
└── _locales/
    └── en/messages.json # Localized strings
```

## How it works

1. `content.js` listens for `copy` and `cut` events (capture phase). It reads the selected text, including selections inside `<input>` and `<textarea>`, skips password fields, and sends the text with the page URL and title to the service worker.
2. `background.js` validates the payload, trims it to the length limit, de-duplicates it and saves it to `chrome.storage.local`. An hourly `chrome.alarms` alarm removes entries older than the retention period.
3. `sidepanel.js` loads the history, renders it, and live-updates through `chrome.storage.onChanged`.

## Permissions

| Permission | Why it is needed |
| --- | --- |
| `storage` | Store the clipboard history locally |
| `unlimitedStorage` | Avoid hitting the default storage quota |
| `sidePanel` | Display the history in the browser side panel |
| `alarms` | Schedule periodic cleanup of old entries |
| `clipboardWrite` | Copy entries back to the clipboard |
| `clipboardRead` | Reserved for reading the clipboard |

## Known limitations

- Only text is supported (no images or files).
- Only copy/cut events inside web pages are captured. Text placed in the clipboard programmatically (for example by a site's own "Copy" button using `navigator.clipboard.writeText`) or copied outside the browser is not recorded.
- Pages where content scripts cannot run (e.g. `chrome://` pages, the Chrome Web Store) are not supported.

## Localization

UI strings are loaded with `chrome.i18n`. To add a language, create `_locales/<lang>/messages.json` with the following keys:

`extName`, `extDescription`, `actionTitle`, `searchPlaceholder`, `clearAll`, `emptyState`, `domainFilterTooltip`, `domainFilterActiveTooltip`, `copyTooltip`, `deleteTooltip`, `copiedToast`, `closeTooltip`, `clearAllConfirm`, `confirmOk`, `confirmCancel`

## Contributing

Issues and pull requests are welcome. For larger changes, please open an issue first to discuss what you would like to change.

## License

Copyright © 2026 2boom.
