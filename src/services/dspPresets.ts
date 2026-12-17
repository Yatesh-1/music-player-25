import type { EqBand, EqBandMode } from '../types/music';

export const EQ_5_FREQUENCIES: Array<{ frequency: number; label: string }> = [
  { frequency: 60, label: '60Hz' },
  { frequency: 230, label: '230Hz' },
  { frequency: 910, label: '910Hz' },
  { frequency: 3600, label: '3.6k' },
  { frequency: 14000, label: '14k' },
];

export const EQ_10_FREQUENCIES: Array<{ frequency: number; label: string }> = [
  { frequency: 31, label: '31' },
  { frequency: 62, label: '62' },
  { frequency: 125, label: '125' },
  { frequency: 250, label: '250' },
  { frequency: 500, label: '500' },
  { frequency: 1000, label: '1k' },
  { frequency: 2000, label: '2k' },
  { frequency: 4000, label: '4k' },
  { frequency: 8000, label: '8k' },
  { frequency: 16000, label: '16k' },
];

export interface EqPreset {
  name: string;
  gains10: number[];
}

export const EQ_PRESETS: EqPreset[] = [
  { name: 'Flat', gains10: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { name: 'Bass Boost', gains10: [6, 5, 4, 2, 0, 0, 0, 0, 0, 0] },
  { name: 'Deep Bass', gains10: [8, 7, 5, 2, 0, -1, 0, 1, 1, 1] },
  { name: 'Rock', gains10: [4, 3, 2, -1, -2, -1, 2, 3, 4, 4] },
  { name: 'Pop', gains10: [-1, 1, 3, 4, 3, 0, -1, -1, 1, 2] },
  { name: 'Classical', gains10: [3, 2, 1, 0, 0, 0, -1, 1, 2, 3] },
  { name: 'Jazz', gains10: [3, 2, 1, 2, -1, -1, 0, 2, 3, 3] },
  { name: 'Acoustic', gains10: [3, 2, 1, 1, 2, 1, 2, 3, 2, 1] },
  { name: 'Vocal', gains10: [-2, -2, -1, 2, 4, 5, 4, 2, 0, -1] },
  { name: 'Electronic', gains10: [5, 4, 2, 0, -2, 1, 2, 4, 5, 4] },
  { name: 'Treble Boost', gains10: [0, 0, 0, 0, 0, 1, 3, 5, 6, 7] },
];

export function buildEqBands(mode: EqBandMode, presetName = 'Flat'): EqBand[] {
  const preset = EQ_PRESETS.find((p) => p.name === presetName) || EQ_PRESETS[0];
  if (mode === '5') {
    const indices = [1, 3, 5, 7, 9];
    return EQ_5_FREQUENCIES.map((f, idx) => ({
      frequency: f.frequency,
      label: f.label,
      gain: preset.gains10[indices[idx]] ?? 0,
    }));
  }
  return EQ_10_FREQUENCIES.map((f, idx) => ({
    frequency: f.frequency,
    label: f.label,
    gain: preset.gains10[idx] ?? 0,
  }));
}

export function clampEqGain(gain: number): number {
  if (!Number.isFinite(gain)) return 0;
  return Math.max(-12, Math.min(12, Math.round(gain * 10) / 10));
}
