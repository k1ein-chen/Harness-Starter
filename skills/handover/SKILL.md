---
name: handover
description: 把本次会话的阶段进展（Handover）、架构决策（ADR）或运维流程（SOP）归档到 docs/handovers/ 并更新 README.md 索引。阶段完成、收工或用户说“交接 / 归档”时使用。
argument-hint: "[handover | adr | sop] [主题]"
---

# Handover

## 1. 先核验物理事实

写文档前先跑 `git status -s` 和 `git diff --stat`。文档里只写真实存在的文件、真实跑过的命令和结果，不凭记忆猜。

## 2. 按统一骨架落盘

保存为 `docs/handovers/YYYY-MM-DD_<topic_slug>.md`。顶部必须保留「路由式摘要」（`session-context.mjs` 会在新会话冷启动时读取它）：

```markdown
# <标题>（YYYY-MM-DD）

> 类型：Handover / ADR / SOP ｜ 分支：<branch> ｜ 状态：<状态>

## 🗺️ 路由式摘要
- **当前状态**：一句话说清停在哪个断点
- **关键决策**：本次定下来的选型或取舍
- **核心改动**：1~3 个关键文件
- **接班动作**：接手人第一步直接能复制执行的命令

## 正文（按类型写，不套空话）
- Handover（默认）：做了什么 → 验证命令与结果 → 改动清单 → 待办与避坑
- ADR：现实痛点 → 备选方案对比 → 最终决策与依据 → 何时重新审视
- SOP：风险与前置条件 → 可复制的命令步骤 → 验收标志 → 常见故障自愈
```

## 3. 更新索引并校验

1. 若 `docs/handovers/README.md` 尚不存在，先创建索引表头：
   ```markdown
   # 工程交接与架构归档索引

   | 归档日期 | 文档索引 | 核心主题摘要 | 状态标签 |
   | :--- | :--- | :--- | :--- |
   ```
2. 在表头下方第一行插入：
   `| YYYY-MM-DD | [YYYY-MM-DD 标题](./文件名.md) | 1~2 句摘要 | 状态 |`
3. 跑 `node .harness/gc-scan.mjs`，确认没有 `handover_*` 或 `doc_ref_broken` 告警。
