/**
 * harness-context.mjs — 钩子共享的上下文读取工具
 *
 * 纯 Node.js 标准库实现；所有函数在文件或 git 缺失时返回 null，不抛出未捕获异常。
 */

import { execSync } from "child_process";
import { existsSync, readFileSync } from "fs";
import { join } from "path";

const run = (cmd, projectRoot, timeout = 3000) => {
  try {
    return execSync(cmd, {
      cwd: projectRoot,
      encoding: "utf-8",
      timeout,
      stdio: ["pipe", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
};

/** 获取 Harness 相关标准路径 */
export function getHarnessPaths(projectRoot) {
  const harnessDir = join(projectRoot, ".harness");
  return {
    root: projectRoot,
    harnessDir,
    versionFile: join(harnessDir, "version.json"),
    handoversDir: join(projectRoot, "docs", "handovers"),
    handoversReadme: join(projectRoot, "docs", "handovers", "README.md"),
    agentsDir: join(projectRoot, ".agents"),
    claudeDir: join(projectRoot, ".claude"),
  };
}

/**
 * 获取 Git 上下文
 * @returns {{ branch: string, status: string, changedFiles: string[], lastCommit: string } | null}
 */
export function getGitContext(projectRoot) {
  if (!run("git rev-parse --show-toplevel", projectRoot)) return null;

  const branch = run("git rev-parse --abbrev-ref HEAD", projectRoot) || "unknown";
  const status = run("git status --short", projectRoot);
  const changedFiles = status.split("\n").filter(Boolean).map((l) => l.trim());
  const lastCommit = run("git log -1 --oneline", projectRoot);

  return { branch, status, changedFiles, lastCommit };
}

/**
 * 读取最新交接卡摘要（空仓或无记录时返回 null）
 * @returns {{ date: string, title: string, summary: string, routeMap: string[] } | null}
 */
export function getLatestHandoverSummary(projectRoot) {
  const paths = getHarnessPaths(projectRoot);
  if (!existsSync(paths.handoversReadme)) return null;

  try {
    const lines = readFileSync(paths.handoversReadme, "utf-8").split("\n");
    const headerIdx = lines.findIndex((l) => l.includes("| :---") || l.includes("|:---"));
    if (headerIdx === -1) return null;

    const rows = lines
      .slice(headerIdx + 1)
      .map((l) => l.trim())
      .filter((l) => l.startsWith("|") && !l.includes("文档索引"));
    if (rows.length === 0) return null;

    const cols = rows[0].split("|").map((c) => c.trim()).filter(Boolean);
    if (cols.length < 3) return null;

    const [date, titleCol, summary] = cols;
    const matchLink = titleCol.match(/\[(.*?)\]\(\.\/(.*?)\)/);
    const title = matchLink ? matchLink[1] : titleCol;
    const docRelPath = matchLink ? matchLink[2] : null;

    const routeMap = [];
    if (docRelPath) {
      const fullDocPath = join(paths.handoversDir, docRelPath);
      if (existsSync(fullDocPath)) {
        const docContent = readFileSync(fullDocPath, "utf-8");
        const sectionMatch = docContent.split("## 🗺️ 路由式摘要")[1] || docContent.split("## 路由式摘要")[1];
        if (sectionMatch) {
          const sectionContent = sectionMatch.split("\n## ")[0] || "";
          const points = sectionContent
            .split("\n")
            .map((l) => l.trim())
            .filter((l) => l.startsWith("- "));
          routeMap.push(...points.slice(0, 5));
        }
      }
    }

    return { date, title, summary, routeMap };
  } catch {
    return null;
  }
}

/**
 * 检查 CLAUDE.md / AGENTS.md 占位符状态
 * @returns {{ exists: boolean, hasPlaceholders: boolean, file: string }}
 */
export function getClaudeMdStatus(projectRoot) {
  const existing = ["CLAUDE.md", "AGENTS.md"].filter((f) => existsSync(join(projectRoot, f)));
  if (existing.length === 0) return { exists: false, hasPlaceholders: false, file: "" };

  const withPlaceholder = existing.find((f) => readFileSync(join(projectRoot, f), "utf-8").includes("【待填写"));
  return {
    exists: true,
    hasPlaceholders: Boolean(withPlaceholder),
    file: withPlaceholder || existing[0],
  };
}
