import Dexie, { type Table } from 'dexie';
import { buildEqBands } from '../services/dspPresets';
import type {
  AppSettings,
  ArtworkRecord,
  AudioBlobRecord,
  CloudSyncConfig,
  HistoryEntry,
  Playlist,
  SyncQueueItem,
  Track,
  TrackBookmark,
} from '../types/music';

export const DEFAULT_EQ_BANDS = buildEqBands('5', 'Flat');

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'default',
  theme: 'dark',
  accentColor: 'crimson',
  volume: 0.9,
  muted: false,
  playbackRate: 1,
  shuffle: false,
  repeatMode: 'off',
  autoplayEnabled: true,
  autoplaySource: 'library-all',
  stopAfterCurrent: false,
  stopAfterPlaylist: false,
  dspBypassAll: false,
  eqEnabled: false,
  eqMode: '5',
  eqPreset: 'Flat',
  eqBands: DEFAULT_EQ_BANDS,
  preampDb: 0,
  balance: 0,
  limiterEnabled: true,
  normalizationEnabled: false,
  visualizerEnabled: true,
  crossfadeSeconds: 0,
  recommendationsEnabled: true,
  lastPosition: 0,
  queueTrackIds: [],
  queueIndex: -1,
  previousQueueTrackIds: [],
};

export const DEFAULT_CLOUD_CONFIG: CloudSyncConfig = {
  id: 'default',
  enabled: false,
  provider: 'supabase',
  endpointUrl: '',
  anonKey: '',
  autoUploadOnImport: true,
  cloudBytesUsed: 0,
};

export class SonoraDatabase extends Dexie {
  tracks!: Table<Track, string>;
  audioBlobs!: Table<AudioBlobRecord, string>;
  artworks!: Table<ArtworkRecord, string>;
  playlists!: Table<Playlist, string>;
  history!: Table<HistoryEntry, string>;
  settings!: Table<AppSettings, string>;
  bookmarks!: Table<TrackBookmark, string>;
  syncQueue!: Table<SyncQueueItem, string>;
  cloudConfig!: Table<CloudSyncConfig, string>;

  constructor() {
    super('SonoraMusicDB');
    this.version(1).stores({
      tracks:
        'id, blobId, fingerprint, title, artist, album, genre, folderPath, isFavourite, addedAt, lastPlayedAt',
      audioBlobs: 'id, fingerprint',
      artworks: 'id',
      playlists: 'id, name, updatedAt',
      history: 'id, trackId, playedAt',
      settings: 'id',
    });

    this.version(2)
      .stores({
        tracks:
          'id, blobId, fingerprint, title, artist, album, albumArtist, genre, folderPath, isFavourite, rating, playCount, addedAt, lastPlayedAt, updatedAt, cloudSynced',
        audioBlobs: 'id, fingerprint',
        artworks: 'id',
        playlists: 'id, name, updatedAt, cloudSynced',
        history: 'id, trackId, playedAt',
        settings: 'id',
        bookmarks: 'id, trackId, createdAt',
        syncQueue: 'id, operation, entityId, createdAt',
        cloudConfig: 'id',
      })
      .upgrade(async (tx) => {
        await tx
          .table('tracks')
          .toCollection()
          .modify((track: Track) => {
            if (typeof track.rating !== 'number') track.rating = 0;
            if (typeof track.localCached !== 'boolean') track.localCached = true;
            if (!track.updatedAt) track.updatedAt = track.addedAt || Date.now();
          });
      });
  }
}

export const db = new SonoraDatabase();

export async function getOrCreateSettings(): Promise<AppSettings> {
  const existing = await db.settings.get('default');
  if (existing) {
    return { ...DEFAULT_SETTINGS, ...existing };
  }
  await db.settings.put(DEFAULT_SETTINGS);
  return DEFAULT_SETTINGS;
}

export async function saveSettings(partial: Partial<AppSettings>): Promise<AppSettings> {
  const current = await getOrCreateSettings();
  const next: AppSettings = { ...current, ...partial, id: 'default' };
  await db.settings.put(next);
  return next;
}

export async function getOrCreateCloudConfig(): Promise<CloudSyncConfig> {
  const existing = await db.cloudConfig.get('default');
  if (existing) {
    return { ...DEFAULT_CLOUD_CONFIG, ...existing };
  }
  await db.cloudConfig.put(DEFAULT_CLOUD_CONFIG);
  return DEFAULT_CLOUD_CONFIG;
}

