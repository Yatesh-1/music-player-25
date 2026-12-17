import type { AutoplaySource, RepeatMode, Track } from '../types/music';

export interface NextTrackResolution {
  action: 'play' | 'repeat-current' | 'refill' | 'stop';
  nextIndex: number;
}

export function resolveNextTrackIndex(params: {
  queueLength: number;
  currentIndex: number;
  repeatMode: RepeatMode;
  shuffle: boolean;
  autoplayEnabled: boolean;
  stopAfterCurrent: boolean;
  stopAfterPlaylist: boolean;
  autoplaySource: AutoplaySource;
  randomFn?: () => number;
}): NextTrackResolution {
  const {
    queueLength,
    currentIndex,
    repeatMode,
    shuffle,
    autoplayEnabled,
    stopAfterCurrent,
    stopAfterPlaylist,
    autoplaySource,
    randomFn = Math.random,
  } = params;

  if (stopAfterCurrent || queueLength === 0) {
    return { action: 'stop', nextIndex: -1 };
  }

  if (repeatMode === 'one') {
    return { action: 'repeat-current', nextIndex: currentIndex };
  }

  if (!autoplayEnabled) {
    return { action: 'stop', nextIndex: -1 };
  }

  if (shuffle && queueLength > 1) {
    let nextIdx = currentIndex;
    let guard = 0;
    while (nextIdx === currentIndex && guard < 10) {
      nextIdx = Math.floor(randomFn() * queueLength);
      guard++;
    }
    return { action: 'play', nextIndex: nextIdx };
  }

  const candidate = currentIndex + 1;
  if (candidate < queueLength) {
    return { action: 'play', nextIndex: candidate };
  }

  if (repeatMode === 'all' && !stopAfterPlaylist) {
    return { action: 'play', nextIndex: 0 };
  }

  if (!stopAfterPlaylist && autoplaySource !== 'queue') {
    return { action: 'refill', nextIndex: -1 };
  }

  return { action: 'stop', nextIndex: -1 };
}

export function findNextPlayableIndex(
  queue: Track[],
  startIndex: number,
  step: 1 | -1 = 1
): number {
  if (queue.length === 0) return -1;
  for (let offset = 0; offset < queue.length; offset++) {
    const idx = (startIndex + offset * step + queue.length * 2) % queue.length;
    if (queue[idx]?.playable) {
      return idx;
    }
  }
  return -1;
}

export function dedupeQueueIds(ids: string[], currentIndex: number): {
  ids: string[];
  nextIndex: number;
} {
  const seen = new Set<string>();
  const out: string[] = [];
  let nextIndex = -1;
  const currentId = currentIndex >= 0 && currentIndex < ids.length ? ids[currentIndex] : null;

  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    if (seen.has(id)) continue;
    seen.add(id);
    if (id === currentId && nextIndex === -1) {
      nextIndex = out.length;
    }
    out.push(id);
  }

  return { ids: out, nextIndex };
}

export function shuffleQueuePreservingCurrent(
  ids: string[],
  currentIndex: number,
  randomFn: () => number = Math.random
): { ids: string[]; nextIndex: number } {
  if (ids.length <= 1) return { ids: [...ids], nextIndex: currentIndex };
  const currentId = currentIndex >= 0 && currentIndex < ids.length ? ids[currentIndex] : null;
  const rest = ids.filter((_, idx) => idx !== currentIndex);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(randomFn() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  if (currentId) {
    return { ids: [currentId, ...rest], nextIndex: 0 };
  }
  return { ids: rest, nextIndex: -1 };
}

export function buildAutoplayRefillTracks(
  library: Track[],
  source: AutoplaySource,
  currentTrack: Track | null,
  excludeIds: Set<string>,
  limit = 20
): Track[] {
  const playable = library.filter((t) => t.playable && !excludeIds.has(t.id));
  const pool = playable.length > 0 ? playable : library.filter((t) => t.playable);

  if (source === 'favourites') {
    const favs = pool.filter((t) => t.isFavourite);
    return (favs.length > 0 ? favs : pool).slice(0, limit);
  }
  if (source === 'recent') {
    return [...pool]
      .sort((a, b) => (b.lastPlayedAt || 0) - (a.lastPlayedAt || 0))
      .slice(0, limit);
  }
  if (source === 'similar-genre' && currentTrack) {
    const sameGenre = pool.filter(
      (t) =>
        t.genre.toLowerCase() === currentTrack.genre.toLowerCase() ||
        t.artist.toLowerCase() === currentTrack.artist.toLowerCase()
    );
    return (sameGenre.length > 0 ? sameGenre : pool).slice(0, limit);
  }
  return [...pool].sort(() => Math.random() - 0.5).slice(0, limit);
}

/**
 * Rule-based local library recommendations (no AI claims):
 * scores playable tracks by favourite status, rating, genre affinity with top-played tracks,
 * and penalizes tracks played in the last 30 minutes to avoid repetition.
 */
export function recommendTracksFromLibrary(library: Track[], limit = 8): Track[] {
  const playable = library.filter((t) => t.playable);
  if (playable.length === 0) return [];

  const genreWeights = new Map<string, number>();
  for (const t of playable) {
    if (t.playCount > 0 || t.isFavourite) {
      const w = (t.playCount || 0) + (t.isFavourite ? 3 : 0);
      genreWeights.set(t.genre, (genreWeights.get(t.genre) || 0) + w);
    }
  }

  const now = Date.now();
  const scored = playable.map((t) => {
    let score = 0;
    if (t.isFavourite) score += 4;
    score += (t.rating || 0) * 1.5;
    score += Math.min(5, t.playCount || 0) * 0.5;
    score += Math.min(4, (genreWeights.get(t.genre) || 0) * 0.4);
    if (t.lastPlayedAt && now - t.lastPlayedAt < 30 * 60 * 1000) {
      score -= 6;
    }
    return { track: t, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.track);
}
