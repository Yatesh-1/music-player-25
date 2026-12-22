import React, { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  CheckSquare,
  Disc3,
  Grid,
  Heart,
  List,
  Music,
  Play,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { EmptyState } from '../components/common/EmptyState';
import { MetadataEditorModal } from '../components/library/MetadataEditorModal';
import { PlaylistModal } from '../components/library/PlaylistModal';
import { TrackRow } from '../components/library/TrackRow';
import { useLibrary } from '../state/LibraryContext';
import { usePlayer } from '../state/PlayerContext';
import type { RouteView, SortDirection, SortField, Track } from '../types/music';

interface LibraryPageProps {
  mode: Extract<
    RouteView,
    | 'library'
    | 'songs'
    | 'albums'
    | 'artists'
    | 'album-artists'
    | 'genres'
    | 'favourites'
    | 'recent'
    | 'most-played'
  >;
  onNavigate: (route: RouteView) => void;
}

export const LibraryPage: React.FC<LibraryPageProps> = ({ mode, onNavigate }) => {
  const { tracks, history, getArtworkUrl, deleteTracks } = useLibrary();
  const { playTrack } = usePlayer();

  const [query, setQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('addedAt');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [activeGroupFilter, setActiveGroupFilter] = useState<{
    type: 'album' | 'artist' | 'albumArtist' | 'genre';
    value: string;
  } | null>(null);

  const [editingTrack, setEditingTrack] = useState<Track | null>(null);
  const [playlistTargetIds, setPlaylistTargetIds] = useState<string[] | null>(null);
  const [confirmDeleteIds, setConfirmDeleteIds] = useState<string[] | null>(null);

  // Reset drill-down when switching top-level mode
  React.useEffect(() => {
    setActiveGroupFilter(null);
    setSelectMode(false);
    setSelectedIds(new Set());
  }, [mode]);

  const baseTracks = useMemo(() => {
    if (mode === 'favourites') {
      return tracks.filter((t) => t.isFavourite);
    }
    if (mode === 'most-played') {
      return [...tracks]
        .filter((t) => t.playCount > 0)
        .sort((a, b) => b.playCount - a.playCount);
    }
    if (mode === 'recent') {
      const map = new Map(tracks.map((t) => [t.id, t]));
      const seen = new Set<string>();
      const out: Track[] = [];
      for (const h of history) {
        if (seen.has(h.trackId)) continue;
        const t = map.get(h.trackId);
        if (t) {
          seen.add(h.trackId);
          out.push(t);
        }
      }
      return out;
    }
    return tracks;
  }, [mode, tracks, history]);

  const filteredTracks = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = baseTracks;

    if (activeGroupFilter) {
      list = list.filter(
        (t) => (t[activeGroupFilter.type] || t.artist) === activeGroupFilter.value
      );
    }

    if (q) {
      list = list.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          t.album.toLowerCase().includes(q) ||
          t.genre.toLowerCase().includes(q)
      );
    }

    if (mode === 'recent' || mode === 'most-played') return list;

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (
        sortField === 'addedAt' ||
        sortField === 'duration' ||
        sortField === 'year' ||
        sortField === 'playCount' ||
        sortField === 'rating'
      ) {
        cmp = (a[sortField] || 0) - (b[sortField] || 0);
      } else {
        cmp = String(a[sortField] || '').localeCompare(String(b[sortField] || ''));
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [baseTracks, activeGroupFilter, query, mode, sortField, sortDir]);

  const groupedCollections = useMemo(() => {
    if (
      mode !== 'albums' &&
      mode !== 'artists' &&
      mode !== 'album-artists' &&
      mode !== 'genres'
    ) {
      return [];
    }
    const field =
      mode === 'albums'
        ? 'album'
        : mode === 'artists'
          ? 'artist'
          : mode === 'album-artists'
            ? 'albumArtist'
            : 'genre';
    const map = new Map<string, { name: string; subtitle: string; tracks: Track[]; artworkId?: string }>();

    for (const t of baseTracks) {
      const key =
        (field === 'albumArtist' ? t.albumArtist || t.artist : t[field]) ||
        (mode === 'albums' ? 'Unknown Album' : mode === 'genres' ? 'Unknown Genre' : 'Unknown Artist');
      if (query.trim() && !key.toLowerCase().includes(query.trim().toLowerCase())) continue;
      const existing = map.get(key);
      if (existing) {
        existing.tracks.push(t);
        if (!existing.artworkId && t.artworkId) existing.artworkId = t.artworkId;
      } else {
        map.set(key, {
          name: key,
          subtitle: mode === 'albums' ? t.artist : `${key}`,
          tracks: [t],
          artworkId: t.artworkId,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [mode, baseTracks, query]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const titleMap: Record<typeof mode, string> = {
    library: 'Music Library',
    songs: 'All Songs',
    albums: 'Albums',
    artists: 'Artists',
    'album-artists': 'Album Artists',
    genres: 'Genres',
    favourites: 'Favourites',
    recent: 'Recently Played',
    'most-played': 'Most Played',
  };

  const showGroupedGrid =
    (mode === 'albums' || mode === 'artists' || mode === 'album-artists' || mode === 'genres') &&
    !activeGroupFilter;

  return (
    <div className="page-container">
      <div className="page-header" style={{ marginBottom: 14 }}>
        <div>
          <h1 className="page-title">
            {activeGroupFilter ? activeGroupFilter.value : titleMap[mode]}
          </h1>
          <p className="page-subtitle">
            {activeGroupFilter
              ? `${filteredTracks.length} tracks`
              : showGroupedGrid
                ? `${groupedCollections.length} ${mode}`
                : `${filteredTracks.length} tracks`}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {activeGroupFilter && (
            <button
              className="btn btn-secondary"
              style={{ minHeight: 38, padding: '0 12px', fontSize: 13 }}
              onClick={() => setActiveGroupFilter(null)}
            >
              Back
            </button>
          )}
          {!showGroupedGrid && filteredTracks.length > 0 && (
            <>
              <button
                className="btn btn-primary"
                style={{ minHeight: 38, padding: '0 14px', fontSize: 13 }}
                onClick={() => playTrack(filteredTracks[0], filteredTracks)}
              >
                <Play size={15} />
                Play All
              </button>
              <button
                className={`icon-btn icon-btn-sm ${selectMode ? 'active' : ''}`}
                onClick={() => {
                  setSelectMode((s) => !s);
                  setSelectedIds(new Set());
                }}
                aria-label={selectMode ? 'Done selecting' : 'Select multiple tracks'}
                title={selectMode ? 'Done' : 'Select tracks'}
              >
                <CheckSquare size={18} />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Single-row scrollable category tabs */}
      {(mode === 'library' ||
        mode === 'songs' ||
        mode === 'albums' ||
        mode === 'artists' ||
        mode === 'genres' ||
        mode === 'favourites' ||
        mode === 'recent') && (
        <div className="library-tabs-strip" role="tablist" aria-label="Library sections">
          {(
            [
              ['songs', 'All Songs'],
              ['albums', 'Albums'],
              ['artists', 'Artists'],
              ['genres', 'Genres'],
              ['favourites', 'Favourites'],
              ['recent', 'Recent'],
            ] as Array<[RouteView, string]>
          ).map(([r, label]) => {
            const isActive = mode === r || (mode === 'library' && r === 'songs');
            return (
              <button
                key={r}
                role="tab"
                aria-selected={isActive}
                className={`library-tab ${isActive ? 'active' : ''}`}
                onClick={() => onNavigate(r)}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}

      {/* Compact Search + Sort/View bar */}
      {baseTracks.length > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            marginBottom: 14,
          }}
        >
          <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
            <Search
              size={15}
              style={{
                position: 'absolute',
                left: 11,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
              }}
            />
            <input
              className="input"
              style={{ paddingLeft: 34, minHeight: 38 }}
              placeholder="Search..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search library"
            />
          </div>

          {!showGroupedGrid && mode !== 'recent' && mode !== 'most-played' && (
            <>
              <select
                className="select"
                style={{ minHeight: 38, padding: '0 8px', maxWidth: 128 }}
                value={sortField}
                onChange={(e) => setSortField(e.target.value as SortField)}
                aria-label="Sort by"
              >
                <option value="addedAt">Recent</option>
                <option value="title">Title</option>
                <option value="artist">Artist</option>
                <option value="album">Album</option>
                <option value="duration">Duration</option>
                <option value="playCount">Plays</option>
                <option value="rating">Rating</option>
              </select>

              <button
                className="icon-btn icon-btn-sm"
                onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                aria-label={`Sort direction: ${sortDir}`}
                title={sortDir === 'asc' ? 'Ascending' : 'Descending'}
              >
                <ArrowDownUp size={16} />
              </button>

              <button
                className="icon-btn icon-btn-sm"
                onClick={() => setViewMode((v) => (v === 'list' ? 'grid' : 'list'))}
                aria-label={viewMode === 'list' ? 'Switch to grid view' : 'Switch to list view'}
                title={viewMode === 'list' ? 'Grid view' : 'List view'}
              >
                {viewMode === 'list' ? <Grid size={17} /> : <List size={17} />}
              </button>
            </>
          )}
        </div>
      )}

      {/* Bulk selection bar */}
      {selectMode && selectedIds.size > 0 && (
        <div
          className="surface-panel"
          style={{
            padding: '10px 16px',
            marginBottom: 16,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            borderColor: 'var(--accent)',
          }}
        >
          <span style={{ fontSize: 14, fontWeight: 600 }}>
            {selectedIds.size} selected
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className="btn btn-secondary"
              style={{ minHeight: 34 }}
              onClick={() => setPlaylistTargetIds(Array.from(selectedIds))}
            >
              <Plus size={15} />
              Add to Playlist
            </button>
            <button
              className="btn btn-danger"
              style={{ minHeight: 34 }}
              onClick={() => setConfirmDeleteIds(Array.from(selectedIds))}
            >
              <Trash2 size={15} />
              Delete Selected
            </button>
          </div>
        </div>
      )}

      {/* Empty States */}
      {tracks.length === 0 ? (
        <EmptyState
          icon={Music}
          title="No music in library"
          description="Import local songs, folders, or ZIP archives to start listening offline."
          actionLabel="Import Music"
          onAction={() => onNavigate('import')}
        />
      ) : mode === 'favourites' && baseTracks.length === 0 ? (
        <EmptyState
          icon={Heart}
          title="No favourites yet"
          description="Tap the heart icon on any track to keep your favourites in one place."
        />
      ) : showGroupedGrid ? (
        <div className="media-grid">
          {groupedCollections.map((group) => {
            const artUrl = getArtworkUrl(group.artworkId);
            const groupType =
              mode === 'albums'
                ? 'album'
                : mode === 'artists'
                  ? 'artist'
                  : mode === 'album-artists'
                    ? 'albumArtist'
                    : 'genre';
            return (
              <button
                key={group.name}
                className="media-card"
                onClick={() => setActiveGroupFilter({ type: groupType, value: group.name })}
              >
                <div className="artwork-box">
                  {artUrl ? <img src={artUrl} alt="" /> : <Disc3 size={34} />}
                </div>
                <div style={{ minWidth: 0, width: '100%' }}>
                  <div className="truncate" style={{ fontWeight: 600, fontSize: 14 }}>
                    {group.name}
                  </div>
                  <div className="truncate" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {group.tracks.length} {group.tracks.length === 1 ? 'track' : 'tracks'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      ) : filteredTracks.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching tracks"
          description="Try a different search term or clear your filter."
        />
      ) : viewMode === 'grid' ? (
        <div className="media-grid">
          {filteredTracks.map((track) => {
            const artUrl = getArtworkUrl(track.artworkId);
            return (
              <button
                key={track.id}
                className="media-card"
                onClick={() => playTrack(track, filteredTracks)}
              >
                <div className="artwork-box">
                  {artUrl ? <img src={artUrl} alt="" /> : <Music size={32} />}
                </div>
                <div style={{ minWidth: 0, width: '100%' }}>
                  <div className="truncate" style={{ fontWeight: 600, fontSize: 14 }}>
                    {track.title}
                  </div>
                  <div className="truncate" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {track.artist}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="track-list">
          {filteredTracks.map((track) => (
            <TrackRow
              key={track.id}
              track={track}
              selectable={selectMode}
              selected={selectedIds.has(track.id)}
              onToggleSelect={toggleSelect}
              onPlay={(t) => playTrack(t, filteredTracks)}
              onEditMetadata={setEditingTrack}
              onAddToPlaylist={(t) => setPlaylistTargetIds([t.id])}
              onDelete={(t) => setConfirmDeleteIds([t.id])}
            />
          ))}
        </div>
      )}

      <MetadataEditorModal track={editingTrack} onClose={() => setEditingTrack(null)} />
      <PlaylistModal
        trackIds={playlistTargetIds || []}
        open={Boolean(playlistTargetIds)}
        onClose={() => setPlaylistTargetIds(null)}
      />
      <ConfirmDialog
        open={Boolean(confirmDeleteIds)}
        title="Remove from library?"
        message={`This will remove ${confirmDeleteIds?.length || 0} track(s) and their cached audio from this browser. Original files on your device are not touched.`}
        confirmLabel="Remove"
        danger
        onCancel={() => setConfirmDeleteIds(null)}
        onConfirm={async () => {
          if (confirmDeleteIds) {
            await deleteTracks(confirmDeleteIds);
            setSelectedIds(new Set());
            setSelectMode(false);
          }
          setConfirmDeleteIds(null);
        }}
      />
    </div>
  );
};
