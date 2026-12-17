import React, { useState } from 'react';
import { ListMusic, Plus, X } from 'lucide-react';
import { useLibrary } from '../../state/LibraryContext';

interface PlaylistModalProps {
  trackIds: string[];
  open: boolean;
  onClose: () => void;
}

export const PlaylistModal: React.FC<PlaylistModalProps> = ({ trackIds, open, onClose }) => {
  const { playlists, createPlaylist, addTracksToPlaylist } = useLibrary();
  const [newName, setNewName] = useState('');

  if (!open) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    await createPlaylist(newName, trackIds);
    setNewName('');
    onClose();
  };

  const handleSelect = async (playlistId: string) => {
    await addTracksToPlaylist(playlistId, trackIds);
    onClose();
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="playlist-modal-title"
      onClick={onClose}
    >
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <h2 id="playlist-modal-title" style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
            Add {trackIds.length} {trackIds.length === 1 ? 'track' : 'tracks'} to playlist
          </h2>
          <button className="icon-btn icon-btn-sm" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleCreate} style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          <input
            className="input"
            placeholder="New playlist name..."
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={!newName.trim()}>
            <Plus size={16} />
            Create
          </button>
        </form>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 280, overflowY: 'auto' }}>
          {playlists.length === 0 ? (
            <p style={{ margin: '12px 0', color: 'var(--text-secondary)', fontSize: 13 }}>
              No existing playlists yet. Create one above.
            </p>
          ) : (
            playlists.map((pl) => (
              <button
                key={pl.id}
                className="btn btn-secondary"
                onClick={() => handleSelect(pl.id)}
                style={{ justifyContent: 'space-between', width: '100%' }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <ListMusic size={16} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                  <span className="truncate">{pl.name}</span>
                </span>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {pl.trackIds.length} tracks
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
