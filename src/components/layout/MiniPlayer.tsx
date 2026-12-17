import React from 'react';
import {
  ChevronUp,
  Heart,
  ListOrdered,
  Music,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { useLibrary } from '../../state/LibraryContext';
import { usePlayer } from '../../state/PlayerContext';

export const MiniPlayer: React.FC = () => {
  const { getArtworkUrl, toggleFavourite } = useLibrary();
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    togglePlayPause,
    playNext,
    playPrevious,
    setNowPlayingOpen,
    setQueueOpen,
  } = usePlayer();

  if (!currentTrack) {
    return null;
  }

  const artUrl = getArtworkUrl(currentTrack.artworkId);
  const progressRatio = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;

  return (
    <div className="mini-player" role="region" aria-label="Mini music player">
      <div className="mini-player-progress" aria-hidden="true">
        <div
          className="mini-player-progress-fill"
          style={{ transform: `scaleX(${progressRatio})` }}
        />
      </div>

      <button
        onClick={() => setNowPlayingOpen(true)}
        aria-label="Open Now Playing screen"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          minWidth: 0,
          flex: 1,
          textAlign: 'left',
        }}
      >
        <div
          style={{
            width: 46,
            height: 46,
            borderRadius: 'var(--radius-sm)',
            backgroundColor: 'var(--bg-elevated)',
            overflow: 'hidden',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            color: 'var(--text-muted)',
          }}
        >
          {artUrl ? (
            <img src={artUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          ) : (
            <Music size={20} />
          )}
        </div>
        <div style={{ minWidth: 0 }}>
          <div className="truncate" style={{ fontWeight: 600, fontSize: 14 }}>
            {currentTrack.title}
          </div>
          <div className="truncate" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            {currentTrack.artist}
          </div>
        </div>
      </button>

      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <button
          className={`icon-btn icon-btn-sm ${currentTrack.isFavourite ? 'active' : ''}`}
          onClick={() => toggleFavourite(currentTrack.id)}
          aria-label={currentTrack.isFavourite ? 'Remove from favourites' : 'Add to favourites'}
        >
          <Heart size={18} fill={currentTrack.isFavourite ? 'currentColor' : 'none'} />
        </button>

        <button
          className="icon-btn icon-btn-sm mini-player-hide-compact"
          onClick={playPrevious}
          aria-label="Previous track"
        >
          <SkipBack size={18} />
        </button>

        <button
          className="icon-btn"
          onClick={togglePlayPause}
          aria-label={isPlaying ? 'Pause' : 'Play'}
          style={{
            backgroundColor: 'var(--accent)',
            color: 'var(--accent-contrast)',
          }}
        >
          {isPlaying ? <Pause size={18} /> : <Play size={18} style={{ marginLeft: 2 }} />}
        </button>

        <button
          className="icon-btn icon-btn-sm"
          onClick={playNext}
          aria-label="Next track"
        >
          <SkipForward size={18} />
        </button>

        <button
          className="icon-btn icon-btn-sm mini-player-hide-compact"
          onClick={() => setQueueOpen(true)}
          aria-label="Open playback queue"
        >
          <ListOrdered size={18} />
        </button>

        <button
          className="icon-btn icon-btn-sm mini-player-hide-compact"
          onClick={() => setNowPlayingOpen(true)}
          aria-label="Expand player"
        >
          <ChevronUp size={18} />
        </button>
      </div>
    </div>
  );
};
