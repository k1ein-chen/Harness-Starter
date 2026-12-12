---
name: harness-init
description: 把 Harness Starter 装进当前项目并完成初始化。用户说“初始化 Harness / 安装 Harness Starter / 怎么开始用”时使用。
---

# Harness Init

1. 项目里还没有 `.agents/hooks/` 时先安装：`npx harness-starter`。已存在的文件会跳过，不会覆盖。
2. 运行 `node scripts/check.mjs`，逐项修掉 ❌。
3. 填写 `CLAUDE.md` 里的【待填写】占位符（用途、技术栈、测试命令）。能从 package.json、pyproject.toml 等文件推断的就自己推断，推断不出来再问用户。
4. 运行 `node scripts/gc-scan.mjs`，按每条 finding 里写的修复方法处理 warning。
5. 向用户说明：哪些 hook 已经生效，还有哪些事需要他手动处理。
