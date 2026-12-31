import { useEffect, useRef } from "react";
import "@xterm/xterm/css/xterm.css";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { api } from "../lib/ipc";
import { base64ToBytes } from "../lib/path";
import { useAppStore } from "../store/useAppStore";

interface Props {
  ptyId: string;
  active: boolean;
  theme: "dark" | "light";
  onFocus: () => void;
}

const DARK_THEME = {
  background: "#0e0e10",
  foreground: "#f5f5f7",
  cursor: "#0a84ff",
  selectionBackground: "rgba(10, 132, 255, 0.32)",
};
const LIGHT_THEME = {
  background: "#fbfbfd",
  foreground: "#1d1d1f",
  cursor: "#0071e3",
  selectionBackground: "rgba(0, 113, 227, 0.22)",
};

export function TerminalPaneView({ ptyId, active, theme, onFocus }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const activeRef = useRef(active);
  const fontSize = useAppStore((s) => s.fontSize);
  activeRef.current = active;

  useEffect(() => {
    if (!hostRef.current) return;
    const term = new Terminal({
      cursorBlink: true,
      fontSize,
      fontFamily: "Cascadia Code, Consolas, Microsoft YaHei Mono, monospace",
      scrollback: 5000,
      convertEol: false,
      theme: theme === "dark" ? DARK_THEME : LIGHT_THEME,
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.loadAddon(new WebLinksAddon());
    term.open(hostRef.current);
    termRef.current = term;
    fitRef.current = fit;

    const doFit = () => {
      if (!activeRef.current || !hostRef.current || hostRef.current.clientWidth < 10) return;
      try {
        fit.fit();
        api.ptyResize(ptyId, term.cols, term.rows).catch(() => {});
      } catch { /* ignore */ }
    };
    const ro = new ResizeObserver(() => requestAnimationFrame(doFit));
    ro.observe(hostRef.current);

    const onDataSub = term.onData((data) => {
      api.ptyWrite(ptyId, data).catch(() => {});
    });

    let unlisten: (() => void) | null = null;
    api.onPtyData((ev) => {
      if (ev.ptyId !== ptyId) return;
      term.write(base64ToBytes(ev.data));
    }).then((fn) => { unlisten = fn; });

    requestAnimationFrame(doFit);
    return () => {
      ro.disconnect();
      onDataSub.dispose();
      unlisten?.();
      term.dispose();
      termRef.current = null;
      fitRef.current = null;
    };
  }, [ptyId]);

  useEffect(() => {
    if (termRef.current) {
      termRef.current.options.theme = theme === "dark" ? DARK_THEME : LIGHT_THEME;
    }
  }, [theme]);

  useEffect(() => {
    const term = termRef.current;
    if (!term) return;
    term.options.fontSize = fontSize;
    if (!activeRef.current) return;
    requestAnimationFrame(() => {
      try {
        fitRef.current?.fit();
        api.ptyResize(ptyId, term.cols, term.rows).catch(() => {});
      } catch { /* ignore */ }
    });
  }, [fontSize, ptyId]);

  useEffect(() => {
    if (!active) return;
    api.ptyDrainBuffer(ptyId).then((b64) => {
      if (b64 && termRef.current) termRef.current.write(base64ToBytes(b64));
      requestAnimationFrame(() => {
        try {
          fitRef.current?.fit();
          if (termRef.current) api.ptyResize(ptyId, termRef.current.cols, termRef.current.rows).catch(() => {});
        } catch { /* ignore */ }
      });
    }).catch(() => {});
  }, [active, ptyId]);

  return (
    <div
      ref={hostRef}
      onMouseDown={onFocus}
      className="flex-1 min-w-0 min-h-0 h-full overflow-hidden p-1"
    />
  );
}
