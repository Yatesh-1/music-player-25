import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { DEFAULT_SETTINGS, db, getOrCreateSettings, saveSettings } from '../db/database';
import { audioEngine } from '../services/audioEngine';
import { downloadCloudTrackForOffline } from '../services/cloudSyncService';
import { buildEqBands, clampEqGain } from '../services/dspPresets';
import {
  buildAutoplayRefillTracks,
  dedupeQueueIds,
  resolveNextTrackIndex,
  shuffleQueuePreservingCurrent,
} from '../services/queueManager';
import type {
  AppSettings,
  AutoplaySource,
  EqBand,
  EqBandMode,
  RepeatMode,
  Track,
} from '../types/music';
import { useLibrary } from './LibraryContext';

interface PlayerContextValue {
  currentTrack: Track | null;
  queue: Track[];
  queueIndex: number;
  hasPreviousQueue: boolean;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  playbackRate: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  autoplayEnabled: boolean;
  autoplaySource: AutoplaySource;
  stopAfterCurrent: boolean;
  stopAfterPlaylist: boolean;
  theme: 'dark' | 'light';
  dspBypassAll: boolean;
  eqEnabled: boolean;
  eqMode: EqBandMode;
  eqPreset: string;
  eqBands: EqBand[];
  preampDb: number;
  balance: number;
  limiterEnabled: boolean;
  normalizationEnabled: boolean;
  visualizerEnabled: boolean;
  crossfadeSeconds: number;
  recommendationsEnabled: boolean;
  abLoopA: number | null;
  abLoopB: number | null;
  sleepTimerRemainingSec: number | null;
  nowPlayingOpen: boolean;
  queueOpen: boolean;
  setNowPlayingOpen: (open: boolean) => void;
  setQueueOpen: (open: boolean) => void;
  playTrack: (track: Track, list?: Track[]) => Promise<void>;
  togglePlayPause: () => Promise<void>;
  playNext: () => Promise<void>;
  playPrevious: () => Promise<void>;
  seek: (time: number) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  setPlaybackRate: (rate: number) => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  updatePlayerSettings: (patch: Partial<AppSettings>) => void;
  setTheme: (theme: 'dark' | 'light') => void;
  setEqMode: (mode: EqBandMode) => void;
  applyEqPreset: (presetName: string) => void;
  setEqBandGain: (index: number, gain: number) => void;
  resetEq: () => void;
  setAbLoopPoint: (point: 'A' | 'B' | 'clear') => void;
  setSleepTimer: (minutes: number | null) => void;
  addToQueue: (tracksToAdd: Track[]) => void;
  playNextInQueue: (track: Track) => void;
  removeFromQueue: (index: number) => void;
  reorderQueue: (fromIndex: number, toIndex: number) => void;
  shuffleQueue: () => void;
  dedupeQueue: () => void;
  restorePreviousQueue: () => void;
  saveQueueAsPlaylist: (name: string) => Promise<void>;
  clearQueue: () => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

export const PlayerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { tracks, getArtworkUrl, recordPlay, createPlaylist, refreshLibrary, showToast } =
    useLibrary();

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [queueIndex, setQueueIndex] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [abLoopA, setAbLoopA] = useState<number | null>(null);
  const [abLoopB, setAbLoopB] = useState<number | null>(null);
  const [sleepTimerRemainingSec, setSleepTimerRemainingSec] = useState<number | null>(null);
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);

  const trackMap = useMemo(() => new Map(tracks.map((t) => [t.id, t])), [tracks]);
  const queue = useMemo(
    () => queueIds.map((id) => trackMap.get(id)).filter((t): t is Track => Boolean(t)),
    [queueIds, trackMap]
  );
  const currentTrack = queueIndex >= 0 && queueIndex < queue.length ? queue[queueIndex] : null;

  const lastSavedPosRef = useRef(0);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const syncDsp = useCallback((cfg: AppSettings) => {
    audioEngine.applyDspConfig({
      bypassAll: cfg.dspBypassAll,
      eqEnabled: cfg.eqEnabled,
      eqBands: cfg.eqBands,
      preampDb: cfg.preampDb,
      balance: cfg.balance,
      limiterEnabled: cfg.limiterEnabled,
      normalizationEnabled: cfg.normalizationEnabled,
    });
  }, []);

  useEffect(() => {
    getOrCreateSettings().then(async (loaded) => {
      setSettings(loaded);
      document.documentElement.setAttribute('data-theme', loaded.theme);
      document.documentElement.setAttribute('data-accent', loaded.accentColor || 'crimson');
      audioEngine.setVolume(loaded.volume, loaded.muted);
      audioEngine.setPlaybackRate(loaded.playbackRate);

      if (loaded.queueTrackIds.length > 0) {
        setQueueIds(loaded.queueTrackIds);
        setQueueIndex(loaded.queueIndex);
        const targetId = loaded.queueTrackIds[loaded.queueIndex] || loaded.lastTrackId;
        if (targetId) {
          const track = await db.tracks.get(targetId);
          if (track) {
            const blobRec = await db.audioBlobs.get(track.blobId);
            if (blobRec) {
              const playableBlob =
                blobRec.blob instanceof Blob
                  ? blobRec.blob
                  : new Blob([blobRec.blob], { type: blobRec.mimeType });
              await audioEngine.loadBlob(playableBlob, loaded.lastPosition || 0);
              setCurrentTime(loaded.lastPosition || 0);
              setDuration(track.duration || 0);
            }
          }
        }
      }
    });
  }, []);

  const loadAndPlayIndex = useCallback(
    async (ids: string[], index: number, autoplay = true) => {
      const targetId = ids[index];
      if (!targetId) return;
      let track = await db.tracks.get(targetId);
      if (!track) return;

      if (!track.playable) {
        showToast(
          track.playabilityReason || `${track.format} cannot be played in this browser.`,
          'error'
        );
        return;
      }

      let blobRec = await db.audioBlobs.get(track.blobId);
      if (!blobRec && track.cloudSynced && track.cloudObjectKey) {
        try {
          showToast(`Downloading "${track.title}" from cloud...`, 'info');
          await downloadCloudTrackForOffline(track);
          await refreshLibrary();
          blobRec = await db.audioBlobs.get(track.blobId);
          track = (await db.tracks.get(targetId)) || track;
        } catch (err) {
          showToast(
            err instanceof Error ? err.message : 'Cloud download failed',
            'error'
          );
          return;
        }
      }

      if (!blobRec) {
        showToast('Audio data missing from local storage.', 'error');
        return;
      }

      setAbLoopA(null);
      setAbLoopB(null);
      setQueueIds(ids);
      setQueueIndex(index);
      setCurrentTime(0);
      setDuration(track.duration || 0);

      const playableBlob =
        blobRec.blob instanceof Blob
          ? blobRec.blob
          : new Blob([blobRec.blob], { type: blobRec.mimeType });
      await audioEngine.loadBlob(playableBlob, 0);

      const cfg = settingsRef.current;
      audioEngine.setVolume(cfg.volume, cfg.muted);
      audioEngine.setPlaybackRate(cfg.playbackRate);
      syncDsp(cfg);

      await saveSettings({
        queueTrackIds: ids,
        queueIndex: index,
        lastTrackId: track.id,
        lastPosition: 0,
      });

      if (autoplay) {
        try {
          await audioEngine.play();
          setIsPlaying(true);
          await recordPlay(track.id);
        } catch (err) {
          setIsPlaying(false);
          showToast(
            `Playback requires user interaction: ${err instanceof Error ? err.message : 'Tap play'}`,
            'error'
          );
        }
      }
    },
    [recordPlay, refreshLibrary, showToast, syncDsp]
  );

  const playTrack = useCallback(
    async (track: Track, list?: Track[]) => {
      const sourceList = list && list.length > 0 ? list : [track];
      const ids = sourceList.map((t) => t.id);
      let idx = ids.indexOf(track.id);
      if (idx === -1) {
        ids.unshift(track.id);
        idx = 0;
      }
      if (queueIds.length > 0) {
        saveSettings({ previousQueueTrackIds: queueIds });
        setSettings((prev) => ({ ...prev, previousQueueTrackIds: queueIds }));
      }
      await loadAndPlayIndex(ids, idx, true);
    },
    [loadAndPlayIndex, queueIds]
  );

  const playNext = useCallback(async () => {
    const cfg = settingsRef.current;
    const resolution = resolveNextTrackIndex({
      queueLength: queueIds.length,
      currentIndex: queueIndex,
      repeatMode: cfg.repeatMode,
      shuffle: cfg.shuffle,
      autoplayEnabled: cfg.autoplayEnabled,
      stopAfterCurrent: cfg.stopAfterCurrent,
      stopAfterPlaylist: cfg.stopAfterPlaylist,
      autoplaySource: cfg.autoplaySource,
    });

    if (resolution.action === 'stop') {
      setIsPlaying(false);
      audioEngine.pause();
      if (cfg.stopAfterCurrent) {
        setSettings((prev) => ({ ...prev, stopAfterCurrent: false }));
        saveSettings({ stopAfterCurrent: false });
      }
      return;
    }

    if (resolution.action === 'repeat-current') {
      audioEngine.seek(0);
      await audioEngine.play();
      setIsPlaying(true);
      return;
    }

    if (resolution.action === 'refill') {
      const refill = buildAutoplayRefillTracks(
        tracks,
        cfg.autoplaySource,
        currentTrack,
        new Set(queueIds)
      );
      if (refill.length === 0) {
        setIsPlaying(false);
        audioEngine.pause();
        return;
      }
      const nextIds = [...queueIds, ...refill.map((t) => t.id)];
      await loadAndPlayIndex(nextIds, queueIds.length, true);
      return;
    }

    await loadAndPlayIndex(queueIds, resolution.nextIndex, true);
  }, [queueIds, queueIndex, tracks, currentTrack, loadAndPlayIndex]);

  const playPrevious = useCallback(async () => {
    if (queueIds.length === 0) return;
    if (audioEngine.element.currentTime > 3) {
      audioEngine.seek(0);
      setCurrentTime(0);
      return;
    }
    const prevIdx =
      queueIndex - 1 >= 0
        ? queueIndex - 1
        : settingsRef.current.repeatMode === 'all'
          ? queueIds.length - 1
          : 0;
    await loadAndPlayIndex(queueIds, prevIdx, true);
  }, [queueIds, queueIndex, loadAndPlayIndex]);

  const togglePlayPause = useCallback(async () => {
    if (!currentTrack) {
      if (tracks.length > 0) {
        await playTrack(tracks[0], tracks);
      }
      return;
    }

    if (isPlaying) {
      audioEngine.pause();
      setIsPlaying(false);
    } else {
      try {
        syncDsp(settingsRef.current);
        await audioEngine.play();
        setIsPlaying(true);
      } catch (err) {
        showToast(
          `Playback blocked: ${err instanceof Error ? err.message : 'Tap play again'}`,
          'error'
        );
      }
    }
  }, [currentTrack, tracks, isPlaying, playTrack, showToast, syncDsp]);

  const seek = useCallback((time: number) => {
    audioEngine.seek(time);
    setCurrentTime(time);
    saveSettings({ lastPosition: time });
  }, []);

  // Wire HTMLAudioElement events + A-B Repeat loop
  useEffect(() => {
    const el = audioEngine.element;

    const onTimeUpdate = () => {
      const pos = el.currentTime || 0;
      if (abLoopA !== null && abLoopB !== null && abLoopB > abLoopA && pos >= abLoopB) {
        el.currentTime = abLoopA;
        setCurrentTime(abLoopA);
        return;
      }
      setCurrentTime(pos);
      if (Math.abs(pos - lastSavedPosRef.current) >= 5) {
        lastSavedPosRef.current = pos;
        saveSettings({ lastPosition: pos });
        audioEngine.updateMediaSessionPosition(el.duration || 0, pos, el.playbackRate || 1);
      }
    };

    const onLoadedMetadata = () => {
      if (Number.isFinite(el.duration) && el.duration > 0) {
        setDuration(el.duration);
      }
    };

    const onEnded = () => {
      playNext();
    };

    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);

    el.addEventListener('timeupdate', onTimeUpdate);
    el.addEventListener('loadedmetadata', onLoadedMetadata);
    el.addEventListener('ended', onEnded);
    el.addEventListener('play', onPlay);
    el.addEventListener('pause', onPause);

    return () => {
      el.removeEventListener('timeupdate', onTimeUpdate);
      el.removeEventListener('loadedmetadata', onLoadedMetadata);
      el.removeEventListener('ended', onEnded);
      el.removeEventListener('play', onPlay);
      el.removeEventListener('pause', onPause);
    };
  }, [playNext, abLoopA, abLoopB]);

  useEffect(() => {
    const artUrl = currentTrack?.artworkId ? getArtworkUrl(currentTrack.artworkId) : undefined;
    audioEngine.updateMediaSession(currentTrack, artUrl, {
      onPlay: () => {
        audioEngine.play().then(() => setIsPlaying(true)).catch(() => {});
      },
      onPause: () => {
        audioEngine.pause();
        setIsPlaying(false);
      },
      onPrevious: () => {
        playPrevious();
      },
      onNext: () => {
        playNext();
      },
      onSeekTo: (t) => seek(t),
    });
  }, [currentTrack, getArtworkUrl, playPrevious, playNext, seek]);

  // Sleep timer with smooth 5-second fade-out
  useEffect(() => {
    if (sleepTimerRemainingSec === null) return;
    if (sleepTimerRemainingSec <= 0) {
      audioEngine.pause();
      audioEngine.setVolume(settingsRef.current.volume, settingsRef.current.muted);
      setIsPlaying(false);
      setSleepTimerRemainingSec(null);
      showToast('Sleep timer ended — playback paused', 'info');
      return;
    }
    if (sleepTimerRemainingSec <= 5 && isPlaying && !settingsRef.current.muted) {
      const ratio = Math.max(0.05, sleepTimerRemainingSec / 5);
      audioEngine.setVolume(settingsRef.current.volume * ratio, false);
    }
    const id = window.setInterval(() => {
      setSleepTimerRemainingSec((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => window.clearInterval(id);
  }, [sleepTimerRemainingSec, isPlaying, showToast]);

  const updatePlayerSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      if (patch.accentColor) {
        document.documentElement.setAttribute('data-accent', patch.accentColor);
      }
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        saveSettings(patch);
        syncDsp(next);
        return next;
      });
    },
    [syncDsp]
  );

  const setVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    audioEngine.setVolume(clamped, false);
    setSettings((prev) => ({ ...prev, volume: clamped, muted: false }));
    saveSettings({ volume: clamped, muted: false });
  }, []);

  const toggleMute = useCallback(() => {
    setSettings((prev) => {
      const nextMuted = !prev.muted;
      audioEngine.setVolume(prev.volume, nextMuted);
      saveSettings({ muted: nextMuted });
      return { ...prev, muted: nextMuted };
    });
  }, []);

  const setPlaybackRate = useCallback((rate: number) => {
    audioEngine.setPlaybackRate(rate);
    setSettings((prev) => ({ ...prev, playbackRate: rate }));
    saveSettings({ playbackRate: rate });
  }, []);

  const toggleShuffle = useCallback(() => {
    updatePlayerSettings({ shuffle: !settingsRef.current.shuffle });
  }, [updatePlayerSettings]);

  const cycleRepeat = useCallback(() => {
    const order: RepeatMode[] = ['off', 'all', 'one'];
    const next = order[(order.indexOf(settingsRef.current.repeatMode) + 1) % order.length];
    updatePlayerSettings({ repeatMode: next });
  }, [updatePlayerSettings]);

  const setTheme = useCallback((theme: 'dark' | 'light') => {
    document.documentElement.setAttribute('data-theme', theme);
    setSettings((prev) => ({ ...prev, theme }));
    saveSettings({ theme });
  }, []);

  const setEqMode = useCallback(
    (mode: EqBandMode) => {
      const bands = buildEqBands(mode, settingsRef.current.eqPreset);
      updatePlayerSettings({ eqMode: mode, eqBands: bands });
    },
    [updatePlayerSettings]
  );

  const applyEqPreset = useCallback(
    (presetName: string) => {
      const bands = buildEqBands(settingsRef.current.eqMode, presetName);
      updatePlayerSettings({ eqPreset: presetName, eqBands: bands });
    },
    [updatePlayerSettings]
  );

  const setEqBandGain = useCallback(
    (index: number, gain: number) => {
      const clamped = clampEqGain(gain);
      const nextBands = settingsRef.current.eqBands.map((b, i) =>
        i === index ? { ...b, gain: clamped } : b
      );
      updatePlayerSettings({ eqPreset: 'Custom', eqBands: nextBands });
    },
    [updatePlayerSettings]
  );

  const resetEq = useCallback(() => {
    const bands = buildEqBands(settingsRef.current.eqMode, 'Flat');
    updatePlayerSettings({
      eqPreset: 'Flat',
      eqBands: bands,
      preampDb: 0,
      balance: 0,
    });
  }, [updatePlayerSettings]);

  const setAbLoopPoint = useCallback(
    (point: 'A' | 'B' | 'clear') => {
      if (point === 'clear') {
        setAbLoopA(null);
        setAbLoopB(null);
        return;
      }
      if (point === 'A') {
        setAbLoopA(currentTime);
        if (abLoopB !== null && abLoopB <= currentTime) setAbLoopB(null);
        showToast('A-B Loop start (A) set', 'info');
      } else {
        if (abLoopA === null) {
          showToast('Set point A first', 'info');
          return;
        }
        if (currentTime <= abLoopA) {
          showToast('Point B must be after point A', 'error');
          return;
        }
        setAbLoopB(currentTime);
        showToast('A-B Loop active', 'success');
      }
    },
    [currentTime, abLoopA, abLoopB, showToast]
  );

  const setSleepTimer = useCallback(
    (minutes: number | null) => {
      if (minutes === null) {
        setSleepTimerRemainingSec(null);
        audioEngine.setVolume(settingsRef.current.volume, settingsRef.current.muted);
        showToast('Sleep timer cancelled', 'info');
      } else {
        setSleepTimerRemainingSec(minutes * 60);
        showToast(`Sleep timer set for ${minutes} min`, 'info');
      }
    },
    [showToast]
  );

  const addToQueue = useCallback(
    (tracksToAdd: Track[]) => {
      const ids = tracksToAdd.map((t) => t.id);
      setQueueIds((prev) => {
        const next = [...prev, ...ids];
        saveSettings({ queueTrackIds: next });
        return next;
      });
      showToast(`Added ${tracksToAdd.length} track(s) to queue`, 'success');
    },
    [showToast]
  );

  const playNextInQueue = useCallback(
    (track: Track) => {
      setQueueIds((prev) => {
        const next = [...prev];
        const insertAt = queueIndex >= 0 ? queueIndex + 1 : 0;
        next.splice(insertAt, 0, track.id);
        saveSettings({ queueTrackIds: next });
        return next;
      });
      showToast(`"${track.title}" will play next`, 'success');
    },
    [queueIndex, showToast]
  );

  const removeFromQueue = useCallback(
    (index: number) => {
      setQueueIds((prev) => {
        const next = prev.filter((_, i) => i !== index);
        let nextIdx = queueIndex;
        if (index < queueIndex) nextIdx = Math.max(0, queueIndex - 1);
        else if (index === queueIndex && nextIdx >= next.length) nextIdx = next.length - 1;
        setQueueIndex(nextIdx);
        saveSettings({ queueTrackIds: next, queueIndex: nextIdx });
        return next;
      });
    },
    [queueIndex]
  );

  const reorderQueue = useCallback(
    (fromIndex: number, toIndex: number) => {
      setQueueIds((prev) => {
        const next = [...prev];
        const [moved] = next.splice(fromIndex, 1);
        if (!moved) return prev;
        next.splice(toIndex, 0, moved);
        let nextIdx = queueIndex;
        if (queueIndex === fromIndex) nextIdx = toIndex;
        else if (fromIndex < queueIndex && toIndex >= queueIndex) nextIdx--;
        else if (fromIndex > queueIndex && toIndex <= queueIndex) nextIdx++;
        setQueueIndex(nextIdx);
        saveSettings({ queueTrackIds: next, queueIndex: nextIdx });
        return next;
      });
    },
    [queueIndex]
  );

  const shuffleQueue = useCallback(() => {
    const res = shuffleQueuePreservingCurrent(queueIds, queueIndex);
    setQueueIds(res.ids);
    setQueueIndex(res.nextIndex);
    saveSettings({ queueTrackIds: res.ids, queueIndex: res.nextIndex });
    showToast('Queue shuffled', 'info');
  }, [queueIds, queueIndex, showToast]);

  const dedupeQueue = useCallback(() => {
    const res = dedupeQueueIds(queueIds, queueIndex);
    const removed = queueIds.length - res.ids.length;
    setQueueIds(res.ids);
    setQueueIndex(res.nextIndex);
    saveSettings({ queueTrackIds: res.ids, queueIndex: res.nextIndex });
    showToast(removed > 0 ? `Removed ${removed} duplicate(s) from queue` : 'No duplicates in queue', 'info');
  }, [queueIds, queueIndex, showToast]);

  const restorePreviousQueue = useCallback(() => {
    const prevIds = settingsRef.current.previousQueueTrackIds || [];
    if (prevIds.length === 0) return;
    setQueueIds(prevIds);
    setQueueIndex(0);
    saveSettings({ queueTrackIds: prevIds, queueIndex: 0 });
    showToast('Previous queue restored', 'success');
  }, [showToast]);

  const saveQueueAsPlaylist = useCallback(
    async (name: string) => {
      if (queueIds.length === 0) return;
      await createPlaylist(name, queueIds);
    },
    [queueIds, createPlaylist]
  );

  const clearQueue = useCallback(() => {
    if (queueIds.length > 0) {
      saveSettings({ previousQueueTrackIds: queueIds });
      setSettings((prev) => ({ ...prev, previousQueueTrackIds: queueIds }));
    }
    audioEngine.pause();
    setIsPlaying(false);
    setQueueIds([]);
    setQueueIndex(-1);
    saveSettings({ queueTrackIds: [], queueIndex: -1, lastTrackId: undefined, lastPosition: 0 });
  }, [queueIds]);

  return (
    <PlayerContext.Provider
      value={{
        currentTrack,
        queue,
        queueIndex,
        hasPreviousQueue: (settings.previousQueueTrackIds?.length || 0) > 0,
        isPlaying,
        currentTime,
        duration,
        volume: settings.volume,
        muted: settings.muted,
        playbackRate: settings.playbackRate,
        shuffle: settings.shuffle,
        repeatMode: settings.repeatMode,
        autoplayEnabled: settings.autoplayEnabled,
        autoplaySource: settings.autoplaySource,
        stopAfterCurrent: settings.stopAfterCurrent,
        stopAfterPlaylist: settings.stopAfterPlaylist,
        theme: settings.theme,
        dspBypassAll: settings.dspBypassAll,
        eqEnabled: settings.eqEnabled,
        eqMode: settings.eqMode,
        eqPreset: settings.eqPreset,
        eqBands: settings.eqBands,
        preampDb: settings.preampDb,
        balance: settings.balance,
        limiterEnabled: settings.limiterEnabled,
        normalizationEnabled: settings.normalizationEnabled,
        visualizerEnabled: settings.visualizerEnabled,
        crossfadeSeconds: settings.crossfadeSeconds,
        recommendationsEnabled: settings.recommendationsEnabled,
        abLoopA,
        abLoopB,
        sleepTimerRemainingSec,
        nowPlayingOpen,
        queueOpen,
        setNowPlayingOpen,
        setQueueOpen,
        playTrack,
        togglePlayPause,
        playNext,
        playPrevious,
        seek,
        setVolume,
        toggleMute,
        setPlaybackRate,
        toggleShuffle,
        cycleRepeat,
        updatePlayerSettings,
        setTheme,
        setEqMode,
        applyEqPreset,
        setEqBandGain,
        resetEq,
        setAbLoopPoint,
        setSleepTimer,
        addToQueue,
        playNextInQueue,
        removeFromQueue,
        reorderQueue,
        shuffleQueue,
        dedupeQueue,
        restorePreviousQueue,
        saveQueueAsPlaylist,
        clearQueue,
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
};

export function usePlayer(): PlayerContextValue {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer must be used within PlayerProvider');
  return ctx;
}
