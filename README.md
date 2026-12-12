<div align="center">

# Harness Starter

**小内核 + 清洗 Skill** 的 AI Agent 工程脚手架  
把写给 Agent 看的冗长文字规则，变成持续生效的脚本、测试与安全拦截

<p>
  <img src="https://img.shields.io/badge/license-MIT-green" alt="MIT License">
  <img src="https://img.shields.io/badge/agent-Claude%20Code%20%7C%20Codex%20%7C%20Cursor-blue" alt="Multi-Agent">
  <img src="https://img.shields.io/badge/tests-107%20passing-brightgreen" alt="107 tests passing">
</p>

> **核心思路**：自然语言规则是约束 Agent 最不可靠的一层。  
> 先用全局 `harness-clean` Skill 清洗仓库——把能机器检查的规则写成代码、删掉复述与废话、只留一份极简 `AGENTS.md`；再由装进仓库的小内核长期把关。

<br>

https://github.com/k1ein-chen/Harness-Starter

[小红书](https://www.xiaohongshu.com/user/profile/5c63da27000000001202556a)

</div>

---

## 快速开始（两步）

### 第一步：往项目里装入内核

```bash
npx github:k1ein-chen/Harness-Starter                  # 安装到当前目录
npx github:k1ein-chen/Harness-Starter /path/to/project # 安装到指定目录
npx github:k1ein-chen/Harness-Starter --force          # 覆盖已有文件
```

已有文件（例如你原来的 `AGENTS.md`、`.gitignore`）默认跳过不覆盖，交给第二步合并。

### 第二步：装入全局清洗 Skill（每台电脑只需一次）

```bash
npx skills add k1ein-chen/Harness-Starter --skill harness-clean -g
```

然后打开你的项目，对 Agent 说：

```text
帮我用 harness-clean 清洗这个仓库
```

Agent 会先盘点所有写给 AI 的文字、分类出方案，**等你确认后再动手**：把可强制的规则改写成检查（优先接入项目已有的 linter/测试，没有就放进 scripts/checks 目录由 `gc-scan` 自动执行），修掉坏例子，把 `AGENTS.md` 压到 3 KB 以内，最后输出清洗报告。

> 也可顺手安装全局技术方案审查 Skill：`npx skills add k1ein-chen/Harness-Starter --skill tech-review -g`。

---

## 整体流程

```mermaid
flowchart LR
  A["npx github:k1ein-chen/Harness-Starter"] --> B["装入内核<br/>hooks + gc-scan + CI + handover"]
  C["npx skills add ... -g<br/>全局 harness-clean"] --> D["盘点并清洗仓库"]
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
| **静态体检 & CI 门禁** | `scripts/gc-scan.mjs` + `.github/workflows/harness-gc.yml` | 检查根指令预算（3 KB）、lock 文件同步、文档失效引用、交接索引、调试残留、Hook 注册，并自动运行专属检查；每条告警都附修复方法 |
| **安全护栏（Hooks）** | `.agents/hooks/pre-tool-check.mjs` | 拦截改 `.env`、拦截 `rm -rf` / `Remove-Item -Recurse -Force` / `git push --force` |
| **冷启动断点注入** | `.agents/hooks/session-context.mjs` | 新会话自动注入分支状态与最新交接卡摘要 |
| **任务交接（HDD）** | `.agents/skills/handover/SKILL.md` | 收工或阶段完成时沉淀 ADR / SOP / Handover 到 `docs/handovers/` 并维护索引 |
| **目标验收门** | `scripts/verify-goal.mjs` | 用 JSON 定义目标、验证命令和禁改路径，连续 3 次失败自动熔断 |
| **模式切换 & 升级** | `scripts/mode.mjs` / `scripts/upgrade.mjs` | 临时放宽危险命令拦截；只升级内核文件，永不覆盖用户自有的 `AGENTS.md` 等配置 |

> **兼容性说明**：`AGENTS.md`、`gc-scan`、`verify-goal`、`handover` 与 `harness-clean` 适用于所有主流 Agent（Claude Code、Codex、Cursor、Pi 等）；`PreToolUse` / `SessionStart` Hook 目前已按 **Claude Code** 协议实测验证。

---

## 装进用户项目的目录结构

```text
your-project/
├── AGENTS.md                        # 极简根指令（命令 + 机器查不了的判断原则，≤ 3 KB）
├── CLAUDE.md                        # 一行门面：@AGENTS.md
├── .lsp.json                        # LSP 语言服务配置（可选）
├── .gitignore                       # 忽略运行态与备份目录
├── .github/workflows/harness-gc.yml # Push / PR 自动跑 gc-scan --ci
│
├── docs/handovers/
│   └── README.md                    # 交接归档索引（用户自有，升级不覆盖）
│
├── scripts/                         # 纯 Node.js 标准库，零运行时依赖
│   ├── manifest.mjs                 # 内核与用户自有文件清单
│   ├── check.mjs                    # 环境与配置检查
│   ├── gc-scan.mjs                  # 静态体检（含 --inventory / --json / --ci）
│   ├── verify-goal.mjs              # 目标验收门
│   ├── mode.mjs                     # 模式/阶段切换
│   ├── upgrade.mjs                  # 内核升级（支持 --dry-run）
│   └── checks/                      # （按需创建）清洗生成的仓库专属检查 *.mjs
│
├── .agents/
│   ├── hooks/                       # 安全拦截与冷启动注入
│   └── skills/handover/             # 交接技能与 ADR / SOP / Handover 模板
│
└── .claude/
    └── settings.json                # Claude Code Hook 注册配置
```

> 可选 Hook（`post-tool-check.mjs` / `pre-compact.mjs`）默认不启用。要启用，按 `gc-scan` 的 info 提示把 JSON 片段粘贴进 `.claude/settings.json` 即可。

---

## 常用命令

```bash
# 盘点仓库里所有写给 Agent 的文字及字节数
node scripts/gc-scan.mjs --inventory

# 静态健康体检（--json 输出结构化结果，--ci 遇到 critical 非零退出）
node scripts/gc-scan.mjs
node scripts/gc-scan.mjs --ci

# 环境检查
node scripts/check.mjs

# 临时放宽危险命令拦截（.env 保护始终生效）
node scripts/mode.mjs mode tweak
node scripts/mode.mjs mode full

# 升级内核（先预览，不覆盖 AGENTS.md、settings.json、交接索引）
node scripts/upgrade.mjs --dry-run
node scripts/upgrade.mjs
```

---

<div align="center">

[English](README.en.md) · MIT License

</div>
