import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { db } from '../db/database';
import type { Track } from '../types/music';

// Mock HTMLAudioElement playback methods for jsdom
beforeEach(() => {
  window.scrollTo = vi.fn();
  URL.createObjectURL = vi.fn(() => 'blob:mock-url');
  URL.revokeObjectURL = vi.fn();
  HTMLMediaElement.prototype.load = vi.fn();
  HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);
  HTMLMediaElement.prototype.pause = vi.fn();
});

afterEach(() => {
  cleanup();
});

async function seedLibraryTracks(): Promise<Track[]> {
  const tracks: Track[] = [
    {
      id: 't-1',
      blobId: 'b-1',
      title: '01 - Midnight Pulse',
      artist: 'Nocteva',
      album: 'After Dark',
      genre: 'Electronic',
      duration: 215,
      format: 'MP3',
      mimeType: 'audio/mpeg',
      fileName: '01 - Midnight Pulse.mp3',
      fileSize: 4096,
      folderPath: 'Electronic/After Dark',
      fingerprint: 'fp-1',
      playable: true,
      isFavourite: false,
      rating: 4,
      playCount: 5,
      addedAt: 2000,
      updatedAt: 2000,
      localCached: true,
    },
    {
      id: 't-2',
      blobId: 'b-2',
      title: 'Solar Echoes',
      artist: 'Kairo',
      album: 'Horizon',
      genre: 'Ambient',
      duration: 185,
      format: 'WAV',
      mimeType: 'audio/wav',
      fileName: 'Solar Echoes.wav',
      fileSize: 8192,
      folderPath: 'Ambient/Horizon',
      fingerprint: 'fp-2',
      playable: true,
      isFavourite: true,
      rating: 5,
      playCount: 2,
      addedAt: 3000,
      updatedAt: 3000,
      localCached: true,
    },
  ];

  await db.audioBlobs.bulkPut([
    { id: 'b-1', fingerprint: 'fp-1', blob: new Uint8Array([1, 2, 3]).buffer, size: 3, mimeType: 'audio/mpeg' },
    { id: 'b-2', fingerprint: 'fp-2', blob: new Uint8Array([4, 5, 6]).buffer, size: 3, mimeType: 'audio/wav' },
  ]);
  await db.tracks.bulkPut(tracks);
  return tracks;
}

