import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Copy,
  Download,
  Edit2,
  ListMusic,
  Play,
  Plus,
  Shuffle,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { EmptyState } from '../components/common/EmptyState';
import { TrackRow } from '../components/library/TrackRow';
import { useLibrary } from '../state/LibraryContext';
import { usePlayer } from '../state/PlayerContext';
import type { Playlist, Track } from '../types/music';

interface PlaylistsPageProps {
  selectedPlaylistId: string | null;
  onSelectPlaylist: (id: string | null) => void;
}

export const PlaylistsPage: React.FC<PlaylistsPageProps> = ({
  selectedPlaylistId,
  onSelectPlaylist,
}) => {
  const {
    tracks,
    playlists,
    getArtworkUrl,
    createPlaylist,
    renamePlaylist,
    duplicatePlaylist,
    deletePlaylist,
    exportPlaylistM3U,
    removeTrackFromPlaylist,
    reorderPlaylistTracks,
  } = useLibrary();
  const { playTrack } = usePlayer();

  const [newName, setNewName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<Playlist | null>(null);

  const trackMap = useMemo(() => new Map(tracks.map((t) => [t.id, t])), [tracks]);

  const smartPlaylists = useMemo(() => {
    const mostPlayed = [...tracks]
      .filter((t) => t.playCount > 0)
      .sort((a, b) => b.playCount - a.playCount)
      .slice(0, 25);
    const recentlyAdded = [...tracks].sort((a, b) => b.addedAt - a.addedAt).slice(0, 25);
    const forgotten = [...tracks]
      .filter((t) => t.playCount === 0)
      .sort((a, b) => a.addedAt - b.addedAt)
      .slice(0, 25);
    const topRated = [...tracks]
      .filter((t) => (t.rating || 0) >= 4)
      .sort((a, b) => (b.rating || 0) - (a.rating || 0))
      .slice(0, 25);
    const longest = [...tracks].sort((a, b) => b.duration - a.duration).slice(0, 20);
    const shortest = [...tracks]
      .filter((t) => t.duration > 0)
      .sort((a, b) => a.duration - b.duration)
      .slice(0, 20);
    const lossless = tracks.filter((t) => ['FLAC', 'WAV', 'AIFF'].includes(t.format));
    return [
      { id: 'smart-most-played', name: 'Frequently Played', tracks: mostPlayed },
      { id: 'smart-recent', name: 'Recently Added', tracks: recentlyAdded },
      { id: 'smart-forgotten', name: 'Forgotten Tracks', tracks: forgotten },
      { id: 'smart-top-rated', name: 'Top Rated (4-5★)', tracks: topRated },
      { id: 'smart-longest', name: 'Longest Tracks', tracks: longest },
      { id: 'smart-shortest', name: 'Shortest Tracks', tracks: shortest },
      { id: 'smart-lossless', name: 'Lossless Audio', tracks: lossless },
    ];
  }, [tracks]);

  const activeUserPlaylist = playlists.find((p) => p.id === selectedPlaylistId) || null;
  const activeSmartPlaylist = smartPlaylists.find((s) => s.id === selectedPlaylistId) || null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const pl = await createPlaylist(newName);
    setNewName('');
    onSelectPlaylist(pl.id);
  };

  if (activeUserPlaylist || activeSmartPlaylist) {
    const isSmart = Boolean(activeSmartPlaylist);
    const title = activeUserPlaylist?.name || activeSmartPlaylist?.name || 'Playlist';
    const plTracks: Track[] = activeUserPlaylist
      ? activeUserPlaylist.trackIds
          .map((id) => trackMap.get(id))
          .filter((t): t is Track => Boolean(t))
      : activeSmartPlaylist!.tracks;

    return (
      <div className="page-container">
        <div className="page-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              className="icon-btn"
              onClick={() => onSelectPlaylist(null)}
              aria-label="Back to playlists"
            >
              <ArrowLeft size={20} />
            </button>
            <div>
              <h1 className="page-title">{title}</h1>
              <p className="page-subtitle">
                {isSmart ? 'Smart Playlist · ' : ''}
                {plTracks.length} {plTracks.length === 1 ? 'track' : 'tracks'}
              </p>
            </div>
          </div>

          {plTracks.length > 0 && (
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className="btn btn-primary"
                onClick={() => playTrack(plTracks[0], plTracks)}
              >
                <Play size={16} />
                Play
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => {
                  const shuffled = [...plTracks].sort(() => Math.random() - 0.5);
                  playTrack(shuffled[0], shuffled);
                }}
              >
                <Shuffle size={16} />
                Shuffle
              </button>
            </div>
          )}
        </div>

        {plTracks.length === 0 ? (
          <EmptyState
            icon={ListMusic}
            title="This playlist is empty"
            description="Add songs from All Songs or Folder View using the + button on any track."
          />
        ) : (
          <div className="track-list">
            {plTracks.map((track, idx) => (
              <div key={`${track.id}-${idx}`} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <TrackRow track={track} onPlay={(t) => playTrack(t, plTracks)} />
                </div>
                {activeUserPlaylist && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    <button
                      className="icon-btn icon-btn-sm"
                      disabled={idx === 0}
                      onClick={() => reorderPlaylistTracks(activeUserPlaylist.id, idx, idx - 1)}
                      aria-label="Move track up"
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      className="icon-btn icon-btn-sm"
                      disabled={idx === plTracks.length - 1}
                      onClick={() => reorderPlaylistTracks(activeUserPlaylist.id, idx, idx + 1)}
                      aria-label="Move track down"
                    >
                      <ArrowDown size={14} />
                    </button>
                    <button
                      className="icon-btn icon-btn-sm"
                      onClick={() => removeTrackFromPlaylist(activeUserPlaylist.id, idx)}
                      aria-label={`Remove ${track.title} from playlist`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Playlists</h1>
          <p className="page-subtitle">Custom collections and automatic smart playlists.</p>
        </div>
      </div>

      {/* Create playlist form */}
      <form
        onSubmit={handleCreate}
        style={{ display: 'flex', gap: 10, maxWidth: 440, marginBottom: 24 }}
      >
        <input
          className="input"
          placeholder="New playlist name..."
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          aria-label="New playlist name"
        />
        <button type="submit" className="btn btn-primary" disabled={!newName.trim()}>
          <Plus size={16} />
          Create
        </button>
      </form>

      {/* Smart Playlists — compact horizontal strip */}
      <h2 style={{ margin: '0 0 10px', fontSize: 15, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
        <Sparkles size={16} style={{ color: 'var(--accent)' }} />
        Smart Playlists
      </h2>
      <div className="library-tabs-strip" style={{ marginBottom: 22 }}>
        {smartPlaylists.map((sp) => (
          <button
            key={sp.id}
            className="surface-panel"
            onClick={() => onSelectPlaylist(sp.id)}
            style={{
              flexShrink: 0,
              textAlign: 'left',
              padding: '10px 14px',
              borderRadius: 'var(--radius-md)',
              minWidth: 148,
            }}
          >
            <div style={{ fontWeight: 600, fontSize: 13 }}>{sp.name}</div>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
              {sp.tracks.length} {sp.tracks.length === 1 ? 'track' : 'tracks'}
            </div>
          </button>
        ))}
      </div>

      {/* User Playlists */}
      <h2 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 700 }}>Your Playlists</h2>
      {playlists.length === 0 ? (
        <EmptyState
          icon={ListMusic}
          title="No custom playlists yet"
          description="Create a playlist above to organize your favourite tracks and albums."
        />
      ) : (
        <div className="media-grid">
          {playlists.map((pl) => {
            const firstTrack = pl.trackIds.map((id) => trackMap.get(id)).find(Boolean);
            const artUrl = firstTrack ? getArtworkUrl(firstTrack.artworkId) : undefined;
            const isRenaming = renamingId === pl.id;

            return (
              <div key={pl.id} className="media-card">
                <button
                  onClick={() => onSelectPlaylist(pl.id)}
                  style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 10 }}
                >
                  <div className="artwork-box">
                    {artUrl ? <img src={artUrl} alt="" /> : <ListMusic size={32} />}
                  </div>
                </button>

                {isRenaming ? (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await renamePlaylist(pl.id, renameValue);
                      setRenamingId(null);
                    }}
                    style={{ display: 'flex', gap: 6 }}
                  >
                    <input
                      className="input"
                      style={{ minHeight: 32, fontSize: 13 }}
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      autoFocus
                    />
                    <button type="submit" className="btn btn-primary" style={{ minHeight: 32, padding: '0 10px' }}>
                      Save
                    </button>
                  </form>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <button
                      onClick={() => onSelectPlaylist(pl.id)}
                      style={{ minWidth: 0, textAlign: 'left', width: '100%' }}
                    >
                      <div
                        className="truncate"
                        style={{
                          fontFamily: 'var(--font-display)',
                          fontWeight: 900,
                          fontSize: 16,
                          textTransform: 'uppercase',
                        }}
                      >
                        {pl.name}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        {pl.trackIds.length} {pl.trackIds.length === 1 ? 'track' : 'tracks'}
                      </div>
                    </button>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--border-subtle)', paddingTop: 4 }}>
                      <button
                        className="icon-btn icon-btn-sm"
                        onClick={() => duplicatePlaylist(pl.id)}
                        aria-label={`Duplicate ${pl.name}`}
                        title="Duplicate playlist"
                      >
                        <Copy size={14} />
                      </button>
                      <button
                        className="icon-btn icon-btn-sm"
                        onClick={() => exportPlaylistM3U(pl.id)}
                        aria-label={`Export ${pl.name} as M3U`}
                        title="Export M3U"
                      >
                        <Download size={14} />
                      </button>
                      <button
                        className="icon-btn icon-btn-sm"
                        onClick={() => {
                          setRenamingId(pl.id);
                          setRenameValue(pl.name);
                        }}
                        aria-label={`Rename ${pl.name}`}
                        title="Rename playlist"
                      >
                        <Edit2 size={14} />
                      </button>
                      <button
                        className="icon-btn icon-btn-sm"
                        onClick={() => setConfirmDelete(pl)}
                        aria-label={`Delete ${pl.name}`}
                        title="Delete playlist"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="Delete playlist?"
        message={`Delete "${confirmDelete?.name}"? Your imported audio tracks will remain in your library.`}
        confirmLabel="Delete"
        danger
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (confirmDelete) await deletePlaylist(confirmDelete.id);
          setConfirmDelete(null);
        }}
      />
    </div>
  );
};
