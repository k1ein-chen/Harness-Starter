import { readFileSync } from "fs";
import { join, dirname, resolve } from "path";
import { fileURLToPath } from "url";
import { getHarnessState } from "./lib/harness-context.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, "../..");

// 读取 Harness 状态
const harnessState = getHarnessState(projectRoot) || { phase: "build", mode: "full" };
const isTweak = harnessState.mode === "tweak";
const isDesign = harnessState.phase === "design";

const input = readFileSync(0, "utf-8").trim();
if (!input) process.exit(0);

let call;
try {
  call = JSON.parse(input);
} catch {
  process.exit(0);
}

// Claude Code 协议：{ tool_name, tool_input }；兼容旧格式 { tool, input }
const tool = call.tool_name || call.tool || "";
const args = call.tool_input || call.input || {};
const filePath = args.file_path || args.notebook_path || args.path || "";

// 拦截 = reason 写 stderr + exit 2（Claude Code 会把 stderr 回传给 Agent）
const block = (reason) => {
  process.stderr.write(reason + "\n");
  process.exit(2);
};

// 1. 硬拦截：禁止 AI 直接修改 .env 文件（所有模式均生效）
const PROTECTED_FILES = [/(^|\/|\\)\.env$/, /(^|\/|\\)\.env\.local$/];

if (["Write", "Edit", "MultiEdit", "NotebookEdit"].includes(tool) && filePath) {
  const fullPath = resolve(projectRoot, filePath);
  if (PROTECTED_FILES.some((p) => p.test(fullPath))) {
    block(`🔒 安全拦截：禁止直接修改 ${filePath}。\n   → 修复方式：把需要的配置项告诉用户，由用户手动编辑此文件。`);
  }
}

// 2. 危险命令拦截（tweak/design 模式下放行）
if (!isTweak && !isDesign) {
  const DANGEROUS_COMMANDS = [
    { pattern: /\brm\s+-[a-zA-Z]*(r[a-zA-Z]*f|f[a-zA-Z]*r)/, label: "rm -rf", alt: "使用 trash <file> 或 git rm <file>" },
    { pattern: /\bRemove-Item\b(?=.*-Recurse)(?=.*-Force)/i, label: "Remove-Item -Recurse -Force", alt: "使用 git rm <file> 或移到回收站" },
    { pattern: /\bgit\s+push\b.*(--force(?!-with-lease)|\s-f\b)/, label: "git push --force", alt: "使用 git push --force-with-lease" },
  ];
  if (tool === "Bash" || tool === "PowerShell") {
    const matched = DANGEROUS_COMMANDS.find((d) => d.pattern.test(args.command || ""));
    if (matched) {
      block(
        `⚠️ 安全拦截：${matched.label} 被禁用\n   → 替代方案：${matched.alt}\n   → 如需强制执行，请在终端手动输入命令\n   → 当前模式=${harnessState.mode}，运行 node scripts/mode.mjs mode tweak 可放行`
      );
    }
  }
}

process.exit(0);
