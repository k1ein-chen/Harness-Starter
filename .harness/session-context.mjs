/**
 * SessionStart Hook — 会话冷启动上下文注入
 *
 * 读取当前 Git 状态与最新一条交接卡的路由摘要；空仓或无交接记录时安静降级。
 */

import { execSync } from "child_process";
import { existsSync, readFileSync } from "fs";
import { join, dirname, resolve } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const defaultProjectRoot = join(__dirname, "..");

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
  const handoversDir = join(projectRoot, "docs", "handovers");
  const readmePath = join(handoversDir, "README.md");
  if (!existsSync(readmePath)) return null;

  try {
    const lines = readFileSync(readmePath, "utf-8").split("\n");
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
      const fullDocPath = join(handoversDir, docRelPath);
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

/** 生成 SessionStart 输出文本 */
export function buildSessionContext(projectRoot = defaultProjectRoot) {
  const lines = ["--- SessionStart Hook ---"];

  const git = getGitContext(projectRoot);
  if (git) {
    lines.push("分支: " + git.branch);
    lines.push(git.changedFiles.length > 0 ? `未提交变更: ${git.changedFiles.length} 个文件` : "工作区: 干净");
  } else {
    lines.push("分支: （非 git 目录）");
  }

  const handover = getLatestHandoverSummary(projectRoot);
  if (handover) {
    lines.push("---");
    lines.push(`最新交接断点 [${handover.date}]: ${handover.title}`);
    if (handover.summary) lines.push("摘要: " + handover.summary);
    if (handover.routeMap.length > 0) {
      lines.push("路由导引:");
      for (const r of handover.routeMap) lines.push("  " + r);
    }
  } else {
    lines.push("---");
    lines.push("交接状态: 尚无交接卡（收工时可用 handover 技能归档到 docs/handovers/）");
  }

  const claude = getClaudeMdStatus(projectRoot);
  if (claude.exists && claude.hasPlaceholders) {
    lines.push("---");
    lines.push(`⚠️ ${claude.file} 还有【待填写】占位符，建议先完善或运行 harness 技能`);
  }

  lines.push("------------------------");
  return lines.join("\n");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.stdout.write(buildSessionContext(defaultProjectRoot));
}
