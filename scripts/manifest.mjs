/**
 * manifest.mjs — 小内核文件清单（仅留在本仓库给 init / 测试用，不装进用户项目）
 *
 * CORE_FILES   = 默认安装的 4 个全 Agent 通用文件
 * CLAUDE_FILES = 加 --claude 参数时额外安装的 3 个 Claude Code Hook 文件
 * userOwned    = 只在首次安装时写入，之后归用户所有，--upgrade 永不覆盖
 */

export const REPO = "k1ein-chen/Harness-Starter";
export const INSTALL_CMD = `npx github:${REPO}`;
export const SKILL_INSTALL_CMD = `npx skills add ${REPO} --skill harness --skill handover -g`;

const kernel = (path) => ({ src: path, dest: path, userOwned: false });
const owned = (src, dest = src) => ({ src, dest, userOwned: true });

export const CORE_FILES = [
  // 用户所有（2 个）
  owned("template/AGENTS.md", "AGENTS.md"),
  owned("template/gitignore", ".gitignore"), // npm 打包会丢弃 .gitignore，所以模板里不带点

  // 通用内核（2 个）
  kernel(".harness/gc-scan.mjs"),
  kernel(".github/workflows/harness-gc.yml"),
];

export const CLAUDE_FILES = [
  // Claude Code 接线板（用户所有）+ 2 个 Hook 脚本（内核）
  owned(".claude/settings.json"),
  kernel(".harness/pre-tool-check.mjs"),
  kernel(".harness/session-context.mjs"),
];

export const ALL_FILES = [...CORE_FILES, ...CLAUDE_FILES];
