# 轻量级 AI 编码伴侣桌面应用 · 架构设计（DESIGN.md）

> 定位：面向 AI 编码工作流的轻量级桌面工具，集 **终端（跑 CLI/Agent） + 代码预览/轻编辑 + 完整 Git 管理** 于一体。
> 分工：主控 Agent 负责总体架构、任务拆解、代码落盘与真实测试验收；蜂群（贾维斯）负责分模块产出契约、算法与代码草案。

## 1. 已确认范围与技术选型

| 维度 | 决策 |
|---|---|
| 目标平台 | Windows 10/11 先行（后端保持跨平台抽象，暂不测 macOS/Linux） |
| 桌面外壳 | **Tauri 2**（Rust + WebView2），目标低内存、安装包约 10 MB 级 |
| 前端技术栈 | **React 19 + TypeScript + Vite + Tailwind CSS** |
| 代码与 Diff | **CodeMirror 6**（只读预览 + 并排/行内 Diff + 轻量编辑 + `@codemirror/merge`） |
| Git 内核 | **系统 `git` CLI**（Rust 异步子进程，固定非交互/无分页/无色/`-z` 分隔） |
| Git 范围 | 状态、暂存/取消、丢弃、Diff、提交、拉/推、分支、历史 + **只读提交图、Stash、Cherry-pick、文本三方冲突合并** |
| 终端内核 | **xterm.js** + Rust **`portable-pty`**（Windows ConPTY），多标签 + 分屏 + `PowerShell / CMD / Git Bash / WSL` |
| 项目组织 | **单窗口多项目标签**（各仓库独立 PTY 与 Git 状态；非活跃标签保留 PTY 但暂停重绘与监听） |
| 布局主题 | 类 VS Code 深浅双主题（默认深色）+ 可拖拽三栏（左：文件/Git；中：代码/Diff/图；下：终端） |
| AI / 蜂群 | V1 纯独立，不耦合外部 AI/蜂群 API，仅预留后端 `integration` 接口边界 |

## 2. 总体分层架构

```text
React 前端 (WebView2)                  Tauri 2 Rust 后端 (核心服务)
├─ Workspace Tab Bar (多项目切换)  ←→  ├─ WorkspaceManager (项目实例 + Trust 状态)
├─ Left Sidebar (文件树 / Git 面板) ←→  ├─ FsService + Watcher (过滤 .git / 防抖)
├─ Center Pane (CM6 / Diff / 图)   ←→  ├─ GitService (CLI 封装 / 仓库级写串行化)
├─ Bottom Panel (xterm 标签/分屏)   ←→  ├─ PtyManager (ConPTY / 背压缓冲 / 进程树清理)
└─ Store (按 repoId 隔离状态)       ←→  └─ IntegrationPort (预留，V1 空实现)
```

## 3. 核心工程约束（必须继承）

1. **安全与信任（Trust）**：打开陌生仓库时默认进入受限模式，用户确认信任后才允许自动启动终端或触发 Git hooks；所有破坏性操作（丢弃改动、强制操作、重置）须二次确认。
2. **稳定 Git CLI 调用**：统一注入 `GIT_TERMINAL_PROMPT=0`、`GIT_PAGER=cat`、`--no-color`、`core.quotepath=false`；状态解析使用 `git status --porcelain=v2 -z`；**同一仓库的写操作强制串行排队**（防止状态刷新与暂存/提交冲突）。
3. **非活跃项目降载**：切离某个项目 Tab 时，保留其 PTY 进程存活，但前端暂停 xterm 重绘、合并输出缓冲，并暂停高频文件监听与 Git 轮询；切回时一次性防抖补刷。
4. **AI 批量改文件保护**：文件监听过滤 `.git` 与 `node_modules`，事件防抖批量刷新；若某个文件在 CodeMirror 中存在**未保存编辑**，外部变更时弹出提示/Diff，**绝不静默覆盖用户缓冲区**。
5. **终端输出背压与清理**：Rust 侧按时间窗口（如 16 ms）或字节块合并 PTY 输出再推送 IPC；限制 xterm 回滚行数（如 5000 行）；关闭标签/项目/应用时显式回收子进程树（重点校验 PowerShell/Git Bash/WSL）。
6. **大文件与二进制拦截**：预览超过阈值（如 2 MB）或疑似二进制文件时拒绝直接送入 CM6，仅提示或截断只读查看。