export async function saveCloudConfig(
  partial: Partial<CloudSyncConfig>
): Promise<CloudSyncConfig> {
  const current = await getOrCreateCloudConfig();
  const next: CloudSyncConfig = { ...current, ...partial, id: 'default' };
  await db.cloudConfig.put(next);
  return next;
}

export interface StorageStats {
  trackCount: number;
  audioBytes: number;
  artworkBytes: number;
  quotaBytes: number | null;
  usageBytes: number | null;
  isPersistent: boolean | null;
}

export async function getStorageStats(): Promise<StorageStats> {
  const [tracks, blobs, artworks] = await Promise.all([
    db.tracks.count(),
    db.audioBlobs.toArray(),
    db.artworks.toArray(),
  ]);

  const audioBytes = blobs.reduce((sum, b) => sum + (b.size || 0), 0);
  const artworkBytes = artworks.reduce((sum, a) => sum + (a.size || 0), 0);

  let quotaBytes: number | null = null;
  let usageBytes: number | null = null;
  let isPersistent: boolean | null = null;

  if (typeof navigator !== 'undefined' && navigator.storage) {
    try {
      if (navigator.storage.estimate) {
        const est = await navigator.storage.estimate();
        quotaBytes = est.quota ?? null;
        usageBytes = est.usage ?? null;
      }
      if (navigator.storage.persisted) {
        isPersistent = await navigator.storage.persisted();
      }
    } catch {
      // Storage API may throw in restricted contexts
    }
  }

  return {
    trackCount: tracks,
    audioBytes,
    artworkBytes,
    quotaBytes,
    usageBytes,
    isPersistent,
  };
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
    try {
      return await navigator.storage.persist();
    } catch {
      return false;
    }
  }
  return false;
}

export async function deleteTracksAndCleanupBlobs(trackIds: string[]): Promise<void> {
  if (trackIds.length === 0) return;

  await db.transaction(
    'rw',
    [db.tracks, db.audioBlobs, db.artworks, db.playlists, db.history, db.bookmarks],
    async () => {
      const tracksToDelete = await db.tracks.bulkGet(trackIds);
      const affectedBlobIds = new Set<string>();
      const affectedArtworkIds = new Set<string>();

      for (const t of tracksToDelete) {
        if (t) {
          affectedBlobIds.add(t.blobId);
          if (t.artworkId) affectedArtworkIds.add(t.artworkId);
        }
      }

      await db.tracks.bulkDelete(trackIds);

      for (const blobId of affectedBlobIds) {
        const remaining = await db.tracks.where('blobId').equals(blobId).count();
        if (remaining === 0) {
          await db.audioBlobs.delete(blobId);
        }
      }

      for (const artId of affectedArtworkIds) {
        const remaining = await db.tracks.filter((t) => t.artworkId === artId).count();
        if (remaining === 0) {
          await db.artworks.delete(artId);
        }
      }

      const idSet = new Set(trackIds);
      const playlists = await db.playlists.toArray();
      for (const pl of playlists) {
        const filtered = pl.trackIds.filter((id) => !idSet.has(id));
        if (filtered.length !== pl.trackIds.length) {
          await db.playlists.update(pl.id, { trackIds: filtered, updatedAt: Date.now() });
        }
      }

      const historyToDelete = await db.history.where('trackId').anyOf(trackIds).primaryKeys();
      if (historyToDelete.length > 0) {
        await db.history.bulkDelete(historyToDelete);
      }

      const bookmarksToDelete = await db.bookmarks.where('trackId').anyOf(trackIds).primaryKeys();
      if (bookmarksToDelete.length > 0) {
        await db.bookmarks.bulkDelete(bookmarksToDelete);
      }
    }
  );
}

export async function clearEntireLibrary(): Promise<void> {
  await db.transaction(
    'rw',
    [db.tracks, db.audioBlobs, db.artworks, db.playlists, db.history, db.bookmarks, db.syncQueue],
    async () => {
      await Promise.all([
        db.tracks.clear(),
        db.audioBlobs.clear(),
        db.artworks.clear(),
        db.playlists.clear(),
        db.history.clear(),
        db.bookmarks.clear(),
        db.syncQueue.clear(),
      ]);
    }
  );
}
