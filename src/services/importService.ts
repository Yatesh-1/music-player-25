import { unzip } from 'fflate';
import { db } from '../db/database';
import type { ImportProgress, ImportSourceType, Track } from '../types/music';
import {
  checkBrowserPlaybackSupport,
  identifyAudioFormat,
  identifyVideoFormat,
} from '../utils/audioFormats';
import { computeAudioFingerprint, readBlobAsArrayBuffer } from '../utils/fingerprint';
import { sanitizeFolderPath, sanitizeText } from '../utils/sanitize';
import { extractAudioMetadata } from './metadataService';
import { extractAudioFromVideoBlob } from './videoAudioExtractor';

const MAX_ZIP_SIZE_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB safety cap
const MAX_ZIP_ENTRIES = 5000;

export interface DiscoveredAudioFile {
  fileName: string;
  folderPath: string;
  blob: Blob;
  mimeType: string;
  isVideo?: boolean;
}

export type ProgressCallback = (progress: ImportProgress) => void;

function createInitialProgress(sourceType: ImportSourceType): ImportProgress {
  return {
    phase: 'scanning',
    sourceType,
    totalDiscovered: 0,
    supportedAudioCount: 0,
    processedCount: 0,
    importedCount: 0,
    duplicateCount: 0,
    skippedUnsupportedCount: 0,
    unplayableCount: 0,
    currentFile: '',
    errors: [],
  };
}

