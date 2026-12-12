# Harness Starter 2026-12-12 自我审计（no-prose）交接文档

> **文档编号**：HANDOVER-20261212
> **归档日期**：2026-12-12
> **负责业务**：Harness Starter 全仓库（分支 `audit/self-clean`）
> **适用对象**：新接手 Agent、维护者

---

## 🗺️ 路由式摘要（导航地图）

- **当前系统状态**：自我审计已完成，改动都在本地分支 `audit/self-clean` 上，没有合入 main，也没有推送。`npm test` 99 项全部通过，`gc-scan --ci` 0 critical。
- **核心关键决策**：按土豆姐（Lauren Tan / poteto）的思路，把规则分成三类：复述代码的直接删；能机器检查的先改成 hook、脚本或测试，再删文字；只有判断类的才压缩保留。这一轮没有做消融实验。
- **影响范围与改动**：`AGENTS.md`（4177 → 1135 字节）、`scripts/gc-scan.mjs`（新增 4 类检查）、`.agents/hooks/pre-tool-check.mjs`（修复协议 bug）
- **接班即刻动作**：`git switch audit/self-clean && npm test && node scripts/gc-scan.mjs`
- **重点必读章节**：**第 2 节**（hook 一直没生效的问题）、**第 4 节**（下一轮待决事项）

---

## 1. 背景与目标

- 目标：用 Harness Starter 自己做第一个示范，验证“少写文字规则，多写机器检查”这条路是否走得通。
- 边界：不碰 main、不推送、不改 `.env`；连续 3 轮验证不通过就停下汇报。

## 2. 核心问题与方案

- **里程碑 1：PreToolUse hook 实际从来没有拦截过任何操作**
  - 现象：hook 读的是 `tool` / `input` 字段，靠输出 `{block:true}` 拦截；但 Claude Code 实际传入的是 `tool_name` / `tool_input`，拦截要靠 `exit 2` 加 stderr。另外 `.claude/settings.json` 里有注释、缺少 `matcher` / `hooks` 嵌套结构，不是合法配置。
  - 证据：用真实协议的输入去跑旧版 hook（`tool_name: "Write", file_path: ".env"`），结果是 exit 0、没有任何输出，也就是放行了。旧测试用的是同一套错误格式，所以一直显示通过。
  - 修复：hook 同时兼容两种输入格式，拦截改成 `exit 2`；`settings.json` 改成严格 JSON 和标准结构；危险命令的匹配补上 `rm -fr`、`Remove-Item -Recurse -Force`、`git push -f`。
  - 验证：`tests/hooks.test.mjs` 共 17 项，用真实输入格式验证 8 种该拦的、5 种该放的、tweak 模式，以及 settings 的格式约定。
- **里程碑 2：把文字规则改写成检查**（每条检查都有一个“故意违规”的测试用例）

  | 原文字规则 | 现在由谁强制 |
  |---|---|
  | 严禁改 `.env`、严禁 `rm -rf` | `pre-tool-check.mjs`（已修复） |
  | 依赖变更必须同步 lock 文件 | gc-scan `lockfile_out_of_sync` |
  | 目标可验证、有边界、3 轮熔断 | `scripts/verify-goal.mjs` 校验 spec |
  | 定期运行 gc-scan | CI 新增 `gc-scan --ci` 步骤 |
  | 交接文档命名、登记索引、写路由摘要 | gc-scan `handover_*` |
  | （新增）文档里引用的路径必须真实存在 | gc-scan `doc_ref_broken` |
  | （新增）根指令不能超过 3 KB | gc-scan `root_over_budget` |
  | harness-mode 技能里的手动步骤 | `scripts/mode.mjs` |

- **里程碑 3：删除和压缩文字**
  - 删除：`harness-start`、`harness-gc`、`verify-goal`、`harness-mode` 四个技能，以及整个 `docs/guides/`（内容已经过时：引用不存在的 Stop hook、`.claude/loops`、`.claude/.harness-state`，还写着“Karpathy 不建议裁剪”）。
  - 压缩：`AGENTS.md` 只保留命令和 5 条判断原则；`handover` / `harness-init` / `tech-review` 三个技能只留步骤本身；去掉 Antigravity 专用的工具名（`write_to_file` 等），也去掉模板里泄露的本机路径。
  - 顺手修的问题：gc-scan 以前把“删除行”里的 `debugger` 也算成调试残留；以前强制要求 `AGENTS.md` 必须包含 Karpathy 的章节名，这条检查已经删掉。
  - 门禁抓到的 bug：`init.mjs` 会把本仓库自己的交接索引原样复制进目标项目，留下指向本仓库文档的失效链接；`upgrade.mjs` 升级时会用模板覆盖用户自己的交接索引。现在 init 只安装空索引，upgrade 不再覆盖它。

| 指标 | 之前 | 之后 |
|---|---|---|
| 每次会话都会加载的根指令（AGENTS.md + CLAUDE.md） | 4420 B | 1378 B |
| 技能描述（同样每次会话都加载） | 1698 B | 681 B |
| 写给 Agent 的文字总量（技能 + 指南 + 根指令） | 47083 B | 9332 B |
| 测试数 | 56 | 99 |

## 3. 涉及文件

- 检查与脚本：[gc-scan.mjs](../../scripts/gc-scan.mjs)、[verify-goal.mjs](../../scripts/verify-goal.mjs)、[mode.mjs](../../scripts/mode.mjs)、[pre-tool-check.mjs](../../.agents/hooks/pre-tool-check.mjs)、[settings.json](../../.claude/settings.json)
- 门禁测试：[hooks.test.mjs](../../tests/hooks.test.mjs)、[self-audit.test.mjs](../../tests/self-audit.test.mjs)（本仓库必须通过自己的 gc-scan），以及 [init.test.mjs](../../tests/init.test.mjs)（全新安装的项目也必须通过）
- 文字：[AGENTS.md](../../AGENTS.md)、[handover SKILL.md](../../.agents/skills/handover/SKILL.md)

## 4. 下一步

- **接手即刻动作**：先 review 本分支的 diff，确认没问题后再决定是否合入 main。
- **待你决定**：
  1. `hotfix` 模式目前没有任何实际效果，原来写的“跳过行数检查”这项功能早就不存在了。是删掉，还是给它补上实际行为？
  2. 这个仓库既是产品本身，又是安装用的模板，所以它自己的 `CLAUDE.md` 也带着【待填写】占位符。要不要把模板拆到单独的目录？
  3. 下一轮：把这次审计的流程固化成 `harness-clean` 技能，用来清洗别人的仓库。
  4. 旧分支 `audit/agent-text-ablation` 里有用的部分已经搬过来了，确认之后可以删掉。
- **避坑提示**：
  - `debug_residue` 检查看的是未提交的 diff，测试用例里故意写的 `console.log` 也会被报告，提交之后就会消失。
  - 只验证了 Claude Code 的 hook 协议，Codex 等其他 Agent 的协议还没验证。
