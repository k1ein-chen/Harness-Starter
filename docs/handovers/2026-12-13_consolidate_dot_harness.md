# 方案 A + 去厂商绑定：默认 4 文件通用内核，`.claude/` 改为 `--claude` 可选（2026-12-13）

> 类型：Handover ｜ 分支：`main` ｜ 状态：已推送 (Live)

## 🗺️ 路由式摘要
- **当前状态**：已完成单盒收拢与去厂商绑定并合入推送到 `main`。默认安装仅 4 个 100% 跨 Agent 通用文件（老项目甚至只多 2 个），删 `.harness/` 即卸载；Claude Code 用户加 `--claude` 启用安全拦截与冷启动 Hook。`npm test` 70/70 通过，`.harness/gc-scan.mjs --ci` 0 critical / 0 warning / 0 info。
- **关键决策**：删除 `CLAUDE.md`（新版 Claude Code 原生直读 `AGENTS.md`）；把 `.claude/settings.json` 与 2 个 Hook 拆为 `--claude` 可选参数；移除 `.agents/` 与常驻升级器，所有脚本收进 `.harness/`；升级并入 `npx github:k1ein-chen/Harness-Starter --upgrade`；`gc-scan` 仅在启用了 `--claude` 时检查 Hook 注册，新增 `gitignore_blocks_harness` 检查。
- **核心改动**：`.harness/gc-scan.mjs`、`scripts/init.mjs`、`scripts/manifest.mjs`、`README.md` / `README.en.md`
- **接班动作**：`npm test && node .harness/gc-scan.mjs --ci`

## 做了什么
1. 将运行时脚本统一收口进 `.harness/`（3 文件：`gc-scan.mjs`、`pre-tool-check.mjs`、`session-context.mjs`），删除 `.agents/` 目录、`scripts/gc-scan.mjs`、`scripts/upgrade.mjs`、`template/handovers-README.md`。
2. 升级能力合并进 `scripts/init.mjs`（`--upgrade` 与 `--upgrade --dry-run`），只更新 4 个内核文件并自动备份到 `.harness/.upgrade-backups/`，绝不覆盖用户自有文件和 `.harness/checks/*`。
3. 专属检查加载路径改为 `.harness/checks/*.mjs`；新增 `gitignore_blocks_harness` 检查防止用户 `.gitignore` 误写 `.harness/` 导致 CI 找不到脚本。
4. `skills/handover/SKILL.md` 改为首次归档时自动创建 `docs/handovers/README.md`；同步更新 `AGENTS.md`、`template/`、`package.json`、CI、全部测试与中英文 README。

## 验证命令与结果
- `npm test` → 7 个测试文件、70 项测试全部通过（含 4 文件默认安装、7 文件 `--claude` 安装、打包契约、`--upgrade` 端到端、Claude Code Hook 协议、自检门禁）
- `npm pack --dry-run && npx skills add . --list` → 打包 13 文件（18.7 kB），识别 `harness` / `handover` / `tech-review` 3 个全局技能
- `node .harness/gc-scan.mjs --ci` → exit 0，0 critical / 0 warning / 0 info

## 下一步
- 确认无误后合入 `main` 并推送到 GitHub。
