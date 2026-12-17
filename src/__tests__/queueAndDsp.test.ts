import { describe, expect, it } from 'vitest';
import { getOrCreateSettings, saveSettings } from '../db/database';
import { buildEqBands, clampEqGain, EQ_PRESETS } from '../services/dspPresets';
import {
  buildAutoplayRefillTracks,
  dedupeQueueIds,
  findNextPlayableIndex,
  recommendTracksFromLibrary,
  resolveNextTrackIndex,
  shuffleQueuePreservingCurrent,
} from '../services/queueManager';
import type { Track } from '../types/music';

function makeTrack(overrides: Partial<Track>): Track {
  return {
    id: 't1',
    blobId: 'b1',
    title: 'Track 1',
    artist: 'Artist',
    album: 'Album',
    genre: 'Electronic',
    duration: 180,
    format: 'MP3',
    mimeType: 'audio/mpeg',
    fileName: 't1.mp3',
    fileSize: 1000,
    folderPath: 'Music',
    fingerprint: 'fp1',
    playable: true,
    isFavourite: false,
    rating: 0,
    playCount: 0,
    addedAt: 1000,
    ...overrides,
  };
}

describe('Autoplay & Queue Manager', () => {
  it('resolves next track across repeat-one, repeat-all, shuffle, stopAfterCurrent, and refill', () => {
    expect(
      resolveNextTrackIndex({
        queueLength: 3,
        currentIndex: 1,
        repeatMode: 'one',
        shuffle: false,
        autoplayEnabled: true,
        stopAfterCurrent: false,
        stopAfterPlaylist: false,
        autoplaySource: 'queue',
      })
    ).toEqual({ action: 'repeat-current', nextIndex: 1 });

    expect(
      resolveNextTrackIndex({
        queueLength: 3,
        currentIndex: 1,
        repeatMode: 'off',
        shuffle: false,
        autoplayEnabled: true,
        stopAfterCurrent: true,
        stopAfterPlaylist: false,
        autoplaySource: 'queue',
      })
    ).toEqual({ action: 'stop', nextIndex: -1 });

    expect(
      resolveNextTrackIndex({
        queueLength: 3,
        currentIndex: 2,
        repeatMode: 'all',
        shuffle: false,
        autoplayEnabled: true,
        stopAfterCurrent: false,
        stopAfterPlaylist: false,
        autoplaySource: 'queue',
      })
    ).toEqual({ action: 'play', nextIndex: 0 });

    expect(
      resolveNextTrackIndex({
        queueLength: 3,
        currentIndex: 2,
        repeatMode: 'off',
        shuffle: false,
        autoplayEnabled: true,
        stopAfterCurrent: false,
        stopAfterPlaylist: false,
        autoplaySource: 'favourites',
      })
    ).toEqual({ action: 'refill', nextIndex: -1 });
  });

  it('deduplicates queue while preserving current index', () => {
    const res = dedupeQueueIds(['a', 'b', 'a', 'c', 'b'], 2);
    expect(res.ids).toEqual(['a', 'b', 'c']);
    expect(res.nextIndex).toBe(0);
  });

  it('shuffles queue while keeping current track at index 0', () => {
    const res = shuffleQueuePreservingCurrent(['a', 'b', 'c', 'd'], 2, () => 0.4);
    expect(res.ids[0]).toBe('c');
    expect(res.nextIndex).toBe(0);
    expect(res.ids.sort()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('skips unplayable tracks when finding next playable index', () => {
    const q = [
      makeTrack({ id: '1', playable: false }),
      makeTrack({ id: '2', playable: false }),
      makeTrack({ id: '3', playable: true }),
    ];
    expect(findNextPlayableIndex(q, 0, 1)).toBe(2);
  });

  it('refills from favourites and recommends tracks without repeating recent plays', () => {
    const now = Date.now();
    const lib = [
      makeTrack({ id: '1', isFavourite: true, rating: 5, lastPlayedAt: now - 1000 }),
      makeTrack({ id: '2', isFavourite: true, rating: 4 }),
      makeTrack({ id: '3', isFavourite: false, rating: 0 }),
    ];
    const refill = buildAutoplayRefillTracks(lib, 'favourites', null, new Set(['1']));
    expect(refill.map((t) => t.id)).toEqual(['2']);

    const recs = recommendTracksFromLibrary(lib, 2);
    expect(recs[0].id).toBe('2');
  });
});

describe('DSP Presets & Settings Persistence', () => {
  it('builds 5-band and 10-band EQ presets and clamps gains safely', () => {
    const b5 = buildEqBands('5', 'Bass Boost');
    const b10 = buildEqBands('10', 'Rock');
    expect(b5).toHaveLength(5);
    expect(b10).toHaveLength(10);
    expect(EQ_PRESETS.length).toBeGreaterThanOrEqual(11);
    expect(clampEqGain(24)).toBe(12);
    expect(clampEqGain(-20)).toBe(-12);
    expect(clampEqGain(NaN)).toBe(0);
  });

  it('persists and restores player settings in IndexedDB', async () => {
    await saveSettings({ eqMode: '10', eqPreset: 'Jazz', autoplaySource: 'favourites', preampDb: 3 });
    const loaded = await getOrCreateSettings();
    expect(loaded.eqMode).toBe('10');
    expect(loaded.eqPreset).toBe('Jazz');
    expect(loaded.autoplaySource).toBe('favourites');
    expect(loaded.preampDb).toBe(3);
  });
});
