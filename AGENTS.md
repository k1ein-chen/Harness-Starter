# AGENTS.md

## 命令
- 测试：`npm test`
- 健康扫描（CI 同款，finding 里写了修法）：`node scripts/gc-scan.mjs --ci`
- 多步任务验收：写 goal spec（字段见 `scripts/verify-goal.mjs` 头注释），跑 `node scripts/verify-goal.mjs --spec <file>`；连续 3 次失败会熔断，停下汇报
- 放宽危险命令拦截：`node scripts/mode.mjs mode tweak`（`mode full` 恢复）

## 判断原则（机器查不了的部分）
- 需求有歧义或指令有漏洞：先带证据提问，讨论阶段不改文件，用户同意后再动手。
- 有多个方案就列出来并给推荐；用户指定了具体技术方案，先确认它仍是当前最佳实践。
- 能不做就不做，其次标准库 > 平台原生 > 已有依赖 > 新依赖；代码写最少，但边界校验、防数据丢失、安全防护不省。
- 只改和需求直接相关的代码，不顺手重构。
- 被用户纠正过的错误：优先补一条检查（放进 scripts/checks 目录或项目已有的 linter），而不是往本文件加一行。
- 阶段完成或收工：按 `.agents/skills/handover/SKILL.md` 归档。

.env 保护、危险命令拦截、lock 文件同步、交接索引、文档引用失效都由 hooks 和 `gc-scan` 强制检查，这里不再重复。
