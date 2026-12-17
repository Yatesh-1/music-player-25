import { zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { importFromZipFile } from '../services/importService';
import { sanitizeFolderPath, sanitizeText } from '../utils/sanitize';

describe('Security & Input Validation', () => {
  it('blocks path traversal and strips control characters from metadata', () => {
    expect(sanitizeFolderPath('../../etc/passwd')).toBe('etc/passwd');
    expect(sanitizeFolderPath('..\\..\\Windows\\System32')).toBe('Windows/System32');
    expect(sanitizeText('<script>alert(1)</script>\u0000\u0007')).toBe('<script>alert(1)</script>');
  });

  it('rejects oversized ZIP archives safely without crashing', async () => {
    const fakeLargeZip = new File([new Uint8Array([80, 75])], 'huge.zip', {
      type: 'application/zip',
    });
    Object.defineProperty(fakeLargeZip, 'size', { value: 3 * 1024 * 1024 * 1024 });
    const res = await importFromZipFile(fakeLargeZip, () => {});
    expect(res.phase).toBe('error');
    expect(res.errors[0]).toContain('2 GB');
  });

  it('safely handles corrupted ZIP archives', async () => {
    const corrupted = new File([new Uint8Array([0, 1, 2, 3, 4])], 'bad.zip', {
      type: 'application/zip',
    });
    const res = await importFromZipFile(corrupted, () => {});
    expect(res.phase).toBe('error');
    expect(res.errors.length).toBeGreaterThan(0);
  });

  it('ignores hidden dotfiles and non-audio scripts inside ZIP archives', async () => {
    const zipBytes = zipSync({
      '.DS_Store': new Uint8Array([1, 2, 3]),
      'payload.html': new TextEncoder().encode('<script>evil()</script>'),
    });
    const file = new File([zipBytes.slice()], 'mixed.zip', { type: 'application/zip' });
    const res = await importFromZipFile(file, () => {});
    expect(res.phase).toBe('done');
    expect(res.importedCount).toBe(0);
    expect(res.skippedUnsupportedCount).toBe(2);
  });
});
