# GitCodeDesk · v0.1.0（第一版）

面向 AI 编码工作流的轻量级桌面应用（**Tauri 2 + Rust + React 19 + CodeMirror 6 + xterm.js**）。

## 已交付能力

- **单窗口多项目标签**：同时打开多个本地仓库，各自拥有独立的 Git 状态、编辑器标签与终端会话；切离非活跃项目时保留后台 PTY 进程但暂停 xterm 重绘、输出缓存上限 1 MB、暂停文件监听刷新。
- **代码预览与轻量编辑（CodeMirror 6）**：默认只读 + 语法高亮（TS/JS/JSON/Rust/Python/MD/HTML/CSS/C++/YAML），支持一键切为编辑模式与 `Ctrl+S` 保存；二进制与 >2 MB 文件自动拦截；外部修改与未保存编辑冲突时弹窗提示，绝不静默覆盖。
- **完整 Git 管理（系统 `git` CLI）**：
  - 状态解析：`git status --porcelain=v2 -z`（完整处理 `# branch.*`、`1`、`2` rename、`u` 冲突、`?` 未跟踪、中文/空格路径）
  - 基础闭环：暂存 / 取消暂存 / 丢弃（带二次确认）/ Diff（并排 & 行内切换）/ 提交（`Ctrl+Enter`）/ 分支创建与切换 / Fetch / Pull / Push
  - 进阶能力：只读可视化提交图（SVG lane 布局）、Stash（新建/Apply/Pop/Drop）、Cherry-pick、文本三方冲突合并视图（兼容 standard & diff3，支持 `ours` / `theirs` / `both` 与 CRLF 保留）
  - 安全约束：仓库级写操作串行排队、`GIT_TERMINAL_PROMPT=0`、`CREATE_NO_WINDOW` 无黑框闪烁、监听过滤 `.git` / `node_modules`
- **终端（xterm.js + `portable-pty` / Windows ConPTY）**：多标签、左右/上下分屏（单标签最多 4 屏）、自动探测 `PowerShell / CMD / Git Bash / WSL`、回滚上限 5000 行、关闭标签/窗口回收子进程。
- **安全护栏与预留边界**：默认深浅双主题（默认深色）；陌生仓库 Trust 门禁默认禁用终端；预留 `src-tauri/src/integration.rs`（`IntegrationPort` 空实现，V1 不耦合 AI/蜂群）。

## 运行方式

- **直接启动已构建桌面版**：运行 `src-tauri\target\release\git-code-desk.exe`（或双击 `GitCodeDesk.cmd`）
- **开发模式热更新**：
  ```powershell
  $env:PATH = "$env:USERPROFILE\.cargo\bin;$env:PATH"
  Remove-Item Env:WindowsSdkDir -ErrorAction SilentlyContinue
  pnpm.cmd tauri dev
  ```
- **运行测试**：
  - 前端：`pnpm.cmd test`（提交图 DAG & 冲突块解析单元测试）
  - 后端：`cargo test`（在 `src-tauri` 下执行，`git status --porcelain=v2 -z` 解析单元测试）

> **环境提示**：本机系统环境变量 `WindowsSdkDir` 的值末尾含异常双引号 `"`，会导致 Rust `find-msvc-tools` panic。编译时需在当前 PowerShell 会话中先执行 `Remove-Item Env:WindowsSdkDir`（`GitCodeDesk.cmd` 仅启动编译好的 `.exe`，不受影响）。

## 后续迭代已包含

- **子目录 Git 仓库自动扫描 + 显示/隐藏筛选**：自动跳过空 `.git` 目录，兼容 worktree/submodule `.git` 文件
- **最近打开文件夹**：启动默认打开最近一次目录，顶栏历史菜单一键切换
- **右键在资源管理器中显示**：文件高亮选中、目录直接打开，菜单自适应宽度且不透明
- **全局字体大小调整**：默认 15px（`Ctrl+=` / `Ctrl+-` / `Ctrl+0`），自动持久化
- **树形查看视图**：覆盖已暂存、未暂存与冲突分组，带缩进参考线与防抖动悬停
- **未暂存 Diff 直接编辑 + Git Blame**：右侧可改、`Ctrl+S` 保存，光标所在行显示提交作者、时间与说明
- **苹果风一体化无边框界面**：深浅双主题、左上角常显红黄绿窗口按钮、丢弃改动二次确认

## License

本项目采用 [MIT License](./LICENSE) 开源协议。
