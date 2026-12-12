/**
 * PreToolUse Hook — 硬拦截敏感文件修改与危险命令
 *
 * 协议：stdin = { tool_name, tool_input }（兼容旧 { tool, input }）；拦截 = stderr + exit 2。
 * 临时放行危险命令：单次设置 HARNESS_ALLOW_DANGEROUS=1（.env 保护始终生效）。
 */

import { readFileSync } from "fs";
import { join, dirname, resolve } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, "../..");

const input = readFileSync(0, "utf-8").trim();
if (!input) process.exit(0);

let call;
try {
  call = JSON.parse(input);
} catch {
  process.exit(0);
}

const tool = call.tool_name || call.tool || "";
const args = call.tool_input || call.input || {};
const filePath = args.file_path || args.notebook_path || args.path || "";

const block = (reason) => {
  process.stderr.write(reason + "\n");
  process.exit(2);
};

// 1. 始终拦截直接修改 .env / .env.local
const PROTECTED_FILES = [/(^|\/|\\)\.env$/, /(^|\/|\\)\.env\.local$/];
if (["Write", "Edit", "MultiEdit", "NotebookEdit"].includes(tool) && filePath) {
  const fullPath = resolve(projectRoot, filePath);
  if (PROTECTED_FILES.some((p) => p.test(fullPath))) {
    block(`🔒 安全拦截：禁止直接修改 ${filePath}。\n   → 修复方式：把需要的配置项告诉用户，由用户手动编辑此文件。`);
  }
}

// 2. 拦截高危命令（单次设置 HARNESS_ALLOW_DANGEROUS=1 可放行）
if (process.env.HARNESS_ALLOW_DANGEROUS !== "1" && (tool === "Bash" || tool === "PowerShell")) {
  const DANGEROUS_COMMANDS = [
    { pattern: /\brm\s+-[a-zA-Z]*(r[a-zA-Z]*f|f[a-zA-Z]*r)/, label: "rm -rf", alt: "使用 trash <file> 或 git rm <file>" },
    { pattern: /\bRemove-Item\b(?=.*-Recurse)(?=.*-Force)/i, label: "Remove-Item -Recurse -Force", alt: "使用 git rm <file> 或移到回收站" },
    { pattern: /\bgit\s+push\b.*(--force(?!-with-lease)|\s-f\b)/, label: "git push --force", alt: "使用 git push --force-with-lease" },
  ];
  const matched = DANGEROUS_COMMANDS.find((d) => d.pattern.test(args.command || ""));
  if (matched) {
    block(
      `⚠️ 安全拦截：${matched.label} 被禁用\n   → 替代方案：${matched.alt}\n   → 如确需执行，请由用户在终端手动运行`
    );
  }
}

process.exit(0);
