# 统一全局入口技能 `harness`：合并新项目建档与老项目清洗（2026-12-13）

> 类型：Handover ｜ 分支：`audit/self-clean` ｜ 状态：待合入 (Review)

## 🗺️ 路由式摘要
- **当前状态**：原 `skills/harness-clean/SKILL.md` 已升级为统一入口 `skills/harness/SKILL.md`，覆盖「模式 A：从零开始聊第一性原理建档」与「模式 B：已有项目清洗加固」两种场景。12 文件内核不变；`npm test` 74/74 通过，`gc-scan --ci` 0 critical / 0 warning / 0 info。
- **关键决策**：采用单一全局入口技能 `harness`，按仓库状态与用户意图自动分流（中间态用一句话向用户确认，避免误判）；新项目只落 3 样高价值资产（极简 `AGENTS.md`、首份 ADR、可选首条硬检查），与“少废话、重检查”原则保持一致。
- **核心改动**：`skills/harness/SKILL.md`、`scripts/manifest.mjs`、`README.md` / `README.en.md`
- **接班动作**：`git switch audit/self-clean && npm test && node scripts/gc-scan.mjs --ci`

## 做了什么
1. 用 `skills/harness/SKILL.md` 替换 `skills/harness-clean/SKILL.md`：
   - **模式 A（新项目）**：4 个第一性原理问题先聊透（本质痛点 / MVP 与反目标 / 技术选型与验证命令 / 核心红线），确认后只落盘极简 `AGENTS.md`（≤ 1.5 KB）、首份架构决策卡（ADR 存入 `docs/handovers/`）和首条可机检红线。
   - **模式 B（老项目）**：沿用演练验证过的盘点 → 分类确认 → 写检查并证明拦得住 → 精简文字 → 验收与清洗报告流程。
2. 同步更新 `scripts/manifest.mjs`（`SKILL_INSTALL_CMD`）、`scripts/init.mjs`、`.agents/hooks/session-context.mjs`、`README.md`、`README.en.md`。

## 验证命令与结果
- `npm test` → 7 个测试文件、74 项测试全部通过
- `node scripts/gc-scan.mjs --ci` → exit 0，0 critical / 0 warning / 0 info
- `npx skills add . --list` → 识别 `harness`、`handover`、`tech-review` 3 个全局技能

## 下一步
- 确认无误后将 `audit/self-clean` 合入 `main` 并推送到 GitHub，让 `npx github:k1ein-chen/Harness-Starter` 与 `npx skills add` 正式生效。
