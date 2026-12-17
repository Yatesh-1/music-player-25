export type RouteView =
  | 'home'
  | 'library'
  | 'songs'
  | 'albums'
  | 'artists'
  | 'album-artists'
  | 'genres'
  | 'folders'
  | 'playlists'
  | 'playlist-detail'
  | 'favourites'
  | 'recent'
  | 'most-played'
  | 'queue'
  | 'import'
  | 'storage'
  | 'cloud-sync'
  | 'settings'
  | 'about';

export type SortField =
  | 'title'
  | 'artist'
  | 'album'
  | 'addedAt'
  | 'duration'
  | 'year'
  | 'playCount'
  | 'rating';

export type SortDirection = 'asc' | 'desc';
export type RepeatMode = 'off' | 'all' | 'one';
export type AutoplaySource = 'queue' | 'library-all' | 'favourites' | 'recent' | 'similar-genre';
export type EqBandMode = '5' | '10';

export interface Track {
  id: string;
  blobId: string;
  artworkId?: string;
  title: string;
  artist: string;
  album: string;
  albumArtist?: string;
  genre: string;
  year?: number;
  trackNumber?: number;
  discNumber?: number;
  duration: number;
  format: string;
  mimeType: string;
  fileName: string;
  fileSize: number;
  folderPath: string;
  fingerprint: string;
  playable: boolean;
  playabilityReason?: string;
  isFavourite: boolean;
  rating: number; // 0 to 5
  playCount: number;
  lastPlayedAt?: number;
  addedAt: number;
  updatedAt?: number;
  cloudSynced?: boolean;
  cloudObjectKey?: string;
  localCached?: boolean;
}

export interface AudioBlobRecord {
  id: string;
  fingerprint: string;
  blob: ArrayBuffer | Blob;
  size: number;
  mimeType: string;
}

export interface ArtworkRecord {
  id: string;
  mimeType: string;
  blob: ArrayBuffer | Blob;
  size: number;
}

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  trackIds: string[];
  createdAt: number;
  updatedAt: number;
  cloudSynced?: boolean;
}

export interface HistoryEntry {
  id: string;
  trackId: string;
  playedAt: number;
}

export interface TrackBookmark {
  id: string;
  trackId: string;
  positionSec: number;
  label: string;
  createdAt: number;
}

export interface EqBand {
  frequency: number;
  label: string;
  gain: number; // -12 to +12 dB
}

export type SyncOperationType =
  | 'upload-track'
  | 'upsert-metadata'
  | 'upsert-playlist'
  | 'delete-cloud-track'
  | 'delete-cloud-playlist';

export interface SyncQueueItem {
  id: string;
  operation: SyncOperationType;
  entityId: string;
  payload?: unknown;
  attempts: number;
  lastError?: string;
  createdAt: number;
}

export interface CloudSyncConfig {
  id: 'default';
  enabled: boolean;
  provider: 'supabase' | 'custom-rest';
  endpointUrl: string;
  anonKey: string;
  userEmail?: string;
  userId?: string;
  accessToken?: string;
  autoUploadOnImport: boolean;
  lastSyncedAt?: number;
  cloudBytesUsed: number;
}

export interface AppSettings {
  id: 'default';
  theme: 'dark' | 'light';
  accentColor: string;
  volume: number;
  muted: boolean;
  playbackRate: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  autoplayEnabled: boolean;
  autoplaySource: AutoplaySource;
  stopAfterCurrent: boolean;
  stopAfterPlaylist: boolean;
  dspBypassAll: boolean;
  eqEnabled: boolean;
  eqMode: EqBandMode;
  eqPreset: string;
  eqBands: EqBand[];
  preampDb: number;
  balance: number; // -1 to +1
  limiterEnabled: boolean;
  normalizationEnabled: boolean;
  visualizerEnabled: boolean;
  crossfadeSeconds: number;
  recommendationsEnabled: boolean;
  lastTrackId?: string;
  lastPosition: number;
  queueTrackIds: string[];
  queueIndex: number;
  previousQueueTrackIds: string[];
}

export type ImportSourceType = 'folder' | 'files' | 'zip';

export interface ImportProgress {
  phase: 'scanning' | 'extracting' | 'processing' | 'saving' | 'done' | 'cancelled' | 'error';
  sourceType: ImportSourceType;
  totalDiscovered: number;
  supportedAudioCount: number;
  processedCount: number;
  importedCount: number;
  duplicateCount: number;
  skippedUnsupportedCount: number;
  unplayableCount: number;
  currentFile: string;
  errors: string[];
}

export interface PlatformCapabilities {
  isIOS: boolean;
  isAndroid: boolean;
  isSafari: boolean;
  isStandalonePWA: boolean;
  supportsDirectoryPicker: boolean;
  supportsWebkitDirectory: boolean;
  supportsMediaSession: boolean;
  supportsStorageEstimate: boolean;
  supportsPersistentStorage: boolean;
  recommendedImportMethod: ImportSourceType;
}
