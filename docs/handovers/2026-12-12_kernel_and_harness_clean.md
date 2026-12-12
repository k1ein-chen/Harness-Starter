# Harness Starter 2026-12-12 小内核拆分与 harness-clean 清洗技能交接文档

> **文档编号**：HANDOVER-20261212-2
> **归档日期**：2026-12-12
> **负责业务**：Harness Starter 分发、内核升级与全局清洗 Skill（分支 `audit/self-clean`）
> **适用对象**：新接手 Agent、维护者

---

## 🗺️ 路由式摘要（导航地图）

- **当前系统状态**：小内核拆分、`harness-clean` 清洗技能、安装/升级/CI 断点修复与示例仓库演练均已完成。`npm test` 107 项全部通过，`node scripts/gc-scan.mjs --ci` 0 critical、0 warning。改动全部提交在本地分支 `audit/self-clean`，未合入 `main`、未推送。
- **核心关键决策**：采用「方案 B（仓库只留小内核，清洗 Skill 装在用户全局）」；安装改用实测通过的 `npx github:k1ein-chen/Harness-Starter`（避开 npm 上已被占用的同名包），全局 Skill 走 `npx skills add k1ein-chen/Harness-Starter --skill harness-clean -g`。
- **影响范围与改动**：`scripts/manifest.mjs`、`scripts/init.mjs`、`scripts/upgrade.mjs`、`scripts/gc-scan.mjs`、`skills/harness-clean/SKILL.md`、`template/`、`.github/workflows/harness-gc.yml`、`README.md` / `README.en.md`
- **接班即刻动作**：`git switch audit/self-clean && npm test && node scripts/gc-scan.mjs --ci`
- **重点必读章节**：**第 2 节**（架构拆分与演练验证）、**第 4 节**（合入与发布前检查项）

---

## 1. 背景与目标

- 解决安装流程走查发现的 4 个硬断点：`npx harness-starter` 装的是他人 npm 包；`upgrade.mjs` 与 CI workflow 未随安装进用户项目；模板与本仓库自身文件混在一起（导致占位符和交接索引串味）；老项目已有 `AGENTS.md` 被安装跳过后缺少合并与清洗入口。
- 落地“小内核 + 全局 `harness-clean` Skill”产品形态，并拿一个模拟的杂乱项目（`messy-demo`）完整跑通 0~6 步演练。

## 2. 核心工作与验证

- **里程碑 1：统一清单与模板拆分**
  - 新增 `scripts/manifest.mjs`，`init.mjs` 和 `upgrade.mjs` 共用同一份清单，明确区分 `userOwned`（`AGENTS.md`、`CLAUDE.md`、`docs/handovers/README.md`、`.claude/settings.json`、`.lsp.json`、`.gitignore`）与可升级内核文件。
  - 模板拆入 `template/`（`AGENTS.md`、`CLAUDE.md`、`handovers-README.md`、`gitignore`），本仓库自己的 `CLAUDE.md` 改为一行 `@AGENTS.md`，不再带占位符。
  - 新增 `.github/workflows/harness-gc.yml` 随内核安装；`upgrade.mjs` 随内核安装，且新增 `--source <dir>` 支持离线测试。
  - 验证：实测 `npx --yes github:k1ein-chen/Harness-Starter` 可直接运行；`tests/upgrade.test.mjs` 新增 `npm pack --dry-run --json` 契约校验 + 离线端到端升级测试。

- **里程碑 2：盘点工具与仓库专属检查扩展点**
  - `scripts/gc-scan.mjs` 新增 `--inventory`（按 `always / scoped / rules / on-demand / docs` 盘点写给 Agent 的文字及字节数）和 Dimension 11（自动加载用户仓库 `scripts/checks/*.mjs`，每条告警附 `fix` 修复指南）。
  - 修复 `debug_residue` 误报：跳过内核脚本与测试文件里的 `console.log / debugger`，只抓业务代码新增行。

- **里程碑 3：编写全局 `harness-clean` 技能并在示例仓库演练**
  - 将 `tech-review` 迁至 `skills/tech-review/SKILL.md`，删除旧 `.claude/skills/harness-init/`，新增 `skills/harness-clean/SKILL.md`（实测 `npx skills add . --list` 正确识别 3 个 skill）。
  - 在 `scratch/messy-demo`（含 3 份重复规则、UI 直连 server 坏例子、残留 `console.log`、缺失 JSDoc、过时构建引用）完整跑通 0~6 步：
    - 每次会话加载的 `always` 文字从 **2111 B → 1113 B**；
    - 5 条文字规则转成 3 个 `scripts/checks/*.mjs` 与 CI 测试，并验证“故意违规报错 → 修复后通过”；
    - 演练直接暴露并顺手修了 `debug_residue` 误报内核文件的问题。

## 3. 涉及文件

- 清单与安装/升级：[manifest.mjs](../../scripts/manifest.mjs)、[init.mjs](../../scripts/init.mjs)、[upgrade.mjs](../../scripts/upgrade.mjs)、[package.json](../../package.json)、[harness-gc.yml](../../.github/workflows/harness-gc.yml)
- 模板目录：[template/AGENTS.md](../../template/AGENTS.md)、[template/CLAUDE.md](../../template/CLAUDE.md)、[template/handovers-README.md](../../template/handovers-README.md)、[template/gitignore](../../template/gitignore)
- 扫描与全局技能：[gc-scan.mjs](../../scripts/gc-scan.mjs)、[harness-clean SKILL.md](../../skills/harness-clean/SKILL.md)、[tech-review SKILL.md](../../skills/tech-review/SKILL.md)
- 文档与测试：[README.md](../../README.md)、[README.en.md](../../README.en.md)、[upgrade.test.mjs](../../tests/upgrade.test.mjs)、[gc-scan.test.mjs](../../tests/gc-scan.test.mjs)

## 4. 下一步

- **接手即刻动作**：审阅 `audit/self-clean` 上的两次提交 diff，确认无误后合入 `main` 并推送（`npx github:k1ein-chen/Harness-Starter` 与 `npx skills add k1ein-chen/Harness-Starter ...` 都拉取 GitHub `main`，推送后用户侧即可生效）。
- **待办事项**：
  1. 用你自己的一个真实项目跑一次 `harness-clean`，按实际手感微调技能文案。
  2. 决定 `scripts/mode.mjs` 中无实际效果的 `hotfix` 模式是删除还是补实现。
  3. 后续按需调研 Codex / Cursor 等其他 Agent 的 Hook 协议（当前 README 已如实说明 Hook 仅验证了 Claude Code）。
  4. 确认后清理旧实验分支 `audit/agent-text-ablation`。
