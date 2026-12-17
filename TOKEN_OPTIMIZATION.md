# TOKEN_OPTIMIZATION.md — Sonora Personal Music Player

## 1. Discovered Skills & Tools
- **Hallmark Skill** (`C:\Users\yates\.gemini\config\skills\hallmark\SKILL.md`): Design quality floor (CSS tokens at `:root`, no `transition: all`, `overflow-x: clip`, `:focus-visible`, `prefers-reduced-motion: reduce`, no purple-to-blue gradients, no card-inside-card, no emoji icons, accessible contrast).
- **Available CLI Tools**: Node.js `v24.21.0`, npm `11.19.0`, Git `2.56.0.windows.4`, PowerShell.
- **Core Libraries**:
  - `react` + `react-dom` + `typescript` + `vite`: Fast modular SPA build.
  - `vite-plugin-pwa`: Workbox-powered Service Worker precaching all local assets for full offline operation.
  - `dexie`: IndexedDB wrapper for audio blobs, metadata, artwork blobs, playlists, queue, playback history, and settings.
  - `music-metadata`: Browser-compatible ID3/MP4/FLAC/Vorbis/WAV/AIFF metadata + embedded cover art extraction.
  - `fflate`: Streaming/fast local ZIP extraction & creation (no server upload).
  - `lucide-react`: Local SVG icon set (zero external font/CDN requests).
  - `vitest` + `@testing-library/react` + `fake-indexeddb`: Unit & integration tests.
  - `playwright`: Headless Chromium E2E, mobile viewport (Android/iPhone), and offline (`setOffline(true)`) verification.

## 2. Design Direction Selected
We evaluated three directions:
- **Direction A (Premium Minimal Music Player)**: Crisp dark obsidian surfaces, warm amber/copper accent, high-legibility system sans + monospace tabular numbers for track durations, generous spacing, zero visual clutter.
- **Direction B (Modern Audiophile Experience)**: Technical telemetry, VU meters, dense spec sheets. (Risk: feels like a DAW/utility on small phones.)
- **Direction C (Immersive Album-Centric)**: Full-bleed blurred album backgrounds and heavy glassmorphism. (Risk: contrast issues, battery/GPU drain on mobile, visual noise.)

**Selected: Direction A (Premium Minimal Music Player) with subtle Album-Art accenting in Now Playing.**
- Warm Obsidian Dark Theme (`#0B0C0F` canvas, `#13151A` surface, `#1B1E26` elevated surface, `#F2F0EC` primary text, `#9B9994` secondary text, `#E59838` warm amber accent) + optional Warm Paper Light Theme (`#F7F5F0` canvas, `#FFFFFF` surface, `#141518` text, `#B86B11` amber accent).
- Zero external fonts (uses crisp local system UI stack `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif` and tabular numerals) so 100% of typography works offline immediately.

## 3. Architectural Decisions
- **Local-First & Zero-Backend**: All audio blobs, artwork blobs, metadata, playlists, and settings live in IndexedDB (`SonoraDB` via Dexie). No external APIs, no CDNs, no telemetry.
- **Deduplicated Blob Storage**: Audio files are fingerprinted (`size + name + partial-hash` or `SHA-256` where supported) and stored in `audioBlobs` table; `tracks` reference `blobId` and preserve `folderPath` (relative directory hierarchy).
- **Platform-Adaptive Import Engine**:
  - **Direct Folder Import**: Uses `showDirectoryPicker()` (File System Access API) when available (Desktop Chrome/Edge, supported Android Chromium), with fallback to `<input type="file" webkitdirectory multiple>` when exposed, and clear guidance + Multi-File / ZIP fallback on iOS Safari where directory pickers are restricted.
  - **Multiple Song Import**: `<input type="file" multiple accept="audio/*,.mp3,.flac,.wav,.m4a,.aac,.ogg,.opus,.aiff">` (works on Android, iPhone Files/iCloud Drive, Desktop).
  - **ZIP Folder Import**: `fflate` local extraction with zip-bomb/size guardrails, nested folder preservation, and cancellation.
- **Audio Engine**: Singleton `HTMLAudioElement` controller + Web Audio API `AnalyserNode` (optional visualizer) + 5-band `BiquadFilterNode` EQ (when Web Audio graph is enabled, with safe fallback to direct `HTMLAudioElement` if needed) + `MediaSession` API metadata & lock-screen handlers + Sleep Timer + Playback Speed + Queue persistence.

## 4. Token-Efficient Execution Rules
- Batch file reads/writes in parallel.
- Run `npm run typecheck`, `npm test`, `npm run build`, and Playwright E2E after each major milestone.
- Fix root causes directly rather than adding workarounds.
