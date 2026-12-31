import { useEffect, useRef, useState } from "react";
import { Compartment, EditorState } from "@codemirror/state";
import { EditorView, keymap, lineNumbers, highlightActiveLine, drawSelection } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { searchKeymap, highlightSelectionMatches } from "@codemirror/search";
import { oneDark } from "@codemirror/theme-one-dark";
import { Save, Lock, Pencil, RefreshCw, GitCommit } from "lucide-react";
import type { GitBlameInfo } from "../types";
import { api } from "../lib/ipc";
import { loadLanguageExtension } from "../lib/lang";
import { blameField, formatBlameInline, formatBlameTime, setBlameEffect } from "../lib/blameExt";
import { useAppStore } from "../store/useAppStore";

const fontCompartment = new Compartment();
const langCompartment = new Compartment();

interface Props {
  gitRoot?: string;
  filePath: string;
  content: string;
  theme: "dark" | "light";
  dirty: boolean;
  externalChanged: boolean;
  isBinary?: boolean;
  isTruncated?: boolean;
  onChange: (text: string) => void;
  onSave: () => void;
  onReload: () => void;
}

export function CodeViewer({
  gitRoot, filePath, content, theme, dirty, externalChanged, isBinary, isTruncated, onChange, onSave, onReload,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const fontSize = useAppStore((s) => s.fontSize);
  const [editable, setEditable] = useState(false);
  const [blame, setBlame] = useState<{ line: number; info: GitBlameInfo } | null>(null);
  const onChangeRef = useRef(onChange);
  const onSaveRef = useRef(onSave);
  onChangeRef.current = onChange;
  onSaveRef.current = onSave;

  useEffect(() => {
    if (!hostRef.current || isBinary) return;
    let blameTimer: number | null = null;
    let lastLine = -1;
    let disposed = false;

    const triggerBlame = (view: EditorView) => {
      if (!gitRoot) return;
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

    const state = EditorState.create({
      doc: content,
      extensions: [
        lineNumbers(),
        highlightActiveLine(),
        drawSelection(),
        history(),
        highlightSelectionMatches(),
        blameField,
        EditorState.readOnly.of(!editable || Boolean(isTruncated)),
        langCompartment.of([]),
        ...(theme === "dark" ? [oneDark] : []),
        keymap.of([
          ...defaultKeymap,
          ...historyKeymap,
          ...searchKeymap,
          { key: "Mod-s", run: () => { onSaveRef.current(); return true; } },
        ]),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) onChangeRef.current(u.state.doc.toString());
          if (u.selectionSet) triggerBlame(u.view);
        }),
        fontCompartment.of(
          EditorView.theme({
            "&": { height: "100%", fontSize: `${fontSize}px` },
            ".cm-scroller": { overflow: "auto", fontFamily: "Cascadia Code, Consolas, monospace" },
          }),
        ),
      ],
    });
    const view = new EditorView({ state, parent: hostRef.current });
    viewRef.current = view;
    loadLanguageExtension(filePath).then((ext) => {
      if (!disposed && ext.length > 0 && viewRef.current === view) {
        view.dispatch({ effects: langCompartment.reconfigure(ext) });
      }
    }).catch(() => {});
    return () => { disposed = true; if (blameTimer) window.clearTimeout(blameTimer); view.destroy(); viewRef.current = null; };
  }, [gitRoot, filePath, theme, editable, isBinary, isTruncated]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: fontCompartment.reconfigure(
        EditorView.theme({
          "&": { height: "100%", fontSize: `${fontSize}px` },
          ".cm-scroller": { overflow: "auto", fontFamily: "Cascadia Code, Consolas, monospace" },
        }),
      ),
    });
  }, [fontSize]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || dirty) return;
    const cur = view.state.doc.toString();
    if (cur !== content) {
      view.dispatch({ changes: { from: 0, to: cur.length, insert: content } });
    }
  }, [content, dirty]);

  if (isBinary) {
    return (
      <div className="flex-1 flex items-center justify-center text-[var(--fg-muted)] text-sm">
        二进制文件，已拦截预览：{filePath}
      </div>
    );
  }
  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="flex items-center justify-between px-3 py-1 border-b border-[var(--border)] bg-[var(--bg-sidebar)] text-xs">
        <span className="truncate text-[var(--fg-muted)]">{filePath}{isTruncated ? "（超过 2MB 已截断，只读）" : ""}</span>
        <div className="flex items-center gap-2 shrink-0">
          {!isTruncated && (
            <button onClick={() => setEditable((v) => !v)} className="flex items-center gap-1 px-2 py-0.5 rounded hover:bg-[var(--bg-hover)]">
              {editable ? <Pencil className="w-3.5 h-3.5 text-[var(--accent)]" /> : <Lock className="w-3.5 h-3.5" />}
              <span>{editable ? "编辑中" : "只读"}</span>
            </button>
          )}
          <button onClick={onSave} disabled={!dirty || isTruncated} className="flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--accent)] text-white disabled:opacity-40">
            <Save className="w-3.5 h-3.5" />保存
          </button>
        </div>
      </div>
      {externalChanged && (
        <div className="flex items-center justify-between px-3 py-1.5 bg-amber-900/40 border-b border-amber-500/40 text-xs">
          <span>文件已在外部被修改（当前有未保存编辑，未静默覆盖）</span>
          <button onClick={onReload} className="flex items-center gap-1 px-2 py-0.5 rounded bg-amber-600 text-white hover:bg-amber-500">
            <RefreshCw className="w-3 h-3" />重新加载覆盖
          </button>
        </div>
      )}
      <div ref={hostRef} className="flex-1 min-h-0 overflow-hidden select-text" />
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
