/**
 * manifest.mjs — 8 文件小内核清单（仅留在本仓库给 init / 测试用，不装进用户项目）
 *
 * src  = 本仓库内的路径；dest = 目标项目里的路径。
 * userOwned = 只在首次安装时写入，之后归用户所有，--upgrade 永不覆盖。
 */

export const REPO = "k1ein-chen/Harness-Starter";
export const INSTALL_CMD = `npx github:${REPO}`;
export const SKILL_INSTALL_CMD = `npx skills add ${REPO} --skill harness --skill handover -g`;

const kernel = (path) => ({ src: path, dest: path, userOwned: false });
const owned = (src, dest = src) => ({ src, dest, userOwned: true });

export const KERNEL_FILES = [
  // 用户所有（4 个）：首次安装后归用户 / harness 技能维护，--upgrade 永不覆盖
  owned("template/AGENTS.md", "AGENTS.md"),
  owned("template/CLAUDE.md", "CLAUDE.md"),
  owned(".claude/settings.json"),
  owned("template/gitignore", ".gitignore"), // npm 打包会丢弃 .gitignore，所以模板里不带点

  // 内核（4 个）：所有脚手架脚本收进单个 .harness/ 目录，--upgrade 可无损升级
  kernel(".harness/gc-scan.mjs"),
  kernel(".harness/pre-tool-check.mjs"),
  kernel(".harness/session-context.mjs"),
  kernel(".github/workflows/harness-gc.yml"),
];
