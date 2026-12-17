import React, { useState } from 'react';
import { X } from 'lucide-react';
import { useLibrary } from '../../state/LibraryContext';
import type { Track } from '../../types/music';

interface MetadataEditorModalProps {
  track: Track | null;
  onClose: () => void;
}

export const MetadataEditorModal: React.FC<MetadataEditorModalProps> = ({ track, onClose }) => {
  const { updateTrackMetadata } = useLibrary();
  const [title, setTitle] = useState(track?.title || '');
  const [artist, setArtist] = useState(track?.artist || '');
  const [album, setAlbum] = useState(track?.album || '');
  const [genre, setGenre] = useState(track?.genre || '');
  const [artworkFile, setArtworkFile] = useState<File | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  if (!track) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateTrackMetadata(
        track.id,
        {
          title: title.trim() || track.title,
          artist: artist.trim() || 'Unknown Artist',
          album: album.trim() || 'Unknown Album',
          genre: genre.trim() || 'Unknown Genre',
        },
        artworkFile
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="meta-editor-title"
      onClick={onClose}
    >
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <h2 id="meta-editor-title" style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
            Edit Track Info
          </h2>
          <button className="icon-btn icon-btn-sm" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--text-secondary)' }}>
          Changes update your local Sonora library without modifying the original audio file.
        </p>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
            <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>Title</span>
            <input
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
            <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>Artist</span>
            <input
              className="input"
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
            <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>Album</span>
            <input
              className="input"
              value={album}
              onChange={(e) => setAlbum(e.target.value)}
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
            <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>Genre</span>
            <input
              className="input"
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
            <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>Replace Artwork (optional)</span>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setArtworkFile(e.target.files?.[0])}
              style={{ fontSize: 13, color: 'var(--text-secondary)' }}
            />
          </label>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
