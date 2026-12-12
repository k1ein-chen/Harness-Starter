---
name: handover
description: 把本次会话的技术决策、运维流程或阶段进展归档成 ADR / SOP / Handover 文档，并更新 docs/handovers/README.md 索引。阶段完成、收工或用户说“交接 / 归档”时使用。
argument-hint: "[adr | sop | handover] [主题]"
---

# Handover

## 选类型（用户没指定就用 Handover）

| 类型 | 什么时候用 | 模板 |
|---|---|---|
| ADR | 技术选型、重大权衡、决定“暂不改” | `references/adr_template.md` |
| SOP | 定时任务、巡检、故障排查等可重复的操作 | `references/sop_template.md` |
| Handover | 收工、攻坚完成、重构收口 | `references/handover_template.md` |

## 步骤

1. 先跑 `git status -s` 和 `git diff --stat` 确认真实改动。文档里只写真实存在的文件、真实跑过的命令和结果。
2. 只读选中的那一个模板并照着写，保留顶部的「路由式摘要」章节（SessionStart hook 会读取它，给下一个会话注入断点）。
3. 保存为 `docs/handovers/YYYY-MM-DD_<topic_slug>.md`。
4. 在 `docs/handovers/README.md` 归档表的表头下方第一行插入：`| YYYY-MM-DD | [标题](./文件名.md) | 2~3 句摘要 | 状态 |`
5. 跑 `node scripts/gc-scan.mjs`，确认没有 `handover_*` 或 `doc_ref_broken` 告警。

写法：讲清楚“为什么”；命令写完整参数；“下一步”写成接班人可以直接复制执行的命令。
