import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  clearEntireLibrary,
  db,
  deleteTracksAndCleanupBlobs,
  getOrCreateCloudConfig,
} from '../db/database';
import { triggerBlobDownload } from '../services/backupService';
import { enqueueSyncOperation } from '../services/cloudSyncService';
import type { HistoryEntry, Playlist, Track, TrackBookmark } from '../types/music';
import { generateId } from '../utils/sanitize';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'info' | 'success' | 'error';
}

interface LibraryContextValue {
  tracks: Track[];
  playlists: Playlist[];
  history: HistoryEntry[];
  bookmarks: TrackBookmark[];
  loading: boolean;
  toasts: ToastMessage[];
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  refreshLibrary: () => Promise<void>;
  getArtworkUrl: (artworkId?: string) => string | undefined;
  toggleFavourite: (trackId: string) => Promise<void>;
  setTrackRating: (trackId: string, rating: number) => Promise<void>;
  updateTrackMetadata: (
    trackId: string,
    updates: Partial<Pick<Track, 'title' | 'artist' | 'album' | 'albumArtist' | 'genre'>>,
    newArtworkBlob?: Blob
  ) => Promise<void>;
  deleteTracks: (trackIds: string[], alsoDeleteFromCloud?: boolean) => Promise<void>;
  clearLibrary: () => Promise<void>;
  createPlaylist: (name: string, initialTrackIds?: string[], description?: string) => Promise<Playlist>;
  renamePlaylist: (playlistId: string, name: string, description?: string) => Promise<void>;
  duplicatePlaylist: (playlistId: string) => Promise<Playlist | null>;
  deletePlaylist: (playlistId: string) => Promise<void>;
  exportPlaylistM3U: (playlistId: string) => void;
  addTracksToPlaylist: (playlistId: string, trackIds: string[]) => Promise<void>;
  removeTrackFromPlaylist: (playlistId: string, trackIndex: number) => Promise<void>;
  reorderPlaylistTracks: (playlistId: string, fromIndex: number, toIndex: number) => Promise<void>;
  addBookmark: (trackId: string, positionSec: number, label: string) => Promise<void>;
  deleteBookmark: (bookmarkId: string) => Promise<void>;
  recordPlay: (trackId: string) => Promise<void>;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

export const LibraryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [bookmarks, setBookmarks] = useState<TrackBookmark[]>([]);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [artworkUrls, setArtworkUrls] = useState<Record<string, string>>({});
  const requestedArtIds = useRef<Set<string>>(new Set());

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = generateId();
    setToasts((prev) => [...prev, { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const queueIfCloudEnabled = useCallback(
    async (op: Parameters<typeof enqueueSyncOperation>[0], entityId: string, payload?: unknown) => {
      const cfg = await getOrCreateCloudConfig();
      if (cfg.enabled) {
        await enqueueSyncOperation(op, entityId, payload);
      }
    },
    []
  );

  const refreshLibrary = useCallback(async () => {
    try {
      const [allTracks, allPlaylists, recentHistory, allBookmarks] = await Promise.all([
        db.tracks.toArray(),
        db.playlists.orderBy('updatedAt').reverse().toArray(),
        db.history.orderBy('playedAt').reverse().limit(150).toArray(),
        db.bookmarks.orderBy('createdAt').reverse().toArray(),
      ]);
      setTracks(allTracks);
      setPlaylists(allPlaylists);
      setHistory(recentHistory);
      setBookmarks(allBookmarks);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshLibrary();
  }, [refreshLibrary]);

  useEffect(() => {
    return () => {
      Object.values(artworkUrls).forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const getArtworkUrl = useCallback(
    (artworkId?: string): string | undefined => {
      if (!artworkId) return undefined;
      if (artworkUrls[artworkId]) return artworkUrls[artworkId];

      if (!requestedArtIds.current.has(artworkId)) {
        requestedArtIds.current.add(artworkId);
        db.artworks.get(artworkId).then((record) => {
          if (record?.blob) {
            const blob =
              record.blob instanceof Blob
                ? record.blob
                : new Blob([record.blob], { type: record.mimeType });
            const url = URL.createObjectURL(blob);
            setArtworkUrls((prev) => ({ ...prev, [artworkId]: url }));
          }
        });
      }
      return undefined;
    },
    [artworkUrls]
  );

  const toggleFavourite = useCallback(
    async (trackId: string) => {
      const track = tracks.find((t) => t.id === trackId);
      if (!track) return;
      const next = !track.isFavourite;
      const updatedAt = Date.now();
      await db.tracks.update(trackId, { isFavourite: next, updatedAt });
      setTracks((prev) =>
        prev.map((t) => (t.id === trackId ? { ...t, isFavourite: next, updatedAt } : t))
      );
      await queueIfCloudEnabled('upsert-metadata', trackId);
    },
    [tracks, queueIfCloudEnabled]
  );

  const setTrackRating = useCallback(
    async (trackId: string, rating: number) => {
      const clamped = Math.max(0, Math.min(5, Math.round(rating)));
      const updatedAt = Date.now();
      await db.tracks.update(trackId, { rating: clamped, updatedAt });
      setTracks((prev) =>
        prev.map((t) => (t.id === trackId ? { ...t, rating: clamped, updatedAt } : t))
      );
      await queueIfCloudEnabled('upsert-metadata', trackId);
    },
    [queueIfCloudEnabled]
  );

  const updateTrackMetadata = useCallback(
    async (
      trackId: string,
      updates: Partial<Pick<Track, 'title' | 'artist' | 'album' | 'albumArtist' | 'genre'>>,
      newArtworkBlob?: Blob
    ) => {
      let artworkId: string | undefined;
      if (newArtworkBlob) {
        artworkId = generateId();
        const buf = await newArtworkBlob.arrayBuffer();
        await db.artworks.put({
          id: artworkId,
          mimeType: newArtworkBlob.type || 'image/jpeg',
          blob: buf,
          size: buf.byteLength,
        });
      }

      const updatedAt = Date.now();
      const patch = artworkId ? { ...updates, artworkId, updatedAt } : { ...updates, updatedAt };
      await db.tracks.update(trackId, patch);
      setTracks((prev) => prev.map((t) => (t.id === trackId ? { ...t, ...patch } : t)));
      await queueIfCloudEnabled('upsert-metadata', trackId);
      showToast('Track metadata updated', 'success');
    },
    [showToast, queueIfCloudEnabled]
  );

  const deleteTracks = useCallback(
    async (trackIds: string[], alsoDeleteFromCloud = false) => {
      if (alsoDeleteFromCloud) {
        const targets = await db.tracks.bulkGet(trackIds);
        for (const t of targets) {
          if (t?.cloudSynced) {
            await queueIfCloudEnabled('delete-cloud-track', t.id, {
              cloudObjectKey: t.cloudObjectKey,
            });
          }
        }
      }
      await deleteTracksAndCleanupBlobs(trackIds);
      await refreshLibrary();
      showToast(
        trackIds.length === 1 ? 'Removed 1 track from library' : `Removed ${trackIds.length} tracks`,
        'info'
      );
    },
    [refreshLibrary, showToast, queueIfCloudEnabled]
  );

  const clearLibrary = useCallback(async () => {
    await clearEntireLibrary();
    setTracks([]);
    setPlaylists([]);
    setHistory([]);
    setBookmarks([]);
    showToast('Local music library cleared', 'info');
  }, [showToast]);

  const createPlaylist = useCallback(
    async (name: string, initialTrackIds: string[] = [], description?: string): Promise<Playlist> => {
      const now = Date.now();
      const playlist: Playlist = {
        id: generateId(),
        name: name.trim() || 'Untitled Playlist',
        description: description?.trim() || undefined,
        trackIds: initialTrackIds,
        createdAt: now,
        updatedAt: now,
      };
      await db.playlists.put(playlist);
      setPlaylists((prev) => [playlist, ...prev]);
      await queueIfCloudEnabled('upsert-playlist', playlist.id);
      showToast(`Created playlist "${playlist.name}"`, 'success');
      return playlist;
    },
    [showToast, queueIfCloudEnabled]
  );

  const renamePlaylist = useCallback(
    async (playlistId: string, name: string, description?: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const updatedAt = Date.now();
      const patch =
        description !== undefined
          ? { name: trimmed, description: description.trim() || undefined, updatedAt }
          : { name: trimmed, updatedAt };
      await db.playlists.update(playlistId, patch);
      setPlaylists((prev) =>
        prev.map((p) => (p.id === playlistId ? { ...p, ...patch } : p))
      );
      await queueIfCloudEnabled('upsert-playlist', playlistId);
      showToast('Playlist updated', 'success');
    },
    [showToast, queueIfCloudEnabled]
  );

  const duplicatePlaylist = useCallback(
    async (playlistId: string): Promise<Playlist | null> => {
      const source = playlists.find((p) => p.id === playlistId);
      if (!source) return null;
      return createPlaylist(`${source.name} (Copy)`, [...source.trackIds], source.description);
    },
    [playlists, createPlaylist]
  );

  const deletePlaylist = useCallback(
    async (playlistId: string) => {
      await db.playlists.delete(playlistId);
      setPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
      await queueIfCloudEnabled('delete-cloud-playlist', playlistId);
      showToast('Playlist deleted', 'info');
    },
    [showToast, queueIfCloudEnabled]
  );

  const exportPlaylistM3U = useCallback(
    (playlistId: string) => {
      const pl = playlists.find((p) => p.id === playlistId);
      if (!pl) return;
      const map = new Map(tracks.map((t) => [t.id, t]));
      const lines = ['#EXTM3U', `#PLAYLIST:${pl.name}`];
      for (const id of pl.trackIds) {
        const t = map.get(id);
        if (!t) continue;
        lines.push(`#EXTINF:${Math.round(t.duration)},${t.artist} - ${t.title}`);
        lines.push(`${t.folderPath}/${t.fileName}`);
      }
      const blob = new Blob([lines.join('\n')], { type: 'audio/x-mpegurl' });
      triggerBlobDownload(blob, `${pl.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.m3u`);
      showToast(`Exported "${pl.name}.m3u"`, 'success');
    },
    [playlists, tracks, showToast]
  );

  const addTracksToPlaylist = useCallback(
    async (playlistId: string, trackIds: string[]) => {
      const pl = playlists.find((p) => p.id === playlistId);
      if (!pl) return;
      const nextTrackIds = [...pl.trackIds, ...trackIds];
      const updatedAt = Date.now();
      await db.playlists.update(playlistId, { trackIds: nextTrackIds, updatedAt });
      setPlaylists((prev) =>
        prev.map((p) => (p.id === playlistId ? { ...p, trackIds: nextTrackIds, updatedAt } : p))
      );
      await queueIfCloudEnabled('upsert-playlist', playlistId);
      showToast(`Added ${trackIds.length} track(s) to "${pl.name}"`, 'success');
    },
    [playlists, showToast, queueIfCloudEnabled]
  );

  const removeTrackFromPlaylist = useCallback(
    async (playlistId: string, trackIndex: number) => {
      const pl = playlists.find((p) => p.id === playlistId);
      if (!pl) return;
      const nextTrackIds = pl.trackIds.filter((_, idx) => idx !== trackIndex);
      const updatedAt = Date.now();
      await db.playlists.update(playlistId, { trackIds: nextTrackIds, updatedAt });
      setPlaylists((prev) =>
        prev.map((p) => (p.id === playlistId ? { ...p, trackIds: nextTrackIds, updatedAt } : p))
      );
      await queueIfCloudEnabled('upsert-playlist', playlistId);
    },
    [playlists, queueIfCloudEnabled]
  );

  const reorderPlaylistTracks = useCallback(
    async (playlistId: string, fromIndex: number, toIndex: number) => {
      const pl = playlists.find((p) => p.id === playlistId);
      if (!pl) return;
      const list = [...pl.trackIds];
      const [moved] = list.splice(fromIndex, 1);
      if (!moved) return;
      list.splice(toIndex, 0, moved);
      const updatedAt = Date.now();
      await db.playlists.update(playlistId, { trackIds: list, updatedAt });
      setPlaylists((prev) =>
        prev.map((p) => (p.id === playlistId ? { ...p, trackIds: list, updatedAt } : p))
      );
      await queueIfCloudEnabled('upsert-playlist', playlistId);
    },
    [playlists, queueIfCloudEnabled]
  );

  const addBookmark = useCallback(
    async (trackId: string, positionSec: number, label: string) => {
      const bm: TrackBookmark = {
        id: generateId(),
        trackId,
        positionSec,
        label: label.trim() || 'Bookmark',
        createdAt: Date.now(),
      };
      await db.bookmarks.put(bm);
      setBookmarks((prev) => [bm, ...prev]);
      showToast('Bookmark saved', 'success');
    },
    [showToast]
  );

  const deleteBookmark = useCallback(async (bookmarkId: string) => {
    await db.bookmarks.delete(bookmarkId);
    setBookmarks((prev) => prev.filter((b) => b.id !== bookmarkId));
  }, []);

  const recordPlay = useCallback(async (trackId: string) => {
    const now = Date.now();
    const entry: HistoryEntry = {
      id: generateId(),
      trackId,
      playedAt: now,
    };
    const track = await db.tracks.get(trackId);
    if (track) {
      await db.tracks.update(trackId, {
        playCount: (track.playCount || 0) + 1,
        lastPlayedAt: now,
        updatedAt: now,
      });
    }
    await db.history.put(entry);
    setTracks((prev) =>
      prev.map((t) =>
        t.id === trackId
          ? { ...t, playCount: (t.playCount || 0) + 1, lastPlayedAt: now, updatedAt: now }
          : t
      )
    );
    setHistory((prev) => [entry, ...prev].slice(0, 150));
  }, []);

  return (
    <LibraryContext.Provider
      value={{
        tracks,
        playlists,
        history,
        bookmarks,
        loading,
        toasts,
        showToast,
        dismissToast,
        refreshLibrary,
        getArtworkUrl,
        toggleFavourite,
        setTrackRating,
        updateTrackMetadata,
        deleteTracks,
        clearLibrary,
        createPlaylist,
        renamePlaylist,
        duplicatePlaylist,
        deletePlaylist,
        exportPlaylistM3U,
        addTracksToPlaylist,
        removeTrackFromPlaylist,
        reorderPlaylistTracks,
        addBookmark,
        deleteBookmark,
        recordPlay,
      }}
    >
      {children}
    </LibraryContext.Provider>
  );
};

export function useLibrary(): LibraryContextValue {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error('useLibrary must be used within LibraryProvider');
  return ctx;
}
