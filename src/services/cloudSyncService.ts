import { db, getOrCreateCloudConfig, saveCloudConfig } from '../db/database';
import type {
  CloudSyncConfig,
  Playlist,
  SyncOperationType,
  SyncQueueItem,
  Track,
} from '../types/music';
import { generateId } from '../utils/sanitize';

export interface CloudSyncResult {
  status: 'synced' | 'offline' | 'disabled' | 'unauthorized' | 'error';
  uploadedCount: number;
  downloadedMetadataCount: number;
  playlistsSyncedCount: number;
  conflictsResolvedCount: number;
  failedCount: number;
  errors: string[];
}

export interface CloudBackendAdapter {
  signIn(
    config: CloudSyncConfig,
    email: string,
    password: string
  ): Promise<{ userId: string; accessToken: string; email: string }>;
  signUp(
    config: CloudSyncConfig,
    email: string,
    password: string
  ): Promise<{ userId: string; accessToken: string; email: string }>;
  uploadAudioObject(
    config: CloudSyncConfig,
    objectKey: string,
    data: ArrayBuffer,
    mimeType: string
  ): Promise<void>;
  downloadAudioObject(config: CloudSyncConfig, objectKey: string): Promise<ArrayBuffer>;
  deleteAudioObject(config: CloudSyncConfig, objectKey: string): Promise<void>;
  upsertTrackMetadata(config: CloudSyncConfig, track: Track): Promise<void>;
  fetchRemoteTracks(config: CloudSyncConfig): Promise<Track[]>;
  deleteRemoteTrack(config: CloudSyncConfig, trackId: string): Promise<void>;
  upsertPlaylist(config: CloudSyncConfig, playlist: Playlist): Promise<void>;
  fetchRemotePlaylists(config: CloudSyncConfig): Promise<Playlist[]>;
  deleteRemotePlaylist(config: CloudSyncConfig, playlistId: string): Promise<void>;
}

function recordToArrayBuffer(data: ArrayBuffer | Blob): Promise<ArrayBuffer> {
  if (
    data instanceof ArrayBuffer ||
    Object.prototype.toString.call(data) === '[object ArrayBuffer]'
  ) {
    return Promise.resolve(data as ArrayBuffer);
  }
  if (ArrayBuffer.isView(data)) {
    return Promise.resolve(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer);
  }
  if (typeof data.arrayBuffer === 'function') return data.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error || new Error('Failed to read blob'));
    reader.readAsArrayBuffer(data);
  });
}

export class SupabaseCloudAdapter implements CloudBackendAdapter {
  private headers(config: CloudSyncConfig, extra: Record<string, string> = {}): Record<string, string> {
    if (!config.accessToken || !config.anonKey) {
      throw new Error('401 Unauthorized: Missing authentication token or API key.');
    }
    return {
      apikey: config.anonKey,
      Authorization: `Bearer ${config.accessToken}`,
      'Content-Type': 'application/json',
      ...extra,
    };
  }

  private base(config: CloudSyncConfig): string {
    return config.endpointUrl.replace(/\/+$/, '');
  }

