import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  Download,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import {
  getStorageStats,
  requestPersistentStorage,
  type StorageStats,
} from '../db/database';
import {
  exportFullAudioBackupZip,
  exportMetadataBackup,
  restoreFullAudioBackupZip,
  restoreMetadataBackup,
  triggerBlobDownload,
} from '../services/backupService';
import { useLibrary } from '../state/LibraryContext';
import { usePlayer } from '../state/PlayerContext';
import { formatBytes } from '../utils/formatTime';

export const StoragePage: React.FC = () => {
  const { clearLibrary, refreshLibrary, showToast } = useLibrary();
  const { clearQueue } = usePlayer();

  const [stats, setStats] = useState<StorageStats | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmClearLibrary, setConfirmClearLibrary] = useState(false);

  const metaRestoreRef = useRef<HTMLInputElement | null>(null);
  const fullRestoreRef = useRef<HTMLInputElement | null>(null);

  const loadStats = async () => {
    const s = await getStorageStats();
    setStats(s);
  };

  useEffect(() => {
    loadStats();
  }, []);

  const handlePersist = async () => {
    const granted = await requestPersistentStorage();
    await loadStats();
    showToast(
      granted
        ? 'Persistent storage granted by browser.'
        : 'Browser did not grant persistent storage (automatic eviction protection may vary).',
      granted ? 'success' : 'info'
    );
  };

  const handleClearAppCache = async () => {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
      showToast('Application shell cache cleared. Your music library was preserved.', 'success');
    } else {
      showToast('Cache Storage API is not available in this context.', 'info');
    }
  };

  const handleExportMetadata = async () => {
    setBusy(true);
    try {
      const blob = await exportMetadataBackup();
      triggerBlobDownload(blob, `sonora-metadata-backup-${new Date().toISOString().slice(0, 10)}.json`);
      showToast('Metadata & playlists backup exported', 'success');
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreMetadata = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const res = await restoreMetadataBackup(file);
      await refreshLibrary();
      await loadStats();
      showToast(
        `Restored ${res.playlistsRestored} playlist(s) and updated ${res.tracksUpdated} track(s)`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Restore failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleExportFullZip = async () => {
    setBusy(true);
    try {
      const blob = await exportFullAudioBackupZip();
      triggerBlobDownload(blob, `sonora-full-library-${new Date().toISOString().slice(0, 10)}.zip`);
      showToast('Full audio + library ZIP backup exported', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Full backup failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreFullZip = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const res = await restoreFullAudioBackupZip(file);
      await refreshLibrary();
      await loadStats();
      showToast(
        `Restored ${res.tracksRestored} track(s), ${res.playlistsRestored} playlist(s), ${res.duplicatesSkipped} duplicate(s) skipped`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ZIP restore failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Storage Manager</h1>
          <p className="page-subtitle">
            Monitor IndexedDB usage, protect offline data, and back up your library locally.
          </p>
        </div>
        <button className="btn btn-secondary" onClick={loadStats}>
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {/* Stats Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: 14,
          marginBottom: 24,
        }}
      >
        <div className="surface-panel" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Stored Tracks</div>
          <div className="tabular-nums" style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>
            {stats?.trackCount ?? '—'}
          </div>
        </div>
        <div className="surface-panel" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Audio Storage</div>
          <div className="tabular-nums" style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>
            {stats ? formatBytes(stats.audioBytes) : '—'}
          </div>
        </div>
        <div className="surface-panel" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Artwork Cache</div>
          <div className="tabular-nums" style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>
            {stats ? formatBytes(stats.artworkBytes) : '—'}
          </div>
        </div>
        <div className="surface-panel" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Browser Quota</div>
          <div className="tabular-nums" style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>
            {stats?.quotaBytes ? formatBytes(stats.quotaBytes) : 'Unavailable'}
          </div>
        </div>
      </div>

      {/* Storage Protection */}
      <div className="surface-panel" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShieldCheck size={19} style={{ color: 'var(--accent)' }} />
              Persistent Storage
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
              Status:{' '}
              <strong>
                {stats?.isPersistent === true
                  ? 'Protected (Persistent)'
                  : stats?.isPersistent === false
                    ? 'Standard (Best-effort)'
                    : 'Not reported'}
              </strong>
            </p>
          </div>
          <button className="btn btn-secondary" onClick={handlePersist}>
            <HardDrive size={16} />
            Request Persistent Storage
          </button>
        </div>
      </div>

      {/* Backup & Restore */}
      <div className="surface-panel" style={{ marginBottom: 20 }}>
        <h2 style={{ margin: '0 0 6px', fontSize: 17, fontWeight: 700 }}>
          Local Backup & Restore
        </h2>
        <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--text-secondary)' }}>
          All backups are generated and restored 100% locally on your device.
        </p>

        <input
          ref={metaRestoreRef}
          type="file"
          accept=".json,application/json"
          style={{ display: 'none' }}
          onChange={handleRestoreMetadata}
        />
        <input
          ref={fullRestoreRef}
          type="file"
          accept=".zip,application/zip"
          style={{ display: 'none' }}
          onChange={handleRestoreFullZip}
        />

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
          <div style={{ padding: 14, borderRadius: 'var(--radius-md)', backgroundColor: 'var(--bg-elevated)' }}>
            <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 4 }}>Metadata & Playlists (JSON)</div>
            <p style={{ margin: '0 0 12px', fontSize: 12, color: 'var(--text-secondary)' }}>
              Lightweight backup of playlists, favourites, edited tags, and settings.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button className="btn btn-secondary" style={{ minHeight: 34, fontSize: 13 }} disabled={busy} onClick={handleExportMetadata}>
                <Download size={14} />
                Export JSON
              </button>
              <button
                className="btn btn-secondary"
                style={{ minHeight: 34, fontSize: 13 }}
                disabled={busy}
                onClick={() => metaRestoreRef.current?.click()}
              >
                <Upload size={14} />
                Restore JSON
              </button>
            </div>
          </div>

          <div style={{ padding: 14, borderRadius: 'var(--radius-md)', backgroundColor: 'var(--bg-elevated)' }}>
            <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 4 }}>Full Audio Library (ZIP)</div>
            <p style={{ margin: '0 0 12px', fontSize: 12, color: 'var(--text-secondary)' }}>
              Complete archive of all imported audio files, folder paths, and playlists.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button className="btn btn-secondary" style={{ minHeight: 34, fontSize: 13 }} disabled={busy} onClick={handleExportFullZip}>
                <Archive size={14} />
                Export Full ZIP
              </button>
              <button
                className="btn btn-secondary"
                style={{ minHeight: 34, fontSize: 13 }}
                disabled={busy}
                onClick={() => fullRestoreRef.current?.click()}
              >
                <Upload size={14} />
                Restore ZIP
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Danger / Maintenance */}
      <div className="surface-panel" style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 15 }}>Cache & Library Cleanup</div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            Clearing app cache preserves your music. Clearing library removes all stored songs.
          </div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button className="btn btn-secondary" onClick={handleClearAppCache}>
            Clear App Cache
          </button>
          <button className="btn btn-danger" onClick={() => setConfirmClearLibrary(true)}>
            <Trash2 size={16} />
            Clear Entire Library
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmClearLibrary}
        title="Clear entire music library?"
        message="This will permanently remove all imported audio, artwork, playlists, and playback history from this browser's IndexedDB."
        confirmLabel="Clear Library"
        danger
        onCancel={() => setConfirmClearLibrary(false)}
        onConfirm={async () => {
          clearQueue();
          await clearLibrary();
          await loadStats();
          setConfirmClearLibrary(false);
        }}
      />
    </div>
  );
};
