import React, { useState } from 'react';
import { Menu, Settings, X } from 'lucide-react';
import type { RouteView } from '../../types/music';
import { NAV_GROUPS } from './Sidebar';

interface MobileTopBarProps {
  activeRoute: RouteView;
  onNavigate: (route: RouteView) => void;
}

export const MobileTopBar: React.FC<MobileTopBarProps> = ({ activeRoute, onNavigate }) => {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const handleSelect = (route: RouteView) => {
    setDrawerOpen(false);
    onNavigate(route);
  };

  return (
    <>
      <header className="mobile-topbar">
        <button
          className="icon-btn icon-btn-sm"
          onClick={() => setDrawerOpen(true)}
          aria-label="Open navigation menu"
        >
          <Menu size={20} />
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <img src="/favicon.svg" alt="" width={24} height={24} />
          <span style={{ fontWeight: 700, fontSize: 16, letterSpacing: '-0.02em' }}>Sonora</span>
        </div>

        <button
          className="icon-btn icon-btn-sm"
          onClick={() => onNavigate('settings')}
          aria-label="Open Settings"
        >
          <Settings size={19} />
        </button>
      </header>

      {drawerOpen && (
        <div
          className="mobile-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          onClick={() => setDrawerOpen(false)}
        >
          <div className="mobile-drawer-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <img src="/favicon.svg" alt="" width={26} height={26} />
                <span style={{ fontWeight: 700, fontSize: 18 }}>Sonora</span>
              </div>
              <button
                className="icon-btn icon-btn-sm"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation menu"
              >
                <X size={20} />
              </button>
            </div>

            {NAV_GROUPS.map((group) => (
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
                      onClick={() => handleSelect(item.route)}
                    >
                      <Icon size={18} />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
};
