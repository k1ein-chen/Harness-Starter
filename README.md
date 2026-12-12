<div align="center">

# Harness Starter

**极简小内核 + 全局清洗 Skill** 的 AI Agent 工程脚手架  
把写给 Agent 看的冗长文字规则，变成持续生效的脚本、测试与安全拦截

<p>
  <img src="https://img.shields.io/badge/license-MIT-green" alt="MIT License">
  <img src="https://img.shields.io/badge/agent-Claude%20Code%20%7C%20Codex%20%7C%20Cursor-blue" alt="Multi-Agent">
  <img src="https://img.shields.io/badge/tests-74%20passing-brightgreen" alt="74 tests passing">
</p>

> **核心思路**：自然语言规则是约束 Agent 最不可靠的一层。  
> 先用全局 `harness-clean` Skill 清洗仓库——把能机器检查的规则写成代码、删掉复述与废话、只留一份极简 `AGENTS.md`；再由装进仓库的 12 文件小内核长期把关。

<br>

https://github.com/k1ein-chen/Harness-Starter

[小红书](https://www.xiaohongshu.com/user/profile/5c63da27000000001202556a)

</div>

---

## 快速开始（两步）

### 第一步：往项目里装入小内核

```bash
npx github:k1ein-chen/Harness-Starter                  # 安装到当前目录
npx github:k1ein-chen/Harness-Starter /path/to/project # 安装到指定目录
npx github:k1ein-chen/Harness-Starter --force          # 覆盖已有文件
```

已有文件（例如你原来的 `AGENTS.md`、`.gitignore`）默认跳过不覆盖，交给第二步合并。

### 第二步：装入全局 Skill（每台电脑只需一次）

```bash
npx skills add k1ein-chen/Harness-Starter --skill harness-clean --skill handover -g
```

然后打开你的项目，对 Agent 说：

```text
帮我用 harness-clean 清洗这个仓库
```

Agent 会先盘点所有写给 AI 的文字、分类出方案，**等你确认后再动手**：把可强制的规则改写成检查（优先接入项目已有的 linter/测试，没有就放进目标项目的 scripts/checks 目录由 `gc-scan` 自动执行），修掉坏例子，把 `AGENTS.md` 压到 3 KB 以内，最后输出清洗报告。

> 可选全局技能：`--skill tech-review`（动手前先核实技术方案是否仍是最佳实践）。

---

## 整体流程

```mermaid
flowchart LR
  A["npx github:k1ein-chen/Harness-Starter"] --> B["装入 12 文件小内核<br/>hooks + gc-scan + CI + 交接索引"]
  C["npx skills add ... -g<br/>全局 harness-clean & handover"] --> D["盘点并清洗仓库"]
  D --> E["删除复述与废话<br/>压短 AGENTS.md"]
  D --> F["生成仓库专属检查"]
  F --> B
  B --> G["日常开发与 CI 持续把关"]
  G -.发现漂移 / 规则超长.-> D
```

## 核心组件

| 模块 | 位置 | 作用 |
|---|---|---|
| **清洗 Skill（全局）** | `skills/harness-clean/SKILL.md` | 盘点 → 分类 → 生成检查并验证生效 → 精简文字 → 输出报告 |
| **交接 Skill（全局）** | `skills/handover/SKILL.md` | 阶段完成或收工时沉淀 Handover / ADR / SOP 到 `docs/handovers/` 并维护索引 |
| **唯一体检 & CI 门禁** | `scripts/gc-scan.mjs` + `.github/workflows/harness-gc.yml` | 检查根指令预算（3 KB）、调试残留、lock 文件同步、Hook 注册、文档失效引用、交接索引，并自动运行专属检查；每条告警都附修复方法 |
| **安全护栏（Hooks）** | `.agents/hooks/pre-tool-check.mjs` | 硬拦截改 `.env`、拦截 `rm -rf` / `Remove-Item -Recurse -Force` / `git push --force` |
| **冷启动断点注入** | `.agents/hooks/session-context.mjs` | 新会话自动注入 Git 分支状态与最新交接卡的路由式摘要 |
| **无损升级** | `scripts/upgrade.mjs` | 只升级内核文件并自动备份，永不覆盖用户自有的 `AGENTS.md`、交接索引等 |

> **兼容性说明**：`AGENTS.md`、`gc-scan`、`harness-clean` 与 `handover` 适用于所有主流 Agent（Claude Code、Codex、Cursor、Pi 等）；`PreToolUse` / `SessionStart` Hook 目前已按 **Claude Code** 协议实测验证。

---

## 装进用户项目的目录结构（共 12 个文件）

```text
your-project/
├── AGENTS.md                        # 极简根指令（命令 + 机器查不了的判断原则，≤ 3 KB）
├── CLAUDE.md                        # 一行门面：@AGENTS.md
├── .gitignore                       # 忽略运行态与升级备份
├── .github/workflows/harness-gc.yml # Push / PR 自动跑 gc-scan --ci
├── docs/handovers/README.md         # 交接归档索引（用户自有，升级不覆盖）
├── .claude/settings.json            # Claude Code Hook 注册配置
├── .agents/hooks/
│   ├── pre-tool-check.mjs           # 安全拦截（.env 与危险命令）
│   ├── session-context.mjs          # 会话冷启动断点注入
│   └── lib/harness-context.mjs      # 共享工具函数
└── scripts/                         # 纯 Node.js 标准库，零运行时依赖
    ├── manifest.mjs                 # 内核与用户自有文件清单
    ├── gc-scan.mjs                  # 唯一体检入口（含 --inventory / --json / --ci）
    ├── upgrade.mjs                  # 内核升级（支持 --dry-run）
    └── checks/                      # （按需创建）清洗生成的仓库专属检查 *.mjs
```

---

## 常用命令

```bash
# 盘点仓库里所有写给 Agent 的文字及字节数
node scripts/gc-scan.mjs --inventory

# 静态健康体检（--json 输出结构化结果，--ci 遇到 critical 非零退出）
node scripts/gc-scan.mjs
node scripts/gc-scan.mjs --ci

# 升级内核（先预览，不覆盖 AGENTS.md、settings.json、交接索引）
node scripts/upgrade.mjs --dry-run
node scripts/upgrade.mjs
```

---

<div align="center">

[English](README.en.md) · MIT License

</div>
