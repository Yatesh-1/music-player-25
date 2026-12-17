import React from 'react';
import {
  Clock,
  Cloud,
  Disc3,
  Flame,
  FolderOpen,
  FolderTree,
  HardDrive,
  Heart,
  Home,
  Info,
  Library,
  ListMusic,
  ListOrdered,
  Mic2,
  Music2,
  Settings,
  Tag,
  UserCheck,
} from 'lucide-react';
import type { RouteView } from '../../types/music';

interface SidebarProps {
  activeRoute: RouteView;
  onNavigate: (route: RouteView) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ activeRoute, onNavigate }) => {
  const navGroups: Array<{
    label: string;
    items: Array<{ route: RouteView; label: string; icon: React.ComponentType<{ size?: number }> }>;
  }> = [
    {
      label: 'Discover',
      items: [
        { route: 'home', label: 'Home', icon: Home },
        { route: 'import', label: 'Import Music', icon: FolderOpen },
      ],
    },
    {
      label: 'Library',
      items: [
        { route: 'library', label: 'Overview', icon: Library },
        { route: 'songs', label: 'All Songs', icon: Music2 },
        { route: 'albums', label: 'Albums', icon: Disc3 },
        { route: 'artists', label: 'Artists', icon: Mic2 },
        { route: 'album-artists', label: 'Album Artists', icon: UserCheck },
        { route: 'genres', label: 'Genres', icon: Tag },
        { route: 'folders', label: 'Folder View', icon: FolderTree },
      ],
    },
    {
      label: 'Collections',
      items: [
        { route: 'playlists', label: 'Playlists', icon: ListMusic },
        { route: 'favourites', label: 'Favourites', icon: Heart },
        { route: 'recent', label: 'Recently Played', icon: Clock },
        { route: 'most-played', label: 'Most Played', icon: Flame },
        { route: 'queue', label: 'Playback Queue', icon: ListOrdered },
      ],
    },
    {
      label: 'System',
      items: [
        { route: 'cloud-sync', label: 'Cloud Sync', icon: Cloud },
        { route: 'storage', label: 'Storage Manager', icon: HardDrive },
        { route: 'settings', label: 'Settings', icon: Settings },
        { route: 'about', label: 'About', icon: Info },
      ],
    },
  ];

  return (
    <aside className="sidebar" aria-label="Primary navigation">
      <div className="sidebar-brand">
        <img src="/favicon.svg" alt="" width={28} height={28} />
        <span className="sidebar-brand-title">Sonora</span>
      </div>

      {navGroups.map((group) => (
        <div key={group.label} className="nav-section">
          <div className="nav-section-label">{group.label}</div>
          {group.items.map((item) => {
            const Icon = item.icon;
            const isActive =
              activeRoute === item.route ||
              (item.route === 'playlists' && activeRoute === 'playlist-detail');
            return (
              <button
                key={item.route}
                className={`nav-item ${isActive ? 'active' : ''}`}
                onClick={() => onNavigate(item.route)}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      ))}
    </aside>
  );
};
