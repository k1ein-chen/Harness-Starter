/**
 * gc-scan.mjs — Harness Starter GC 扫描器
 *
 * 确定性健康检查，不依赖 AI。外部验证门（Sniff 模式）。
 *
 * 用法: node scripts/gc-scan.mjs [--json] [--ci]
 *
 * 扫描维度（每条 finding 的 detail 都写明「怎么修」）:
 *   1. 根指令 — AGENTS.md/CLAUDE.md 存在、字节预算、占位符
 *   2. Git 状态 — 未提交变更数、调试残留、依赖变更但 lock 文件未同步
 *   3. TODO/FIXME 密度 — 单文件超过 5 处时报告
 *   4. .gitignore 健康 — 关键目录是否被忽略
 *   5. Hook 注册状态 — 必要 Hook 文件存在且已注册
 *   6. Harness 状态 — state.json 有效
 *   7. TypeScript 类型检查 — tsc --noEmit（如存在 tsconfig.json）
 *   8. LSP 配置 — .lsp.json 存在且包含 TypeScript
 *   9. 文档引用漂移 — Markdown 里引用的仓库路径必须真实存在
 *  10. 交接索引 — docs/handovers/ 文档命名、登记到 README、含路由式摘要
 *  11. 仓库专属检查 — 自动加载 scripts/checks/*.mjs（写法见 loadCustomChecks）
 *
 * 另：--inventory 列出所有写给 Agent 的文字及字节数（清洗时的盘点清单）。
 */

import { readFileSync, existsSync, readdirSync, writeFileSync, mkdirSync } from "fs";
import { join, dirname, resolve, relative, basename } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import { execSync } from "child_process";
import { KERNEL_FILES } from "./manifest.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const defaultProjectRoot = resolve(__dirname, "..");

/** 根指令（AGENTS.md + CLAUDE.md）每次会话都进上下文，超过预算就告警 */
export const ROOT_INSTRUCTION_BUDGET = 3072;

const LOCKFILES = ["package-lock.json", "pnpm-lock.yaml", "yarn.lock", "bun.lock", "bun.lockb"];
const DEP_FIELDS = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"];
const SKIP_DIRS = new Set(["node_modules", ".git", ".harness", "dist", "build", "coverage"]);

/** 递归收集 Markdown 文件（跳过依赖与产物目录） */
function collectMarkdown(dir, out = [], depth = 0) {
  if (depth > 6 || !existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) collectMarkdown(full, out, depth + 1);
    else if (entry.name.endsWith(".md")) out.push(full);
  }
  return out;
}

/**
 * 从 Markdown 里提取「看起来是仓库路径」的引用：反引号里的路径 token + 相对链接。
 * 只收含 `/` 的路径；跳过 URL、通配符、占位符、代码块。
 *
 * @param {string} content
 * @returns {string[]}
 */
