import React, { useMemo, useState } from 'react';
import { ChevronRight, Folder, FolderTree, Play } from 'lucide-react';
import { EmptyState } from '../components/common/EmptyState';
import { PlaylistModal } from '../components/library/PlaylistModal';
import { TrackRow } from '../components/library/TrackRow';
import { useLibrary } from '../state/LibraryContext';
import { usePlayer } from '../state/PlayerContext';
import type { RouteView, Track } from '../types/music';

interface FoldersPageProps {
  onNavigate: (route: RouteView) => void;
}

export const FoldersPage: React.FC<FoldersPageProps> = ({ onNavigate }) => {
  const { tracks } = useLibrary();
  const { playTrack } = usePlayer();
  const [currentPath, setCurrentPath] = useState<string>('');
  const [playlistIds, setPlaylistIds] = useState<string[] | null>(null);

  const { subfolders, directTracks, allDescendantTracks } = useMemo(() => {
    const folderMap = new Map<string, number>();
    const direct: Track[] = [];
    const descendants: Track[] = [];

    const prefix = currentPath ? `${currentPath}/` : '';

    for (const track of tracks) {
      const fp = track.folderPath || 'Imported';
      if (currentPath === '') {
        descendants.push(track);
        const firstSlash = fp.indexOf('/');
        const top = firstSlash >= 0 ? fp.slice(0, firstSlash) : fp;
        folderMap.set(top, (folderMap.get(top) || 0) + 1);
      } else if (fp === currentPath) {
        direct.push(track);
        descendants.push(track);
      } else if (fp.startsWith(prefix)) {
        descendants.push(track);
        const rest = fp.slice(prefix.length);
        const nextSlash = rest.indexOf('/');
        const child = nextSlash >= 0 ? rest.slice(0, nextSlash) : rest;
        folderMap.set(child, (folderMap.get(child) || 0) + 1);
      }
    }

    const sortedFolders = Array.from(folderMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name));

    return {
      subfolders: sortedFolders,
      directTracks: direct.sort((a, b) => a.title.localeCompare(b.title)),
      allDescendantTracks: descendants,
    };
  }, [tracks, currentPath]);

  const segments = currentPath ? currentPath.split('/') : [];

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Folder View</h1>
          <p className="page-subtitle">
            Preserves the directory hierarchy from your imported folders and ZIP archives.
          </p>
        </div>
        {allDescendantTracks.length > 0 && (
          <button
            className="btn btn-primary"
            onClick={() => playTrack(allDescendantTracks[0], allDescendantTracks)}
          >
            <Play size={16} />
            Play Folder ({allDescendantTracks.length})
          </button>
        )}
      </div>

      {tracks.length === 0 ? (
        <EmptyState
          icon={FolderTree}
          title="No folders imported"
          description="Import a music folder or ZIP archive to browse your collection by directory."
          actionLabel="Import Folder"
          onAction={() => onNavigate('import')}
        />
      ) : (
        <>
          {/* Breadcrumbs */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 6,
              marginBottom: 18,
              fontSize: 14,
            }}
          >
            <button
              className={`btn ${currentPath === '' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ minHeight: 32, padding: '0 12px', fontSize: 13 }}
              onClick={() => setCurrentPath('')}
            >
              All Folders
            </button>
            {segments.map((seg, idx) => {
              const target = segments.slice(0, idx + 1).join('/');
              const isLast = idx === segments.length - 1;
              return (
                <React.Fragment key={target}>
                  <ChevronRight size={15} style={{ color: 'var(--text-muted)' }} />
                  <button
                    className={`btn ${isLast ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ minHeight: 32, padding: '0 12px', fontSize: 13 }}
                    onClick={() => setCurrentPath(target)}
                  >
                    {seg}
                  </button>
                </React.Fragment>
              );
            })}
          </div>

          {/* Subfolders */}
          {subfolders.length > 0 && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                gap: 12,
                marginBottom: 22,
              }}
            >
              {subfolders.map((folder) => {
                const nextPath = currentPath ? `${currentPath}/${folder.name}` : folder.name;
                return (
                  <button
                    key={folder.name}
                    className="surface-panel"
                    onClick={() => setCurrentPath(nextPath)}
                    style={{
                      padding: 14,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      textAlign: 'left',
                    }}
                  >
                    <Folder size={22} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                    <div style={{ minWidth: 0 }}>
                      <div className="truncate" style={{ fontWeight: 600, fontSize: 14 }}>
                        {folder.name}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        {folder.count} {folder.count === 1 ? 'track' : 'tracks'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Direct tracks in this folder */}
          {directTracks.length > 0 && (
            <div className="track-list">
              {directTracks.map((track) => (
                <TrackRow
                  key={track.id}
                  track={track}
                  onPlay={(t) => playTrack(t, directTracks)}
                  onAddToPlaylist={(t) => setPlaylistIds([t.id])}
                />
              ))}
            </div>
          )}
        </>
      )}

      <PlaylistModal
        trackIds={playlistIds || []}
        open={Boolean(playlistIds)}
        onClose={() => setPlaylistIds(null)}
      />
    </div>
  );
};
