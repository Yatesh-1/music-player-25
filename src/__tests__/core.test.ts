import { describe, expect, it } from 'vitest';
import { identifyAudioFormat } from '../utils/audioFormats';
import { computeAudioFingerprint } from '../utils/fingerprint';
import { formatBytes, formatDuration } from '../utils/formatTime';
import { sanitizeFolderPath, sanitizeText, stripExtension } from '../utils/sanitize';

describe('Audio format identification', () => {
  it('recognizes all supported audio extensions', () => {
    for (const ext of ['mp3', 'wav', 'flac', 'm4a', 'aac', 'ogg', 'opus', 'aiff']) {
      const fmt = identifyAudioFormat(`track.${ext}`);
      expect(fmt).not.toBeNull();
      expect(fmt?.ext).toBe(ext);
    }
  });

  it('rejects non-audio files', () => {
    expect(identifyAudioFormat('cover.jpg')).toBeNull();
    expect(identifyAudioFormat('notes.txt')).toBeNull();
    expect(identifyAudioFormat('script.html')).toBeNull();
  });
});

describe('Sanitization & formatting', () => {
  it('sanitizes folder paths against traversal and backslashes', () => {
    expect(sanitizeFolderPath('Rock\\Classic/../Queen')).toBe('Rock/Classic/Queen');
    expect(sanitizeFolderPath('')).toBe('Imported');
    expect(sanitizeFolderPath('./..')).toBe('Imported');
  });

  it('strips control characters from untrusted metadata', () => {
    expect(sanitizeText('Hello\u0000World\u001F')).toBe('HelloWorld');
    expect(sanitizeText(null, 'Fallback')).toBe('Fallback');
  });

  it('formats durations and bytes accurately', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(125)).toBe('2:05');
    expect(formatDuration(3661)).toBe('1:01:01');
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1024 * 1024)).toBe('1.0 MB');
    expect(stripExtension('01 - Intro.flac')).toBe('01 - Intro');
  });
});

describe('Fingerprinting', () => {
  it('produces identical fingerprints for identical blobs and different for different content', async () => {
    const a = new Blob([new Uint8Array([1, 2, 3, 4, 5])], { type: 'audio/mpeg' });
    const b = new Blob([new Uint8Array([1, 2, 3, 4, 5])], { type: 'audio/mpeg' });
    const c = new Blob([new Uint8Array([9, 8, 7, 6, 5])], { type: 'audio/mpeg' });

    const fpA = await computeAudioFingerprint(a, 'a.mp3');
    const fpB = await computeAudioFingerprint(b, 'b.mp3');
    const fpC = await computeAudioFingerprint(c, 'c.mp3');

    expect(fpA).toBe(fpB);
    expect(fpA).not.toBe(fpC);
  });
});