export function extractPathRefs(content) {
  const refs = new Set();
  const isPathLike = (t) =>
    t.includes("/") && /^\.{0,2}\/?[\w.@-]+(\/[\w.@-]+)*\/?$/.test(t) && !/^[a-z]+:/i.test(t) && !t.startsWith("/");
  const stripCode = content.replace(/```[\s\S]*?```/g, "");
  for (const m of stripCode.matchAll(/`([^`\n]+)`/g)) {
    for (const tok of m[1].split(/\s+/)) {
      const t = tok.replace(/[,;:，。；：)）]+$/, "");
      if (isPathLike(t)) refs.add(t);
    }
  }
  for (const m of stripCode.matchAll(/\]\(([^)\s]+)\)/g)) {
    const t = m[1].split("#")[0];
    if (t && isPathLike(t)) refs.add(t);
  }
  return [...refs];
}

const ALWAYS_LOADED = ["AGENTS.md", "CLAUDE.md", "GEMINI.md", ".cursorrules", ".windsurfrules", ".clinerules", ".github/copilot-instructions.md"];
const HUMAN_DOCS = /^(README|CHANGELOG|LICENSE|CODE_OF_CONDUCT|SECURITY)(\.[\w-]+)?\.md$/i;

/**
 * 盘点仓库里所有写给 Agent 的文字。
 * category: always（每次会话都加载）/ scoped（子目录规则）/ rules（IDE 规则目录）/ on-demand（skill、命令、子 agent）/ docs（架构与规范文档）。
 *
 * @param {string} root
 * @returns {Array<{ path: string, bytes: number, category: string }>}
 */
export function inventoryAgentText(root) {
  const items = [];
  const walk = (dir, depth = 0) => {
    if (depth > 6 || !existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (SKIP_DIRS.has(entry.name)) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full, depth + 1);
        continue;
      }
      if (!entry.isFile()) continue;
      const rel = relative(root, full).replace(/\\/g, "/");
      const name = basename(rel);
      let category = null;
      if (ALWAYS_LOADED.includes(rel)) category = "always";
      else if (["AGENTS.md", "CLAUDE.md", "GEMINI.md"].includes(name)) category = "scoped";
      else if (/^(\.cursor\/rules|\.windsurf\/rules|\.clinerules)\//.test(rel) || name.endsWith(".mdc")) category = "rules";
      else if (/(^|\/)(skills|commands|agents)\//.test(rel) && name.endsWith(".md")) category = "on-demand";
      else if (rel.startsWith("docs/handovers/")) category = null; // 归档记录，不是指令
      else if (name.endsWith(".md") && !HUMAN_DOCS.test(name)) category = "docs";
      if (category) items.push({ path: rel, bytes: Buffer.byteLength(readFileSync(full)), category });
    }
  };
  walk(root);
  const order = ["always", "scoped", "rules", "on-demand", "docs"];
  return items.sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category) || b.bytes - a.bytes);
}

/**
 * 加载仓库专属检查 scripts/checks/*.mjs。每个文件：
 *   export default function (root) { return [{ message, fix, file?, severity? }] }   // 可以是 async
 * 返回空数组 = 通过；severity 默认 warning，要让 CI 失败就用 critical。
 */
async function loadCustomChecks(root, addFinding) {
  const dir = join(root, "scripts", "checks");
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir).filter((f) => f.endsWith(".mjs")).sort()) {
    const id = "custom:" + name.replace(/\.mjs$/, "");
    try {
      const mod = await import(pathToFileURL(join(dir, name)).href);
      const results = (await mod.default(root)) || [];
      for (const r of results) {
        addFinding(id, r.severity || "warning", r.file || "scripts/checks/" + name, r.line || 0, r.message, r.fix ? "修复：" + r.fix : "");
      }
    } catch (e) {
      addFinding("custom_check_error", "warning", "scripts/checks/" + name, 0, "专属检查运行出错: " + e.message, "修复：确认文件 export default 一个接收 root、返回数组的函数");
    }
  }
}

/**
 * 执行一次健康扫描，返回结构化结果。
 *
 * @param {string} [projectRoot] — 项目根目录，默认从脚本位置推导
 * @param {{ json?: boolean, ci?: boolean }} [options] — 输出选项（CLI 用）
 * @returns {{ scanId: string, timestamp: string, summary: { total: number, critical: number, warning: number, info: number }, context: { branch: string, lastCommit: string }, findings: Array }}
 */
export async function scan(projectRoot, options = {}) {
  const root = projectRoot || defaultProjectRoot;

  const run = (cmd, opts = {}) => {
    try {
      return execSync(cmd, {
        cwd: root,
        encoding: "utf-8",
        timeout: 5000,
        stdio: ["pipe", "pipe", "ignore"],
        ...opts,
      }).trim();
    } catch {
      return "";
    }
  };

  const runAllowFail = (cmd) => {
    try {
      return execSync(cmd, {
        cwd: root,
        encoding: "utf-8",
        timeout: 30000,
        stdio: ["pipe", "pipe", "pipe"],
      }).trim();
    } catch (e) {
      return [e.stdout, e.stderr].filter(Boolean).join("\n").trim();
    }
  };

  const findings = [];
  const addFinding = (type, severity, file, line, message, detail) => {
    findings.push({ type, severity, file, line, message, detail, ts: new Date().toISOString() });
  };

  // ── 1. 规则文件完整性 ──────────────────────

  const agentsPath = join(root, "AGENTS.md");
  const claudePath = join(root, "CLAUDE.md");
  const activeRulePath = existsSync(agentsPath) ? agentsPath : existsSync(claudePath) ? claudePath : null;

  if (!activeRulePath) {
    addFinding("missing_file", "critical", "AGENTS.md", 0, "缺少规则文件 (AGENTS.md)", "项目根缺少 AGENTS.md 或 CLAUDE.md");
  } else {
    const content = readFileSync(activeRulePath, "utf-8");
    const lines = content.split("\n");
    const rootBytes = [agentsPath, claudePath]
      .filter((p) => existsSync(p))
      .reduce((n, p) => n + Buffer.byteLength(readFileSync(p, "utf-8")), 0);
    if (rootBytes > ROOT_INSTRUCTION_BUDGET) {
      addFinding(
        "root_over_budget",
        "warning",
        relative(root, activeRulePath),
        0,
        `根指令 ${rootBytes} 字节，超过预算 ${ROOT_INSTRUCTION_BUDGET}`,
        "修复：复述代码的内容直接删；能机器检查的规则改写成 lint/test/hook 后再删；低频流程移进按需加载的 skill"
      );
    }
    const todoLine = lines.findIndex((l) => l.includes("【待填写"));
    if (todoLine !== -1) {
      addFinding("placeholder", "warning", relative(root, activeRulePath), todoLine + 1, "存在未填写占位符", lines[todoLine].trim());
    }
  }

  // ── 2. Git 状态 ────────────────────────────

  const gitRoot = run("git rev-parse --show-toplevel");
  if (gitRoot) {
    const uncommitted = run("git status --short");
    const uncommittedLines = uncommitted.split("\n").filter(Boolean);
    if (uncommittedLines.length > 10) {
      addFinding("many_uncommitted", "info", ".", 0, "大量未提交变更 (" + uncommittedLines.length + " 个文件)", "建议及时提交");
    }
    // 只看新增行；跳过 Harness 内核文件和测试文件（CLI 输出、测试夹具里的 console.log 不是残留）
    const kernelPaths = new Set(KERNEL_FILES.map((f) => f.dest));
    const isExempt = (p) => kernelPaths.has(p) || /(^|\/)(tests?|__tests__)\//.test(p) || /\.(test|spec)\.\w+$/.test(p);
    let currentFile = "";
    const diffContent = (run("git diff --unified=0") + "\n" + run("git diff --cached --unified=0"))
      .split("\n")
      .filter((l) => {
        if (l.startsWith("+++ ")) {
          currentFile = l.replace(/^\+\+\+ (b\/)?/, "").trim();
          return false;
        }
        return l.startsWith("+") && !isExempt(currentFile);
      })
      .join("\n");
    if (/console\.\w+\s*\(/.test(diffContent)) {
      addFinding("debug_residue", "warning", "(diff)", 0, "调试残留: console.log", "变更中包含 console.log");
    }
    if (/\bdebugger\b/.test(diffContent)) {
      addFinding("debug_residue", "warning", "(diff)", 0, "调试残留: debugger", "变更中包含 debugger");
    }

    // 依赖变更必须同步 lock 文件
    const pkgPath = join(root, "package.json");
    const lockfile = LOCKFILES.find((f) => existsSync(join(root, f)));
    const headPkgRaw = existsSync(pkgPath) && lockfile ? run("git show HEAD:package.json") : "";
    if (headPkgRaw) {
      try {
        const headPkg = JSON.parse(headPkgRaw);
        const curPkg = JSON.parse(readFileSync(pkgPath, "utf-8"));
        const depsChanged = DEP_FIELDS.some(
          (k) => JSON.stringify(headPkg[k] || {}) !== JSON.stringify(curPkg[k] || {})
        );
        const lockChanged = uncommittedLines.some((l) => LOCKFILES.some((f) => l.trim().endsWith(f)));
        if (depsChanged && !lockChanged) {
          addFinding(
            "lockfile_out_of_sync",
            "warning",
            "package.json",
            0,
            `依赖已变更但 ${lockfile} 未同步`,
            "修复：运行对应的包管理器安装命令（npm install / pnpm install / yarn），把 lock 文件和 package.json 一起提交"
          );
        }
      } catch {
        /* package.json 解析失败交给其他工具报告 */
      }
    }
  }

  // ── 3. TODO/FIXME 密度 ────────────────────

  const scanDir = (dir, depth = 0) => {
    if (depth > 4 || !existsSync(dir)) return;
    try {
      const entries = readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = join(dir, entry.name);
        if (entry.name.startsWith(".") || entry.name === "node_modules" || entry.name === ".git") continue;
        if (entry.isDirectory()) {
          scanDir(fullPath, depth + 1);
          continue;
        }
        if (!/\.(mjs|js|ts|tsx|jsx|md|json|yaml|yml)$/i.test(entry.name)) continue;
        if (fullPath.endsWith("gc-scan.mjs")) continue;
        const content = readFileSync(fullPath, "utf-8");
        const total = (content.match(/\bTODO\b/g) || []).length + (content.match(/\bFIXME\b/g) || []).length;
        if (total > 5) {
          addFinding("todo_cluster", "info", relative(root, fullPath), 0, "TODO/FIXME 集中 (" + total + " 处)", total + " 处");
        }
      }
    } catch {
      /* skip */
    }
  };
  scanDir(root);

  // ── 4. .gitignore 健康 ─────────────────────

  const gitignorePath = join(root, ".gitignore");
  if (existsSync(gitignorePath)) {
    const giContent = readFileSync(gitignorePath, "utf-8");
    for (const entry of ["node_modules/", ".claude/reviews/", ".harness/"]) {
      if (!giContent.includes(entry) && existsSync(join(root, entry.replace(/\/$/, "")))) {
        addFinding("gitignore_missing", "info", ".gitignore", 0, ".gitignore 建议添加: " + entry, entry + " 存在但未被忽略");
      }
    }
  } else {
    addFinding("missing_file", "warning", ".gitignore", 0, ".gitignore 缺失", "建议创建");
  }

  // ── 5. Hook 注册状态 ──────────────────────

  const hooksDir = existsSync(join(root, ".agents/hooks"))
    ? join(root, ".agents/hooks")
    : existsSync(join(root, ".claude/hooks"))
    ? join(root, ".claude/hooks")
    : null;

  if (hooksDir) {
    const hooksFiles = readdirSync(hooksDir).filter((f) => f.endsWith(".mjs"));
    for (const h of ["pre-tool-check.mjs", "session-context.mjs"]) {
      if (!hooksFiles.includes(h)) {
        addFinding("missing_hook", "critical", relative(root, hooksDir), 0, "缺失 Hook: " + h, "必备安全/上下文 Hook");
      }
    }

    const settingsPath = join(root, ".claude/settings.json");
    if (existsSync(settingsPath)) {
      let settings = null;
      try {
        settings = JSON.parse(readFileSync(settingsPath, "utf-8"));
      } catch {
        addFinding("settings_invalid", "critical", ".claude/settings.json", 0, "settings.json 不是合法 JSON", "修复：删掉注释和尾逗号（Claude Code 只接受严格 JSON，解析失败时所有 hook 都不会生效）");
      }
      const map = {
        "pre-tool-check.mjs": "PreToolUse",
        "post-tool-check.mjs": "PostToolUse",
        "session-context.mjs": "SessionStart",
        "pre-compact.mjs": "PreCompact",
      };
      const optional = new Set(["post-tool-check.mjs", "pre-compact.mjs"]);
      // 标准结构 { matcher?, hooks: [{ command }] }；兼容旧的扁平结构 [{ command }]
      const commandsOf = (ev) =>
        ((settings && settings.hooks && settings.hooks[ev]) || []).flatMap((g) =>
          Array.isArray(g.hooks) ? g.hooks.map((h) => h.command || "") : [g.command || ""]
        );
      for (const h of settings ? hooksFiles : []) {
        const ev = map[h];
        if (!ev) continue;
        if (!commandsOf(ev).some((c) => c.includes(h))) {
          addFinding(
            "hook_not_registered",
            optional.has(h) ? "info" : "warning",
            ".claude/settings.json",
            0,
            (optional.has(h) ? "可选 Hook 未启用: " : "Hook 未注册: ") + h,
            `修复：在 hooks.${ev} 中加入 { "hooks": [{ "type": "command", "command": "node .agents/hooks/${h}" }] }`
          );
        }
      }
    }
  } else {
    addFinding("missing_dir", "info", ".agents/hooks/", 0, "未检测到本地 Hook 目录（底座模式运行）");
  }

  // ── 6. Harness 状态 ────────────────────────

  const statePath = existsSync(join(root, ".harness/state.json"))
    ? join(root, ".harness/state.json")
    : existsSync(join(root, ".claude/.harness-state"))
    ? join(root, ".claude/.harness-state")
    : null;

  if (statePath) {
    try {
      const state = JSON.parse(readFileSync(statePath, "utf-8"));
      if (!state.phase || !state.mode) {
        addFinding("harness_state_invalid", "warning", relative(root, statePath), 0, "state 缺少必要字段", "需要 phase 和 mode");
      }
    } catch {
      addFinding("harness_state_invalid", "warning", relative(root, statePath), 0, "state JSON 解析失败", "文件可能已损坏");
    }
  } else {
    addFinding("missing_file", "info", ".harness/state.json", 0, "Harness 状态文件未初始化", "运行中自动创建");
  }

  // ── 7. TypeScript 类型检查 ────────────────

  if (existsSync(join(root, "tsconfig.json"))) {
    const tscResult = runAllowFail("npx tsc --noEmit");
    const errors = (tscResult.match(/error TS\d+/g) || []).length;
    if (errors > 0) {
      addFinding("tsc_errors", "warning", "(tsc --noEmit)", 0, "类型错误: " + errors + " 个", tscResult.split("\n").slice(0, 5).join("\n"));
    } else if (tscResult && !tscResult.includes("error TS")) {
      addFinding("tsc_pass", "info", "(tsc --noEmit)", 0, "TypeScript 类型检查通过", "无类型错误");
    }
  }

  // ── 8. LSP 配置 ────────────────────────────

  const lspPath = join(root, ".lsp.json");
  if (existsSync(lspPath)) {
    if (!readFileSync(lspPath, "utf-8").includes("typescript-language-server")) {
      addFinding("lsp_config", "info", ".lsp.json", 0, "LSP 未配置 TypeScript", "其他语言服务");
    }
  } else {
    addFinding("missing_file", "warning", ".lsp.json", 0, ".lsp.json 缺失", "LSP 不可用");
  }

  // ── 9. 文档引用漂移 ───────────────────────
  // 顶层目录存在但完整路径不存在 → 视为漂移；顶层目录都不存在 → 视为示例路径，跳过。
  // 已归档的交接文档描述的是当时的状态，引用已删除的路径是正常的，只检查索引 README。
  const archivedHandover = (p) =>
    relative(root, p).replace(/\\/g, "/").startsWith("docs/handovers/") && !p.endsWith("README.md");

  for (const mdPath of collectMarkdown(root).filter((p) => !archivedHandover(p))) {
    const mdDir = dirname(mdPath);
    for (const ref of extractPathRefs(readFileSync(mdPath, "utf-8"))) {
      const clean = ref.replace(/^\.\//, "");
      const explicitRelative = /^\.\.?\//.test(ref);
      const bases = explicitRelative ? [mdDir] : [mdDir, root];
      if (bases.some((b) => existsSync(join(b, clean)))) continue;
      // 显式相对路径（./ ../）一定是真实引用；其余路径只有顶层目录存在时才算漂移
      const top = clean.split("/")[0];
      if (!explicitRelative && !bases.some((b) => existsSync(join(b, top)))) continue;
      addFinding(
        "doc_ref_broken",
        "warning",
        relative(root, mdPath),
        0,
        "文档引用了不存在的路径: " + ref,
        "修复：更新为真实路径；若对应功能已删除，连同这段描述一起删掉"
      );
    }
  }

  // ── 10. 交接索引一致性 ─────────────────────

  const handoversDir = join(root, "docs", "handovers");
  const handoversReadme = join(handoversDir, "README.md");
  if (existsSync(handoversReadme)) {
    const index = readFileSync(handoversReadme, "utf-8");
    const docs = readdirSync(handoversDir).filter((f) => f.endsWith(".md") && f !== "README.md");
    for (const name of docs) {
      const rel = "docs/handovers/" + name;
      if (!/^\d{4}-\d{2}-\d{2}_[\w-]+\.md$/.test(name)) {
        addFinding("handover_bad_name", "warning", rel, 0, "交接文档命名不规范", "修复：重命名为 YYYY-MM-DD_<topic_slug>.md");
      }
      if (!index.includes("(./" + name + ")")) {
        addFinding("handover_not_indexed", "warning", rel, 0, "交接文档未登记到索引", `修复：在 docs/handovers/README.md 归档表顶部插入一行，链接写成 (./${name})`);
      }
      if (!readFileSync(join(handoversDir, name), "utf-8").includes("路由式摘要")) {
        addFinding("handover_no_route_map", "warning", rel, 0, "交接文档缺少「路由式摘要」章节", "修复：加上 `## 🗺️ 路由式摘要` 章节（SessionStart hook 靠它注入断点）");
      }
    }
  }

  // ── 11. 仓库专属检查 ──────────────────────

  await loadCustomChecks(root, addFinding);

  // ── 汇总 ──────────────────────────────────

  const bySeverity = { critical: [], warning: [], info: [] };
  for (const f of findings) bySeverity[f.severity].push(f);

  const branch = gitRoot ? run("git rev-parse --abbrev-ref HEAD") : "n/a";
  const lastCommit = gitRoot ? run("git log -1 --oneline") : "n/a";

  return {
    scanId: "gc-" + Date.now(),
    timestamp: new Date().toISOString(),
    summary: {
      total: findings.length,
      critical: bySeverity.critical.length,
      warning: bySeverity.warning.length,
      info: bySeverity.info.length,
    },
    context: { branch, lastCommit },
    findings,
  };
}

