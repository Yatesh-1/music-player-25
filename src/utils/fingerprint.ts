export async function readBlobAsArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') {
    return blob.arrayBuffer();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error || new Error('Failed to read blob'));
    reader.readAsArrayBuffer(blob);
  });
}

/**
 * Generates a fast, deterministic fingerprint for duplicate detection
 * without blocking the UI by hashing entire 50MB+ lossless files.
 * Combines file size + first 64KB + last 64KB via SHA-256 (or FNV-1a fallback).
 */
export async function computeAudioFingerprint(blob: Blob, fileName: string): Promise<string> {
  const chunkSize = 65536;
  const size = blob.size;

  const headSlice = blob.slice(0, Math.min(chunkSize, size));
  const tailSlice = size > chunkSize ? blob.slice(Math.max(0, size - chunkSize), size) : new Blob([]);

  const [headBuf, tailBuf] = await Promise.all([
    readBlobAsArrayBuffer(headSlice),
    readBlobAsArrayBuffer(tailSlice),
  ]);

  const combined = new Uint8Array(headBuf.byteLength + tailBuf.byteLength + 16);
  combined.set(new Uint8Array(headBuf), 0);
  combined.set(new Uint8Array(tailBuf), headBuf.byteLength);

  // Encode size into trailing bytes
  const view = new DataView(combined.buffer);
  view.setFloat64(headBuf.byteLength + tailBuf.byteLength, size);

  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const digest = await crypto.subtle.digest('SHA-256', combined);
      const hex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      return `${size}-${hex.slice(0, 24)}`;
    } catch {
      // Fallback if subtle crypto is unavailable on non-secure origin
    }
  }

  // FNV-1a 64-bit-like fallback
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < combined.length; i++) {
    h1 ^= combined[i];
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= combined[combined.length - 1 - i];
    h2 = Math.imul(h2, 0x01000193);
  }
  const safeName = fileName.slice(0, 24).replace(/[^a-zA-Z0-9]/g, '');
  return `${size}-${(h1 >>> 0).toString(16)}-${(h2 >>> 0).toString(16)}-${safeName}`;
}
