import { describe, expect, it } from 'vitest';
import { db, saveCloudConfig } from '../db/database';
import {
  type CloudBackendAdapter,
  enqueueSyncOperation,
  resolvePlaylistConflict,
  resolveTrackConflict,
  runCloudSync,
} from '../services/cloudSyncService';
import type { CloudSyncConfig, Playlist, Track } from '../types/music';

function createMemoryCloudAdapter(shouldFailUpload = false): {
  adapter: CloudBackendAdapter;
  remoteTracks: Map<string, Track>;
  remotePlaylists: Map<string, Playlist>;
  remoteObjects: Map<string, ArrayBuffer>;
} {
  const remoteTracks = new Map<string, Track>();
  const remotePlaylists = new Map<string, Playlist>();
  const remoteObjects = new Map<string, ArrayBuffer>();

  const adapter: CloudBackendAdapter = {
    async signIn(_cfg, email) {
      return { userId: 'user-1', accessToken: 'tok-123', email };
    },
    async signUp(_cfg, email) {
      return { userId: 'user-1', accessToken: 'tok-123', email };
    },
    async uploadAudioObject(_cfg, key, data) {
      if (shouldFailUpload) throw new Error('Network timeout during upload');
      remoteObjects.set(key, data);
    },
    async downloadAudioObject(_cfg, key) {
      const obj = remoteObjects.get(key);
      if (!obj) throw new Error('404 Not Found');
      return obj;
    },
    async deleteAudioObject(_cfg, key) {
      remoteObjects.delete(key);
    },
    async upsertTrackMetadata(_cfg, track) {
      remoteTracks.set(track.id, track);
    },
    async fetchRemoteTracks() {
      return Array.from(remoteTracks.values());
    },
    async deleteRemoteTrack(_cfg, id) {
      remoteTracks.delete(id);
    },
    async upsertPlaylist(_cfg, pl) {
      remotePlaylists.set(pl.id, pl);
    },
    async fetchRemotePlaylists() {
      return Array.from(remotePlaylists.values());
    },
    async deleteRemotePlaylist(_cfg, id) {
      remotePlaylists.delete(id);
    },
  };

  return { adapter, remoteTracks, remotePlaylists, remoteObjects };
}

describe('Cloud Sync & Offline Queue', () => {
  it('resolves track and playlist conflicts by newest updatedAt without losing local cache state', () => {
    const local: Track = {
      id: 't1',
      blobId: 'b1',
      title: 'Old Title',
      artist: 'Artist',
      album: 'Album',
      genre: 'Rock',
      duration: 100,
      format: 'MP3',
      mimeType: 'audio/mpeg',
      fileName: 't1.mp3',
      fileSize: 500,
      folderPath: 'Rock',
      fingerprint: 'fp1',
      playable: true,
      isFavourite: false,
      rating: 2,
      playCount: 5,
      addedAt: 1000,
      updatedAt: 2000,
      localCached: true,
    };

    const newerRemote: Track = {
      ...local,
      title: 'New Remote Title',
      isFavourite: true,
      playCount: 3,
      updatedAt: 5000,
    };

    const resolved = resolveTrackConflict(local, newerRemote);
    expect(resolved.title).toBe('New Remote Title');
    expect(resolved.isFavourite).toBe(true);
    expect(resolved.playCount).toBe(5);
    expect(resolved.localCached).toBe(true);

    const plLocal: Playlist = {
      id: 'p1',
      name: 'Local Newer',
      trackIds: ['t1'],
      createdAt: 1000,
      updatedAt: 9000,
    };
    const plRemote: Playlist = {
      id: 'p1',
      name: 'Remote Older',
      trackIds: [],
      createdAt: 1000,
      updatedAt: 4000,
    };
    expect(resolvePlaylistConflict(plLocal, plRemote).name).toBe('Local Newer');
  });

  it('queues operations offline, syncs on reconnect, and retries failed uploads', async () => {
    await saveCloudConfig({
      enabled: true,
      endpointUrl: 'https://example.supabase.co',
      anonKey: 'anon',
      userId: 'user-1',
      accessToken: 'tok-123',
      autoUploadOnImport: true,
    } as Partial<CloudSyncConfig>);

    await db.audioBlobs.put({
      id: 'b1',
      fingerprint: 'fp1',
      blob: new Uint8Array([1, 2, 3, 4]).buffer,
      size: 4,
      mimeType: 'audio/wav',
    });
    await db.tracks.put({
      id: 't1',
      blobId: 'b1',
      title: 'Cloud Song',
      artist: 'Artist',
      album: 'Album',
      genre: 'Ambient',
      duration: 10,
      format: 'WAV',
      mimeType: 'audio/wav',
      fileName: 'cloud.wav',
      fileSize: 4,
      folderPath: 'Ambient',
      fingerprint: 'fp1',
      playable: true,
      isFavourite: false,
      rating: 0,
      playCount: 0,
      addedAt: 1000,
      updatedAt: 1000,
      localCached: true,
    });

    await enqueueSyncOperation('upload-track', 't1');

    // Simulate failed upload
    const failing = createMemoryCloudAdapter(true);
    const failRes = await runCloudSync(failing.adapter);
    expect(failRes.failedCount).toBe(1);
    expect(await db.syncQueue.count()).toBe(1);

    // Retry with healthy backend
    const healthy = createMemoryCloudAdapter(false);
    const okRes = await runCloudSync(healthy.adapter);
    expect(okRes.status).toBe('synced');
    expect(okRes.uploadedCount).toBe(1);
    expect(await db.syncQueue.count()).toBe(0);
    expect(healthy.remoteTracks.has('t1')).toBe(true);
    expect(healthy.remoteObjects.size).toBe(1);
  });

  it('returns unauthorized when token is missing', async () => {
    await saveCloudConfig({
      enabled: true,
      endpointUrl: 'https://example.supabase.co',
      anonKey: 'anon',
      accessToken: undefined,
      userId: undefined,
    });
    const { adapter } = createMemoryCloudAdapter(false);
    const res = await runCloudSync(adapter);
    expect(res.status).toBe('unauthorized');
  });
});
