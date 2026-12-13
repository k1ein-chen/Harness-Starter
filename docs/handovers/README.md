# 工程交接与架构归档索引 (Handoffs & ADR & SOP)

> 本目录由 handover 技能自动维护，记录项目的关键架构决策 (ADR)、运维手册 (SOP) 与研发交接卡 (Handover)。

## 🗺️ 归档索引

| 归档日期 | 文档索引 | 核心主题摘要 | 状态标签 |
| :--- | :--- | :--- | :--- |
| 2026-12-13 | [2026-12-13 方案 A：脚手架全收进 .harness/（8 文件零污染）](./2026-12-13_consolidate_dot_harness.md) | 移除 `.agents/` 与常驻升级器，所有脚手架代码收进单个 `.harness/` 盒子，升级并入 `init.mjs --upgrade`，安装降至 8 文件且不碰用户 `scripts/` 与 `docs/`。 | 待合入 (Review) |
| 2026-12-13 | [2026-12-13 统一全局入口技能 harness](./2026-12-13_unified_harness_skill.md) | 将 `harness-clean` 升级为统一入口 `skills/harness/SKILL.md`，覆盖「新项目第一性原理建档」与「老项目清洗加固」两种场景，同步更新安装指引与 README。 | 待合入 (Review) |
| 2026-12-13 | [2026-12-13 内核瘦身至 12 文件 + 全局化 handover](./2026-12-13_slim_kernel_12_files.md) | 砍掉 6 处冗杂模块（check/mode/verify-goal/可选 hook/.lsp.json/历史噪音），合并精简 handover 到全局 `skills/`，用户安装内核降至 12 文件且体检零噪音。 | 待合入 (Review) |
| 2026-12-12 | [2026-12-12 小内核拆分与 harness-clean 清洗技能](./2026-12-12_kernel_and_harness_clean.md) | 拆出 `template/` 与统一 `manifest.mjs`，修复 GitHub 安装/升级/CI 断点，新增 `gc-scan --inventory` 与 `scripts/checks/*.mjs` 扩展点，编写全局 `harness-clean` 技能并在示例仓库完整演练。 | 待合入 (Review) |
| 2026-12-12 | [2026-12-12 自我审计（no-prose）](./2026-12-12_self_audit_no_prose.md) | 按 poteto 思路审计全仓库：修复从未生效的 PreToolUse hook，把文字规则改写成 gc-scan / 脚本 / 测试，根指令从 4.4 KB 压到 1.4 KB。 | 待合入 (Review) |
