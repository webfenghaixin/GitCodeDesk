import type { Extension } from "@codemirror/state";

const cache = new Map<string, Promise<Extension[]>>();

function getLangKey(filePath: string): string {
  const lower = filePath.toLowerCase();
  const dot = lower.lastIndexOf(".");
  return dot >= 0 ? lower.slice(dot + 1) : "";
}

function loadByExt(ext: string): Promise<Extension[]> | null {
  switch (ext) {
    case "ts":
    case "mts":
    case "cts":
      return import("@codemirror/lang-javascript").then((m) => [m.javascript({ typescript: true })]);
    case "tsx":
      return import("@codemirror/lang-javascript").then((m) => [m.javascript({ typescript: true, jsx: true })]);
    case "js":
    case "mjs":
    case "cjs":
      return import("@codemirror/lang-javascript").then((m) => [m.javascript()]);
    case "jsx":
      return import("@codemirror/lang-javascript").then((m) => [m.javascript({ jsx: true })]);
    case "json":
    case "jsonc":
      return import("@codemirror/lang-json").then((m) => [m.json()]);
    case "rs":
      return import("@codemirror/lang-rust").then((m) => [m.rust()]);
    case "py":
      return import("@codemirror/lang-python").then((m) => [m.python()]);
    case "md":
    case "mdx":
      return import("@codemirror/lang-markdown").then((m) => [m.markdown()]);
    case "html":
    case "htm":
    case "svg":
      return import("@codemirror/lang-html").then((m) => [m.html()]);
    case "css":
    case "scss":
    case "less":
      return import("@codemirror/lang-css").then((m) => [m.css()]);
    case "c":
    case "h":
    case "cpp":
    case "hpp":
    case "cc":
      return import("@codemirror/lang-cpp").then((m) => [m.cpp()]);
    case "yml":
    case "yaml":
      return import("@codemirror/lang-yaml").then((m) => [m.yaml()]);
    default:
      return null;
  }
}

export function loadLanguageExtension(filePath: string): Promise<Extension[]> {
  const ext = getLangKey(filePath);
  if (!ext) return Promise.resolve([]);
  const hit = cache.get(ext);
  if (hit) return hit;
  const loader = loadByExt(ext);
  if (!loader) return Promise.resolve([]);
  cache.set(ext, loader);
  return loader;
}
