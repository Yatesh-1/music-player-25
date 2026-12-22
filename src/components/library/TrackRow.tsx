import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  Edit3,
  Heart,
  ListPlus,
  MoreHorizontal,
  Music,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { useLibrary } from '../../state/LibraryContext';
import { usePlayer } from '../../state/PlayerContext';
import type { Track } from '../../types/music';
import { formatDuration } from '../../utils/formatTime';

interface TrackRowProps {
  track: Track;
  index?: number;
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (trackId: string) => void;
  onPlay: (track: Track) => void;
  onEditMetadata?: (track: Track) => void;
  onAddToPlaylist?: (track: Track) => void;
  onDelete?: (track: Track) => void;
}

export const TrackRow: React.FC<TrackRowProps> = ({
  track,
  selectable = false,
  selected = false,
  onToggleSelect,
  onPlay,
  onEditMetadata,
  onAddToPlaylist,
  onDelete,
}) => {
  const { getArtworkUrl, toggleFavourite } = useLibrary();
  const { currentTrack, isPlaying, togglePlayPause, playNextInQueue } = usePlayer();
  const [menuOpen, setMenuOpen] = useState(false);

  const isCurrent = currentTrack?.id === track.id;
  const artUrl = getArtworkUrl(track.artworkId);

  const handlePrimaryClick = () => {
    if (selectable && onToggleSelect) {
      onToggleSelect(track.id);
      return;
    }
    if (isCurrent) {
      togglePlayPause();
    } else {
      onPlay(track);
    }
  };

  return (
    <div
      className={`track-row ${isCurrent ? 'playing' : ''} ${selected ? 'selected' : ''}`}
      data-testid={`track-row-${track.id}`}
    >
      <button
        onClick={handlePrimaryClick}
        aria-label={
          selectable
            ? `${selected ? 'Deselect' : 'Select'} ${track.title}`
            : isCurrent && isPlaying
              ? `Pause ${track.title}`
              : `Play ${track.title}`
        }
        style={{
          position: 'relative',
          width: 44,
          height: 44,
          borderRadius: 'var(--radius-sm)',
          backgroundColor: 'var(--bg-elevated)',
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: isCurrent ? 'var(--accent)' : 'var(--text-muted)',
        }}
      >
        {selectable ? (
          <div
            style={{
              width: 22,
              height: 22,
              borderRadius: 'var(--radius-sm)',
              border: `2px solid ${selected ? 'var(--accent)' : 'var(--border-strong)'}`,
              backgroundColor: selected ? 'var(--accent)' : 'transparent',
              color: 'var(--accent-contrast)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {selected && <Check size={14} strokeWidth={3} />}
          </div>
        ) : artUrl ? (
          <img src={artUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : !isCurrent ? (
          <Music size={18} />
        ) : null}

        {!selectable && isCurrent && (
          <span
            style={{
              position: 'absolute',
              inset: 0,
              backgroundColor: 'rgba(11, 12, 15, 0.62)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--accent)',
            }}
          >
            {isPlaying ? (
              <span className="eq-bars" aria-hidden="true">
                <span className="eq-bar" />
                <span className="eq-bar" />
                <span className="eq-bar" />
              </span>
            ) : (
              <Play size={16} />
            )}
          </span>
        )}
      </button>

      <div
        onClick={handlePrimaryClick}
        style={{ minWidth: 0, cursor: 'pointer' }}
      >
        <div
          className="truncate"
          style={{
            fontWeight: isCurrent ? 700 : 500,
            color: isCurrent ? 'var(--accent)' : 'var(--text-primary)',
            fontSize: 14,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <span className="truncate">{track.title}</span>
          {!track.playable && (
            <span
              title={track.playabilityReason || 'Unsupported codec in this browser'}
              style={{ color: 'var(--warning)', display: 'inline-flex', flexShrink: 0 }}
            >
              <AlertCircle size={14} />
            </span>
          )}
        </div>
        <div
          className="truncate"
          style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 1 }}
        >
          {track.artist} — {track.album}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 4, position: 'relative' }}>
        <span
          className="tabular-nums"
          style={{ fontSize: 12, color: 'var(--text-muted)', marginRight: 4 }}
        >
          {formatDuration(track.duration)}
        </span>

        <button
          className={`icon-btn icon-btn-sm ${track.isFavourite ? 'active' : ''}`}
          onClick={() => toggleFavourite(track.id)}
          aria-label={track.isFavourite ? 'Remove from favourites' : 'Add to favourites'}
          title={track.isFavourite ? 'Remove from favourites' : 'Add to favourites'}
        >
          <Heart size={16} fill={track.isFavourite ? 'currentColor' : 'none'} />
        </button>

        <div className="track-row-secondary-actions">
          <button
            className="icon-btn icon-btn-sm"
            onClick={() => playNextInQueue(track)}
            aria-label={`Play ${track.title} next`}
            title="Play next"
          >
            <ListPlus size={16} />
          </button>

          {onAddToPlaylist && (
            <button
              className="icon-btn icon-btn-sm"
              onClick={() => onAddToPlaylist(track)}
              aria-label={`Add ${track.title} to playlist`}
              title="Add to playlist"
            >
              <Plus size={16} />
            </button>
          )}

          {onEditMetadata && (
            <button
              className="icon-btn icon-btn-sm"
              onClick={() => onEditMetadata(track)}
              aria-label={`Edit metadata for ${track.title}`}
              title="Edit info"
            >
              <Edit3 size={15} />
            </button>
          )}

          {onDelete && (
            <button
              className="icon-btn icon-btn-sm"
              onClick={() => onDelete(track)}
              aria-label={`Delete ${track.title}`}
              title="Remove from library"
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>

        <button
          className="icon-btn icon-btn-sm track-row-more-btn"
          onClick={() => setMenuOpen((o) => !o)}
          aria-label={`More actions for ${track.title}`}
          aria-expanded={menuOpen}
        >
          <MoreHorizontal size={16} />
        </button>

        {menuOpen && (
          <div
            className="surface-panel"
            style={{
              position: 'absolute',
              right: 0,
              top: '100%',
              zIndex: 'var(--z-drawer)' as unknown as number,
              padding: 6,
              minWidth: 170,
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
              boxShadow: 'var(--shadow-lg)',
            }}
          >
            <button
              className="btn btn-ghost"
              style={{ justifyContent: 'flex-start', minHeight: 38, fontSize: 13 }}
              onClick={() => {
                setMenuOpen(false);
                playNextInQueue(track);
              }}
            >
              <ListPlus size={15} /> Play Next
            </button>
            {onAddToPlaylist && (
              <button
                className="btn btn-ghost"
                style={{ justifyContent: 'flex-start', minHeight: 38, fontSize: 13 }}
                onClick={() => {
                  setMenuOpen(false);
                  onAddToPlaylist(track);
                }}
              >
                <Plus size={15} /> Add to Playlist
              </button>
            )}
            {onEditMetadata && (
              <button
                className="btn btn-ghost"
                style={{ justifyContent: 'flex-start', minHeight: 38, fontSize: 13 }}
                onClick={() => {
                  setMenuOpen(false);
                  onEditMetadata(track);
                }}
              >
                <Edit3 size={15} /> Edit Info
              </button>
            )}
            {onDelete && (
              <button
                className="btn btn-ghost"
                style={{ justifyContent: 'flex-start', minHeight: 38, fontSize: 13, color: 'var(--danger)' }}
                onClick={() => {
                  setMenuOpen(false);
                  onDelete(track);
                }}
              >
                <Trash2 size={15} /> Remove
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
