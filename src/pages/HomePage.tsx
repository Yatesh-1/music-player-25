import React from 'react';
import {
  Clock,
  Cloud,
  FolderOpen,
  HardDrive,
  Heart,
  Music,
  Play,
  Settings,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import { EmptyState } from '../components/common/EmptyState';
import { TrackRow } from '../components/library/TrackRow';
import { recommendTracksFromLibrary } from '../services/queueManager';
import { useLibrary } from '../state/LibraryContext';
import { usePlayer } from '../state/PlayerContext';
import type { RouteView } from '../types/music';

interface HomePageProps {
  onNavigate: (route: RouteView) => void;
}

export const HomePage: React.FC<HomePageProps> = ({ onNavigate }) => {
  const { tracks, playlists, history, getArtworkUrl } = useLibrary();
  const { playTrack, currentTrack, isPlaying, togglePlayPause, recommendationsEnabled } = usePlayer();

  const recentTracks = React.useMemo(() => {
    const seen = new Set<string>();
    const map = new Map(tracks.map((t) => [t.id, t]));
    const result = [];
    for (const h of history) {
      if (seen.has(h.trackId)) continue;
      const t = map.get(h.trackId);
      if (t) {
        seen.add(h.trackId);
        result.push(t);
      }
      if (result.length >= 6) break;
    }
    return result;
  }, [history, tracks]);

  const recentlyAdded = React.useMemo(
    () => [...tracks].sort((a, b) => b.addedAt - a.addedAt).slice(0, 6),
    [tracks]
  );

  const recommended = React.useMemo(
    () => (recommendationsEnabled ? recommendTracksFromLibrary(tracks, 6) : []),
    [tracks, recommendationsEnabled]
  );

  const favCount = tracks.filter((t) => t.isFavourite).length;

  const handleShuffleAll = () => {
    const playable = tracks.filter((t) => t.playable);
    if (playable.length === 0) return;
    const shuffled = [...playable].sort(() => Math.random() - 0.5);
    playTrack(shuffled[0], shuffled);
  };

  const featuredTrack = currentTrack || recentlyAdded[0] || null;
  const featuredArt = featuredTrack ? getArtworkUrl(featuredTrack.artworkId) : undefined;

  return (
    <div className="page-container">
      {/* Editorial Hero Stage */}
      <section className="hero-stage" aria-label="Sonora Music Hero">
        <div style={{ position: 'relative', zIndex: 1 }}>
          <h1 className="hero-headline">
            Your Music.
            <br />
            Always Offline.
          </h1>
          <p
            style={{
              margin: '12px 0 18px',
              maxWidth: 460,
              fontSize: 14,
              color: 'rgba(250, 244, 240, 0.85)',
            }}
          >
            Personal audio library with folder hierarchy, automatic video-to-audio import, and
            studio EQ — stored privately on your device.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button className="btn btn-primary" onClick={() => onNavigate('import')}>
              <FolderOpen size={17} />
              Import Music
            </button>
            {tracks.length > 0 && (
              <button
                className="btn btn-secondary"
                style={{ backgroundColor: 'rgba(17, 7, 6, 0.72)', color: '#faf4f0', borderColor: 'rgba(250, 232, 224, 0.25)' }}
                onClick={handleShuffleAll}
              >
                <Shuffle size={17} />
                Shuffle All
              </button>
            )}
          </div>
        </div>

        {featuredTrack ? (
          <button
            className="hero-pass-card"
            onClick={() =>
              currentTrack
                ? togglePlayPause()
                : playTrack(featuredTrack, recentlyAdded.length ? recentlyAdded : tracks)
            }
          >
            <div className="artwork-box" style={{ width: 64, height: 64 }}>
              {featuredArt ? <img src={featuredArt} alt="" /> : <Music size={26} />}
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase' }}>
                {currentTrack ? (isPlaying ? 'Now Playing' : 'Resume Track') : 'Featured Track'}
              </div>
              <div className="truncate" style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>
                {featuredTrack.title}
              </div>
              <div className="truncate" style={{ fontSize: 12, color: 'rgba(250, 244, 240, 0.72)' }}>
                {featuredTrack.artist} · {featuredTrack.format}
              </div>
            </div>
            <Play size={20} style={{ color: 'var(--accent)', flexShrink: 0 }} />
          </button>
        ) : (
          <div className="hero-pass-card" style={{ justifyContent: 'space-between' }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase' }}>
                Ready Offline
              </div>
              <div style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>
                Import Folders, Songs, ZIP or MP4
              </div>
            </div>
            <div style={{ display: 'flex', gap: 4 }}>
              <button
                className="icon-btn icon-btn-sm"
                onClick={() => onNavigate('cloud-sync')}
                aria-label="Cloud Sync"
                style={{ color: '#faf4f0' }}
              >
                <Cloud size={18} />
              </button>
              <button
                className="icon-btn icon-btn-sm"
                onClick={() => onNavigate('storage')}
                aria-label="Storage Manager"
                style={{ color: '#faf4f0' }}
              >
                <HardDrive size={18} />
              </button>
              <button
                className="icon-btn icon-btn-sm"
                onClick={() => onNavigate('settings')}
                aria-label="Settings"
                style={{ color: '#faf4f0' }}
              >
                <Settings size={18} />
              </button>
            </div>
          </div>
        )}
      </section>

      {tracks.length === 0 ? (
        <EmptyState
          icon={Music}
          title="Your library is empty"
          description="Import a music folder, select multiple audio files, or extract a ZIP archive. Everything stays locally on your device for offline playback."
          actionLabel="Import Music Now"
          onAction={() => onNavigate('import')}
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
          {/* Quick summary row */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
              gap: 12,
            }}
          >
            <button
              className="surface-panel"
              onClick={() => onNavigate('songs')}
              style={{ textAlign: 'left', padding: 16 }}
            >
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Songs</div>
              <div className="tabular-nums" style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>
                {tracks.length}
              </div>
            </button>

            <button
              className="surface-panel"
              onClick={() => onNavigate('playlists')}
              style={{ textAlign: 'left', padding: 16 }}
            >
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Playlists</div>
              <div className="tabular-nums" style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>
                {playlists.length}
              </div>
            </button>

            <button
              className="surface-panel"
              onClick={() => onNavigate('favourites')}
              style={{ textAlign: 'left', padding: 16 }}
            >
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Favourites</div>
              <div
                className="tabular-nums"
                style={{
                  fontSize: 24,
                  fontWeight: 700,
                  marginTop: 4,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                {favCount}
                <Heart size={18} style={{ color: 'var(--accent)' }} />
              </div>
            </button>

            {currentTrack && (
              <button
                className="surface-panel"
                onClick={togglePlayPause}
                style={{
                  textAlign: 'left',
                  padding: 16,
                  borderColor: 'var(--accent)',
                  backgroundColor: 'var(--accent-subtle)',
                }}
              >
                <div style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 600 }}>
                  {isPlaying ? 'Now Playing' : 'Resume Track'}
                </div>
                <div
                  className="truncate"
                  style={{ fontSize: 15, fontWeight: 700, marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}
                >
                  <Play size={15} />
                  <span className="truncate">{currentTrack.title}</span>
                </div>
              </button>
            )}
          </div>

          {/* Recently Played */}
          {recentTracks.length > 0 && (
            <section>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Clock size={18} style={{ color: 'var(--accent)' }} />
                  Recently Played
                </h2>
                <button className="btn btn-ghost" style={{ minHeight: 32, fontSize: 13 }} onClick={() => onNavigate('recent')}>
                  View all
                </button>
              </div>
              <div className="track-list">
                {recentTracks.map((track) => (
                  <TrackRow
                    key={track.id}
                    track={track}
                    onPlay={(t) => playTrack(t, recentTracks)}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Local Library Picks (Rule-Based) */}
          {recommended.length > 0 && (
            <section>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Sparkles size={18} style={{ color: 'var(--accent)' }} />
                  Picked From Your Library
                </h2>
              </div>
              <div className="track-list">
                {recommended.map((track) => (
                  <TrackRow
                    key={track.id}
                    track={track}
                    onPlay={(t) => playTrack(t, recommended)}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Recently Added */}
          <section>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Recently Added</h2>
              <button className="btn btn-ghost" style={{ minHeight: 32, fontSize: 13 }} onClick={() => onNavigate('songs')}>
                All songs
              </button>
            </div>
            <div className="media-grid">
              {recentlyAdded.map((track) => {
                const artUrl = getArtworkUrl(track.artworkId);
                return (
                  <button
                    key={track.id}
                    className="media-card"
                    onClick={() => playTrack(track, recentlyAdded)}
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
          </section>
        </div>
      )}
    </div>
  );
};