  async signIn(config: CloudSyncConfig, email: string, password: string) {
    const res = await fetch(`${this.base(config)}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: config.anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error_description || err.msg || `Sign-in failed (${res.status})`);
    }
    const data = await res.json();
    return {
      userId: data.user.id as string,
      accessToken: data.access_token as string,
      email: (data.user.email as string) || email,
    };
  }

  async signUp(config: CloudSyncConfig, email: string, password: string) {
    const res = await fetch(`${this.base(config)}/auth/v1/signup`, {
      method: 'POST',
      headers: { apikey: config.anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error_description || err.msg || `Sign-up failed (${res.status})`);
    }
    const data = await res.json();
    if (!data.access_token) {
      throw new Error('Account created. Please confirm your email before signing in.');
    }
    return {
      userId: data.user.id as string,
      accessToken: data.access_token as string,
      email: (data.user.email as string) || email,
    };
  }

  async uploadAudioObject(
    config: CloudSyncConfig,
    objectKey: string,
    data: ArrayBuffer,
    mimeType: string
  ) {
    const res = await fetch(`${this.base(config)}/storage/v1/object/sonora-audio/${objectKey}`, {
      method: 'POST',
      headers: {
        apikey: config.anonKey,
        Authorization: `Bearer ${config.accessToken}`,
        'Content-Type': mimeType || 'application/octet-stream',
        'x-upsert': 'true',
      },
      body: data,
    });
    if (!res.ok) {
      throw new Error(`Upload failed (${res.status})`);
    }
  }

  async downloadAudioObject(config: CloudSyncConfig, objectKey: string): Promise<ArrayBuffer> {
    const res = await fetch(`${this.base(config)}/storage/v1/object/sonora-audio/${objectKey}`, {
      headers: {
        apikey: config.anonKey,
        Authorization: `Bearer ${config.accessToken}`,
      },
    });
    if (!res.ok) throw new Error(`Download failed (${res.status})`);
    return res.arrayBuffer();
  }

  async deleteAudioObject(config: CloudSyncConfig, objectKey: string): Promise<void> {
    const res = await fetch(`${this.base(config)}/storage/v1/object/sonora-audio/${objectKey}`, {
      method: 'DELETE',
      headers: {
        apikey: config.anonKey,
        Authorization: `Bearer ${config.accessToken}`,
      },
    });
    if (!res.ok && res.status !== 404) {
      throw new Error(`Delete object failed (${res.status})`);
    }
  }

  async upsertTrackMetadata(config: CloudSyncConfig, track: Track): Promise<void> {
    const res = await fetch(`${this.base(config)}/rest/v1/sonora_tracks`, {
      method: 'POST',
      headers: this.headers(config, { Prefer: 'resolution=merge-duplicates' }),
      body: JSON.stringify({
        id: track.id,
        user_id: config.userId,
        fingerprint: track.fingerprint,
        title: track.title,
        artist: track.artist,
        album: track.album,
        album_artist: track.albumArtist || null,
        genre: track.genre,
        year: track.year || null,
        duration: track.duration,
        format: track.format,
        mime_type: track.mimeType,
        file_name: track.fileName,
        file_size: track.fileSize,
        folder_path: track.folderPath,
        is_favourite: track.isFavourite,
        rating: track.rating || 0,
        play_count: track.playCount || 0,
        last_played_at: track.lastPlayedAt || null,
        added_at: track.addedAt,
        updated_at: track.updatedAt || Date.now(),
        cloud_object_key: track.cloudObjectKey || null,
      }),
    });
    if (!res.ok) throw new Error(`Track sync failed (${res.status})`);
  }

  async fetchRemoteTracks(config: CloudSyncConfig): Promise<Track[]> {
    const res = await fetch(`${this.base(config)}/rest/v1/sonora_tracks?select=*`, {
      headers: this.headers(config),
    });
    if (!res.ok) throw new Error(`Fetch tracks failed (${res.status})`);
    const rows = (await res.json()) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      blobId: String(r.id),
      title: String(r.title || 'Untitled'),
      artist: String(r.artist || 'Unknown Artist'),
      album: String(r.album || 'Unknown Album'),
      albumArtist: r.album_artist ? String(r.album_artist) : undefined,
      genre: String(r.genre || 'Unknown Genre'),
      year: typeof r.year === 'number' ? r.year : undefined,
      duration: Number(r.duration || 0),
      format: String(r.format || 'AUDIO'),
      mimeType: String(r.mime_type || 'audio/mpeg'),
      fileName: String(r.file_name || 'audio'),
      fileSize: Number(r.file_size || 0),
      folderPath: String(r.folder_path || 'Imported'),
      fingerprint: String(r.fingerprint || ''),
      playable: true,
      isFavourite: Boolean(r.is_favourite),
      rating: Number(r.rating || 0),
      playCount: Number(r.play_count || 0),
      lastPlayedAt: typeof r.last_played_at === 'number' ? r.last_played_at : undefined,
      addedAt: Number(r.added_at || Date.now()),
      updatedAt: Number(r.updated_at || Date.now()),
      cloudSynced: true,
      cloudObjectKey: r.cloud_object_key ? String(r.cloud_object_key) : undefined,
      localCached: false,
    }));
  }

  async deleteRemoteTrack(config: CloudSyncConfig, trackId: string): Promise<void> {
    const res = await fetch(
      `${this.base(config)}/rest/v1/sonora_tracks?id=eq.${encodeURIComponent(trackId)}`,
      { method: 'DELETE', headers: this.headers(config) }
    );
    if (!res.ok) throw new Error(`Delete remote track failed (${res.status})`);
  }

  async upsertPlaylist(config: CloudSyncConfig, playlist: Playlist): Promise<void> {
    const res = await fetch(`${this.base(config)}/rest/v1/sonora_playlists`, {
      method: 'POST',
      headers: this.headers(config, { Prefer: 'resolution=merge-duplicates' }),
      body: JSON.stringify({
        id: playlist.id,
        user_id: config.userId,
        name: playlist.name,
        description: playlist.description || null,
        track_ids: playlist.trackIds,
        created_at: playlist.createdAt,
        updated_at: playlist.updatedAt,
      }),
    });
    if (!res.ok) throw new Error(`Playlist sync failed (${res.status})`);
  }

  async fetchRemotePlaylists(config: CloudSyncConfig): Promise<Playlist[]> {
    const res = await fetch(`${this.base(config)}/rest/v1/sonora_playlists?select=*`, {
      headers: this.headers(config),
    });
    if (!res.ok) throw new Error(`Fetch playlists failed (${res.status})`);
    const rows = (await res.json()) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      name: String(r.name || 'Untitled Playlist'),
      description: r.description ? String(r.description) : undefined,
      trackIds: Array.isArray(r.track_ids) ? (r.track_ids as string[]) : [],
      createdAt: Number(r.created_at || Date.now()),
      updatedAt: Number(r.updated_at || Date.now()),
      cloudSynced: true,
    }));
  }

  async deleteRemotePlaylist(config: CloudSyncConfig, playlistId: string): Promise<void> {
    const res = await fetch(
      `${this.base(config)}/rest/v1/sonora_playlists?id=eq.${encodeURIComponent(playlistId)}`,
      { method: 'DELETE', headers: this.headers(config) }
    );
    if (!res.ok) throw new Error(`Delete remote playlist failed (${res.status})`);
  }
}

export const defaultCloudAdapter = new SupabaseCloudAdapter();

export async function enqueueSyncOperation(
  operation: SyncOperationType,
  entityId: string,
  payload?: unknown
): Promise<void> {
  const existing = await db.syncQueue
    .where('entityId')
    .equals(entityId)
    .filter((item) => item.operation === operation)
    .first();

  if (existing) {
    await db.syncQueue.update(existing.id, { payload, createdAt: Date.now() });
    return;
  }

  const item: SyncQueueItem = {
    id: generateId(),
    operation,
    entityId,
    payload,
    attempts: 0,
    createdAt: Date.now(),
  };
  await db.syncQueue.put(item);
}

/**
 * Conflict resolution: compares updatedAt timestamps between local and remote.
 * Never silently overwrites newer data; preserves localCached & blobId references.
 */
export function resolveTrackConflict(local: Track, remote: Track): Track {
  const localUpdated = local.updatedAt || local.addedAt;
  const remoteUpdated = remote.updatedAt || remote.addedAt;

  if (remoteUpdated > localUpdated) {
    return {
      ...remote,
      blobId: local.blobId,
      artworkId: local.artworkId,
      localCached: local.localCached ?? true,
      playCount: Math.max(local.playCount || 0, remote.playCount || 0),
      cloudSynced: true,
    };
  }
  return {
    ...local,
    cloudObjectKey: local.cloudObjectKey || remote.cloudObjectKey,
    cloudSynced: true,
  };
}

export function resolvePlaylistConflict(local: Playlist, remote: Playlist): Playlist {
  if (remote.updatedAt > local.updatedAt) {
    return { ...remote, cloudSynced: true };
  }
  return { ...local, cloudSynced: true };
}

export async function runCloudSync(
  adapter: CloudBackendAdapter = defaultCloudAdapter
): Promise<CloudSyncResult> {
  const config = await getOrCreateCloudConfig();
  if (!config.enabled) {
    return {
      status: 'disabled',
      uploadedCount: 0,
      downloadedMetadataCount: 0,
      playlistsSyncedCount: 0,
      conflictsResolvedCount: 0,
      failedCount: 0,
      errors: [],
    };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      status: 'offline',
      uploadedCount: 0,
      downloadedMetadataCount: 0,
      playlistsSyncedCount: 0,
      conflictsResolvedCount: 0,
      failedCount: 0,
      errors: ['Device is offline. Pending changes remain queued.'],
    };
  }

  if (!config.accessToken || !config.userId || !config.endpointUrl) {
    return {
      status: 'unauthorized',
      uploadedCount: 0,
      downloadedMetadataCount: 0,
      playlistsSyncedCount: 0,
      conflictsResolvedCount: 0,
      failedCount: 0,
      errors: ['Sign in to your cloud sync account to synchronize.'],
    };
  }

  const result: CloudSyncResult = {
    status: 'synced',
    uploadedCount: 0,
    downloadedMetadataCount: 0,
    playlistsSyncedCount: 0,
    conflictsResolvedCount: 0,
    failedCount: 0,
    errors: [],
  };

  // 1. Flush pending offline sync queue
  const pending = await db.syncQueue.orderBy('createdAt').toArray();
  for (const item of pending) {
    try {
      if (item.operation === 'upload-track' || item.operation === 'upsert-metadata') {
        const track = await db.tracks.get(item.entityId);
        if (track) {
          let objectKey = track.cloudObjectKey;
          if (!objectKey && item.operation === 'upload-track') {
            const blobRec = await db.audioBlobs.get(track.blobId);
            if (blobRec) {
              objectKey = `${config.userId}/${track.fingerprint}-${track.fileName}`;
              const buf = await recordToArrayBuffer(blobRec.blob);
              await adapter.uploadAudioObject(config, objectKey, buf, track.mimeType);
              await db.tracks.update(track.id, {
                cloudObjectKey: objectKey,
                cloudSynced: true,
              });
            }
          }
          await adapter.upsertTrackMetadata(config, {
            ...track,
            cloudObjectKey: objectKey,
            cloudSynced: true,
          });
          result.uploadedCount++;
        }
      } else if (item.operation === 'upsert-playlist') {
        const pl = await db.playlists.get(item.entityId);
        if (pl) {
          await adapter.upsertPlaylist(config, pl);
          await db.playlists.update(pl.id, { cloudSynced: true });
          result.playlistsSyncedCount++;
        }
      } else if (item.operation === 'delete-cloud-track') {
        const payload = item.payload as { cloudObjectKey?: string } | undefined;
        if (payload?.cloudObjectKey) {
          await adapter.deleteAudioObject(config, payload.cloudObjectKey);
        }
        await adapter.deleteRemoteTrack(config, item.entityId);
      } else if (item.operation === 'delete-cloud-playlist') {
        await adapter.deleteRemotePlaylist(config, item.entityId);
      }

      await db.syncQueue.delete(item.id);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sync operation failed';
      result.failedCount++;
      result.errors.push(msg);
      await db.syncQueue.update(item.id, {
        attempts: item.attempts + 1,
        lastError: msg,
      });
      if (msg.includes('401')) {
        result.status = 'unauthorized';
        return result;
      }
    }
  }

  // 2. Pull remote tracks & playlists and merge with conflict resolution
  try {
    const [remoteTracks, remotePlaylists] = await Promise.all([
      adapter.fetchRemoteTracks(config),
      adapter.fetchRemotePlaylists(config),
    ]);

    const localTracks = await db.tracks.toArray();
    const localTrackMap = new Map(localTracks.map((t) => [t.id, t]));

    for (const remote of remoteTracks) {
      const local = localTrackMap.get(remote.id);
      if (!local) {
        await db.tracks.put({ ...remote, localCached: false, cloudSynced: true });
        result.downloadedMetadataCount++;
      } else {
        const merged = resolveTrackConflict(local, remote);
        if (merged.updatedAt !== local.updatedAt || !local.cloudSynced) {
          await db.tracks.put(merged);
          result.conflictsResolvedCount++;
        }
      }
    }

    // Push any local-only tracks that were never synced
    if (config.autoUploadOnImport) {
      const remoteTrackIds = new Set(remoteTracks.map((t) => t.id));
      for (const local of localTracks) {
        if (!remoteTrackIds.has(local.id) && local.localCached !== false) {
          const blobRec = await db.audioBlobs.get(local.blobId);
          if (blobRec) {
            const objectKey = `${config.userId}/${local.fingerprint}-${local.fileName}`;
            const buf = await recordToArrayBuffer(blobRec.blob);
            await adapter.uploadAudioObject(config, objectKey, buf, local.mimeType);
            await adapter.upsertTrackMetadata(config, {
              ...local,
              cloudObjectKey: objectKey,
              cloudSynced: true,
            });
            await db.tracks.update(local.id, { cloudObjectKey: objectKey, cloudSynced: true });
            result.uploadedCount++;
          }
        }
      }
    }

    const localPlaylists = await db.playlists.toArray();
    const localPlMap = new Map(localPlaylists.map((p) => [p.id, p]));
    const remotePlIds = new Set(remotePlaylists.map((p) => p.id));

    for (const remotePl of remotePlaylists) {
      const localPl = localPlMap.get(remotePl.id);
      if (!localPl) {
        await db.playlists.put({ ...remotePl, cloudSynced: true });
        result.playlistsSyncedCount++;
      } else {
        const merged = resolvePlaylistConflict(localPl, remotePl);
        await db.playlists.put(merged);
        if (remotePl.updatedAt > localPl.updatedAt) {
          result.conflictsResolvedCount++;
        }
      }
    }

    for (const localPl of localPlaylists) {
      if (!remotePlIds.has(localPl.id)) {
        await adapter.upsertPlaylist(config, localPl);
        await db.playlists.update(localPl.id, { cloudSynced: true });
        result.playlistsSyncedCount++;
      }
    }

    const allTracks = await db.tracks.toArray();
    const cloudBytesUsed = allTracks
      .filter((t) => t.cloudSynced)
      .reduce((sum, t) => sum + (t.fileSize || 0), 0);

    await saveCloudConfig({ lastSyncedAt: Date.now(), cloudBytesUsed });
  } catch (err) {
    result.status = 'error';
    result.errors.push(err instanceof Error ? err.message : 'Remote sync failed');
  }

  if (result.failedCount > 0 && result.status === 'synced') {
    result.status = 'error';
  }
  return result;
}

export async function downloadCloudTrackForOffline(
  track: Track,
  adapter: CloudBackendAdapter = defaultCloudAdapter
): Promise<void> {
  if (!track.cloudObjectKey) {
    throw new Error('Track has no cloud audio object key.');
  }
  const config = await getOrCreateCloudConfig();
  const buf = await adapter.downloadAudioObject(config, track.cloudObjectKey);
  await db.transaction('rw', [db.audioBlobs, db.tracks], async () => {
    await db.audioBlobs.put({
      id: track.blobId,
      fingerprint: track.fingerprint,
      blob: buf,
      size: buf.byteLength,
      mimeType: track.mimeType,
    });
    await db.tracks.update(track.id, { localCached: true });
  });
}
