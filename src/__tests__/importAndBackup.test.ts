import { zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { db, deleteTracksAndCleanupBlobs, getStorageStats } from '../db/database';
import {
  exportMetadataBackup,
  restoreMetadataBackup,
} from '../services/backupService';
import { importFromFileList, importFromZipFile } from '../services/importService';

function createValidWavBytes(durationSamples = 400): Uint8Array {
  const dataSize = durationSamples * 2;
  const buf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buf);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true);
  view.setUint32(28, 16000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);
  return new Uint8Array(buf);
}

describe('Import, Duplicate Detection, Storage & Backup', () => {
  it('imports multi-file list, preserves folder hierarchy, and skips duplicates', async () => {
    const wav1 = createValidWavBytes(400);
    const wav2 = createValidWavBytes(600);

    const f1 = new File([wav1.slice()], '01-sunrise.wav', { type: 'audio/wav' });
    Object.defineProperty(f1, 'webkitRelativePath', { value: 'Ambient/Morning/01-sunrise.wav' });

    const f2 = new File([wav2.slice()], '02-dusk.wav', { type: 'audio/wav' });
    Object.defineProperty(f2, 'webkitRelativePath', { value: 'Ambient/Evening/02-dusk.wav' });

    const fNonAudio = new File([new Uint8Array([1, 2, 3])], 'readme.txt', { type: 'text/plain' });

    const res1 = await importFromFileList([f1, f2, fNonAudio], 'folder', () => {});
    expect(res1.phase).toBe('done');
    expect(res1.importedCount).toBe(2);
    expect(res1.skippedUnsupportedCount).toBe(1);

    const tracks = await db.tracks.toArray();
    expect(tracks).toHaveLength(2);
    expect(tracks.map((t) => t.folderPath).sort()).toEqual([
      'Ambient/Evening',
      'Ambient/Morning',
    ]);

    // Re-importing the exact same file should be detected as duplicate
    const res2 = await importFromFileList([f1], 'files', () => {});
    expect(res2.importedCount).toBe(0);
    expect(res2.duplicateCount).toBe(1);
  });

  it('extracts and imports a nested ZIP archive locally and skips __MACOSX/non-audio', async () => {
    const wav1 = createValidWavBytes(300);
    const wav2 = createValidWavBytes(500);
    const zipBytes = zipSync({
      'Jazz/Miles/so-what.wav': wav1,
      'Jazz/Coltrane/giant-steps.wav': wav2,
      'Jazz/cover.jpg': new Uint8Array([255, 216, 255]),
      '__MACOSX/Jazz/._so-what.wav': new Uint8Array([0, 1]),
    });

    const zipFile = new File([zipBytes.slice()], 'jazz-collection.zip', { type: 'application/zip' });
    const res = await importFromZipFile(zipFile, () => {});
    expect(res.phase).toBe('done');
    expect(res.importedCount).toBe(2);
    expect(res.skippedUnsupportedCount).toBe(1);

    const tracks = await db.tracks.toArray();
    expect(tracks.map((t) => t.folderPath).sort()).toEqual(['Jazz/Coltrane', 'Jazz/Miles']);
  });

  it('handles metadata backup/restore and storage cleanup', async () => {
    const wav = createValidWavBytes(450);
    const f = new File([wav.slice()], 'track.wav', { type: 'audio/wav' });
    await importFromFileList([f], 'files', () => {});

    const tracks = await db.tracks.toArray();
    expect(tracks).toHaveLength(1);
    await db.playlists.put({
      id: 'pl-1',
      name: 'Road Trip',
      trackIds: [tracks[0].id],
      createdAt: 1000,
      updatedAt: 1000,
    });

    const metaBlob = await exportMetadataBackup();
    await db.playlists.clear();

    const metaFile = new File([metaBlob], 'meta.json', { type: 'application/json' });
    const metaRestore = await restoreMetadataBackup(metaFile);
    expect(metaRestore.tracksUpdated).toBe(1);
    expect(metaRestore.playlistsRestored).toBe(1);

    await deleteTracksAndCleanupBlobs([tracks[0].id]);
    const statsAfterDelete = await getStorageStats();
    expect(statsAfterDelete.trackCount).toBe(0);
    expect(statsAfterDelete.audioBytes).toBe(0);
  });
});
