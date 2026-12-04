import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { DeleteIcon } from './CuteUI';

interface DeleteConfirmModalProps {
  open: boolean;
  name: string;
  label?: string;
  deleting?: boolean;
  /** Extra sentence above the buttons — what else this action will destroy. */
  warning?: ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Confirmation for a destructive action.
 *
 * Cute, but never cute enough to be misclicked: the item is named in full,
 * the warning is a plain sentence rather than an emoji, and the safe option is
 * the calmer of the two buttons. Sparkles and a wobbly bin are decoration only.
 */
export default function DeleteConfirmModal({ open, name, label = 'item', deleting = false, warning, onConfirm, onCancel }: DeleteConfirmModalProps) {
  if (!open) return null;

  const many = /\d+\s+selected|\d+\s+/.test(name);

  // Portalled to <body> for the same reason the other dialogs are: an ancestor
  // with `overflow: hidden`, a `transform` or its own stacking context clips a
  // fixed overlay, which strands this dialog inside a scrollable table instead
  // of centring it on screen.
  return createPortal(
    <div className="ui-delete-modal fixed inset-0 bg-slate-900/45 backdrop-blur-[3px] z-[100] flex items-center justify-center p-4 animate-fadeIn"
      onClick={deleting ? undefined : onCancel}>
      <div
        className="ui-delete-modal-panel bg-white w-full max-w-[390px] overflow-hidden rounded-[28px] ring-1 ring-slate-900/5 shadow-[0_32px_70px_-28px_rgba(15,23,42,0.45)] animate-scaleIn"
        onClick={e => e.stopPropagation()}>

        {/* ----------------------------- header ----------------------------- */}
        <div className="relative px-6 pt-7 pb-6 text-center bg-gradient-to-b from-rose-50 via-rose-50/50 to-white">
          {/* soft blobs */}
          <div className="absolute -top-6 -left-6 w-24 h-24 bg-rose-100 rounded-full blur-2xl opacity-60" />
          <div className="absolute -top-4 -right-8 w-28 h-28 bg-sky-100 rounded-full blur-2xl opacity-60" />
          <div className="absolute bottom-0 left-4 w-16 h-16 bg-amber-100 rounded-full blur-2xl opacity-40" />

          {/* twinkles */}
          <span className="absolute top-5 left-8 text-sm animate-twinkle">✨</span>
          <span className="absolute top-9 right-10 text-xs animate-twinkle" style={{ animationDelay: '.4s' }}>✨</span>
          <span className="absolute top-16 left-14 text-[10px] animate-twinkle" style={{ animationDelay: '.8s' }}>⭐</span>

          <div className="relative z-10">
            <div className="animate-wobble" style={{ animation: 'wobble .6s ease-in-out .1s 1' }}>
              <div className="w-16 h-16 rounded-[22px] bg-gradient-to-br from-rose-400 via-rose-500 to-pink-500 flex items-center justify-center mx-auto shadow-lg shadow-rose-300/60 ring-4 ring-white">
                <span className="text-3xl leading-none">🗑️</span>
              </div>
            </div>

            <h3 className="mt-3 text-lg font-bold text-slate-800 font-heading">
              Delete {label}{many ? 's' : ''}?
            </h3>

            {/* the item being removed, named plainly so it cannot be a surprise */}
            <div className="mt-2.5 inline-flex max-w-full items-center gap-2 px-3 py-1.5 rounded-full bg-white/80 border border-rose-100 shadow-sm">
              <span className="text-rose-400 shrink-0">📌</span>
              <span className="text-[13px] font-bold text-slate-700 truncate">{name}</span>
            </div>

            <p className="mt-3 text-[12px] font-bold text-rose-600 tracking-wide">
              ⚠️ This cannot be undone
            </p>
          </div>
        </div>

        {warning && (
          <div className="px-5 pt-4">
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[11.5px] leading-relaxed font-semibold text-amber-800">
              {warning}
            </div>
          </div>
        )}

        {/* ----------------------------- actions ---------------------------- */}
        <div className="flex items-center gap-2.5 px-5 py-4 border-t border-rose-50 bg-gradient-to-r from-rose-50/70 to-white">
          <button
            onClick={onCancel}
            disabled={deleting}
            className="flex-1 inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-full
                       bg-white border border-slate-200 text-slate-500 text-xs font-extrabold
                       shadow-sm hover:bg-slate-50 hover:text-slate-700 hover:border-slate-300 hover:shadow-md
                       hover:-translate-y-0.5 active:translate-y-0 active:scale-95
                       focus:outline-none focus:ring-2 focus:ring-slate-300/60 transition-all duration-200
                       disabled:opacity-50"
          >
            <span>🙈</span> Keep it
          </button>

          <button
            onClick={onConfirm}
            disabled={deleting}
            className="flex-1 inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-full
                       bg-gradient-to-r from-rose-500 to-pink-500 border border-transparent text-white text-xs font-extrabold
                       shadow-md shadow-rose-200/70
                       hover:shadow-lg hover:shadow-rose-300/70
                       hover:-translate-y-0.5 active:translate-y-0 active:scale-95
                       focus:outline-none focus:ring-2 focus:ring-rose-400/50 transition-all duration-200
                       disabled:opacity-60 disabled:hover:translate-y-0 disabled:hover:shadow-md
                       disabled:from-rose-100 disabled:to-pink-100 disabled:border-rose-200 disabled:text-rose-500 disabled:shadow-none"
          >
            {deleting ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                Deleting…
              </>
            ) : (
              <>
                <DeleteIcon />
                <span>Yes, delete</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
