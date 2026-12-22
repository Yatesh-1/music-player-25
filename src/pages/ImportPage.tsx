import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  FileAudio,
  FolderOpen,
  Info,
  XCircle,
} from 'lucide-react';
import {
  importFromDirectoryHandle,
  importFromFileList,
  importFromZipFile,
} from '../services/importService';
import { useLibrary } from '../state/LibraryContext';
import type { ImportProgress, RouteView } from '../types/music';
import { AUDIO_ACCEPT_STRING } from '../utils/audioFormats';
import { detectPlatformCapabilities } from '../utils/platform';

interface ImportPageProps {
  onNavigate: (route: RouteView) => void;
}

export const ImportPage: React.FC<ImportPageProps> = ({ onNavigate }) => {
  const { refreshLibrary, showToast } = useLibrary();
  const caps = useMemo(() => detectPlatformCapabilities(), []);

  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [importing, setImporting] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const folderFallbackInputRef = useRef<HTMLInputElement | null>(null);
  const multiFileInputRef = useRef<HTMLInputElement | null>(null);
  const zipInputRef = useRef<HTMLInputElement | null>(null);

  const finishImport = async (result: ImportProgress) => {
    setImporting(false);
    await refreshLibrary();
    if (result.phase === 'done') {
      showToast(
        `Imported ${result.importedCount} song(s)${
          result.duplicateCount > 0 ? `, ${result.duplicateCount} duplicate(s) skipped` : ''
        }`,
        'success'
      );
    } else if (result.phase === 'cancelled') {
      showToast('Import cancelled', 'info');
    } else if (result.phase === 'error') {
      showToast('Import encountered errors', 'error');
    }
  };

  const handleImportFolder = async () => {
    if (importing) return;

    if (caps.supportsDirectoryPicker) {
      try {
        const dirHandle = await (
          window as unknown as {
            showDirectoryPicker: (opts?: { mode?: 'read' }) => Promise<FileSystemDirectoryHandle>;
          }
        ).showDirectoryPicker({ mode: 'read' });

        const controller = new AbortController();
        abortRef.current = controller;
        setImporting(true);
        const result = await importFromDirectoryHandle(dirHandle, setProgress, controller.signal);
        await finishImport(result);
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return; // User cancelled picker
        }
        // If directory picker threw SecurityError or NotAllowedError, fall back to webkitdirectory if supported
        if (!caps.supportsWebkitDirectory) {
          showToast(
            `Folder picker unavailable: ${err instanceof Error ? err.message : 'Permission denied'}. Use Select Multiple Songs or Import ZIP.`,
            'error'
          );
          return;
        }
      }
    }

    if (caps.supportsWebkitDirectory && folderFallbackInputRef.current) {
      folderFallbackInputRef.current.value = '';
      folderFallbackInputRef.current.click();
    } else {
      showToast(
        'Direct folder selection is restricted by this browser. Use "Select Multiple Songs" or "Import ZIP" below.',
        'info'
      );
    }
  };

  const handleFolderInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setImporting(true);
    const result = await importFromFileList(files, 'folder', setProgress, controller.signal);
    await finishImport(result);
  };

  const handleMultiFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setImporting(true);
    const result = await importFromFileList(files, 'files', setProgress, controller.signal);
    await finishImport(result);
  };

  const handleZipChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setImporting(true);
    const result = await importFromZipFile(file, setProgress, controller.signal);
    await finishImport(result);
  };

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    if (importing) return;
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length === 0) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setImporting(true);

    if (files.length === 1 && files[0].name.toLowerCase().endsWith('.zip')) {
      const result = await importFromZipFile(files[0], setProgress, controller.signal);
      await finishImport(result);
    } else {
      const result = await importFromFileList(files, 'files', setProgress, controller.signal);
      await finishImport(result);
    }
  };

  const folderSupported = caps.supportsDirectoryPicker || caps.supportsWebkitDirectory;

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Import Music</h1>
          <p className="page-subtitle">
            Add music from your device into private offline storage. Nothing is uploaded.
          </p>
        </div>
      </div>

      {/* Platform capability notice */}
      <div
        className="surface-panel"
        style={{
          marginBottom: 20,
          padding: 16,
          display: 'flex',
          alignItems: 'flex-start',
          gap: 12,
        }}
      >
        <Info size={18} style={{ color: 'var(--accent)', flexShrink: 0, marginTop: 2 }} />
        <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
          {caps.isIOS ? (
            <>
              <strong style={{ color: 'var(--text-primary)' }}>iPhone / iPad Safari detected:</strong>{' '}
              iOS browsers restrict direct folder scanning. Use{' '}
              <strong style={{ color: 'var(--text-primary)' }}>Select Multiple Songs</strong> via the
              Files app (On My iPhone / downloaded iCloud Drive), or{' '}
              <strong style={{ color: 'var(--text-primary)' }}>Import ZIP</strong> to bring in an
              entire nested music folder at once.
            </>
          ) : caps.isAndroid ? (
            <>
              <strong style={{ color: 'var(--text-primary)' }}>Android browser detected:</strong>{' '}
              {folderSupported
                ? 'Direct folder selection is supported. If your device picker limits folder access, use Select Multiple Songs or Import ZIP.'
                : 'Use Select Multiple Songs or Import ZIP to add your music folders.'}
            </>
          ) : (
            <>
              <strong style={{ color: 'var(--text-primary)' }}>Desktop browser detected:</strong>{' '}
              {folderSupported
                ? 'Direct folder scanning (preserving nested subfolders), multi-file selection, and ZIP archive import are all ready.'
                : 'Multi-file selection and ZIP archive import are ready.'}
            </>
          )}
        </div>
      </div>

      {/* Hidden inputs */}
      <input
        ref={folderFallbackInputRef}
        type="file"
        multiple
        webkitdirectory=""
        style={{ display: 'none' }}
        onChange={handleFolderInputChange}
        data-testid="folder-fallback-input"
      />
      <input
        ref={multiFileInputRef}
        type="file"
        multiple
        accept={AUDIO_ACCEPT_STRING}
        style={{ display: 'none' }}
        onChange={handleMultiFileChange}
        data-testid="multi-file-input"
      />
      <input
        ref={zipInputRef}
        type="file"
        accept=".zip,application/zip,application/x-zip-compressed"
        style={{ display: 'none' }}
        onChange={handleZipChange}
        data-testid="zip-file-input"
      />

      {/* Desktop Drag-and-Drop Zone */}
      <div
        className={`drop-zone ${dragActive ? 'active' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
      >
        <p style={{ margin: 0, fontWeight: 600, fontSize: 14 }}>
          Drag and drop audio files, video files, or a .zip archive here
        </p>
        <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--text-secondary)' }}>
          Video files (MP4, MOV, WebM, MKV) are automatically converted to audio on import.
        </p>
      </div>

      {/* Unified 3-method import grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: 16,
          marginBottom: 24,
        }}
      >
        {/* 1. Import Folder */}
        <div
          className="surface-panel"
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 16,
            borderColor:
              caps.recommendedImportMethod === 'folder' && folderSupported
                ? 'var(--accent)'
                : 'var(--border-subtle)',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <FolderOpen size={22} style={{ color: 'var(--accent)' }} />
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Import Folder</h2>
            </div>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
              {folderSupported
                ? 'Select a music directory to recursively scan subfolders and preserve your folder hierarchy.'
                : 'Direct folder selection is not exposed by this browser. Use Select Multiple Songs or Import ZIP instead.'}
            </p>
          </div>
          <button
            className={`btn ${caps.recommendedImportMethod === 'folder' && folderSupported ? 'btn-primary' : 'btn-secondary'}`}
            onClick={handleImportFolder}
            disabled={importing || !folderSupported}
            data-testid="import-folder-btn"
          >
            <FolderOpen size={17} />
            {folderSupported ? 'Choose Music Folder' : 'Unavailable on This Browser'}
          </button>
        </div>

        {/* 2. Select Multiple Songs */}
        <div
          className="surface-panel"
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 16,
            borderColor:
              caps.recommendedImportMethod === 'files' ? 'var(--accent)' : 'var(--border-subtle)',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <FileAudio size={22} style={{ color: 'var(--accent)' }} />
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Select Multiple Songs</h2>
            </div>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
              Pick audio or video files (MP3, FLAC, M4A, WAV, MP4, MOV, WebM, MKV). Videos are automatically converted to audio.
            </p>
          </div>
          <button
            className={`btn ${caps.recommendedImportMethod === 'files' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              if (multiFileInputRef.current) {
                multiFileInputRef.current.value = '';
                multiFileInputRef.current.click();
              }
            }}
            disabled={importing}
            data-testid="import-files-btn"
          >
            <FileAudio size={17} />
            Select Audio Files
          </button>
        </div>

        {/* 3. Import ZIP */}
        <div
          className="surface-panel"
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <Archive size={22} style={{ color: 'var(--accent)' }} />
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Import ZIP Archive</h2>
            </div>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
              Extract a ZIP containing nested artist/album folders locally in your browser. Ideal for iPhone and bulk transfers.
            </p>
          </div>
          <button
            className="btn btn-secondary"
            onClick={() => {
              if (zipInputRef.current) {
                zipInputRef.current.value = '';
                zipInputRef.current.click();
              }
            }}
            disabled={importing}
            data-testid="import-zip-btn"
          >
            <Archive size={17} />
            Choose ZIP Archive
          </button>
        </div>
      </div>

      {/* Live Progress & Summary */}
      {progress && (
        <div className="surface-panel" data-testid="import-progress-panel">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {progress.phase === 'done' ? (
                <CheckCircle2 size={20} style={{ color: 'var(--success)' }} />
              ) : progress.phase === 'error' || progress.phase === 'cancelled' ? (
                <XCircle size={20} style={{ color: 'var(--danger)' }} />
              ) : (
                <FolderOpen size={20} style={{ color: 'var(--accent)' }} />
              )}
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                {progress.phase === 'scanning' && 'Scanning files...'}
                {progress.phase === 'extracting' && 'Extracting ZIP archive...'}
                {progress.phase === 'processing' && 'Extracting metadata & saving...'}
                {progress.phase === 'done' && 'Import complete'}
                {progress.phase === 'cancelled' && 'Import cancelled'}
                {progress.phase === 'error' && 'Import stopped with errors'}
              </h3>
            </div>

            {importing ? (
              <button className="btn btn-danger" style={{ minHeight: 34 }} onClick={handleCancel}>
                Cancel
              </button>
            ) : (
              <button className="btn btn-primary" style={{ minHeight: 34 }} onClick={() => onNavigate('songs')}>
                View Library
              </button>
            )}
          </div>

          {progress.currentFile && (
            <p className="truncate" style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--text-secondary)' }}>
              Current: {progress.currentFile}
            </p>
          )}

          {progress.supportedAudioCount > 0 && (
            <div
              style={{
                width: '100%',
                height: 6,
                borderRadius: 'var(--radius-full)',
                backgroundColor: 'var(--bg-elevated)',
                overflow: 'hidden',
                marginBottom: 16,
              }}
            >
              <div
                style={{
                  width: `${Math.round(
                    (progress.processedCount / Math.max(1, progress.supportedAudioCount)) * 100
                  )}%`,
                  height: '100%',
                  backgroundColor: 'var(--accent)',
                }}
              />
            </div>
          )}

          <div
            className="tabular-nums"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
              gap: 10,
              fontSize: 13,
            }}
          >
            <div>
              <span style={{ color: 'var(--text-secondary)' }}>Discovered: </span>
              <strong>{progress.totalDiscovered}</strong>
            </div>
            <div>
              <span style={{ color: 'var(--text-secondary)' }}>Audio found: </span>
              <strong>{progress.supportedAudioCount}</strong>
            </div>
            <div>
              <span style={{ color: 'var(--text-secondary)' }}>Imported: </span>
              <strong style={{ color: 'var(--success)' }}>{progress.importedCount}</strong>
            </div>
            <div>
              <span style={{ color: 'var(--text-secondary)' }}>Duplicates: </span>
              <strong>{progress.duplicateCount}</strong>
            </div>
            <div>
              <span style={{ color: 'var(--text-secondary)' }}>Unsupported: </span>
              <strong>{progress.skippedUnsupportedCount}</strong>
            </div>
          </div>

          {progress.unplayableCount > 0 && (
            <div
              style={{
                marginTop: 14,
                padding: 12,
                borderRadius: 'var(--radius-md)',
                backgroundColor: 'var(--bg-elevated)',
                fontSize: 13,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                color: 'var(--warning)',
              }}
            >
              <AlertTriangle size={16} />
              <span>
                {progress.unplayableCount} imported track(s) use a codec not supported for playback by this browser.
              </span>
            </div>
          )}

          {progress.errors.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--danger)', marginBottom: 6 }}>
                Errors ({progress.errors.length})
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: 'var(--text-secondary)' }}>
                {progress.errors.slice(0, 10).map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
