import type { PlatformCapabilities } from '../types/music';

export function detectPlatformCapabilities(): PlatformCapabilities {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') {
    return {
      isIOS: false,
      isAndroid: false,
      isSafari: false,
      isStandalonePWA: false,
      supportsDirectoryPicker: false,
      supportsWebkitDirectory: false,
      supportsMediaSession: false,
      supportsStorageEstimate: false,
      supportsPersistentStorage: false,
      recommendedImportMethod: 'files',
    };
  }

  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';
  const maxTouchPoints = navigator.maxTouchPoints || 0;

  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (platform === 'MacIntel' && maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isSafari =
    /Safari/i.test(ua) && !/Chrome|Chromium|Edg|OPR|CriOS|FxiOS/i.test(ua);

  const isStandalonePWA =
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (navigator as unknown as { standalone?: boolean }).standalone === true;

  const supportsDirectoryPicker =
    !isIOS && typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';

  let supportsWebkitDirectory = false;
  if (!isIOS && typeof document !== 'undefined') {
    const input = document.createElement('input');
    supportsWebkitDirectory = 'webkitdirectory' in input;
  }

  const supportsMediaSession = 'mediaSession' in navigator;
  const supportsStorageEstimate = Boolean(navigator.storage?.estimate);
  const supportsPersistentStorage = Boolean(navigator.storage?.persist);

  let recommendedImportMethod: PlatformCapabilities['recommendedImportMethod'] = 'files';
  if (supportsDirectoryPicker || supportsWebkitDirectory) {
    recommendedImportMethod = 'folder';
  } else if (isIOS) {
    recommendedImportMethod = 'files';
  }

  return {
    isIOS,
    isAndroid,
    isSafari,
    isStandalonePWA,
    supportsDirectoryPicker,
    supportsWebkitDirectory,
    supportsMediaSession,
    supportsStorageEstimate,
    supportsPersistentStorage,
    recommendedImportMethod,
  };
}
