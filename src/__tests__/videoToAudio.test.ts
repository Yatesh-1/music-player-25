import { zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { db } from '../db/database';
import { importFromFileList, importFromZipFile } from '../services/importService';
import { encodeAudioBufferToWav } from '../services/videoAudioExtractor';
import { identifyVideoFormat } from '../utils/audioFormats';

describe('Automatic Video-to-Audio Import', () => {
  it('identifies supported video formats automatically', () => {
    for (const ext of ['mp4', 'm4v', 'mov', 'webm', 'mkv', 'avi', '3gp', 'ogv']) {
      const fmt = identifyVideoFormat(`clip.${ext}`);
      expect(fmt).not.toBeNull();
    }
    expect(identifyVideoFormat('video.unknown', 'video/mp4')?.label).toBe('MP4');
    expect(identifyVideoFormat('document.pdf', 'application/pdf')).toBeNull();
  });

  it('encodes decoded AudioBuffer to valid RIFF/WAVE PCM bytes', () => {
    const mockBuffer = {
      numberOfChannels: 2,
      sampleRate: 44100,
      length: 100,
      getChannelData: () => new Float32Array(100).fill(0.25),
    } as unknown as AudioBuffer;

    const wav = encodeAudioBufferToWav(mockBuffer);
    expect(wav.byteLength).toBe(44 + 100 * 2 * 2);
    const header = new TextDecoder().decode(new Uint8Array(wav, 0, 12));
    expect(header.startsWith('RIFF')).toBe(true);
    expect(header.endsWith('WAVE')).toBe(true);
  });

  it('automatically imports video files in multi-file/folder and ZIP imports with folder preservation and deduplication', async () => {
    const videoFile = new File([new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112])], 'concert-live.mp4', {
      type: 'video/mp4',
    });
    Object.defineProperty(videoFile, 'webkitRelativePath', {
      value: 'Live Sessions/2026/concert-live.mp4',
    });

    const res1 = await importFromFileList([videoFile], 'folder', () => {});
    expect(res1.phase).toBe('done');
    expect(res1.importedCount).toBe(1);

    const tracks = await db.tracks.toArray();
    expect(tracks).toHaveLength(1);
    expect(tracks[0].folderPath).toBe('Live Sessions/2026');
    expect(tracks[0].title).toBe('concert-live');

    // Re-importing same video file is skipped as duplicate
    const res2 = await importFromFileList([videoFile], 'files', () => {});
    expect(res2.importedCount).toBe(0);
    expect(res2.duplicateCount).toBe(1);

    // ZIP containing a video file
    const zipBytes = zipSync({
      'Music Videos/Acoustic/unplugged.webm': new Uint8Array([26, 69, 223, 163]),
    });
    const zipFile = new File([zipBytes.slice()], 'videos.zip', { type: 'application/zip' });
    const resZip = await importFromZipFile(zipFile, () => {});
    expect(resZip.phase).toBe('done');
    expect(resZip.importedCount).toBe(1);
  });
});
