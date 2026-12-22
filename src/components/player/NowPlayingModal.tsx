import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronDown,
  Heart,
  Infinity as InfinityIcon,
  ListOrdered,
  Moon,
  Music,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Star,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { audioEngine } from '../../services/audioEngine';
import { EQ_PRESETS } from '../../services/dspPresets';
import { useLibrary } from '../../state/LibraryContext';
import { usePlayer } from '../../state/PlayerContext';
import type { EqBandMode } from '../../types/music';
import { formatDuration } from '../../utils/formatTime';

export const NowPlayingModal: React.FC = () => {
  const {
    bookmarks,
    getArtworkUrl,
    toggleFavourite,
    setTrackRating,
    addBookmark,
    deleteBookmark,
  } = useLibrary();
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    volume,
    muted,
    playbackRate,
    shuffle,
    repeatMode,
    autoplayEnabled,
    stopAfterCurrent,
    dspBypassAll,
    eqEnabled,
    eqMode,
    eqPreset,
    eqBands,
    preampDb,
    balance,
    limiterEnabled,
    normalizationEnabled,
    visualizerEnabled,
    abLoopA,
    abLoopB,
    sleepTimerRemainingSec,
    nowPlayingOpen,
    setNowPlayingOpen,
    setQueueOpen,
    togglePlayPause,
    playNext,
    playPrevious,
    seek,
    setVolume,
    toggleMute,
    setPlaybackRate,
    toggleShuffle,
    cycleRepeat,
    updatePlayerSettings,
    setEqMode,
    applyEqPreset,
    setEqBandGain,
    resetEq,
    setAbLoopPoint,
    setSleepTimer,
  } = usePlayer();

  const [activePanel, setActivePanel] = useState<'none' | 'eq' | 'timer' | 'bookmarks'>('none');
  const [bookmarkLabel, setBookmarkLabel] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!nowPlayingOpen || !visualizerEnabled || !isPlaying) return;
    const analyser = audioEngine.analyserNode;
    if (!analyser || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    let rafId = 0;

    const draw = () => {
      rafId = requestAnimationFrame(draw);
      analyser.getByteFrequencyData(dataArray);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const barCount = Math.min(32, bufferLength);
      const barWidth = canvas.width / barCount;
      ctx.fillStyle =
        getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#e59838';

      for (let i = 0; i < barCount; i++) {
        const val = dataArray[i] / 255;
        const barH = Math.max(3, val * canvas.height);
        ctx.fillRect(i * barWidth + 2, canvas.height - barH, barWidth - 4, barH);
      }
    };

    draw();
    return () => cancelAnimationFrame(rafId);
  }, [nowPlayingOpen, visualizerEnabled, isPlaying]);

  if (!nowPlayingOpen || !currentTrack) return null;

  const artUrl = getArtworkUrl(currentTrack.artworkId);
  const trackBookmarks = bookmarks.filter((b) => b.trackId === currentTrack.id);
  const remaining = Math.max(0, (duration || 0) - currentTime);

  return (
    <div
      className="now-playing-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Now Playing"
    >
      <div
        style={{
          width: '100%',
          maxWidth: 600,
          margin: '0 auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 18,
          flex: 1,
        }}
      >
        {/* Top bar */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <button
            className="icon-btn"
            onClick={() => setNowPlayingOpen(false)}
            aria-label="Minimize Now Playing"
          >
            <ChevronDown size={22} />
          </button>
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)' }}>
            Now Playing
          </span>
          <button
            className="icon-btn"
            onClick={() => {
              setNowPlayingOpen(false);
              setQueueOpen(true);
            }}
            aria-label="Open Playback Queue"
          >
            <ListOrdered size={20} />
          </button>
        </div>

        {/* Artwork */}
        <div
          className="artwork-box"
          style={{
            maxWidth: 300,
            margin: '0 auto',
            borderRadius: 'var(--radius-lg)',
            boxShadow: 'var(--shadow-lg)',
          }}
        >
          {artUrl ? <img src={artUrl} alt={`${currentTrack.album} artwork`} /> : <Music size={72} />}
        </div>

        {/* Track info + Rating + Favourite */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <h2 className="truncate" style={{ margin: 0, fontSize: 21, fontWeight: 700 }}>
              {currentTrack.title}
            </h2>
            <p className="truncate" style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: 14 }}>
              {currentTrack.artist} — {currentTrack.album}
            </p>
            <div style={{ display: 'flex', alignItems: 'center', gap: 2, marginTop: 6 }}>
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  onClick={() =>
                    setTrackRating(currentTrack.id, currentTrack.rating === star ? 0 : star)
                  }
                  aria-label={`Rate ${star} stars`}
                  style={{
                    color:
                      star <= (currentTrack.rating || 0)
                        ? 'var(--accent)'
                        : 'var(--text-muted)',
                    padding: 2,
                  }}
                >
                  <Star
                    size={15}
                    fill={star <= (currentTrack.rating || 0) ? 'currentColor' : 'none'}
                  />
                </button>
              ))}
            </div>
          </div>
          <button
            className={`icon-btn ${currentTrack.isFavourite ? 'active' : ''}`}
            onClick={() => toggleFavourite(currentTrack.id)}
            aria-label={currentTrack.isFavourite ? 'Remove from favourites' : 'Add to favourites'}
          >
            <Heart size={22} fill={currentTrack.isFavourite ? 'currentColor' : 'none'} />
          </button>
        </div>

        {/* Optional Visualizer */}
        {visualizerEnabled && !dspBypassAll && audioEngine.analyserNode && (
          <canvas
            ref={canvasRef}
            width={480}
            height={36}
            style={{ width: '100%', height: 36, borderRadius: 'var(--radius-sm)' }}
            aria-hidden="true"
          />
        )}

        {/* Scrubber */}
        <div>
          <input
            type="range"
            className="range-slider"
            min={0}
            max={duration > 0 ? duration : 100}
            step={0.5}
            value={Math.min(currentTime, duration || 100)}
            onChange={(e) => seek(Number(e.target.value))}
            aria-label="Seek audio position"
            style={{ width: '100%' }}
          />
          <div
            className="tabular-nums"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 12,
              color: 'var(--text-secondary)',
              marginTop: 6,
            }}
          >
            <span>{formatDuration(currentTime)}</span>
            <span>-{formatDuration(remaining)}</span>
          </div>
        </div>

        {/* Transport controls */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <button
            className={`icon-btn ${shuffle ? 'active' : ''}`}
            onClick={toggleShuffle}
            aria-label="Toggle shuffle"
            aria-pressed={shuffle}
          >
            <Shuffle size={20} />
          </button>

          <button className="icon-btn" onClick={playPrevious} aria-label="Previous track">
            <SkipBack size={26} />
          </button>

          <button
            onClick={togglePlayPause}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            style={{
              width: 64,
              height: 64,
              borderRadius: 'var(--radius-full)',
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-contrast)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: 'var(--shadow-md)',
            }}
          >
            {isPlaying ? <Pause size={28} /> : <Play size={28} style={{ marginLeft: 3 }} />}
          </button>

          <button className="icon-btn" onClick={playNext} aria-label="Next track">
            <SkipForward size={26} />
          </button>

          <button
            className={`icon-btn ${repeatMode !== 'off' ? 'active' : ''}`}
            onClick={cycleRepeat}
            aria-label={`Repeat mode: ${repeatMode}`}
          >
            {repeatMode === 'one' ? <Repeat1 size={20} /> : <Repeat size={20} />}
          </button>
        </div>

        {/* Volume & Tool Triggers */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            paddingTop: 8,
            borderTop: '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: '1 1 150px' }}>
            <button
              className="icon-btn icon-btn-sm"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute' : 'Mute'}
            >
              {muted || volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
            <input
              type="range"
              className="range-slider"
              min={0}
              max={1}
              step={0.02}
              value={muted ? 0 : volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              aria-label="Volume"
              style={{ flex: 1 }}
            />
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
            <select
              className="select"
              value={playbackRate}
              onChange={(e) => setPlaybackRate(Number(e.target.value))}
              aria-label="Playback speed"
              style={{ minHeight: 34, fontSize: 13 }}
            >
              <option value={0.5}>0.5x</option>
              <option value={0.75}>0.75x</option>
              <option value={1}>1.0x</option>
              <option value={1.25}>1.25x</option>
              <option value={1.5}>1.5x</option>
              <option value={2}>2.0x</option>
            </select>

            <button
              className={`btn ${autoplayEnabled ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() =>
                updatePlayerSettings({
                  autoplayEnabled: !autoplayEnabled,
                  autoplaySource: 'library-all',
                })
              }
              style={{ minHeight: 34, padding: '0 10px', fontSize: 13 }}
              aria-label="Toggle Autoplay"
              aria-pressed={autoplayEnabled}
            >
              <InfinityIcon size={14} />
              Autoplay
            </button>

            <button
              className={`btn ${activePanel === 'bookmarks' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setActivePanel((p) => (p === 'bookmarks' ? 'none' : 'bookmarks'))}
              style={{ minHeight: 34, padding: '0 10px', fontSize: 13 }}
              aria-label="Track bookmarks and A-B loop"
            >
              <Bookmark size={14} />
              Loop/Marks
            </button>

            <button
              className={`btn ${sleepTimerRemainingSec !== null || stopAfterCurrent ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setActivePanel((p) => (p === 'timer' ? 'none' : 'timer'))}
              style={{ minHeight: 34, padding: '0 10px', fontSize: 13 }}
              aria-label="Sleep timer"
            >
              <Moon size={14} />
              {sleepTimerRemainingSec !== null
                ? `${Math.ceil(sleepTimerRemainingSec / 60)}m`
                : 'Timer'}
            </button>

            <button
              className={`btn ${activePanel === 'eq' || (eqEnabled && !dspBypassAll) ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setActivePanel((p) => (p === 'eq' ? 'none' : 'eq'))}
              style={{ minHeight: 34, padding: '0 10px', fontSize: 13 }}
              aria-label="Equalizer and DSP"
            >
              <Sliders size={14} />
              EQ/DSP
            </button>
          </div>
        </div>

        {/* Bookmarks & A-B Loop Panel */}
        {activePanel === 'bookmarks' && (
          <div className="surface-panel" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>A-B Repeat:</span>
              <button
                className={`btn ${abLoopA !== null ? 'btn-primary' : 'btn-secondary'}`}
                style={{ minHeight: 30, padding: '0 10px', fontSize: 12 }}
                onClick={() => setAbLoopPoint('A')}
              >
                {abLoopA !== null ? `A: ${formatDuration(abLoopA)}` : 'Set A'}
              </button>
              <button
                className={`btn ${abLoopB !== null ? 'btn-primary' : 'btn-secondary'}`}
                style={{ minHeight: 30, padding: '0 10px', fontSize: 12 }}
                onClick={() => setAbLoopPoint('B')}
              >
                {abLoopB !== null ? `B: ${formatDuration(abLoopB)}` : 'Set B'}
              </button>
              {(abLoopA !== null || abLoopB !== null) && (
                <button
                  className="btn btn-ghost"
                  style={{ minHeight: 30, padding: '0 8px', fontSize: 12 }}
                  onClick={() => setAbLoopPoint('clear')}
                >
                  Clear
                </button>
              )}
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await addBookmark(currentTrack.id, currentTime, bookmarkLabel || `At ${formatDuration(currentTime)}`);
                setBookmarkLabel('');
              }}
              style={{ display: 'flex', gap: 8 }}
            >
              <input
                className="input"
                style={{ minHeight: 34, fontSize: 13 }}
                placeholder={`Bookmark at ${formatDuration(currentTime)}...`}
                value={bookmarkLabel}
                onChange={(e) => setBookmarkLabel(e.target.value)}
              />
              <button type="submit" className="btn btn-primary" style={{ minHeight: 34, fontSize: 13 }}>
                Save
              </button>
            </form>

            {trackBookmarks.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {trackBookmarks.map((bm) => (
                  <div
                    key={bm.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: 13,
                      padding: '4px 8px',
                      borderRadius: 'var(--radius-sm)',
                      backgroundColor: 'var(--bg-elevated)',
                    }}
                  >
                    <button
                      onClick={() => seek(bm.positionSec)}
                      style={{ textAlign: 'left', flex: 1 }}
                    >
                      <strong className="tabular-nums">{formatDuration(bm.positionSec)}</strong> ·{' '}
                      {bm.label}
                    </button>
                    <button
                      className="icon-btn icon-btn-sm"
                      onClick={() => deleteBookmark(bm.id)}
                      aria-label="Delete bookmark"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Sleep Timer & Stop-After Panel */}
        {activePanel === 'timer' && (
          <div className="surface-panel" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {[15, 30, 45, 60].map((mins) => (
                <button
                  key={mins}
                  className="btn btn-secondary"
                  style={{ minHeight: 32, fontSize: 13 }}
                  onClick={() => {
                    setSleepTimer(mins);
                    setActivePanel('none');
                  }}
                >
                  {mins} min
                </button>
              ))}
              {sleepTimerRemainingSec !== null && (
                <button
                  className="btn btn-danger"
                  style={{ minHeight: 32, fontSize: 13 }}
                  onClick={() => setSleepTimer(null)}
                >
                  Cancel Timer
                </button>
              )}
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
              <input
                type="checkbox"
                checked={stopAfterCurrent}
                onChange={(e) => updatePlayerSettings({ stopAfterCurrent: e.target.checked })}
              />
              Stop playback after current track finishes
            </label>
          </div>
        )}

        {/* 5/10-Band EQ & DSP Panel */}
        {activePanel === 'eq' && (
          <div className="surface-panel" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={eqEnabled && !dspBypassAll}
                  disabled={dspBypassAll}
                  onChange={(e) => updatePlayerSettings({ eqEnabled: e.target.checked })}
                />
                Equalizer
              </label>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <select
                  className="select"
                  style={{ minHeight: 30, fontSize: 12 }}
                  value={eqMode}
                  onChange={(e) => setEqMode(e.target.value as EqBandMode)}
                  aria-label="Equalizer band count"
                >
                  <option value="5">5-Band</option>
                  <option value="10">10-Band</option>
                </select>

                <select
                  className="select"
                  style={{ minHeight: 30, fontSize: 12 }}
                  value={eqPreset}
                  onChange={(e) => applyEqPreset(e.target.value)}
                  aria-label="Equalizer preset"
                >
                  {EQ_PRESETS.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                  {eqPreset === 'Custom' && <option value="Custom">Custom</option>}
                </select>

                <button className="btn btn-ghost" style={{ minHeight: 30, fontSize: 12 }} onClick={resetEq}>
                  Reset
                </button>
              </div>
            </div>

            <div className="eq-sliders-grid">
              {eqBands.map((band, idx) => (
                <div
                  key={band.frequency}
                  style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}
                >
                  <span className="tabular-nums" style={{ fontSize: 10, color: 'var(--text-secondary)' }}>
                    {band.gain > 0 ? `+${band.gain}` : band.gain}
                  </span>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={0.5}
                    value={band.gain}
                    disabled={!eqEnabled || dspBypassAll}
                    onChange={(e) => setEqBandGain(idx, Number(e.target.value))}
                    aria-label={`${band.label} equalizer gain`}
                    style={{ width: '100%' }}
                  />
                  <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{band.label}</span>
                </div>
              ))}
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: 10,
                paddingTop: 10,
                borderTop: '1px solid var(--border-subtle)',
                fontSize: 12,
              }}
            >
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span>Preamp: {preampDb > 0 ? `+${preampDb}` : preampDb} dB</span>
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={1}
                  value={preampDb}
                  disabled={dspBypassAll}
                  onChange={(e) => updatePlayerSettings({ preampDb: Number(e.target.value) })}
                />
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span>Balance: {balance === 0 ? 'Center' : balance < 0 ? `L ${Math.abs(balance * 100).toFixed(0)}%` : `R ${(balance * 100).toFixed(0)}%`}</span>
                <input
                  type="range"
                  min={-1}
                  max={1}
                  step={0.1}
                  value={balance}
                  disabled={dspBypassAll}
                  onChange={(e) => updatePlayerSettings({ balance: Number(e.target.value) })}
                />
              </label>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: 12 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input
                  type="checkbox"
                  checked={limiterEnabled}
                  disabled={dspBypassAll}
                  onChange={(e) => updatePlayerSettings({ limiterEnabled: e.target.checked })}
                />
                Anti-Clipping Limiter
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input
                  type="checkbox"
                  checked={normalizationEnabled}
                  disabled={dspBypassAll}
                  onChange={(e) => updatePlayerSettings({ normalizationEnabled: e.target.checked })}
                />
                Loudness Normalization
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input
                  type="checkbox"
                  checked={dspBypassAll}
                  onChange={(e) => updatePlayerSettings({ dspBypassAll: e.target.checked })}
                />
                Bypass All DSP
              </label>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
