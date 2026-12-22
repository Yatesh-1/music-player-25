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
        <div style={{ position: 'relative', zIndex: 2 }}>
          <div className="hero-pill">
            <span>Personal Audio</span>
            <span>·</span>
            <span>100% Offline PWA</span>
          </div>
          <h1 className="hero-headline">
            The Night
            <br />
            Has A Sound.
          </h1>
          <p
            style={{
              margin: '14px 0 20px',
              maxWidth: 440,
              fontSize: 14,
              color: 'rgba(250, 244, 240, 0.88)',
            }}
          >
            Your personal music collection, folders, and video-extracted tracks — stored privately
            on your device with zero subscriptions.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button
              className="btn"
              style={{
                backgroundColor: '#faf4f0',
                color: '#110706',
                borderRadius: 'var(--radius-sm)',
                fontWeight: 800,
                textTransform: 'uppercase',
                fontSize: 12,
                letterSpacing: '0.03em',
              }}
              onClick={() => onNavigate('import')}
            >
              <FolderOpen size={16} />
              Import Music
            </button>
            {tracks.length > 0 && (
              <button
                className="btn"
                style={{
                  backgroundColor: 'rgba(17, 7, 6, 0.85)',
                  color: '#faf4f0',
                  border: '1px solid rgba(250, 232, 224, 0.3)',
                  borderRadius: 'var(--radius-sm)',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  fontSize: 12,
                  letterSpacing: '0.03em',
                }}
                onClick={handleShuffleAll}
              >
                <Shuffle size={16} />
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
            <div style={{ position: 'relative', width: '100%', aspectRatio: '16 / 9', overflow: 'hidden', borderRadius: 2, backgroundColor: '#24130f', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {featuredArt ? (
                <img src={featuredArt} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <Music size={34} style={{ color: 'var(--accent)' }} />
              )}
              <span className="nocteva-card-badge" style={{ backgroundColor: 'var(--accent)', color: '#110706' }}>
                {currentTrack ? (isPlaying ? 'Playing' : 'Paused') : 'Featured'}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10 }}>
              <div style={{ minWidth: 0 }}>
                <div className="truncate" style={{ fontFamily: 'var(--font-display)', fontSize: 18, fontWeight: 900, textTransform: 'uppercase' }}>
                  {featuredTrack.title}
                </div>
                <div className="truncate" style={{ fontSize: 11, color: 'rgba(250, 244, 240, 0.72)', textTransform: 'uppercase' }}>
                  {featuredTrack.artist} · {featuredTrack.format}
                </div>
              </div>
              <span style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 900, color: 'var(--accent)', flexShrink: 0 }}>
                <Play size={22} />
              </span>
            </div>
          </button>
        ) : (
          <div className="hero-pass-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="nocteva-card-badge" style={{ position: 'static', backgroundColor: 'var(--accent)', color: '#110706' }}>
                Offline Pass
              </span>
              <div style={{ display: 'flex', gap: 2 }}>
                <button
                  className="icon-btn icon-btn-sm"
                  onClick={() => onNavigate('cloud-sync')}
                  aria-label="Cloud Sync"
                  style={{ color: '#faf4f0' }}
                >
                  <Cloud size={17} />
                </button>
                <button
                  className="icon-btn icon-btn-sm"
                  onClick={() => onNavigate('storage')}
                  aria-label="Storage Manager"
                  style={{ color: '#faf4f0' }}
                >
                  <HardDrive size={17} />
                </button>
                <button
                  className="icon-btn icon-btn-sm"
                  onClick={() => onNavigate('settings')}
                  aria-label="Settings"
                  style={{ color: '#faf4f0' }}
                >
                  <Settings size={17} />
                </button>
              </div>
            </div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 900, textTransform: 'uppercase' }}>
              Folders · MP3 · FLAC · MP4
            </div>
            <div style={{ fontSize: 12, color: 'rgba(250, 244, 240, 0.74)' }}>
              Import your first folder or video songs to start listening offline.
            </div>
          </div>
        )}
      </section>

      {/* Angled Marquee Strip */}
      <div className="nocteva-ticker-wrap" aria-hidden="true">
        <div className="nocteva-ticker-band">
          {[0, 1].map((dup) => (
            <div key={dup} className="nocteva-ticker-track">
              <span>SONORA AUDIO</span>
              <span>✦</span>
              <span>OFFLINE LIBRARY</span>
              <span>✦</span>
              <span>FOLDER HIERARCHY</span>
              <span>✦</span>
              <span>VIDEO TO AUDIO</span>
              <span>✦</span>
              <span>10-BAND STUDIO EQ</span>
              <span>✦</span>
              <span>ZERO ADS</span>
              <span>✦</span>
            </div>
          ))}
        </div>
      </div>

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

          {/* Recently Added (Nocteva Editorial Card Grid) */}
          <section>
            <div className="nocteva-section-head">
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase' }}>
                  Your Collection
                </div>
                <h2 className="nocteva-section-title">New Tracks. Louder Nights.</h2>
              </div>
              <button
                className="btn btn-secondary"
                style={{ minHeight: 36, fontSize: 12, textTransform: 'uppercase', borderRadius: 'var(--radius-sm)' }}
                onClick={() => onNavigate('songs')}
              >
                View All Songs
              </button>
            </div>
            <div className="media-grid">
              {recentlyAdded.map((track) => {
                const artUrl = getArtworkUrl(track.artworkId);
                return (
                  <button
                    key={track.id}
                    className="nocteva-card"
                    onClick={() => playTrack(track, recentlyAdded)}
                  >
                    <div className="nocteva-card-art">
                      {artUrl ? <img src={artUrl} alt="" /> : <Music size={38} style={{ color: '#faf4f0', opacity: 0.7 }} />}
                      <span className="nocteva-card-badge">{track.format}</span>
                    </div>
                    <div style={{ padding: '12px 12px 14px', minWidth: 0, width: '100%' }}>
                      <div
                        className="truncate"
                        style={{
                          fontFamily: 'var(--font-display)',
                          fontWeight: 900,
                          fontSize: 16,
                          textTransform: 'uppercase',
                        }}
                      >
                        {track.title}
                      </div>
                      <div
                        className="truncate"
                        style={{
                          fontSize: 11,
                          color: 'var(--accent)',
                          fontWeight: 600,
                          marginTop: 4,
                          textTransform: 'uppercase',
                        }}
                      >
                        {track.artist}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
          {/* Nocteva Numbered 01 / 02 / 03 Modes */}
          <section>
            <div className="nocteva-section-head">
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase' }}>
                  Three Ways To Listen
                </div>
                <h2 className="nocteva-section-title">Three Worlds. One Player.</h2>
              </div>
            </div>
            <div className="nocteva-3col">
              <button className="nocteva-card" onClick={() => onNavigate('songs')}>
                <div className="nocteva-card-art" style={{ aspectRatio: '16 / 10' }}>
                  <Music size={34} style={{ color: '#faf4f0', opacity: 0.8 }} />
                  <span className="nocteva-num-badge">01</span>
                </div>
                <div style={{ padding: 14 }}>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 19, fontWeight: 900, textTransform: 'uppercase' }}>
                    All Songs ({tracks.length})
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                    Instant search, sorting, favourites, and studio 10-band EQ playback.
                  </div>
                </div>
              </button>

              <button className="nocteva-card" onClick={() => onNavigate('folders')}>
                <div className="nocteva-card-art" style={{ aspectRatio: '16 / 10' }}>
                  <FolderOpen size={34} style={{ color: '#faf4f0', opacity: 0.8 }} />
                  <span className="nocteva-num-badge">02</span>
                </div>
                <div style={{ padding: 14 }}>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 19, fontWeight: 900, textTransform: 'uppercase' }}>
                    Folder View
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                    Preserves your exact directory tree from folders and ZIP archives.
                  </div>
                </div>
              </button>

              <button className="nocteva-card" onClick={() => onNavigate('playlists')}>
                <div className="nocteva-card-art" style={{ aspectRatio: '16 / 10' }}>
                  <Heart size={34} style={{ color: '#faf4f0', opacity: 0.8 }} />
                  <span className="nocteva-num-badge">03</span>
                </div>
                <div style={{ padding: 14 }}>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 19, fontWeight: 900, textTransform: 'uppercase' }}>
                    Playlists ({playlists.length})
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                    Custom playlists, smart collections, and M3U export.
                  </div>
                </div>
              </button>
            </div>
          </section>

          {/* Nocteva Highlighted 3-Card Action Band */}
          <section>
            <div className="nocteva-section-head">
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase' }}>
                  Control Center
                </div>
                <h2 className="nocteva-section-title">Your Sound Starts Here.</h2>
              </div>
            </div>
            <div className="nocteva-3col">
              <div className="surface-panel" style={{ borderRadius: 'var(--radius-sm)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
                    Offline Vault
                  </div>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 32, fontWeight: 900, marginTop: 4 }}>
                    {tracks.length} TRACKS
                  </div>
                  <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '6px 0 0' }}>
                    Stored locally in IndexedDB with JSON & full-ZIP backup support.
                  </p>
                </div>
                <button className="btn btn-secondary" style={{ borderRadius: 'var(--radius-sm)', textTransform: 'uppercase', fontSize: 12 }} onClick={() => onNavigate('storage')}>
                  Storage Manager
                </button>
              </div>

              <div className="nocteva-featured-band">
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase' }}>
                      Unified Import
                    </span>
                    <span style={{ backgroundColor: '#faf4f0', color: '#110706', fontSize: 10, fontWeight: 800, padding: '2px 6px', borderRadius: 2 }}>
                      FAST
                    </span>
                  </div>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 32, fontWeight: 900, marginTop: 4 }}>
                    ADD MUSIC
                  </div>
                  <p style={{ fontSize: 12, color: 'rgba(17, 7, 6, 0.84)', margin: '6px 0 0', fontWeight: 500 }}>
                    Folders, multiple audio files, ZIP archives, and automatic MP4/MOV/WebM video-to-audio.
                  </p>
                </div>
                <button
                  className="btn"
                  style={{ backgroundColor: '#faf4f0', color: '#110706', borderRadius: 'var(--radius-sm)', textTransform: 'uppercase', fontSize: 12, fontWeight: 800 }}
                  onClick={() => onNavigate('import')}
                >
                  Import Now
                </button>
              </div>

              <div className="surface-panel" style={{ borderRadius: 'var(--radius-sm)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
                    Cross-Device
                  </div>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 32, fontWeight: 900, marginTop: 4 }}>
                    CLOUD SYNC
                  </div>
                  <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '6px 0 0' }}>
                    Optional per-user private backup and offline-first sync queue.
                  </p>
                </div>
                <button className="btn btn-secondary" style={{ borderRadius: 'var(--radius-sm)', textTransform: 'uppercase', fontSize: 12 }} onClick={() => onNavigate('cloud-sync')}>
                  Open Cloud Sync
                </button>
              </div>
            </div>
          </section>

          <div className="nocteva-giant-wordmark" aria-hidden="true">
            SONORA
          </div>
        </div>
      )}
    </div>
  );
};
