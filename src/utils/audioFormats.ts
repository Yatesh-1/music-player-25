export interface AudioFormatInfo {
  ext: string;
  label: string;
  mimeTypes: string[];
}

export const SUPPORTED_AUDIO_FORMATS: AudioFormatInfo[] = [
  { ext: 'mp3', label: 'MP3', mimeTypes: ['audio/mpeg', 'audio/mp3'] },
  { ext: 'wav', label: 'WAV', mimeTypes: ['audio/wav', 'audio/wave', 'audio/x-wav'] },
  { ext: 'flac', label: 'FLAC', mimeTypes: ['audio/flac', 'audio/x-flac'] },
  { ext: 'm4a', label: 'M4A', mimeTypes: ['audio/mp4', 'audio/x-m4a', 'audio/m4a'] },
  { ext: 'aac', label: 'AAC', mimeTypes: ['audio/aac', 'audio/aacp'] },
  { ext: 'ogg', label: 'OGG', mimeTypes: ['audio/ogg', 'application/ogg'] },
  { ext: 'opus', label: 'OPUS', mimeTypes: ['audio/opus', 'audio/ogg; codecs=opus'] },
  { ext: 'aiff', label: 'AIFF', mimeTypes: ['audio/aiff', 'audio/x-aiff'] },
];

const EXT_TO_FORMAT = new Map<string, AudioFormatInfo>();
for (const info of SUPPORTED_AUDIO_FORMATS) {
  EXT_TO_FORMAT.set(info.ext, info);
}

export const AUDIO_ACCEPT_STRING =
  'audio/*,.mp3,.wav,.flac,.m4a,.aac,.ogg,.opus,.aiff';

export function getFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  if (idx === -1 || idx === fileName.length - 1) return '';
  return fileName.slice(idx + 1).toLowerCase();
}

export function identifyAudioFormat(fileName: string, fileMime?: string): AudioFormatInfo | null {
  const ext = getFileExtension(fileName);
  if (ext && EXT_TO_FORMAT.has(ext)) {
    return EXT_TO_FORMAT.get(ext)!;
  }
  if (fileMime) {
    const normalized = fileMime.toLowerCase().split(';')[0].trim();
    for (const info of SUPPORTED_AUDIO_FORMATS) {
      if (info.mimeTypes.some((m) => m.split(';')[0] === normalized)) {
        return info;
      }
    }
  }
  return null;
}

let testAudioElement: HTMLAudioElement | null = null;

export function checkBrowserPlaybackSupport(
  format: AudioFormatInfo,
  fileMime?: string
): { playable: boolean; reason?: string } {
  if (typeof document === 'undefined') {
    return { playable: true };
  }
  if (!testAudioElement) {
    testAudioElement = document.createElement('audio');
  }
  if (typeof testAudioElement.canPlayType !== 'function') {
    return { playable: true };
  }

  const candidates = new Set<string>();
  if (fileMime && fileMime.startsWith('audio/')) {
    candidates.add(fileMime);
  }
  for (const m of format.mimeTypes) {
    candidates.add(m);
  }

  for (const mime of candidates) {
    const support = testAudioElement.canPlayType(mime);
    if (support === 'probably' || support === 'maybe') {
      return { playable: true };
    }
  }

  return {
    playable: false,
    reason: `${format.label} playback is not supported by this browser's audio decoder.`,
  };
}
