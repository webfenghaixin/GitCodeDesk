import { useEffect } from "react";

interface Props {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({ title, message, confirmLabel = "确认", danger, onConfirm, onCancel }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return (
    <div onClick={onCancel} className="fixed inset-0 z-50 flex items-center justify-center bg-black/55">
      <div onClick={(e) => e.stopPropagation()} className="w-[420px] max-w-[92vw] rounded-2xl apple-popover p-5">
        <h3 className="text-sm font-semibold tracking-tight mb-2">{title}</h3>
        <p className="text-xs text-[var(--fg-muted)] whitespace-pre-wrap break-words mb-5 leading-relaxed">{message}</p>
        <div className="flex justify-end gap-2">
          <button
            autoFocus
            onClick={onCancel}
            className="px-4 py-1.5 rounded-full text-xs border border-[var(--border-strong)] hover:bg-[var(--bg-hover)] transition-colors"
          >
            取消
          </button>
          <button
            onClick={onConfirm}
            className={`px-4 py-1.5 rounded-full text-xs font-medium text-white transition-colors ${
              danger ? "bg-[var(--git-deleted)] hover:opacity-90" : "bg-[var(--accent)] hover:bg-[var(--accent-hover)]"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