// ═══════════════════════════════════════════════════════════════════
// CLI 入口
// ═══════════════════════════════════════════════════════════════════

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const isJson = process.argv.includes("--json");
  const isCi = process.argv.includes("--ci");

  if (process.argv.includes("--inventory")) {
    const items = inventoryAgentText(defaultProjectRoot);
    if (isJson) {
      process.stdout.write(JSON.stringify(items, null, 2));
    } else {
      console.log("\n=== 写给 Agent 的文字盘点 ===\n");
      for (const i of items) console.log(`  ${i.category.padEnd(10)} ${String(i.bytes).padStart(7)} B  ${i.path}`);
      const sum = (c) => items.filter((i) => !c || i.category === c).reduce((n, i) => n + i.bytes, 0);
      console.log(`\n  合计 ${sum()} B（每次会话都加载的 always: ${sum("always")} B）\n`);
    }
    process.exit(0);
  }

  const result = await scan(defaultProjectRoot);

  if (isJson) {
    process.stdout.write(JSON.stringify(result, null, 2));
  } else {
    console.log("\n=== GC Scan: " + result.scanId + " ===");
    console.log("  分支: " + result.context.branch + "  提交: " + result.context.lastCommit);
    console.log("  总计: " + result.summary.total + "  (" + result.summary.critical + " critical, " + result.summary.warning + " warning, " + result.summary.info + " info)");
    console.log("");
    for (const f of result.findings) {
      const icon = f.severity === "critical" ? "[CRIT]" : f.severity === "warning" ? "[WARN]" : "[INFO]";
      console.log("  " + icon + " " + f.message);
      if (f.file) console.log("      文件: " + f.file + (f.line ? ":" + f.line : ""));
      if (f.detail) console.log("      " + f.detail.slice(0, 120));
      console.log("");
    }
  }

  if (isCi && result.summary.critical > 0) process.exit(1);
}
