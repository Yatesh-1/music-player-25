# Sonora — Personal Offline-First Music Player

Sonora is a responsive, offline-first personal music player website built with React, TypeScript, Vite, Dexie (IndexedDB), `music-metadata`, `fflate`, and `vite-plugin-pwa` (Workbox).

## Key Features

- **100% Local-First & Private**: No accounts, no cloud uploads, no external CDNs, no external fonts, and no analytics.
- **Unified Mobile & Desktop Import**:
  - **Import Folder**: Uses `showDirectoryPicker()` (File System Access API) where supported (Desktop Chromium, supported Android browsers) with `webkitdirectory` fallback, preserving nested folder hierarchies.
  - **Select Multiple Songs**: Native multi-file document picker (works across Android, iPhone/iPad Files & downloaded iCloud Drive, and Desktop).
  - **Import ZIP Archive**: Local browser-side extraction via `fflate` with zip-bomb/size guardrails, nested folder preservation, and cancellation.
- **Music Library & Playlists**:
  - All Songs, Albums, Artists, Genres, Favourites, Recently Played, Recently Added, and **Folder View**.
  - Custom playlists (create, rename, delete, reorder, play, shuffle) + Smart Playlists (Most Played, Recently Added, Lossless Audio).
  - Local metadata & artwork editor (non-destructive; never modifies original audio files).
- **Audio Engine & Controls**:
  - Play/pause, previous/next, seek scrubber, volume/mute, shuffle, repeat (`off` / `all` / `one`), playback speed (`0.75x`–`2.0x`), sleep timer, queue management, 5-band equalizer, and optional frequency visualizer.
  - `MediaSession` API integration for lock-screen and notification media controls where supported.
- **Offline PWA & Storage Management**:
  - Workbox Service Worker precaches all application shell assets.
  - IndexedDB storage stats, persistent storage request, metadata/playlist JSON backup & restore, and full audio library ZIP backup & restore.

## Platform & Browser Limitations

- **iPhone / iPad (iOS Safari & iOS PWA)**: Apple's WebKit/Safari restricts recursive directory pickers (`showDirectoryPicker` / `webkitdirectory`). Sonora detects this automatically and guides iOS users to **Select Multiple Songs** via the Files app or **Import ZIP** for entire folders.
- **Background & Lock-Screen Playback**: Controlled by OS/browser media policies. `HTMLAudioElement` + `MediaSession` API provides lock-screen controls on supported Android Chrome, Desktop, and iOS Safari, though iOS Safari may suspend Web Audio API (`AudioContext`) when locked if the 5-band EQ is enabled.
- **Codec Support**: Browser playback depends on native decoder support (e.g., MP3/WAV/AAC/M4A are broadly supported; FLAC/OGG/OPUS/AIFF vary by browser/OS). Sonora detects codec playability via `HTMLAudioElement.canPlayType()` and warns clearly if a track cannot be decoded.

## Running Locally

```bash
npm install
npm run dev
```

## Production Build & Tests

```bash
npm run typecheck
npm test
npm run build
npm run preview
npm run test:e2e
```
