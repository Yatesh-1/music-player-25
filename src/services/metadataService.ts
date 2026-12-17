import { parseBlob } from 'music-metadata';
import { sanitizeText, stripExtension } from '../utils/sanitize';

export interface ExtractedMetadata {
  title: string;
  artist: string;
  album: string;
  albumArtist?: string;
  genre: string;
  year?: number;
  trackNumber?: number;
  discNumber?: number;
  duration: number;
  artworkBlob?: Blob;
  artworkMime?: string;
}

export async function extractAudioMetadata(
  blob: Blob,
  fileName: string,
  folderPath: string
): Promise<ExtractedMetadata> {
  const fallbackTitle = sanitizeText(stripExtension(fileName), 'Untitled Track');
  const folderParts = folderPath.split('/').filter(Boolean);
  const fallbackAlbum =
    folderParts.length >= 1 && folderParts[folderParts.length - 1] !== 'Imported'
      ? sanitizeText(folderParts[folderParts.length - 1], 'Unknown Album')
      : 'Unknown Album';
  const fallbackArtist =
    folderParts.length >= 2
      ? sanitizeText(folderParts[folderParts.length - 2], 'Unknown Artist')
      : 'Unknown Artist';

  let title = fallbackTitle;
  let artist = fallbackArtist;
  let album = fallbackAlbum;
  let albumArtist: string | undefined;
  let genre = 'Unknown Genre';
  let year: number | undefined;
  let trackNumber: number | undefined;
  let discNumber: number | undefined;
  let duration = 0;
  let artworkBlob: Blob | undefined;
  let artworkMime: string | undefined;

  try {
    const metadata = await parseBlob(blob, { duration: true, skipCovers: false });
    const common = metadata.common;

    if (common.title) title = sanitizeText(common.title, fallbackTitle);
    if (common.artist) artist = sanitizeText(common.artist, fallbackArtist);
    if (common.album) album = sanitizeText(common.album, fallbackAlbum);
    if (common.albumartist) albumArtist = sanitizeText(common.albumartist);
    if (common.genre && common.genre.length > 0) {
      genre = sanitizeText(common.genre[0], 'Unknown Genre');
    }
    if (typeof common.year === 'number' && common.year > 1800 && common.year < 2200) {
      year = common.year;
    }
    if (typeof common.track?.no === 'number' && common.track.no > 0) {
      trackNumber = common.track.no;
    }
    if (typeof common.disk?.no === 'number' && common.disk.no > 0) {
      discNumber = common.disk.no;
    }
    if (typeof metadata.format?.duration === 'number' && Number.isFinite(metadata.format.duration)) {
      duration = metadata.format.duration;
    }

    if (common.picture && common.picture.length > 0) {
      const pic = common.picture[0];
      if (pic.data && pic.data.byteLength > 0 && pic.data.byteLength <= 15 * 1024 * 1024) {
        const mime = sanitizeText(pic.format, 'image/jpeg');
        if (mime.startsWith('image/')) {
          artworkMime = mime;
          artworkBlob = new Blob([pic.data.slice()], { type: mime });
        }
      }
    }
  } catch {
    // Malformed or unsupported tag container: fall back to filename/folder heuristics
  }

  if (duration <= 0 && typeof document !== 'undefined') {
    duration = await probeAudioDuration(blob);
  }

  return {
    title,
    artist,
    album,
    albumArtist,
    genre,
    year,
    trackNumber,
    discNumber,
    duration,
    artworkBlob,
    artworkMime,
  };
}

function probeAudioDuration(blob: Blob): Promise<number> {
  return new Promise((resolve) => {
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      resolve(0);
      return;
    }
    const audio = document.createElement('audio');
    const url = URL.createObjectURL(blob);
    let settled = false;

    const finish = (val: number) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      audio.removeAttribute('src');
      resolve(Number.isFinite(val) && val > 0 ? val : 0);
    };

    const timer = window.setTimeout(() => finish(0), 2500);

    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      window.clearTimeout(timer);
      finish(audio.duration);
    };
    audio.onerror = () => {
      window.clearTimeout(timer);
      finish(0);
    };
    audio.src = url;
  });
}
