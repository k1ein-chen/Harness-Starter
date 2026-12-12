# Harness Starter 内核瘦身至 12 文件 + 全局化 handover（2026-12-13）

> 类型：Handover ｜ 分支：`audit/self-clean` ｜ 状态：待合入 (Review)

## 🗺️ 路由式摘要
- **当前状态**：6 处冗杂模块已全部移除，`handover` 精简合并为单个全局技能 `skills/handover/SKILL.md`。用户安装内核从 23 文件降到 12 文件；`npm test` 74/74 通过，`gc-scan --ci` 0 critical / 0 warning / 0 info。
- **关键决策**：`gc-scan.mjs` 成为唯一体检入口；安全拦截取消持久化状态机，改由单次环境变量 `HARNESS_ALLOW_DANGEROUS=1` 放行；用户仓库不再放 `handover` 技能和模板，只留 `docs/handovers/README.md` 与冷启动 hook。
- **核心改动**：`scripts/manifest.mjs`、`scripts/gc-scan.mjs`、`skills/handover/SKILL.md`
- **接班动作**：`git switch audit/self-clean && npm test && node scripts/gc-scan.mjs --ci`

## 做了什么
1. 删除 6 处冗杂与死代码：
   - 删 `scripts/check.mjs`（与 `gc-scan.mjs` 重叠）、`.lsp.json`（硬编码 TS 的非标配置）、`scripts/mode.mjs`（133 行状态机仅控制 1 个开关）、`scripts/verify-goal.mjs`（未实际使用的 YAGNI 脚手架）、`post-tool-check.mjs` / `pre-compact.mjs`（默认未启用的可选 hook）、`.claude/.harness-version`（死文件）及 `harness-context.mjs` 里的旧 `.claude/` 兼容分支。
   - 删 `gc-scan.mjs` 里 4 个低价值/噪音维度（TODO 密度、未初始化状态、`tsc`、`.lsp.json`），精简为 7 个高信噪比维度。
2. `handover` 技能全局化并合并 3 份模板：从 `.agents/skills/handover/`（4 文件 6.4 KB）合并精简为全局 `skills/handover/SKILL.md`（1 文件 1.3 KB）；用户仓库只保留 `docs/handovers/README.md` 和 `session-context.mjs`。
3. 同步更新 `AGENTS.md`、`template/`、`.github/workflows/harness-check.yml`、`README.md`、`README.en.md` 与全部测试。

## 验证命令与结果
- `npm test` → 7 个测试文件、74 项测试全部通过
- `node scripts/gc-scan.mjs --ci` → exit 0，提交后 0 critical / 0 warning / 0 info
- `npx skills add . --list` → 正确发现 `harness-clean`、`handover`、`tech-review` 3 个全局技能

## 下一步
- 审阅 `audit/self-clean` 三个提交，确认无误后合入 `main` 并推送到 GitHub。
- 视需要删掉旧实验分支 `audit/agent-text-ablation`。
