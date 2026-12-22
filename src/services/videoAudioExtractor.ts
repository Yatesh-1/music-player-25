import { readBlobAsArrayBuffer } from '../utils/fingerprint';
import { getFileExtension, stripExtension } from '../utils/sanitize';

const MAX_VIDEO_DECODE_BYTES = 350 * 1024 * 1024; // 350 MB safety cap for in-browser decodeAudioData

export interface ExtractedVideoAudio {
  audioBlob: Blob;
  audioFileName: string;
  mimeType: string;
  formatLabel: string;
  duration: number;
}

let probeAudio: HTMLAudioElement | null = null;

function canBrowserPlayAudioMime(mime: string): boolean {
  if (typeof document === 'undefined') return false;
  if (!probeAudio) probeAudio = document.createElement('audio');
  if (typeof probeAudio.canPlayType !== 'function') return false;
  const res = probeAudio.canPlayType(mime);
  return res === 'probably' || res === 'maybe';
}

export function encodeAudioBufferToWav(audioBuffer: AudioBuffer): ArrayBuffer {
  const numChannels = Math.min(2, Math.max(1, audioBuffer.numberOfChannels));
  const sampleRate = audioBuffer.sampleRate;
  const length = audioBuffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  const ch0 = audioBuffer.getChannelData(0);
  const ch1 = numChannels > 1 ? audioBuffer.getChannelData(1) : null;
  const out = new Int16Array(buffer, 44, length * numChannels);

  if (!ch1) {
    for (let i = 0; i < length; i++) {
      const s = ch0[i];
      out[i] = s <= -1 ? -0x8000 : s >= 1 ? 0x7fff : (s * 0x7fff) | 0;
    }
  } else {
    for (let i = 0, j = 0; i < length; i++, j += 2) {
      const s0 = ch0[i];
      const s1 = ch1[i];
      out[j] = s0 <= -1 ? -0x8000 : s0 >= 1 ? 0x7fff : (s0 * 0x7fff) | 0;
      out[j + 1] = s1 <= -1 ? -0x8000 : s1 >= 1 ? 0x7fff : (s1 * 0x7fff) | 0;
    }
  }

  return buffer;
}

/**
 * Fast video-to-audio extraction:
 * 1. Instant zero-decode path for MP4/M4V/MOV/WEBM/OGV when the browser's native
 *    <audio> engine can play their audio track directly (0ms conversion, smaller than WAV).
 * 2. Offline Web Audio decodeAudioData -> Int16 WAV fallback for MKV/AVI/3GP or
 *    containers that <audio> cannot play directly.
 */
export async function extractAudioFromVideoBlob(
  videoBlob: Blob,
  videoFileName: string,
  videoMime?: string
): Promise<ExtractedVideoAudio> {
  const ext = getFileExtension(videoFileName);
  const baseName = stripExtension(videoFileName) || 'Extracted Audio';

  // Fast path: native playable containers (MP4/MOV/M4V -> audio/mp4, WEBM -> audio/webm, OGV -> audio/ogg)
  if (ext === 'mp4' || ext === 'm4v' || ext === 'mov' || videoMime === 'video/mp4') {
    if (canBrowserPlayAudioMime('audio/mp4')) {
      return {
        audioBlob: videoBlob,
        audioFileName: videoFileName,
        mimeType: 'audio/mp4',
        formatLabel: 'M4A',
        duration: 0,
      };
    }
  } else if (ext === 'webm' || videoMime === 'video/webm') {
    if (canBrowserPlayAudioMime('audio/webm')) {
      return {
        audioBlob: videoBlob,
        audioFileName: videoFileName,
        mimeType: 'audio/webm',
        formatLabel: 'WEBM',
        duration: 0,
      };
    }
  } else if (ext === 'ogv' || videoMime === 'video/ogg') {
    if (canBrowserPlayAudioMime('audio/ogg')) {
      return {
        audioBlob: videoBlob,
        audioFileName: videoFileName,
        mimeType: 'audio/ogg',
        formatLabel: 'OGG',
        duration: 0,
      };
    }
  }

  // Fallback decode path for MKV/AVI/3GP or non-native containers
  if (videoBlob.size <= MAX_VIDEO_DECODE_BYTES && typeof window !== 'undefined') {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

    if (AudioCtx) {
      let ctx: AudioContext | null = null;
      try {
        ctx = new AudioCtx();
        const arrayBuf = await readBlobAsArrayBuffer(videoBlob);
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        const wavBuf = encodeAudioBufferToWav(decoded);
        return {
          audioBlob: new Blob([wavBuf], { type: 'audio/wav' }),
          audioFileName: `${baseName}.wav`,
          mimeType: 'audio/wav',
          formatLabel: 'WAV',
          duration: Number.isFinite(decoded.duration) ? decoded.duration : 0,
        };
      } catch {
        // Fall through
      } finally {
        if (ctx && typeof ctx.close === 'function') {
          ctx.close().catch(() => {});
        }
      }
    }
  }

  const fallbackMime =
    videoMime && videoMime.includes('webm') ? 'audio/webm' : 'audio/mp4';

  return {
    audioBlob: new Blob([await readBlobAsArrayBuffer(videoBlob)], { type: fallbackMime }),
    audioFileName: videoFileName,
    mimeType: fallbackMime,
    formatLabel: fallbackMime === 'audio/webm' ? 'WEBM' : 'M4A',
    duration: 0,
  };
}
