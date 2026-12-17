import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  LogOut,
  RefreshCw,
  Shield,
  WifiOff,
} from 'lucide-react';
import {
  DEFAULT_CLOUD_CONFIG,
  db,
  getOrCreateCloudConfig,
  saveCloudConfig,
} from '../db/database';
import { defaultCloudAdapter, runCloudSync, type CloudSyncResult } from '../services/cloudSyncService';
import { useLibrary } from '../state/LibraryContext';
import type { CloudSyncConfig } from '../types/music';
import { formatBytes } from '../utils/formatTime';

export const CloudSyncPage: React.FC = () => {
  const { refreshLibrary, showToast } = useLibrary();

  const [config, setConfig] = useState<CloudSyncConfig>(DEFAULT_CLOUD_CONFIG);
  const [pendingCount, setPendingCount] = useState(0);
  const [failedCount, setFailedCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [lastResult, setLastResult] = useState<CloudSyncResult | null>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);

  const loadState = async () => {
    const [cfg, queue] = await Promise.all([
      getOrCreateCloudConfig(),
      db.syncQueue.toArray(),
    ]);
    setConfig(cfg);
    setPendingCount(queue.length);
    setFailedCount(queue.filter((q) => q.attempts > 0).length);
  };

  useEffect(() => {
    loadState();
  }, []);

  const handleSaveConfig = async (patch: Partial<CloudSyncConfig>) => {
    const next = await saveCloudConfig(patch);
    setConfig(next);
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config.endpointUrl || !config.anonKey) {
      showToast('Enter your Supabase project URL and anon key first.', 'error');
      return;
    }
    setSyncing(true);
    try {
      const session = isSignUp
        ? await defaultCloudAdapter.signUp(config, email, password)
        : await defaultCloudAdapter.signIn(config, email, password);

      await handleSaveConfig({
        enabled: true,
        userId: session.userId,
        userEmail: session.email,
        accessToken: session.accessToken,
      });
      setPassword('');
      showToast(`Signed in as ${session.email}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Authentication failed', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const handleSignOut = async () => {
    await handleSaveConfig({
      accessToken: undefined,
      userId: undefined,
      userEmail: undefined,
    });
    showToast('Signed out of cloud sync. Local library preserved.', 'info');
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    try {
      const res = await runCloudSync();
      setLastResult(res);
      await refreshLibrary();
      await loadState();
      if (res.status === 'synced') {
        showToast(
          `Synced: ${res.uploadedCount} uploaded, ${res.downloadedMetadataCount} remote tracks, ${res.playlistsSyncedCount} playlists`,
          'success'
        );
      } else if (res.status === 'offline') {
        showToast('Device is offline. Changes remain queued.', 'info');
      } else if (res.errors.length > 0) {
        showToast(res.errors[0], 'error');
      }
    } finally {
      setSyncing(false);
    }
  };

  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
  const isSignedIn = Boolean(config.accessToken && config.userId);

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Cloud Sync & Cross-Device</h1>
          <p className="page-subtitle">
            Private per-user cloud backup & offline-first sync queue.
          </p>
        </div>

        {isSignedIn && (
          <button className="btn btn-primary" disabled={syncing} onClick={handleSyncNow}>
            <RefreshCw size={16} />
            {syncing ? 'Syncing...' : 'Sync Now'}
          </button>
        )}
      </div>

      {/* Status overview */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
          gap: 12,
          marginBottom: 20,
        }}
      >
        <div className="surface-panel" style={{ padding: 14 }}>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Connection</div>
          <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
            {!isOnline ? (
              <>
                <WifiOff size={16} style={{ color: 'var(--warning)' }} /> Offline
              </>
            ) : config.enabled && isSignedIn ? (
              <>
                <Cloud size={16} style={{ color: 'var(--success)' }} /> Connected
              </>
            ) : (
              <>
                <CloudOff size={16} style={{ color: 'var(--text-muted)' }} /> Local Only
              </>
            )}
          </div>
        </div>

        <div className="surface-panel" style={{ padding: 14 }}>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Pending Queue</div>
          <div className="tabular-nums" style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>
            {pendingCount}
          </div>
        </div>

        <div className="surface-panel" style={{ padding: 14 }}>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Failed Retries</div>
          <div className="tabular-nums" style={{ fontSize: 22, fontWeight: 700, marginTop: 4, color: failedCount > 0 ? 'var(--danger)' : 'inherit' }}>
            {failedCount}
          </div>
        </div>

        <div className="surface-panel" style={{ padding: 14 }}>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Cloud Used</div>
          <div className="tabular-nums" style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>
            {formatBytes(config.cloudBytesUsed || 0)}
          </div>
        </div>
      </div>

      {/* Endpoint & Toggle */}
      <div className="surface-panel" style={{ marginBottom: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>Enable Cloud Synchronization</div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              Queues metadata, playlists, and audio uploads when offline and syncs on reconnect.
            </div>
          </div>
          <input
            type="checkbox"
            checked={config.enabled}
            onChange={(e) => handleSaveConfig({ enabled: e.target.checked })}
            aria-label="Enable Cloud Synchronization"
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
            <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>Supabase Project URL</span>
            <input
              className="input"
              placeholder="https://your-project.supabase.co"
              value={config.endpointUrl}
              onChange={(e) => handleSaveConfig({ endpointUrl: e.target.value })}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
            <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>Supabase Anon Key</span>
            <input
              className="input"
              type="password"
              placeholder="eyJ..."
              value={config.anonKey}
              onChange={(e) => handleSaveConfig({ anonKey: e.target.value })}
            />
          </label>
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
          <input
            type="checkbox"
            checked={config.autoUploadOnImport}
            onChange={(e) => handleSaveConfig({ autoUploadOnImport: e.target.checked })}
          />
          Automatically upload newly imported audio files to private cloud storage
        </label>
      </div>

      {/* Account Auth */}
      <div className="surface-panel" style={{ marginBottom: 20 }}>
        {isSignedIn ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 15 }}>
                <CheckCircle2 size={18} style={{ color: 'var(--success)' }} />
                Signed in as {config.userEmail}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                Last synced:{' '}
                {config.lastSyncedAt ? new Date(config.lastSyncedAt).toLocaleString() : 'Never'}
              </div>
            </div>
            <button className="btn btn-secondary" onClick={handleSignOut}>
              <LogOut size={15} />
              Sign Out
            </button>
          </div>
        ) : (
          <form onSubmit={handleAuth} style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 420 }}>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
              {isSignUp ? 'Create Cloud Sync Account' : 'Sign In to Cloud Sync'}
            </h2>
            <input
              className="input"
              type="email"
              placeholder="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <input
              className="input"
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <button type="submit" className="btn btn-primary" disabled={syncing}>
                {isSignUp ? 'Create Account' : 'Sign In'}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setIsSignUp((s) => !s)}
              >
                {isSignUp ? 'Already have an account? Sign In' : 'Need an account? Sign Up'}
              </button>
            </div>
          </form>
        )}
      </div>

      {lastResult && lastResult.errors.length > 0 && (
        <div className="surface-panel" style={{ marginBottom: 20, borderColor: 'var(--danger)' }}>
          <div style={{ fontWeight: 700, color: 'var(--danger)', marginBottom: 6 }}>
            Sync Errors ({lastResult.errors.length})
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: 'var(--text-secondary)' }}>
            {lastResult.errors.map((err, i) => (
              <li key={i}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="surface-panel" style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
        <Shield size={18} style={{ color: 'var(--accent)', flexShrink: 0, marginTop: 2 }} />
        <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
          <strong style={{ color: 'var(--text-primary)' }}>Private Storage & Data Safety:</strong>{' '}
          Audio files are stored in a private per-user bucket protected by Row-Level Security.
          Deleting a local cached copy never deletes your cloud backup. Storage limits and
          retention follow your configured backend provider plan.
        </div>
      </div>
    </div>
  );
};
