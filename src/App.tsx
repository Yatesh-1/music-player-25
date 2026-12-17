import React, { useEffect, useState } from 'react';
import { ToastContainer } from './components/common/ToastContainer';
import { MiniPlayer } from './components/layout/MiniPlayer';
import { MobileNav } from './components/layout/MobileNav';
import { MobileTopBar } from './components/layout/MobileTopBar';
import { Sidebar } from './components/layout/Sidebar';
import { NowPlayingModal } from './components/player/NowPlayingModal';
import { QueueDrawer } from './components/player/QueueDrawer';
import { AboutPage } from './pages/AboutPage';
import { CloudSyncPage } from './pages/CloudSyncPage';
import { FoldersPage } from './pages/FoldersPage';
import { HomePage } from './pages/HomePage';
import { ImportPage } from './pages/ImportPage';
import { LibraryPage } from './pages/LibraryPage';
import { PlaylistsPage } from './pages/PlaylistsPage';
import { SettingsPage } from './pages/SettingsPage';
import { StoragePage } from './pages/StoragePage';
import { LibraryProvider } from './state/LibraryContext';
import { PlayerProvider, usePlayer } from './state/PlayerContext';
import type { RouteView } from './types/music';

const AppContent: React.FC = () => {
  const [route, setRoute] = useState<RouteView>('home');
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const { setQueueOpen } = usePlayer();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        // Handled cleanly via button focus or global play/pause if desired
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleNavigate = (next: RouteView) => {
    if (next === 'queue') {
      setQueueOpen(true);
      return;
    }
    if (next !== 'playlist-detail') {
      setSelectedPlaylistId(null);
    }
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const renderPage = () => {
    switch (route) {
      case 'home':
        return <HomePage onNavigate={handleNavigate} />;
      case 'import':
        return <ImportPage onNavigate={handleNavigate} />;
      case 'folders':
        return <FoldersPage onNavigate={handleNavigate} />;
      case 'playlists':
      case 'playlist-detail':
        return (
          <PlaylistsPage
            selectedPlaylistId={selectedPlaylistId}
            onSelectPlaylist={(id) => {
              setSelectedPlaylistId(id);
              setRoute(id ? 'playlist-detail' : 'playlists');
            }}
          />
        );
      case 'cloud-sync':
        return <CloudSyncPage />;
      case 'storage':
        return <StoragePage />;
      case 'settings':
        return <SettingsPage />;
      case 'about':
        return <AboutPage />;
      case 'library':
      case 'songs':
      case 'albums':
      case 'artists':
      case 'album-artists':
      case 'genres':
      case 'favourites':
      case 'recent':
      case 'most-played':
        return <LibraryPage mode={route} onNavigate={handleNavigate} />;
      default:
        return <HomePage onNavigate={handleNavigate} />;
    }
  };

  return (
    <div className={`app-shell ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      <Sidebar
        activeRoute={route}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        onNavigate={handleNavigate}
      />
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <MobileTopBar activeRoute={route} onNavigate={handleNavigate} />
        <main className="main-area">{renderPage()}</main>
      </div>
      <MiniPlayer />
      <MobileNav activeRoute={route} onNavigate={handleNavigate} />
      <NowPlayingModal />
      <QueueDrawer />
      <ToastContainer />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <LibraryProvider>
      <PlayerProvider>
        <AppContent />
      </PlayerProvider>
    </LibraryProvider>
  );
};

export default App;
