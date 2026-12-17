import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  History,
  ListPlus,
  Music,
  Shuffle,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { usePlayer } from '../../state/PlayerContext';
import { formatDuration } from '../../utils/formatTime';

export const QueueDrawer: React.FC = () => {
  const {
    queue,
    queueIndex,
    hasPreviousQueue,
    queueOpen,
    setQueueOpen,
    playTrack,
    removeFromQueue,
    reorderQueue,
    shuffleQueue,
    dedupeQueue,
    restorePreviousQueue,
    saveQueueAsPlaylist,
    clearQueue,
  } = usePlayer();

  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [savingName, setSavingName] = useState('');
  const [showSaveForm, setShowSaveForm] = useState(false);

  if (!queueOpen) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Playback Queue"
      onClick={() => setQueueOpen(false)}
    >
      <div
        className="modal-panel"
        style={{ maxWidth: 600 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
            Playback Queue ({queue.length})
          </h2>
          <button
            className="icon-btn icon-btn-sm"
            onClick={() => setQueueOpen(false)}
            aria-label="Close queue"
          >
            <X size={18} />
          </button>
        </div>

        {/* Queue action bar */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
          {queue.length > 1 && (
            <>
              <button className="btn btn-secondary" style={{ minHeight: 32, fontSize: 12, padding: '0 10px' }} onClick={shuffleQueue}>
                <Shuffle size={13} />
                Shuffle
              </button>
              <button className="btn btn-secondary" style={{ minHeight: 32, fontSize: 12, padding: '0 10px' }} onClick={dedupeQueue}>
                <Sparkles size={13} />
                Dedupe
              </button>
            </>
          )}
          {queue.length > 0 && (
            <button
              className="btn btn-secondary"
              style={{ minHeight: 32, fontSize: 12, padding: '0 10px' }}
              onClick={() => setShowSaveForm((s) => !s)}
            >
              <ListPlus size={13} />
              Save as Playlist
            </button>
          )}
          {hasPreviousQueue && (
            <button className="btn btn-secondary" style={{ minHeight: 32, fontSize: 12, padding: '0 10px' }} onClick={restorePreviousQueue}>
              <History size={13} />
              Restore Previous
            </button>
          )}
          {queue.length > 0 && (
            <button className="btn btn-ghost" style={{ minHeight: 32, fontSize: 12, padding: '0 10px' }} onClick={clearQueue}>
              Clear
            </button>
          )}
        </div>

        {showSaveForm && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!savingName.trim()) return;
              await saveQueueAsPlaylist(savingName);
              setSavingName('');
              setShowSaveForm(false);
            }}
            style={{ display: 'flex', gap: 8, marginBottom: 14 }}
          >
            <input
              className="input"
              style={{ minHeight: 34, fontSize: 13 }}
              placeholder="Playlist name..."
              value={savingName}
              onChange={(e) => setSavingName(e.target.value)}
            />
            <button type="submit" className="btn btn-primary" style={{ minHeight: 34, fontSize: 13 }}>
              Save
            </button>
          </form>
        )}

        {queue.length === 0 ? (
          <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
            Your playback queue is empty. Play any track or album to populate it.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: '55dvh', overflowY: 'auto' }}>
            {queue.map((track, idx) => {
              const isCurrent = idx === queueIndex;
              return (
                <div
                  key={`${track.id}-${idx}`}
                  className={`track-row ${isCurrent ? 'playing' : ''}`}
                  style={{ padding: '6px 8px' }}
                  draggable
                  onDragStart={() => setDragIndex(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIndex !== null && dragIndex !== idx) {
                      reorderQueue(dragIndex, idx);
                    }
                    setDragIndex(null);
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <GripVertical size={14} style={{ color: 'var(--text-muted)', cursor: 'grab' }} />
                    <button
                      onClick={() => playTrack(track, queue)}
                      aria-label={`Play ${track.title}`}
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 'var(--radius-sm)',
                        backgroundColor: 'var(--bg-elevated)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: isCurrent ? 'var(--accent)' : 'var(--text-muted)',
                      }}
                    >
                      <Music size={14} />
                    </button>
                  </div>

                  <div
                    onClick={() => playTrack(track, queue)}
                    style={{ minWidth: 0, cursor: 'pointer' }}
                  >
                    <div
                      className="truncate"
                      style={{
                        fontSize: 14,
                        fontWeight: isCurrent ? 700 : 500,
                        color: isCurrent ? 'var(--accent)' : 'var(--text-primary)',
                      }}
                    >
                      {track.title}
                    </div>
                    <div className="truncate" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {track.artist} · {formatDuration(track.duration)}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    <button
                      className="icon-btn icon-btn-sm"
                      disabled={idx === 0}
                      onClick={() => reorderQueue(idx, idx - 1)}
                      aria-label="Move up"
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      className="icon-btn icon-btn-sm"
                      disabled={idx === queue.length - 1}
                      onClick={() => reorderQueue(idx, idx + 1)}
                      aria-label="Move down"
                    >
                      <ArrowDown size={14} />
                    </button>
                    <button
                      className="icon-btn icon-btn-sm"
                      onClick={() => removeFromQueue(idx)}
                      aria-label={`Remove ${track.title} from queue`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
