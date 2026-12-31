# 分阶段实施计划（PLAN.md）

> 当前本机环境：`Node v22.14.0`、`Git 2.49.0.windows.1` 已就绪；**未安装 Rust/Cargo 与 Visual Studio C++ Build Tools（MSVC）**。
> PowerShell 执行 `npm`/`pnpm` 受 ExecutionPolicy 限制，脚本与命令统一使用 `npm.cmd` / `pnpm.cmd`。

## 里程碑拆分

### M0 · 工具链与关键路径闸门（前置必做）
- [ ] 安装 `rustup`（MSVC toolchain）与 VS C++ Build Tools（确认 `cargo --version` 与 WebView2 可用）
- [ ] 初始化 Tauri 2 + React 19 + TS + Vite + Tailwind 骨架
- [ ] **真实 ConPTY 验证**：不止跑 `dir`，直接实测 **常用 CLI/Agent TUI**（备用屏幕 alt-screen、中文宽字符光标、多行粘贴、resize 重绘）
- [ ] 验证四类 Shell（PowerShell / CMD / Git Bash / WSL）启动、切换、退出及无残留进程
- [ ] 验证 `git status --porcelain=v2 -z` 与 `git diff` 在含中文/空格路径下的解析
- [ ] 验证 CM6 渲染大 diff（万行级）不卡死

### M1 · 单项目纵切（可用核心）
- [ ] 三栏可拖拽布局 + 深浅双主题（默认深色）
- [ ] 文件树（虚拟滚动 + `.git`/`node_modules` 过滤 + 防抖监听）
- [ ] CodeMirror 6 只读预览 + 轻量编辑保存 + 外部变更脏缓冲冲突提示
- [ ] Git 面板只读部分（状态列表 + 并排/行内 Diff）
- [ ] 单个 ConPTY 终端（分块 IPC + 回滚上限）+ 仓库 Trust 门禁

### M2 · 终端矩阵与多项目框架
- [ ] 终端多标签 + 分屏布局（横向/纵向）
- [ ] Shell Profile 探测与切换（PowerShell / CMD / Git Bash / WSL，路径映射正确）
- [ ] 单窗口多项目标签（状态按 `repoId` 隔离；非活跃 Tab 降载保留 PTY）

### M3 · Git 本地与远端写闭环
- [ ] 仓库级写操作串行队列
- [ ] Stage / Unstage / Discard（带确认）/ Commit / Branch 创建与切换
- [ ] Push / Pull / Fetch（非交互超时、错误分类、取消机制）

### M4 · Git 进阶能力
- [ ] 只读可视化提交图（`git log --all --parents` → 前端 SVG lane 布局）
- [ ] Stash 列表 / 应用 / 弹出 / 删除 / 新建
- [ ] Cherry-pick 与常见失败状态提示 / abort
- [ ] 文本三方冲突合并视图（基于 `:1:/:2:/:3:` + 冲突标记 + `@codemirror/merge`，非文本冲突先列明并提供选 ours/theirs/外部打开）

### M5 · 加固与边界收口
- [ ] 资源配额与并发压测（3 仓库 × 多 PTY 持续刷新）
- [ ] 异常恢复、日志脱敏、打包安装包
- [ ] 冻结 `IntegrationPort` 空接口契约（便于后续按需接入本地蜂群/AI）

## 当前分工（大脑 + 贾维斯）

| 角色 | 职责 |
|---|---|
| 主控 Agent（大脑） | 架构决策、拆解边界清晰的模块任务、审核/修正蜂群产出、落盘代码、执行本机构建与实测 |
| 蜂群（贾维斯） | 并行/串行产出各核心模块的接口契约、解析器逻辑、算法设计与测试用例草案（纯文本，无本地文件/命令权限） |
