import type { EqBand, Track } from '../types/music';

export interface MediaSessionCallbacks {
  onPlay: () => void;
  onPause: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSeekTo: (time: number) => void;
}

export interface DspChainConfig {
  bypassAll: boolean;
  eqEnabled: boolean;
  eqBands: EqBand[];
  preampDb: number;
  balance: number;
  limiterEnabled: boolean;
  normalizationEnabled: boolean;
}

class AudioEngine {
  private audio: HTMLAudioElement;
  private currentObjectUrl: string | null = null;
  private audioCtx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private preampNode: GainNode | null = null;
  private pannerNode: StereoPannerNode | null = null;
  private limiterNode: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private eqFilters: BiquadFilterNode[] = [];
  private builtBandCount = 0;

  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'auto';
  }

  get element(): HTMLAudioElement {
    return this.audio;
  }

  get analyserNode(): AnalyserNode | null {
    return this.analyser;
  }

  get supportsWebAudioDsp(): boolean {
    if (typeof window === 'undefined') return false;
    return Boolean(
      window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    );
  }

  async loadBlob(blob: Blob, startTime = 0): Promise<void> {
    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl);
      this.currentObjectUrl = null;
    }

    const url = URL.createObjectURL(blob);
    this.currentObjectUrl = url;
    this.audio.src = url;
    this.audio.load();

    if (startTime > 0) {
      const setPos = () => {
        if (Number.isFinite(this.audio.duration) && startTime < this.audio.duration) {
          this.audio.currentTime = startTime;
        }
        this.audio.removeEventListener('loadedmetadata', setPos);
      };
      this.audio.addEventListener('loadedmetadata', setPos);
    }
  }

  async play(): Promise<void> {
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      try {
        await this.audioCtx.resume();
      } catch {
        // Ignore if context resume fails
      }
    }
    await this.audio.play();
  }

  pause(): void {
    this.audio.pause();
  }

  seek(time: number): void {
    if (Number.isFinite(time) && time >= 0) {
      const max = Number.isFinite(this.audio.duration) ? this.audio.duration : time;
      this.audio.currentTime = Math.min(time, max);
    }
  }

  setVolume(volume: number, muted: boolean): void {
    this.audio.volume = Math.max(0, Math.min(1, volume));
    this.audio.muted = muted;
  }

  setPlaybackRate(rate: number): void {
    this.audio.playbackRate = Math.max(0.5, Math.min(2, rate));
  }

  private rebuildFilterChain(bands: EqBand[]): void {
    if (!this.audioCtx || !this.preampNode || !this.pannerNode || !this.limiterNode || !this.analyser) {
      return;
    }
    // Disconnect existing chain
    try {
      this.preampNode.disconnect();
      for (const f of this.eqFilters) f.disconnect();
      this.pannerNode.disconnect();
      this.limiterNode.disconnect();
      this.analyser.disconnect();
    } catch {
      // Ignore disconnect errors
    }

    this.eqFilters = bands.map((band, index) => {
      const filter = this.audioCtx!.createBiquadFilter();
      if (index === 0) filter.type = 'lowshelf';
      else if (index === bands.length - 1) filter.type = 'highshelf';
      else filter.type = 'peaking';
      filter.frequency.value = band.frequency;
      filter.Q.value = bands.length > 5 ? 1.4 : 1.0;
      filter.gain.value = 0;
      return filter;
    });
    this.builtBandCount = bands.length;

    let node: AudioNode = this.preampNode;
    for (const f of this.eqFilters) {
      node.connect(f);
      node = f;
    }
    node.connect(this.pannerNode);
    this.pannerNode.connect(this.limiterNode);
    this.limiterNode.connect(this.analyser);
    this.analyser.connect(this.audioCtx.destination);
  }

  applyDspConfig(config: DspChainConfig): AnalyserNode | null {
    if (!this.supportsWebAudioDsp) return null;

    const shouldInit =
      !config.bypassAll &&
      (config.eqEnabled ||
        config.preampDb !== 0 ||
        config.balance !== 0 ||
        config.normalizationEnabled);

    if (!this.audioCtx && !shouldInit) {
      return null;
    }

    if (!this.audioCtx) {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext!;
        this.audioCtx = new AudioCtx();
        this.sourceNode = this.audioCtx.createMediaElementSource(this.audio);
        this.preampNode = this.audioCtx.createGain();
        this.pannerNode = this.audioCtx.createStereoPanner
          ? this.audioCtx.createStereoPanner()
          : null;
        this.limiterNode = this.audioCtx.createDynamicsCompressor();
        this.analyser = this.audioCtx.createAnalyser();
        this.analyser.fftSize = 128;

        this.sourceNode.connect(this.preampNode);

        if (this.pannerNode) {
          this.rebuildFilterChain(config.eqBands);
        } else {
          this.preampNode.connect(this.limiterNode);
          this.limiterNode.connect(this.analyser);
          this.analyser.connect(this.audioCtx.destination);
        }
      } catch {
        return null;
      }
    }

    if (this.builtBandCount !== config.eqBands.length && this.pannerNode) {
      this.rebuildFilterChain(config.eqBands);
    }

    // Apply gains & parameters safely
    if (this.preampNode) {
      if (config.bypassAll) {
        this.preampNode.gain.value = 1;
      } else {
        const normOffsetDb = config.normalizationEnabled ? -2 : 0;
        const totalDb = Math.max(-12, Math.min(12, config.preampDb + normOffsetDb));
        this.preampNode.gain.value = Math.pow(10, totalDb / 20);
      }
    }

    this.eqFilters.forEach((filter, idx) => {
      const band = config.eqBands[idx];
      if (!band) return;
      filter.gain.value = !config.bypassAll && config.eqEnabled ? band.gain : 0;
    });

    if (this.pannerNode) {
      this.pannerNode.pan.value = config.bypassAll
        ? 0
        : Math.max(-1, Math.min(1, config.balance));
    }

    if (this.limiterNode) {
      const active = !config.bypassAll && config.limiterEnabled;
      this.limiterNode.threshold.value = active ? -1.5 : 0;
      this.limiterNode.knee.value = active ? 3 : 0;
      this.limiterNode.ratio.value = active ? 12 : 1;
      this.limiterNode.attack.value = 0.003;
      this.limiterNode.release.value = 0.15;
    }

    return this.analyser;
  }

  updateMediaSession(
    track: Track | null,
    artworkUrl: string | undefined,
    callbacks: MediaSessionCallbacks
  ): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;

    if (!track) {
      navigator.mediaSession.metadata = null;
      return;
    }

    const artwork: MediaImage[] = artworkUrl
      ? [{ src: artworkUrl, sizes: '512x512', type: 'image/png' }]
      : [{ src: '/icon-512.svg', sizes: '512x512', type: 'image/svg+xml' }];

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist,
        album: track.album,
        artwork,
      });

      navigator.mediaSession.setActionHandler('play', callbacks.onPlay);
      navigator.mediaSession.setActionHandler('pause', callbacks.onPause);
      navigator.mediaSession.setActionHandler('previoustrack', callbacks.onPrevious);
      navigator.mediaSession.setActionHandler('nexttrack', callbacks.onNext);
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') {
          callbacks.onSeekTo(details.seekTime);
        }
      });
      navigator.mediaSession.setActionHandler('seekbackward', (details) => {
        const offset = details.seekOffset || 10;
        callbacks.onSeekTo(Math.max(0, this.audio.currentTime - offset));
      });
      navigator.mediaSession.setActionHandler('seekforward', (details) => {
        const offset = details.seekOffset || 10;
        callbacks.onSeekTo(this.audio.currentTime + offset);
      });
    } catch {
      // Some browsers restrict specific MediaSession handlers
    }
  }

  updateMediaSessionPosition(duration: number, position: number, playbackRate: number): void {
    if (
      typeof navigator === 'undefined' ||
      !('mediaSession' in navigator) ||
      typeof navigator.mediaSession.setPositionState !== 'function'
    ) {
      return;
    }
    if (!Number.isFinite(duration) || duration <= 0) return;
    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate,
        position: Math.min(Math.max(0, position), duration),
      });
    } catch {
      // Ignore position state errors on unsupported platforms
    }
  }
}

export const audioEngine = new AudioEngine();
