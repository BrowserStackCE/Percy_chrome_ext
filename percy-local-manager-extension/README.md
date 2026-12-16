# Percy Chrome Extension

A browser-state capture client for the local Percy Go backend.
It captures browser state and workflows, stores the Percy token in Chrome
extension storage, and sends capture/build requests to the local backend. The
backend—not the extension—invokes Percy CLI and manages Percy build lifecycle.

```
Chrome Extension → HTTP (localhost:4321) → Go Backend → Percy CLI → Percy Cloud
```

## Folder structure

```
src/
├── popup/          # Popup entry point (main.tsx, Popup.tsx, popup.css)
├── components/     # Presentational React components
├── hooks/          # Reusable hooks (connection status, queue, capture, finalize)
├── services/       # DOM capture (chrome.scripting) + backend API client
├── types/          # Shared TypeScript types
└── utils/          # Constants and small formatting helpers
```

## Setup

```bash
npm install
npm run build
```

This produces a `dist/` folder ready to load as an unpacked extension.

## Load into Chrome

1. Go to `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked**
4. Select the `dist/` folder

## Changing the UI

| To change...                                              | Edit this file                                    |
|-------------------------------------------------------------|--------------------------------------------------|
| Colors, spacing, fonts, general look and feel                | `src/popup/popup.css`                             |
| Popup layout / which sections appear and in what order        | `src/popup/Popup.tsx`                             |
| Connection status text/indicator ("Backend Connected", etc.)  | `src/components/ConnectionStatus.tsx`             |
| Queue count display                                            | `src/components/QueueCount.tsx`                   |
| Capture Snapshot button, name input, "✓ Snapshot Saved"        | `src/components/CaptureSnapshotPanel.tsx`         |
| Finalize Build button, "Build Finished", "Open Percy Build"    | `src/components/FinalizeBuildPanel.tsx`           |
| Popup title, page `<head>`                                     | `index.html`                                      |
| Extension icon images                                           | `public/icons/icon16.png`, `icon48.png`, `icon128.png` |
| Extension name/description shown in Chrome                     | `public/manifest.json`                            |

None of these files touch `src/services/` or `src/hooks/` — those hold the
backend communication and capture logic, so UI changes here won't affect how
the extension talks to the Go backend.

## Backend contract

The extension assumes a Go backend running at `http://localhost:4321` with:

- `POST /snapshots` — `{ name, url, dom, viewportWidth, viewportHeight }`
- `GET /snapshots` — returns an array, used for the queue count
- `DELETE /snapshots`
- `POST /build/finalize` — returns `{ buildId, buildUrl }`
- `GET /health` — used for the connection status indicator

## What this extension does NOT do

- No Percy CLI invocation
- No Percy binary download
- No build lifecycle logic (starting/stopping Percy, upload sequencing)

The extension sends the Percy token with build requests; it does not invoke or
manage Percy CLI itself. The Go backend handles build execution and upload.