function yieldToUI(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export async function importFromDirectoryHandle(
  dirHandle: FileSystemDirectoryHandle,
  onProgress: ProgressCallback,
  signal?: AbortSignal
): Promise<ImportProgress> {
  const progress = createInitialProgress('folder');
  onProgress({ ...progress });

  const discovered: DiscoveredAudioFile[] = [];

  async function scanDir(handle: FileSystemDirectoryHandle, currentPath: string) {
    if (signal?.aborted) return;
    try {
      const entries = (handle as unknown as {
        values: () => AsyncIterable<FileSystemHandle>;
      }).values();

      for await (const entry of entries) {
        if (signal?.aborted) return;
        if (entry.kind === 'directory') {
          const nextPath = currentPath ? `${currentPath}/${entry.name}` : entry.name;
          await scanDir(entry as FileSystemDirectoryHandle, nextPath);
        } else if (entry.kind === 'file') {
          progress.totalDiscovered++;
          const fileHandle = entry as FileSystemFileHandle;
          try {
            const file = await fileHandle.getFile();
            const fmt = identifyAudioFormat(file.name, file.type);
            const videoFmt = fmt ? null : identifyVideoFormat(file.name, file.type);
            if (fmt || videoFmt) {
              discovered.push({
                fileName: file.name,
                folderPath: sanitizeFolderPath(currentPath || dirHandle.name),
                blob: file,
                mimeType: file.type || (fmt || videoFmt)!.mimeTypes[0],
                isVideo: Boolean(videoFmt),
              });
              progress.supportedAudioCount++;
            } else {
              progress.skippedUnsupportedCount++;
            }
          } catch (err) {
            progress.errors.push(
              `Could not read "${entry.name}": ${err instanceof Error ? err.message : 'Access denied'}`
            );
          }

          if (progress.totalDiscovered % 15 === 0) {
            progress.currentFile = entry.name;
            onProgress({ ...progress });
            await yieldToUI();
          }
        }
      }
    } catch (err) {
      progress.errors.push(
        `Directory "${currentPath || dirHandle.name}" inaccessible: ${err instanceof Error ? err.message : 'Permission denied'}`
      );
    }
  }

  await scanDir(dirHandle, dirHandle.name);

  if (signal?.aborted) {
    progress.phase = 'cancelled';
    onProgress({ ...progress });
    return progress;
  }

  return processDiscoveredFiles(discovered, progress, onProgress, signal);
}

export async function importFromFileList(
  files: FileList | File[],
  sourceType: ImportSourceType,
  onProgress: ProgressCallback,
  signal?: AbortSignal
): Promise<ImportProgress> {
  const progress = createInitialProgress(sourceType);
  const fileArray = Array.from(files);
  progress.totalDiscovered = fileArray.length;
  onProgress({ ...progress });

  const discovered: DiscoveredAudioFile[] = [];

  for (let i = 0; i < fileArray.length; i++) {
    if (signal?.aborted) {
      progress.phase = 'cancelled';
      onProgress({ ...progress });
      return progress;
    }

    const file = fileArray[i];
    const fmt = identifyAudioFormat(file.name, file.type);
    const videoFmt = fmt ? null : identifyVideoFormat(file.name, file.type);
    if (!fmt && !videoFmt) {
      progress.skippedUnsupportedCount++;
      continue;
    }

    const relPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath || '';
    let folderPath = 'Imported';
    if (relPath && relPath.includes('/')) {
      const lastSlash = relPath.lastIndexOf('/');
      folderPath = sanitizeFolderPath(relPath.slice(0, lastSlash));
    }

    discovered.push({
      fileName: file.name,
      folderPath,
      blob: file,
      mimeType: file.type || (fmt || videoFmt)!.mimeTypes[0],
      isVideo: Boolean(videoFmt),
    });
    progress.supportedAudioCount++;
  }

  return processDiscoveredFiles(discovered, progress, onProgress, signal);
}

export async function importFromZipFile(
  zipFile: File,
  onProgress: ProgressCallback,
  signal?: AbortSignal
): Promise<ImportProgress> {
  const progress = createInitialProgress('zip');
  progress.phase = 'extracting';
  progress.currentFile = zipFile.name;
  onProgress({ ...progress });

  if (zipFile.size > MAX_ZIP_SIZE_BYTES) {
    progress.phase = 'error';
    progress.errors.push('ZIP archive exceeds the 2 GB browser safety limit.');
    onProgress({ ...progress });
    return progress;
  }

  let archiveBytes: Uint8Array;
  try {
    archiveBytes = new Uint8Array(await readBlobAsArrayBuffer(zipFile));
  } catch (err) {
    progress.phase = 'error';
    progress.errors.push(
      `Failed to read ZIP file: ${err instanceof Error ? err.message : 'Unknown read error'}`
    );
    onProgress({ ...progress });
    return progress;
  }

  if (signal?.aborted) {
    progress.phase = 'cancelled';
    onProgress({ ...progress });
    return progress;
  }

  const entries = await new Promise<Record<string, Uint8Array>>((resolve, reject) => {
    let entryCount = 0;
    let totalUncompressed = 0;

    unzip(
      archiveBytes,
      {
        filter: (file) => {
          entryCount++;
          if (entryCount > MAX_ZIP_ENTRIES) {
            return false;
          }
          totalUncompressed += file.originalSize || 0;
          if (totalUncompressed > MAX_ZIP_SIZE_BYTES) {
            return false;
          }
          // Skip directory entries and macOS resource fork files
          if (file.name.endsWith('/') || file.name.includes('__MACOSX/')) {
            return false;
          }
          return true;
        },
      },
      (err, data) => {
        if (err) reject(err);
        else resolve(data);
      }
    );
  }).catch((err) => {
    progress.phase = 'error';
    progress.errors.push(
      `Corrupted or unsupported ZIP archive: ${err instanceof Error ? err.message : 'Extraction failed'}`
    );
    return null;
  });

  if (!entries) {
    onProgress({ ...progress });
    return progress;
  }

  if (signal?.aborted) {
    progress.phase = 'cancelled';
    onProgress({ ...progress });
    return progress;
  }

  const discovered: DiscoveredAudioFile[] = [];
  const entryNames = Object.keys(entries);
  progress.totalDiscovered = entryNames.length;

  for (const rawPath of entryNames) {
    if (signal?.aborted) {
      progress.phase = 'cancelled';
      onProgress({ ...progress });
      return progress;
    }

    const cleanPath = rawPath.replace(/\\/g, '/');
    const lastSlash = cleanPath.lastIndexOf('/');
    const fileName = lastSlash >= 0 ? cleanPath.slice(lastSlash + 1) : cleanPath;
    if (!fileName || fileName.startsWith('.')) {
      progress.skippedUnsupportedCount++;
      continue;
    }

    const fmt = identifyAudioFormat(fileName);
    const videoFmt = fmt ? null : identifyVideoFormat(fileName);
    if (!fmt && !videoFmt) {
      progress.skippedUnsupportedCount++;
      continue;
    }

    const folderRaw = lastSlash >= 0 ? cleanPath.slice(0, lastSlash) : 'ZIP Archive';
    const bytes = entries[rawPath];
    const activeFmt = (fmt || videoFmt)!;
    const blob = new Blob([bytes.slice()], { type: activeFmt.mimeTypes[0] });

    discovered.push({
      fileName,
      folderPath: sanitizeFolderPath(folderRaw),
      blob,
      mimeType: activeFmt.mimeTypes[0],
      isVideo: Boolean(videoFmt),
    });
    progress.supportedAudioCount++;
  }

  return processDiscoveredFiles(discovered, progress, onProgress, signal);
}

async function processDiscoveredFiles(
  discovered: DiscoveredAudioFile[],
  progress: ImportProgress,
  onProgress: ProgressCallback,
  signal?: AbortSignal
): Promise<ImportProgress> {
  progress.phase = 'processing';
  onProgress({ ...progress });

  // Load existing fingerprints for O(1) duplicate detection
  const existingTracks = await db.tracks.toArray();
  const existingFingerprints = new Set(existingTracks.map((t) => t.fingerprint));

  for (const item of discovered) {
    if (signal?.aborted) {
      progress.phase = 'cancelled';
      onProgress({ ...progress });
      return progress;
    }

    progress.currentFile = item.fileName;
    onProgress({ ...progress });

    try {
      const fingerprint = await computeAudioFingerprint(item.blob, item.fileName);
      if (existingFingerprints.has(fingerprint)) {
        progress.duplicateCount++;
        progress.processedCount++;
        continue;
      }

      const meta = await extractAudioMetadata(item.blob, item.fileName, item.folderPath);

      let finalBlob = item.blob;
      let finalFileName = item.fileName;
      let finalMime = item.mimeType;
      let fmt = identifyAudioFormat(item.fileName, item.mimeType);

      if (item.isVideo) {
        const extracted = await extractAudioFromVideoBlob(
          item.blob,
          item.fileName,
          item.mimeType
        );
        finalBlob = extracted.audioBlob;
        finalFileName = extracted.audioFileName;
        finalMime = extracted.mimeType;
        if (extracted.duration > 0 && meta.duration <= 0) {
          meta.duration = extracted.duration;
        }
        fmt = identifyAudioFormat(finalFileName, finalMime);
      }

      const formatLabel = fmt?.label || 'AUDIO';
      const playCheck = fmt
        ? checkBrowserPlaybackSupport(fmt, finalMime)
        : { playable: true };

      if (!playCheck.playable) {
        progress.unplayableCount++;
      }

      const blobId = crypto.randomUUID();
      const trackId = crypto.randomUUID();
      let artworkId: string | undefined;

      if (meta.artworkBlob && meta.artworkMime) {
        artworkId = crypto.randomUUID();
      }

      const track: Track = {
        id: trackId,
        blobId,
        artworkId,
        title: meta.title,
        artist: meta.artist,
        album: meta.album,
        albumArtist: meta.albumArtist,
        genre: meta.genre,
        year: meta.year,
        trackNumber: meta.trackNumber,
        discNumber: meta.discNumber,
        duration: meta.duration,
        format: formatLabel,
        mimeType: finalMime,
        fileName: sanitizeText(finalFileName, 'audio'),
        fileSize: finalBlob.size,
        folderPath: item.folderPath,
        fingerprint,
        playable: playCheck.playable,
        playabilityReason: playCheck.reason,
        isFavourite: false,
        rating: 0,
        playCount: 0,
        addedAt: Date.now(),
        updatedAt: Date.now(),
        localCached: true,
        cloudSynced: false,
      };

      const audioBuffer = await readBlobAsArrayBuffer(finalBlob);
      const artworkBuffer = meta.artworkBlob
        ? await readBlobAsArrayBuffer(meta.artworkBlob)
        : undefined;

      await db.transaction('rw', [db.audioBlobs, db.artworks, db.tracks], async () => {
        await db.audioBlobs.put({
          id: blobId,
          fingerprint,
          blob: audioBuffer,
          size: finalBlob.size,
          mimeType: finalMime,
        });
        if (artworkId && artworkBuffer && meta.artworkMime) {
          await db.artworks.put({
            id: artworkId,
            mimeType: meta.artworkMime,
            blob: artworkBuffer,
            size: artworkBuffer.byteLength,
          });
        }
        await db.tracks.put(track);
      });

      existingFingerprints.add(fingerprint);
      progress.importedCount++;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Storage or metadata error';
      if (msg.toLowerCase().includes('quota')) {
        progress.errors.push(`Storage quota reached while importing "${item.fileName}".`);
        progress.phase = 'error';
        onProgress({ ...progress });
        return progress;
      }
      progress.errors.push(`"${item.fileName}": ${msg}`);
    }

    progress.processedCount++;
    if (progress.processedCount % 3 === 0) {
      onProgress({ ...progress });
      await yieldToUI();
    }
  }

  progress.phase = 'done';
  progress.currentFile = '';
  onProgress({ ...progress });
  return progress;
}
