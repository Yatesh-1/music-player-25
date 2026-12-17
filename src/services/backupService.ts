import { unzip, zip } from 'fflate';
import { db, getOrCreateSettings } from '../db/database';
import type { AppSettings, Playlist, Track } from '../types/music';
import { readBlobAsArrayBuffer } from '../utils/fingerprint';

export interface MetadataBackupPayload {
  version: 1;
  type: 'sonora-metadata-backup';
  exportedAt: number;
  playlists: Playlist[];
  settings: AppSettings;
  trackOverrides: Array<{
    fingerprint: string;
    title: string;
    artist: string;
    album: string;
    genre: string;
    isFavourite: boolean;
    playCount: number;
  }>;
}

export async function exportMetadataBackup(): Promise<Blob> {
  const [tracks, playlists, settings] = await Promise.all([
    db.tracks.toArray(),
    db.playlists.toArray(),
    getOrCreateSettings(),
  ]);

  const payload: MetadataBackupPayload = {
    version: 1,
    type: 'sonora-metadata-backup',
    exportedAt: Date.now(),
    playlists,
    settings,
    trackOverrides: tracks.map((t) => ({
      fingerprint: t.fingerprint,
      title: t.title,
      artist: t.artist,
      album: t.album,
      genre: t.genre,
      isFavourite: t.isFavourite,
      playCount: t.playCount,
    })),
  };

  return new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
}

export async function restoreMetadataBackup(file: File): Promise<{
  playlistsRestored: number;
  tracksUpdated: number;
}> {
  const text =
    typeof file.text === 'function'
      ? await file.text()
      : new TextDecoder().decode(await readBlobAsArrayBuffer(file));
  const parsed = JSON.parse(text) as MetadataBackupPayload;

  if (parsed?.type !== 'sonora-metadata-backup' || parsed.version !== 1) {
    throw new Error('Invalid Sonora metadata backup file.');
  }

  let tracksUpdated = 0;
  let playlistsRestored = 0;

  const existingTracks = await db.tracks.toArray();
  const byFingerprint = new Map<string, Track>();
  for (const t of existingTracks) {
    byFingerprint.set(t.fingerprint, t);
  }

  await db.transaction('rw', [db.tracks, db.playlists, db.settings], async () => {
    for (const ov of parsed.trackOverrides || []) {
      const match = byFingerprint.get(ov.fingerprint);
      if (match) {
        await db.tracks.update(match.id, {
          title: ov.title,
          artist: ov.artist,
          album: ov.album,
          genre: ov.genre,
          isFavourite: ov.isFavourite,
          playCount: Math.max(match.playCount, ov.playCount || 0),
        });
        tracksUpdated++;
      }
    }

    const existingPlaylists = await db.playlists.toArray();
    const existingPlIds = new Set(existingPlaylists.map((p) => p.id));

    for (const pl of parsed.playlists || []) {
      if (!existingPlIds.has(pl.id)) {
        await db.playlists.put(pl);
        playlistsRestored++;
      }
    }

    if (parsed.settings) {
      await db.settings.put({ ...parsed.settings, id: 'default' });
    }
  });

  return { playlistsRestored, tracksUpdated };
}

async function recordToUint8Array(data: ArrayBuffer | Blob): Promise<Uint8Array> {
  if (data instanceof ArrayBuffer) {
    return new Uint8Array(data);
  }
  if (ArrayBuffer.isView(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  if (typeof (data as Blob).arrayBuffer === 'function') {
    return new Uint8Array(await (data as Blob).arrayBuffer());
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error || new Error('Failed to read blob'));
    reader.readAsArrayBuffer(data as Blob);
  });
}

export async function exportFullAudioBackupZip(): Promise<Blob> {
  const [tracks, blobs, playlists, settings] = await Promise.all([
    db.tracks.toArray(),
    db.audioBlobs.toArray(),
    db.playlists.toArray(),
    getOrCreateSettings(),
  ]);

  const blobMap = new Map(blobs.map((b) => [b.id, b.blob]));
  const files: Record<string, Uint8Array> = {};

  const manifest = {
    version: 1,
    type: 'sonora-full-backup',
    exportedAt: Date.now(),
    playlists,
    settings,
    tracks,
  };

  files['sonora-manifest.json'] = new TextEncoder().encode(JSON.stringify(manifest, null, 2));

  for (const track of tracks) {
    const blob = blobMap.get(track.blobId);
    if (!blob) continue;
    const buf = await recordToUint8Array(blob);
    const safePath = `${track.folderPath}/${track.fileName}`.replace(/^\/+/, '');
    files[`audio/${track.id}__${safePath}`] = buf;
  }

  const zipped = await new Promise<Uint8Array>((resolve, reject) => {
    zip(files, { level: 0 }, (err, out) => {
      if (err) reject(err);
      else resolve(out);
    });
  });

  return new Blob([zipped.slice()], { type: 'application/zip' });
}

export async function restoreFullAudioBackupZip(file: File): Promise<{
  tracksRestored: number;
  duplicatesSkipped: number;
  playlistsRestored: number;
}> {
  const buf = new Uint8Array(await readBlobAsArrayBuffer(file));
  const entries = await new Promise<Record<string, Uint8Array>>((resolve, reject) => {
    unzip(buf, (err, data) => {
      if (err) reject(err);
      else resolve(data);
    });
  });

  const manifestBytes = entries['sonora-manifest.json'];
  if (!manifestBytes) {
    throw new Error('Missing sonora-manifest.json in backup ZIP.');
  }

  const manifest = JSON.parse(new TextDecoder().decode(manifestBytes)) as {
    type: string;
    tracks: Track[];
    playlists: Playlist[];
  };

  if (manifest.type !== 'sonora-full-backup') {
    throw new Error('Not a valid Sonora full backup ZIP.');
  }

  const existingTracks = await db.tracks.toArray();
  const existingFingerprints = new Set(existingTracks.map((t) => t.fingerprint));
  const entryKeys = Object.keys(entries);

  let tracksRestored = 0;
  let duplicatesSkipped = 0;
  let playlistsRestored = 0;

  for (const track of manifest.tracks || []) {
    if (existingFingerprints.has(track.fingerprint)) {
      duplicatesSkipped++;
      continue;
    }

    const audioKey = entryKeys.find((k) => k.startsWith(`audio/${track.id}__`));
    if (!audioKey) continue;

    const audioBuffer = entries[audioKey].slice().buffer;
    await db.transaction('rw', [db.audioBlobs, db.tracks], async () => {
      await db.audioBlobs.put({
        id: track.blobId,
        fingerprint: track.fingerprint,
        blob: audioBuffer,
        size: audioBuffer.byteLength,
        mimeType: track.mimeType,
      });
      await db.tracks.put({ ...track, artworkId: undefined });
    });
    existingFingerprints.add(track.fingerprint);
    tracksRestored++;
  }

  const existingPlaylists = await db.playlists.toArray();
  const existingPlIds = new Set(existingPlaylists.map((p) => p.id));
  for (const pl of manifest.playlists || []) {
    if (!existingPlIds.has(pl.id)) {
      await db.playlists.put(pl);
      playlistsRestored++;
    }
  }

  return { tracksRestored, duplicatesSkipped, playlistsRestored };
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
