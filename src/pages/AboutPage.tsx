import React, { useMemo } from 'react';
import { CheckCircle2, Info, Shield, Smartphone, XCircle } from 'lucide-react';
import { SUPPORTED_AUDIO_FORMATS, checkBrowserPlaybackSupport } from '../utils/audioFormats';
import { detectPlatformCapabilities } from '../utils/platform';

export const AboutPage: React.FC = () => {
  const caps = useMemo(() => detectPlatformCapabilities(), []);
  const codecMatrix = useMemo(
    () =>
      SUPPORTED_AUDIO_FORMATS.map((fmt) => ({
        ...fmt,
        support: checkBrowserPlaybackSupport(fmt),
      })),
    []
  );

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">About Sonora</h1>
          <p className="page-subtitle">
            Personal, offline-first music player built for privacy and cross-device reliability.
          </p>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 760 }}>
        <div className="surface-panel">
          <h2 style={{ margin: '0 0 10px', fontSize: 17, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Shield size={18} style={{ color: 'var(--accent)' }} />
            Privacy & Offline Architecture
          </h2>
          <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)' }}>
            Sonora has no backend servers, no accounts, no analytics, and no external CDNs. After
            initial installation and asset caching via the Service Worker, the entire app and your
            imported music library operate completely offline inside IndexedDB.
          </p>
        </div>

        <div className="surface-panel">
          <h2 style={{ margin: '0 0 12px', fontSize: 17, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Smartphone size={18} style={{ color: 'var(--accent)' }} />
            Detected Browser Capabilities
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10, fontSize: 13 }}>
            <div>Direct Directory Picker: <strong>{caps.supportsDirectoryPicker ? 'Supported' : 'Unavailable'}</strong></div>
            <div>Webkit Folder Input: <strong>{caps.supportsWebkitDirectory ? 'Supported' : 'Unavailable'}</strong></div>
            <div>Media Session (Lock Screen): <strong>{caps.supportsMediaSession ? 'Supported' : 'Unavailable'}</strong></div>
            <div>Installed PWA Mode: <strong>{caps.isStandalonePWA ? 'Yes' : 'Browser Tab'}</strong></div>
          </div>
          <p style={{ margin: '12px 0 0', fontSize: 12, color: 'var(--text-secondary)' }}>
            Note: Background and lock-screen playback depend on your OS and browser media policies.
            iOS Safari does not expose recursive directory pickers, so use Select Multiple Songs or
            Import ZIP on iPhone/iPad.
          </p>
        </div>

        <div className="surface-panel">
          <h2 style={{ margin: '0 0 12px', fontSize: 17, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Info size={18} style={{ color: 'var(--accent)' }} />
            Audio Codec Support on This Browser
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 10 }}>
            {codecMatrix.map((item) => (
              <div
                key={item.ext}
                style={{
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-md)',
                  backgroundColor: 'var(--bg-elevated)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: 13,
                }}
              >
                <span style={{ fontWeight: 600 }}>{item.label}</span>
                {item.support.playable ? (
                  <CheckCircle2 size={16} style={{ color: 'var(--success)' }} />
                ) : (
                  <XCircle size={16} style={{ color: 'var(--danger)' }} />
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
