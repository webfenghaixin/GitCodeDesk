import type { Extension } from "@codemirror/state";
import { javascript } from "@codemirror/lang-javascript";
import { json } from "@codemirror/lang-json";
import { rust } from "@codemirror/lang-rust";
import { python } from "@codemirror/lang-python";
import { markdown } from "@codemirror/lang-markdown";
import { html } from "@codemirror/lang-html";
import { css } from "@codemirror/lang-css";
import { cpp } from "@codemirror/lang-cpp";
import { yaml } from "@codemirror/lang-yaml";

export function languageExtension(filePath: string): Extension[] {
  const lower = filePath.toLowerCase();
  const dot = lower.lastIndexOf(".");
  const ext = dot >= 0 ? lower.slice(dot + 1) : "";
  switch (ext) {
    case "ts":
    case "mts":
    case "cts":
      return [javascript({ typescript: true })];
    case "tsx":
      return [javascript({ typescript: true, jsx: true })];
    case "js":
    case "mjs":
    case "cjs":
      return [javascript()];
    case "jsx":
      return [javascript({ jsx: true })];
    case "json":
    case "jsonc":
      return [json()];
    case "rs":
      return [rust()];
    case "py":
      return [python()];
    case "md":
    case "mdx":
      return [markdown()];
    case "html":
    case "htm":
    case "svg":
      return [html()];
    case "css":
    case "scss":
    case "less":
      return [css()];
    case "c":
    case "h":
    case "cpp":
    case "hpp":
    case "cc":
      return [cpp()];
    case "yml":
    case "yaml":
      return [yaml()];
    default:
      return [];
  }
}
