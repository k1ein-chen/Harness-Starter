---
name: harness-clean
description: 清洗并加固当前仓库：盘点所有写给 Agent 的文字（AGENTS.md、CLAUDE.md、IDE 规则、skills、架构文档），能用代码、测试、lint 代替的就替换掉，删除复述代码和已过时的内容，最后留下一份短 AGENTS.md 和持续生效的检查。用户说“清洗 / 整理 / 加固这个仓库”“harness-clean”“给这个仓库装 Harness”时使用。
---

# Harness Clean

原则：文字规则是最不可靠的一层。能机器检查的就写成检查，复述代码的直接删，只把机器查不了的判断留在 AGENTS.md。

## 0. 准备

- 先确认工作区是干净的（`git status -s` 没有输出）；不干净就请用户先提交或暂存。然后新建分支 `harness/clean-<日期>`。
- 仓库里没有 `scripts/gc-scan.mjs` 的，先安装内核：`npx github:k1ein-chen/Harness-Starter`。已有的文件会跳过，不会覆盖。
- 记录基线：项目自己的测试命令的结果，以及 `node scripts/gc-scan.mjs --inventory` 的输出。

## 1. 盘点与分类

逐个读 `--inventory` 列出的文件，把每一条规则或说法拆出来，归入下面四类之一：

| 类 | 判断标准 | 处理 |
|---|---|---|
| 复述 | 代码、配置、类型、package.json 已经表达了；或者描述的东西已经不存在 | 删 |
| 可强制 | 能写成“违反就报错”的检查：导入边界、命名、禁用 API 或依赖、文件位置、必填字段；“提交前要跑测试”这类可以改成 CI 步骤 | 改写成检查，确认生效后再删文字 |
| 判断 | 需要理解意图才能执行：什么时候提问、取舍偏好、业务优先级 | 压缩后留在 AGENTS.md |
| 流程 | 低频、多步骤的操作手册（发布、迁移等） | 移进按需加载的 skill 或 docs，根指令里只留一行指针 |

同时找出仓库里和规则冲突的现存代码（坏例子）。Agent 会照着它们学，要一起处理。

## 2. 出方案，等用户确认（这一步不改任何文件）

给用户一张表：每条规则 → 类别 → 处理方式 → 证据（文件:行号）。“可强制”的写明打算用什么方式实现；坏例子单独列成清单。用户确认之后（可以逐条增删）再动手。

## 3. 写检查（每条都要证明拦得住）

实现位置按这个顺序选：

1. 项目已有的工具：类型系统、已经配置好的 linter（ESLint、ruff 等）规则、已有测试框架里的测试。
2. 都没有的，写成目标仓库 scripts/checks 目录下的 `.mjs` 文件，gc-scan 会自动运行它：

```js
// scripts/checks/ui-no-server.mjs —— 返回空数组表示通过
import { readFileSync } from "fs";
import { join } from "path";
export default function (root) {
  const src = readFileSync(join(root, "src/ui/Button.tsx"), "utf-8");
  return src.includes("/server/")
    ? [{ file: "src/ui/Button.tsx", message: "UI 层直接引用了 server", fix: "改为通过 src/api/ 调用", severity: "warning" }]
    : [];
}
```

要求：
- 报错信息必须写清楚怎么修（`fix` 字段），让 Agent 读到报错就能自己改对。
- 先故意制造一次违规，确认检查会报错；再恢复，确认检查通过。两次结果都写进报告。
- 用户没同意，就不新增依赖。
- 现存的违规要么修掉，要么在报告里列成待办；不要为了让检查通过而放宽检查。

## 4. 精简文字

- 删掉“复述”类和已被检查覆盖的条目。删除用 `git rm`，可以恢复；删之前先确认有价值的内容已经迁走。
- AGENTS.md 只保留：常用命令（测试、构建、`node scripts/gc-scan.mjs --ci`）和“判断”类原则，控制在 3 KB 以内（gc-scan 会检查）。原来 AGENTS.md 里属于这个项目的命令和判断都要保留，不要用模板内容覆盖。
- CLAUDE.md、GEMINI.md 这类文件只写一行 `@AGENTS.md`；不支持导入的工具规则文件（例如 `.cursorrules`），内容合并进 AGENTS.md 后改成指针或删除。
- 在 AGENTS.md 的判断原则里写明：Agent 犯错被纠正时，优先补一条检查，而不是往 AGENTS.md 里加一行。

## 5. 验收（全部满足才算完成）

- 项目自己的测试命令通过，跟第 0 步的基线相比没有新增失败
- `node scripts/gc-scan.mjs --ci` 退出码为 0，并且没有 `doc_ref_broken`、`root_over_budget`
- 每条新检查都有“违规时报错 / 修复后通过”的记录
- `git diff --stat` 里没有超出第 2 步确认范围的改动

连续 3 轮修不好，就停下来向用户汇报。

## 6. 报告

按 `handover` 技能（或在 `docs/handovers/` 下新建 `YYYY-MM-DD_<topic>.md` 写一份带「路由式摘要」的交接文档并登记到 `docs/handovers/README.md`）记录本次清洗：清洗前后的字节数（always 和总量，数据来自 `--inventory`）、每条规则的去向表、新增检查清单及其生效证明、遗留待办。

最后告诉用户两件事：怎么回滚（删掉这个分支即可）；什么时候该再跑一次（gc-scan 报出 `root_over_budget` 或 `doc_ref_broken`，或者 Agent 反复犯同一个错时）。
