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

export function stripLeadingTrackNumber(title: string): string {
  const cleaned = title.replace(/^\s*\d{1,3}\s*[-._)]\s+/, '').trim();
  return cleaned.length > 0 ? cleaned : title;
}

export function getFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  if (idx === -1 || idx === fileName.length - 1) return '';
  return fileName.slice(idx + 1).toLowerCase();
}

/**
 * Generates a UUID v4 safely even on non-HTTPS LAN origins (e.g. http://192.168.x.x)
 * where browsers disable crypto.randomUUID().
 */
export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 11)}`;
}
