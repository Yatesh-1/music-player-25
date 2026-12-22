import { readBlobAsArrayBuffer } from '../utils/fingerprint';
import { stripExtension } from '../utils/sanitize';

const MAX_VIDEO_DECODE_BYTES = 350 * 1024 * 1024; // 350 MB safety cap for in-browser decodeAudioData

export interface ExtractedVideoAudio {
  audioBlob: Blob;
  audioFileName: string;
  mimeType: string;
  formatLabel: string;
  duration: number;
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
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(audioBuffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return buffer;
}

/**
 * Automatically extracts audio from a video file in the browser using Web Audio API
 * (fast offline-capable decodeAudioData -> WAV), falling back to direct container
 * audio playback when the browser supports it natively.
 */
export async function extractAudioFromVideoBlob(
  videoBlob: Blob,
  videoFileName: string,
  videoMime?: string
): Promise<ExtractedVideoAudio> {
  const baseName = stripExtension(videoFileName) || 'Extracted Audio';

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
        // Fall through to native container fallback
      } finally {
        if (ctx && typeof ctx.close === 'function') {
          ctx.close().catch(() => {});
        }
      }
    }
  }

  // Fallback: if browser <audio> can play the container directly (e.g. MP4/WEBM audio track)
  const fallbackMime =
    videoMime && videoMime.includes('webm')
      ? 'audio/webm'
      : 'audio/mp4';

  return {
    audioBlob: new Blob([await readBlobAsArrayBuffer(videoBlob)], { type: fallbackMime }),
    audioFileName: videoFileName,
    mimeType: fallbackMime,
    formatLabel: fallbackMime === 'audio/webm' ? 'WEBM' : 'M4A',
    duration: 0,
  };
}
