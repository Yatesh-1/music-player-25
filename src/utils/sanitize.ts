/**
 * Sanitizes untrusted metadata strings and relative folder paths
 * imported from local audio tags or ZIP archives.
 */
export function sanitizeText(value: unknown, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  // Strip null bytes and control characters
  const cleaned = value.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  return cleaned.length > 0 ? cleaned.slice(0, 300) : fallback;
}

export function sanitizeFolderPath(rawPath: string): string {
  if (!rawPath) return 'Imported';
  const segments = rawPath
    .replace(/\\/g, '/')
    .split('/')
    .map((s) => s.replace(/[\u0000-\u001F\u007F]/g, '').trim())
    .filter((s) => s.length > 0 && s !== '.' && s !== '..');
  if (segments.length === 0) return 'Imported';
  return segments.join('/');
}

export function stripExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx > 0 ? fileName.slice(0, idx) : fileName;
}
