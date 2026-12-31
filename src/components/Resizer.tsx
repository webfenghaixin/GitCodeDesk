import { useCallback } from "react";

interface Props {
  orientation: "vertical" | "horizontal";
  onDelta: (delta: number) => void;
}

export function Resizer({ orientation, onDelta }: Props) {
  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      let last = orientation === "vertical" ? e.clientX : e.clientY;
      const onMove = (ev: PointerEvent) => {
        const cur = orientation === "vertical" ? ev.clientX : ev.clientY;
        const delta = cur - last;
        last = cur;
        if (delta !== 0) onDelta(delta);
      };
      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        document.body.style.cursor = "";
      };
      document.body.style.cursor = orientation === "vertical" ? "col-resize" : "row-resize";
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [orientation, onDelta],
  );

  return (
    <div
      onPointerDown={onPointerDown}
      className={
        orientation === "vertical"
          ? "w-1 shrink-0 cursor-col-resize bg-[var(--border)] hover:bg-[var(--accent)] transition-colors"
          : "h-1 shrink-0 cursor-row-resize bg-[var(--border)] hover:bg-[var(--accent)] transition-colors"
      }
    />
  );
}
