/**
 * manifest.mjs — 内核文件清单（init 安装、upgrade 升级共用这一份）
 *
 * src  = 本仓库内的路径；dest = 目标项目里的路径。
 * userOwned = 只在首次安装时写入，之后归用户所有，upgrade 永不覆盖。
 */

export const REPO = "k1ein-chen/Harness-Starter";
export const INSTALL_CMD = `npx github:${REPO}`;
export const SKILL_INSTALL_CMD = `npx skills add ${REPO} --skill harness-clean -g`;

const kernel = (path) => ({ src: path, dest: path, userOwned: false });
const owned = (src, dest = src) => ({ src, dest, userOwned: true });

export const KERNEL_FILES = [
  // 用户所有：首次安装后由用户 / 清洗 Skill 维护
  owned("template/AGENTS.md", "AGENTS.md"),
  owned("template/CLAUDE.md", "CLAUDE.md"),
  owned("template/handovers-README.md", "docs/handovers/README.md"),
  owned(".claude/settings.json"),
  owned(".lsp.json"),
  owned("template/gitignore", ".gitignore"), // npm 打包会丢弃 .gitignore，所以模板里不带点

  // 内核：可随模板升级
  kernel("scripts/manifest.mjs"),
  kernel("scripts/check.mjs"),
  kernel("scripts/gc-scan.mjs"),
  kernel("scripts/verify-goal.mjs"),
  kernel("scripts/mode.mjs"),
  kernel("scripts/upgrade.mjs"),
  kernel(".agents/hooks/pre-tool-check.mjs"),
  kernel(".agents/hooks/session-context.mjs"),
  kernel(".agents/hooks/post-tool-check.mjs"),
  kernel(".agents/hooks/pre-compact.mjs"),
  kernel(".agents/hooks/lib/harness-context.mjs"),
  kernel(".agents/skills/handover/SKILL.md"),
  kernel(".agents/skills/handover/references/adr_template.md"),
  kernel(".agents/skills/handover/references/sop_template.md"),
  kernel(".agents/skills/handover/references/handover_template.md"),
  kernel(".github/workflows/harness-gc.yml"),
];
