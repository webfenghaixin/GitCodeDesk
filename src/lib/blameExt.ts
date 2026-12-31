import { StateEffect, StateField } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, WidgetType } from "@codemirror/view";
import type { GitBlameInfo } from "../types";

export function formatBlameTime(ts: number): string {
  if (!ts) return "";
  const d = new Date(ts * 1000);
  const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
  let rel = "";
  if (diffSec >= 0 && diffSec < 60) rel = "刚刚";
  else if (diffSec >= 0 && diffSec < 3600) rel = `${Math.floor(diffSec / 60)} 分钟前`;
  else if (diffSec >= 0 && diffSec < 86400) rel = `${Math.floor(diffSec / 3600)} 小时前`;
  else if (diffSec >= 0 && diffSec < 86400 * 30) rel = `${Math.floor(diffSec / 86400)} 天前`;
  const pad = (n: number) => String(n).padStart(2, "0");
  const abs = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return rel ? `${rel} (${abs})` : abs;
}

export function formatBlameInline(b: GitBlameInfo): string {
  if (b.uncommitted) return "   未提交的本地改动";
  const time = formatBlameTime(b.timestamp);
  const shortSummary = b.summary.length > 40 ? `${b.summary.slice(0, 40)}…` : b.summary;
  return `   ${b.author}, ${time} • ${shortSummary}`;
}

export const setBlameEffect = StateEffect.define<{ line: number; text: string } | null>();

class BlameWidget extends WidgetType {
  constructor(readonly text: string) {
    super();
  }
  toDOM() {
    const span = document.createElement("span");
    span.textContent = this.text;
    span.style.cssText =
      "color: var(--fg-muted); opacity: 0.55; font-style: italic; pointer-events: none; user-select: none; font-size: 0.9em; padding-left: 16px;";
    return span;
  }
  ignoreEvent() {
    return true;
  }
}

export const blameField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(decos, tr) {
    let next = decos.map(tr.changes);
    for (const e of tr.effects) {
      if (e.is(setBlameEffect)) {
        if (!e.value || e.value.line < 1 || e.value.line > tr.state.doc.lines) {
          next = Decoration.none;
        } else {
          const lineInfo = tr.state.doc.line(e.value.line);
          next = Decoration.set([
            Decoration.widget({ widget: new BlameWidget(e.value.text), side: 1 }).range(lineInfo.to),
          ]);
        }
      }
    }
    return next;
  },
  provide: (f) => EditorView.decorations.from(f),
});
