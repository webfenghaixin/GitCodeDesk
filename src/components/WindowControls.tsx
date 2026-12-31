import { getCurrentWindow } from "@tauri-apps/api/window";
import { Minus, X, Maximize2 } from "lucide-react";

export function WindowControls() {
  const win = getCurrentWindow();
  return (
    <div className="group/wc flex items-center gap-2 pl-1 pr-2 shrink-0" data-tauri-drag-region="false">
      <button
        onClick={() => win.close()}
        title="关闭"
        className="w-3.5 h-3.5 rounded-full bg-[#ff5f57] hover:brightness-95 flex items-center justify-center transition"
      >
        <X className="w-2.5 h-2.5 text-[#4d0000] opacity-75 group-hover/wc:opacity-100 transition-opacity" strokeWidth={2.8} />
      </button>
      <button
        onClick={() => win.minimize()}
        title="最小化"
        className="w-3.5 h-3.5 rounded-full bg-[#febc2e] hover:brightness-95 flex items-center justify-center transition"
      >
        <Minus className="w-2.5 h-2.5 text-[#6b4400] opacity-75 group-hover/wc:opacity-100 transition-opacity" strokeWidth={2.8} />
      </button>
      <button
        onClick={() => win.toggleMaximize()}
        title="最大化 / 还原"
        className="w-3.5 h-3.5 rounded-full bg-[#28c840] hover:brightness-95 flex items-center justify-center transition"
      >
        <Maximize2 className="w-2 h-2 text-[#004d0e] opacity-75 group-hover/wc:opacity-100 transition-opacity" strokeWidth={2.8} />
      </button>
    </div>
  );
}
