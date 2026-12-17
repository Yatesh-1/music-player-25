import React from 'react';
import { FolderOpen, FolderTree, Home, Library, ListMusic } from 'lucide-react';
import type { RouteView } from '../../types/music';

interface MobileNavProps {
  activeRoute: RouteView;
  onNavigate: (route: RouteView) => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({ activeRoute, onNavigate }) => {
  const items: Array<{
    route: RouteView;
    label: string;
    icon: React.ComponentType<{ size?: number }>;
    matchRoutes: RouteView[];
  }> = [
    { route: 'home', label: 'Home', icon: Home, matchRoutes: ['home'] },
    {
      route: 'library',
      label: 'Library',
      icon: Library,
      matchRoutes: [
        'library',
        'songs',
        'albums',
        'artists',
        'album-artists',
        'genres',
        'favourites',
        'recent',
        'most-played',
      ],
    },
    { route: 'folders', label: 'Folders', icon: FolderTree, matchRoutes: ['folders'] },
    {
      route: 'playlists',
      label: 'Playlists',
      icon: ListMusic,
      matchRoutes: ['playlists', 'playlist-detail'],
    },
    { route: 'import', label: 'Import', icon: FolderOpen, matchRoutes: ['import'] },
  ];

  return (
    <nav className="mobile-nav" aria-label="Mobile navigation">
      {items.map((item) => {
        const Icon = item.icon;
        const isActive = item.matchRoutes.includes(activeRoute);
        return (
          <button
            key={item.route}
            className={`mobile-nav-item ${isActive ? 'active' : ''}`}
            onClick={() => onNavigate(item.route)}
            aria-current={isActive ? 'page' : undefined}
          >
            <Icon size={20} />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
};
