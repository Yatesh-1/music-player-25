import React from 'react';
import { X } from 'lucide-react';
import { useLibrary } from '../../state/LibraryContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useLibrary();
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      style={{
        position: 'fixed',
        top: 'calc(16px + var(--safe-top))',
        right: 16,
        zIndex: 120,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        maxWidth: 'calc(100vw - 32px)',
        width: 340,
      }}
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            padding: '12px 14px',
            borderRadius: 'var(--radius-md)',
            backgroundColor: 'var(--bg-elevated)',
            border: `1px solid ${
              toast.tone === 'error'
                ? 'var(--danger)'
                : toast.tone === 'success'
                  ? 'var(--success)'
                  : 'var(--border-strong)'
            }`,
            boxShadow: 'var(--shadow-md)',
            fontSize: 13,
            fontWeight: 500,
          }}
        >
          <span style={{ minWidth: 0, overflowWrap: 'break-word' }}>{toast.text}</span>
          <button
            className="icon-btn icon-btn-sm"
            onClick={() => dismissToast(toast.id)}
            aria-label="Dismiss notification"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
};
