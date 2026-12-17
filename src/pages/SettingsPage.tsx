import React from 'react';
import { Moon, PlayCircle, Sliders, Sparkles, Sun, Volume2 } from 'lucide-react';
import { usePlayer } from '../state/PlayerContext';
import type { AutoplaySource, EqBandMode } from '../types/music';

export const SettingsPage: React.FC = () => {
  const {
    theme,
    setTheme,
    playbackRate,
    setPlaybackRate,
    autoplayEnabled,
    autoplaySource,
    stopAfterCurrent,
    stopAfterPlaylist,
    dspBypassAll,
    eqEnabled,
    eqMode,
    limiterEnabled,
    normalizationEnabled,
    visualizerEnabled,
    recommendationsEnabled,
    updatePlayerSettings,
    setEqMode,
  } = usePlayer();

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">Playback, DSP, library, and appearance preferences.</p>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 720 }}>
        {/* Appearance */}
        <div className="surface-panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>Appearance Theme</div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                Switch between Midnight Slate Dark and Crisp Cool Light.
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className={`btn ${theme === 'dark' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ minHeight: 36 }}
                onClick={() => setTheme('dark')}
              >
                <Moon size={15} />
                Dark
              </button>
              <button
                className={`btn ${theme === 'light' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ minHeight: 36 }}
                onClick={() => setTheme('light')}
              >
                <Sun size={15} />
                Light
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingTop: 12, borderTop: '1px solid var(--border-subtle)' }}>
            <span style={{ fontSize: 14 }}>Accent Palette</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {[
                { id: 'crimson', label: 'Crimson Red' },
                { id: 'amber', label: 'Warm Amber' },
                { id: 'teal', label: 'Teal Mint' },
                { id: 'cobalt', label: 'Cobalt' },
              ].map((acc) => (
                <button
                  key={acc.id}
                  className="btn btn-secondary"
                  style={{ minHeight: 32, padding: '0 12px', fontSize: 13 }}
                  onClick={() => updatePlayerSettings({ accentColor: acc.id })}
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Autoplay Engine */}
        <div className="surface-panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <PlayCircle size={18} style={{ color: 'var(--accent)' }} />
            <div style={{ fontWeight: 700, fontSize: 15 }}>Autoplay & Queue Continuation</div>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 14 }}>
            <span>Autoplay next track when current finishes</span>
            <input
              type="checkbox"
              checked={autoplayEnabled}
              onChange={(e) => updatePlayerSettings({ autoplayEnabled: e.target.checked })}
            />
          </label>

          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, fontSize: 14 }}>
            <span>When queue ends, refill from</span>
            <select
              className="select"
              value={autoplaySource}
              onChange={(e) =>
                updatePlayerSettings({ autoplaySource: e.target.value as AutoplaySource })
              }
            >
              <option value="queue">Stop (Queue only)</option>
              <option value="library-all">All Library Songs (Shuffle)</option>
              <option value="favourites">Favourites</option>
              <option value="recent">Recently Played</option>
              <option value="similar-genre">Similar Genre / Artist</option>
            </select>
          </label>

          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 14 }}>
            <span>Stop after current track</span>
            <input
              type="checkbox"
              checked={stopAfterCurrent}
              onChange={(e) => updatePlayerSettings({ stopAfterCurrent: e.target.checked })}
            />
          </label>

          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 14 }}>
            <span>Stop after current playlist / queue</span>
            <input
              type="checkbox"
              checked={stopAfterPlaylist}
              onChange={(e) => updatePlayerSettings({ stopAfterPlaylist: e.target.checked })}
            />
          </label>
        </div>

        {/* Playback Speed */}
        <div className="surface-panel" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Volume2 size={18} style={{ color: 'var(--accent)' }} />
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>Playback Speed</div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                Adjust speed from 0.5x to 2.0x.
              </div>
            </div>
          </div>
          <select
            className="select"
            value={playbackRate}
            onChange={(e) => setPlaybackRate(Number(e.target.value))}
            aria-label="Playback speed"
          >
            <option value={0.5}>0.5x</option>
            <option value={0.75}>0.75x</option>
            <option value={1}>1.0x (Normal)</option>
            <option value={1.25}>1.25x</option>
            <option value={1.5}>1.5x</option>
            <option value={2}>2.0x</option>
          </select>
        </div>

        {/* DSP & Audio Effects */}
        <div className="surface-panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Sliders size={18} style={{ color: 'var(--accent)' }} />
            <div style={{ fontWeight: 700, fontSize: 15 }}>Audio Processing & Equalizer</div>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 14 }}>
            <span>Bypass all DSP processing (bit-clean direct playback)</span>
            <input
              type="checkbox"
              checked={dspBypassAll}
              onChange={(e) => updatePlayerSettings({ dspBypassAll: e.target.checked })}
            />
          </label>

          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 14 }}>
            <span>Enable Equalizer</span>
            <input
              type="checkbox"
              checked={eqEnabled}
              disabled={dspBypassAll}
              onChange={(e) => updatePlayerSettings({ eqEnabled: e.target.checked })}
            />
          </label>

          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 14 }}>
            <span>Equalizer Bands</span>
            <select
              className="select"
              value={eqMode}
              disabled={dspBypassAll}
              onChange={(e) => setEqMode(e.target.value as EqBandMode)}
            >
              <option value="5">5-Band</option>
              <option value="10">10-Band</option>
            </select>
          </label>

          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 14 }}>
            <span>Anti-Clipping Limiter</span>
            <input
              type="checkbox"
              checked={limiterEnabled}
              disabled={dspBypassAll}
              onChange={(e) => updatePlayerSettings({ limiterEnabled: e.target.checked })}
            />
          </label>

          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 14 }}>
            <span>Loudness Normalization</span>
            <input
              type="checkbox"
              checked={normalizationEnabled}
              disabled={dspBypassAll}
              onChange={(e) => updatePlayerSettings({ normalizationEnabled: e.target.checked })}
            />
          </label>

          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 14 }}>
            <span>Now Playing Visualizer</span>
            <input
              type="checkbox"
              checked={visualizerEnabled}
              disabled={dspBypassAll}
              onChange={(e) => updatePlayerSettings({ visualizerEnabled: e.target.checked })}
            />
          </label>
        </div>

        {/* Library Experience */}
        <div className="surface-panel" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Sparkles size={18} style={{ color: 'var(--accent)' }} />
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>Local Library Recommendations</div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                Rule-based suggestions from your favourites, ratings, and genre play counts.
              </div>
            </div>
          </div>
          <input
            type="checkbox"
            checked={recommendationsEnabled}
            onChange={(e) => updatePlayerSettings({ recommendationsEnabled: e.target.checked })}
            aria-label="Enable local recommendations"
          />
        </div>
      </div>
    </div>
  );
};
