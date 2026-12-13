# 方案 A：脚手架全收进 `.harness/`，用户安装降至 8 文件且业务目录零污染（2026-12-13）

> 类型：Handover ｜ 分支：`refactor/consolidate-dot-harness` ｜ 状态：待合入 (Review)

## 🗺️ 路由式摘要
- **当前状态**：已完成方案 A 收口。用户安装从 12 文件/6 目录降到 **8 文件**，所有脚手架脚本收拢在单个 `.harness/` 盒子里（删 `.harness/` 即卸载），业务目录 `src/`、`scripts/`、`docs/` 零污染。`npm test` 69/69 通过，`.harness/gc-scan.mjs --ci` 0 critical / 0 warning / 0 info。
- **关键决策**：移除 `.agents/`、常驻用户项目的 `manifest.mjs` 与 `upgrade.mjs`、以及 `harness-context.mjs` 独立文件（合并进 `.harness/session-context.mjs`）；升级改为 `npx github:k1ein-chen/Harness-Starter --upgrade`；`docs/handovers/README.md` 改为首次使用 `handover` 技能时按需自动创建；新增 `gitignore_blocks_harness` 检查防误忽略整个 `.harness/`。
- **核心改动**：`.harness/gc-scan.mjs`、`.harness/pre-tool-check.mjs`、`.harness/session-context.mjs`、`scripts/init.mjs`、`scripts/manifest.mjs`
- **接班动作**：`npm test && node .harness/gc-scan.mjs --ci`

## 做了什么
1. 将运行时脚本统一收口进 `.harness/`（3 文件：`gc-scan.mjs`、`pre-tool-check.mjs`、`session-context.mjs`），删除 `.agents/` 目录、`scripts/gc-scan.mjs`、`scripts/upgrade.mjs`、`template/handovers-README.md`。
2. 升级能力合并进 `scripts/init.mjs`（`--upgrade` 与 `--upgrade --dry-run`），只更新 4 个内核文件并自动备份到 `.harness/.upgrade-backups/`，绝不覆盖用户自有文件和 `.harness/checks/*`。
3. 专属检查加载路径改为 `.harness/checks/*.mjs`；新增 `gitignore_blocks_harness` 检查防止用户 `.gitignore` 误写 `.harness/` 导致 CI 找不到脚本。
4. `skills/handover/SKILL.md` 改为首次归档时自动创建 `docs/handovers/README.md`；同步更新 `AGENTS.md`、`template/`、`package.json`、CI、全部测试与中英文 README。

## 验证命令与结果
- `npm test` → 7 个测试文件、69 项测试全部通过（含安装零污染测试、打包契约、`--upgrade` 端到端、Claude Code Hook 协议、自检门禁）
- `npm pack --dry-run && npx skills add . --list` → 打包 14 文件，识别 `harness` / `handover` / `tech-review` 3 个全局技能
- `node .harness/gc-scan.mjs --ci` → exit 0，0 critical / 0 warning / 0 info

## 下一步
- 确认无误后合入 `main` 并推送到 GitHub。