describe('All Pages & Interactive Buttons Integration Suite', () => {
  it('renders App, toggles collapsible sidebar, mobile drawer, and navigates every page', async () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: /The Night Has A Sound/i })).toBeInTheDocument();

    // Collapse & expand sidebar
    const collapseBtn = screen.getByRole('button', { name: 'Collapse sidebar' });
    fireEvent.click(collapseBtn);
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Expand sidebar' }));

    // Mobile drawer open & close
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    expect(screen.getByRole('dialog', { name: 'Navigation menu' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close navigation menu' }));

    // Visit every page via sidebar
    const routes: Array<[string, RegExp]> = [
      ['Import Music', /Import Music/i],
      ['All Songs', /All Songs/i],
      ['Albums', /Albums/i],
      ['Artists', /Artists/i],
      ['Folder View', /Folder View/i],
      ['Playlists', /Playlists/i],
      ['Favourites', /Favourites/i],
      ['Recently Played', /Recently Played/i],
      ['Most Played', /Most Played/i],
      ['Cloud Sync', /Cloud Sync & Cross-Device/i],
      ['Storage Manager', /Storage Manager/i],
      ['Settings', /Settings/i],
      ['About', /About Sonora/i],
    ];

    const sidebar = screen.getByLabelText('Primary navigation');
    for (const [btnName, headingRegex] of routes) {
      fireEvent.click(within(sidebar).getByRole('button', { name: btnName }));
      await waitFor(() => {
        expect(screen.getByRole('heading', { level: 1, name: headingRegex })).toBeInTheDocument();
      });
    }
  });

  it('exercises HomePage buttons and LibraryPage search, sort, view toggle, edit metadata, favourite, multi-select, and delete', async () => {
    await seedLibraryTracks();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('All Songs (2)')).toBeInTheDocument();
    });

    // Navigate to All Songs via sidebar
    const sidebar = screen.getByLabelText('Primary navigation');
    fireEvent.click(within(sidebar).getByRole('button', { name: 'All Songs' }));
    await waitFor(() => {
      expect(screen.getByText('Midnight Pulse')).toBeInTheDocument(); // stripped "01 - "
      expect(screen.getByText('Solar Echoes')).toBeInTheDocument();
    });

    // Search filter
    const searchInput = screen.getByLabelText('Search library');
    fireEvent.change(searchInput, { target: { value: 'Solar' } });
    expect(screen.queryByText('Midnight Pulse')).not.toBeInTheDocument();
    expect(screen.getByText('Solar Echoes')).toBeInTheDocument();
    fireEvent.change(searchInput, { target: { value: '' } });

    // Sort & Grid/List toggle
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'title' } });
    fireEvent.click(screen.getByLabelText(/Sort direction/i));
    fireEvent.click(screen.getByLabelText('Switch to grid view'));
    fireEvent.click(screen.getByLabelText('Switch to list view'));

    // Favourite button on TrackRow
    const favBtn = screen.getByRole('button', { name: 'Add to favourites' });
    fireEvent.click(favBtn);
    await waitFor(async () => {
      const t1 = await db.tracks.get('t-1');
      expect(t1?.isFavourite).toBe(true);
    });

    // Edit metadata modal
    fireEvent.click(screen.getByRole('button', { name: 'Edit metadata for 01 - Midnight Pulse' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    const titleInput = screen.getByLabelText('Title');
    fireEvent.change(titleInput, { target: { value: 'Midnight Pulse (Edit)' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    await waitFor(() => {
      expect(screen.getByText('Midnight Pulse (Edit)')).toBeInTheDocument();
    });

    // Multi-select & delete
    fireEvent.click(screen.getByRole('button', { name: 'Select multiple tracks' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select Solar Echoes' }));
    fireEvent.click(screen.getByRole('button', { name: /Delete Selected/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    await waitFor(() => {
      expect(screen.queryByText('Solar Echoes')).not.toBeInTheDocument();
    });
  });

  it('exercises FoldersPage, PlaylistsPage (create, duplicate, rename, delete), and PlaylistModal', async () => {
    await seedLibraryTracks();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('All Songs (2)')).toBeInTheDocument();
    });

    // Folder View drill-down
    const sidebar = screen.getByLabelText('Primary navigation');
    fireEvent.click(within(sidebar).getByRole('button', { name: 'Folder View' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Electronic/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Electronic/i }));
    fireEvent.click(screen.getByRole('button', { name: /After Dark/i }));
    expect(screen.getByText('Midnight Pulse')).toBeInTheDocument();

    // Playlists: Create -> Back -> Duplicate -> Rename -> Delete
    fireEvent.click(within(sidebar).getByRole('button', { name: 'Playlists' }));
    fireEvent.change(screen.getByLabelText('New playlist name'), { target: { value: 'Workout' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Workout' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Back to playlists' }));
    await waitFor(() => {
      expect(screen.getByText('Workout')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Duplicate Workout' }));
    await waitFor(() => {
      expect(screen.getByText('Workout (Copy)')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Rename Workout' }));
    const renameInput = screen.getByDisplayValue('Workout');
    fireEvent.change(renameInput, { target: { value: 'Gym Mix' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(screen.getByText('Gym Mix')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Delete Gym Mix' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(screen.queryByText('Gym Mix')).not.toBeInTheDocument();
    });
  });

  it('exercises Player controls, NowPlayingModal (Autoplay, EQ/DSP, Loop/Marks, Timer), and QueueDrawer buttons', async () => {
    await seedLibraryTracks();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('All Songs (2)')).toBeInTheDocument();
    });

    const sidebar = screen.getByLabelText('Primary navigation');
    fireEvent.click(within(sidebar).getByRole('button', { name: 'All Songs' }));
    await waitFor(() => {
      expect(screen.getByText('Midnight Pulse')).toBeInTheDocument();
    });

    // Play track -> MiniPlayer appears
    fireEvent.click(screen.getByRole('button', { name: /Play 01 - Midnight Pulse/i }));
    await waitFor(() => {
      expect(screen.getByRole('region', { name: 'Mini music player' })).toBeInTheDocument();
    });

    // Open Now Playing
    fireEvent.click(screen.getByRole('button', { name: 'Open Now Playing screen' }));
    expect(screen.getByRole('dialog', { name: 'Now Playing' })).toBeInTheDocument();

    // Autoplay toggle, Shuffle, Repeat, Rating
    const autoplayBtn = screen.getByRole('button', { name: 'Toggle Autoplay' });
    fireEvent.click(autoplayBtn);
    fireEvent.click(screen.getByRole('button', { name: 'Toggle shuffle' }));
    fireEvent.click(screen.getByRole('button', { name: /Repeat mode/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Rate 5 stars' }));

    // EQ/DSP panel
    fireEvent.click(screen.getByRole('button', { name: 'Equalizer and DSP' }));
    fireEvent.change(screen.getByLabelText('Equalizer band count'), { target: { value: '10' } });
    fireEvent.change(screen.getByLabelText('Equalizer preset'), { target: { value: 'Rock' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));

    // Loop & Bookmarks panel
    fireEvent.click(screen.getByRole('button', { name: 'Track bookmarks and A-B loop' }));
    fireEvent.click(screen.getByRole('button', { name: 'Set A' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Delete bookmark')).toBeInTheDocument();
    });

    // Sleep Timer panel
    fireEvent.click(screen.getByRole('button', { name: 'Sleep timer' }));
    fireEvent.click(screen.getByRole('button', { name: '15 min' }));

    // Open Queue Drawer from Now Playing
    fireEvent.click(screen.getByRole('button', { name: 'Open Playback Queue' }));
    expect(screen.getByRole('dialog', { name: 'Playback Queue' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Shuffle' }));
    fireEvent.click(screen.getByRole('button', { name: 'Dedupe' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close queue' }));
  });

  it('exercises SettingsPage, CloudSyncPage, StoragePage, and AboutPage controls', async () => {
    await seedLibraryTracks();
    render(<App />);

    const sidebar = screen.getByLabelText('Primary navigation');

    // SettingsPage
    fireEvent.click(within(sidebar).getByRole('button', { name: 'Settings' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Light' }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    fireEvent.click(screen.getByRole('button', { name: 'Dark' }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    fireEvent.click(screen.getByRole('button', { name: 'Teal Mint' }));
    expect(document.documentElement.getAttribute('data-accent')).toBe('teal');

    // CloudSyncPage
    fireEvent.click(within(sidebar).getByRole('button', { name: 'Cloud Sync' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /Cloud Sync/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByLabelText('Enable Cloud Synchronization'));
    fireEvent.click(screen.getByRole('button', { name: /Need an account\? Sign Up/i }));
    expect(screen.getByRole('heading', { name: 'Create Cloud Sync Account' })).toBeInTheDocument();

    // StoragePage
    fireEvent.click(within(sidebar).getByRole('button', { name: 'Storage Manager' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Storage Manager' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Clear Entire Library' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    // AboutPage
    fireEvent.click(within(sidebar).getByRole('button', { name: 'About' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'About Sonora' })).toBeInTheDocument();
    });
    expect(screen.getByText('MP3')).toBeInTheDocument();
    expect(screen.getByText('FLAC')).toBeInTheDocument();
  });
});
