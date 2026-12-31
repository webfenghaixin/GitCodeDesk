import { useEffect, useRef, useState } from "react";
import { Compartment, EditorState } from "@codemirror/state";
import { EditorView, keymap, lineNumbers, highlightActiveLine, drawSelection } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { searchKeymap, highlightSelectionMatches } from "@codemirror/search";
import { MergeView, unifiedMergeView } from "@codemirror/merge";
import { oneDark } from "@codemirror/theme-one-dark";
import { Columns2, Rows2, Save, GitCommit } from "lucide-react";
import type { GitBlameInfo } from "../types";
import { api } from "../lib/ipc";
import { loadLanguageExtension } from "../lib/lang";
import { blameField, formatBlameInline, formatBlameTime, setBlameEffect } from "../lib/blameExt";
import { useAppStore } from "../store/useAppStore";

const langCompartment = new Compartment();

interface Props {
  tabId: string;
  gitRoot?: string;
  filePath: string;
  original: string;
  modified: string;
  mode: "side-by-side" | "inline";
  theme: "dark" | "light";
  editable?: boolean;
  dirty?: boolean;
  onModeChange: (mode: "side-by-side" | "inline") => void;
  onChange?: (text: string) => void;
  onSave?: () => void;
}

export function DiffViewer({
  tabId, gitRoot, filePath, original, modified, mode, theme, editable, dirty, onModeChange, onChange, onSave,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const fontSize = useAppStore((s) => s.fontSize);
  const [blame, setBlame] = useState<{ line: number; info: GitBlameInfo } | null>(null);
  const onChangeRef = useRef(onChange);
  const onSaveRef = useRef(onSave);
  onChangeRef.current = onChange;
  onSaveRef.current = onSave;
  const modifiedRef = useRef(modified);
  modifiedRef.current = modified;

  useEffect(() => {
    if (!hostRef.current) return;
    hostRef.current.innerHTML = "";
    let blameTimer: number | null = null;
    let lastLine = -1;
    let disposed = false;

    const triggerBlame = (view: EditorView) => {
      if (!gitRoot || filePath.endsWith(".diff")) return;
      const lineNo = view.state.doc.lineAt(view.state.selection.main.head).number;
      if (lineNo === lastLine) return;
      lastLine = lineNo;
      if (blameTimer) window.clearTimeout(blameTimer);
      blameTimer = window.setTimeout(() => {
        api.gitBlameLine(gitRoot, filePath, lineNo).then((info) => {
          if (disposed) return;
          if (info) {
            setBlame({ line: lineNo, info });
            view.dispatch({ effects: setBlameEffect.of({ line: lineNo, text: formatBlameInline(info) }) });
          } else {
            setBlame(null);
            view.dispatch({ effects: setBlameEffect.of(null) });
          }
        }).catch(() => {});
      }, 220);
    };

    const commonExts = [
      lineNumbers(),
      highlightActiveLine(),
      langCompartment.of([]),
      ...(theme === "dark" ? [oneDark] : []),
      EditorView.theme({
        "&": { height: "100%", fontSize: `${fontSize}px` },
        ".cm-scroller": { overflow: "auto", fontFamily: "Cascadia Code, Consolas, monospace" },
      }),
    ];
    const roExts = [...commonExts, EditorState.readOnly.of(true), EditorView.editable.of(false)];
    const modExts = [
      ...commonExts,
      blameField,
      drawSelection(),
      highlightSelectionMatches(),
      ...(editable
        ? [history(), keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap, { key: "Mod-s", run: () => { onSaveRef.current?.(); return true; } }])]
        : [EditorState.readOnly.of(true), EditorView.editable.of(false)]),
      EditorView.updateListener.of((u) => {
        if (editable && u.docChanged) onChangeRef.current?.(u.state.doc.toString());
        if (u.selectionSet) triggerBlame(u.view);
      }),
    ];

    if (mode === "side-by-side") {
      const mv = new MergeView({
        parent: hostRef.current,
        a: { doc: original, extensions: roExts },
        b: { doc: modifiedRef.current, extensions: modExts },
        gutter: true,
        highlightChanges: true,
        collapseUnchanged: { margin: 4, minSize: 6 },
      });
      loadLanguageExtension(filePath).then((ext) => {
        if (!disposed && ext.length > 0) {
          mv.a.dispatch({ effects: langCompartment.reconfigure(ext) });
          mv.b.dispatch({ effects: langCompartment.reconfigure(ext) });
        }
      }).catch(() => {});
      return () => { disposed = true; if (blameTimer) window.clearTimeout(blameTimer); mv.destroy(); };
    }
    const ev = new EditorView({
      parent: hostRef.current,
      state: EditorState.create({
        doc: modifiedRef.current,
        extensions: [
          ...modExts,
          unifiedMergeView({ original, gutter: true, highlightChanges: true, mergeControls: false, collapseUnchanged: { margin: 4, minSize: 6 } }),
        ],
      }),
    });
    loadLanguageExtension(filePath).then((ext) => {
      if (!disposed && ext.length > 0) {
        ev.dispatch({ effects: langCompartment.reconfigure(ext) });
      }
    }).catch(() => {});
    return () => { disposed = true; if (blameTimer) window.clearTimeout(blameTimer); ev.destroy(); };
  }, [tabId, gitRoot, filePath, original, mode, theme, fontSize, editable]);

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-[var(--border)] bg-[var(--bg-sidebar)] text-xs gap-2">
        <span className="truncate text-[var(--fg-muted)]">Diff: {filePath}{editable ? "（右侧可编辑，Ctrl+S 保存）" : ""}</span>
        <div className="flex items-center gap-1.5 shrink-0">
          {editable && (
            <button onClick={onSave} disabled={!dirty} className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white disabled:opacity-35 transition-colors">
              <Save className="w-3.5 h-3.5" />保存
            </button>
          )}
          <button onClick={() => onModeChange("side-by-side")} className={`flex items-center gap-1 px-2 py-0.5 rounded-full transition-colors ${mode === "side-by-side" ? "bg-[var(--accent)] text-white" : "hover:bg-[var(--bg-hover)]"}`}>
            <Columns2 className="w-3.5 h-3.5" />并排
          </button>
          <button onClick={() => onModeChange("inline")} className={`flex items-center gap-1 px-2 py-0.5 rounded-full transition-colors ${mode === "inline" ? "bg-[var(--accent)] text-white" : "hover:bg-[var(--bg-hover)]"}`}>
            <Rows2 className="w-3.5 h-3.5" />行内
          </button>
        </div>
      </div>
      <div ref={hostRef} className="flex-1 min-h-0 overflow-auto select-text" />
      <div className="h-6 shrink-0 flex items-center gap-2 px-3 border-t border-[var(--border)] bg-[var(--bg-sidebar)] text-[11px] text-[var(--fg-muted)] truncate">
        <GitCommit className="w-3 h-3 shrink-0" />
        {blame ? (
          <span className="truncate">
            第 {blame.line} 行 · {blame.info.author}
            {!blame.info.uncommitted && ` · ${formatBlameTime(blame.info.timestamp)} · ${blame.info.shortHash}`}
            {blame.info.summary && ` · ${blame.info.summary}`}
          </span>
        ) : (
          <span>点击代码行查看提交作者与时间</span>
        )}
      </div>
    </div>
  );
}
