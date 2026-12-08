import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, X } from 'lucide-react';

export interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning';
  loading?: boolean;
  confirmDisabled?: boolean;
  children?: React.ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  loading = false,
  confirmDisabled = false,
  children,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, loading, onCancel]);

  if (!open) return null;

  const isDanger = variant === 'danger';

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
      onClick={() => !loading && onCancel()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="seprator-confirm-title"
    >
      <div
        className="seprator-glass seprator-fade-up w-[calc(100%-2rem)] max-w-md p-5 shadow-2xl sm:max-w-lg"
        style={{ backgroundColor: 'var(--seprator-card-solid)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                isDanger
                  ? 'border-rose-500/40 bg-rose-500/15 text-rose-400'
                  : 'border-amber-500/40 bg-amber-500/15 text-amber-400'
              }`}
            >
              <AlertTriangle className="h-4 w-4" />
            </div>
            <div>
              <h2 id="seprator-confirm-title" className="font-display text-base font-bold text-seprator-text">
                {title}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-seprator-muted">{description}</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close"
            disabled={loading}
            onClick={onCancel}
            className="rounded-lg p-1 text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {children}
        <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-seprator-border pt-4">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="rounded-lg border border-seprator-border bg-seprator-surface px-3.5 py-1.5 text-xs font-medium text-seprator-text hover:border-seprator-primary disabled:opacity-40"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading || confirmDisabled}
            onClick={onConfirm}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold text-white transition-colors disabled:opacity-50 ${
              isDanger ? 'bg-rose-600 hover:bg-rose-500' : 'bg-amber-600 hover:bg-amber-500'
            }`}
          >
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default ConfirmModal;
