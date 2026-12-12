/**
 * SessionStart Hook — 会话冷启动上下文注入
 *
 * 读取当前 Git 状态与最新一条交接卡的路由摘要；空仓时安静降级。
 */

import { join, dirname } from "path";
import { fileURLToPath } from "url";
import {
  getGitContext,
  getLatestHandoverSummary,
  getClaudeMdStatus,
} from "./lib/harness-context.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, "../..");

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
  lines.push(`⚠️ ${claude.file} 还有【待填写】占位符，建议先完善或运行 harness-clean`);
}

lines.push("------------------------");
process.stdout.write(lines.join("\n"));
