import { X, CheckCircle2, AlertTriangle, Info, AlertCircle } from "lucide-react";
import { useAppStore } from "../store/useAppStore";

export function ToastBar() {
  const toasts = useAppStore((s) => s.toasts);
  const removeToast = useAppStore((s) => s.removeToast);
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-3 right-3 z-50 flex flex-col gap-2 max-w-sm">
      {toasts.map((t) => {
        const Icon =
          t.kind === "success"
            ? CheckCircle2
            : t.kind === "error"
              ? AlertCircle
              : t.kind === "warn"
                ? AlertTriangle
                : Info;
        const color =
          t.kind === "success"
            ? "border-[var(--git-added)]"
            : t.kind === "error"
              ? "border-[var(--git-deleted)]"
              : t.kind === "warn"
                ? "border-[var(--git-modified)]"
                : "border-[var(--accent)]";
        return (
          <div
            key={t.id}
            className={`flex items-start gap-2 rounded-xl border ${color} apple-popover px-3.5 py-2.5 text-xs select-text`}
          >
            <Icon className="w-4 h-4 shrink-0 mt-0.5 opacity-90" />
            <span className="flex-1 break-words whitespace-pre-wrap">{t.text}</span>
            <button onClick={() => removeToast(t.id)} className="opacity-60 hover:opacity-100">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
