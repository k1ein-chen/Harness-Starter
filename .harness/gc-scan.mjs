/**
 * .harness/gc-scan.mjs — Harness Starter 唯一健康体检与门禁入口
 *
 * 确定性检查，零运行时依赖，每条 finding 都写明「怎么修」。
 *
 * 用法:
 *   node .harness/gc-scan.mjs [--json] [--ci]
 *   node .harness/gc-scan.mjs --inventory [--json]
 *
 * 扫描维度:
 *   1. 根指令 — AGENTS.md / CLAUDE.md 存在、字节预算（≤ 3 KB）、无占位符
 *   2. Git 状态 — 未提交变更数、业务代码调试残留、依赖变更但 lock 文件未同步
 *   3. .gitignore 健康 — 存在、不误忽略整个 .harness/、忽略关键临时目录
 *   4. Hook 注册 — 核心 Hook 文件存在，settings.json 为严格 JSON 且已注册
 *   5. 文档引用漂移 — Markdown 引用的仓库路径必须真实存在
 *   6. 交接索引 — docs/handovers/ 文档命名、登记到 README、含「路由式摘要」
 *   7. 仓库专属检查 — 自动加载 .harness/checks/*.mjs
 */

import { readFileSync, existsSync, readdirSync } from "fs";
import { join, dirname, resolve, relative, basename } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import { execSync } from "child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const defaultProjectRoot = resolve(__dirname, "..");

/** 根指令（AGENTS.md + CLAUDE.md）每次会话都进上下文，超过预算就告警 */
export const ROOT_INSTRUCTION_BUDGET = 3072;

const LOCKFILES = ["package-lock.json", "pnpm-lock.yaml", "yarn.lock", "bun.lock", "bun.lockb"];
const DEP_FIELDS = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"];
const SKIP_DIRS = new Set(["node_modules", ".git", ".harness", "dist", "build", "coverage"]);
const ALWAYS_LOADED = ["AGENTS.md", "CLAUDE.md", "GEMINI.md", ".cursorrules", ".windsurfrules", ".clinerules", ".github/copilot-instructions.md"];
const HUMAN_DOCS = /^(README|CHANGELOG|LICENSE|CODE_OF_CONDUCT|SECURITY)(\.[\w-]+)?\.md$/i;

const isIgnoredRuntimeDir = (dir, name) => (name === "loops" || name === "reviews") && basename(dir) === ".claude";

function collectMarkdown(dir, out = [], depth = 0) {
  if (depth > 6 || !existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name) || isIgnoredRuntimeDir(dir, entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) collectMarkdown(full, out, depth + 1);
    else if (entry.name.endsWith(".md")) out.push(full);
  }
  return out;
}

/**
 * 从 Markdown 提取「看起来是仓库路径」的引用（反引号路径 token + 相对链接）。
 * 只收含 `/` 的相对路径；跳过代码块、URL、斜杠命令、通配符、占位符。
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

/**
 * 盘点仓库里所有写给 Agent 的文字。
 * category: always / scoped / rules / on-demand / docs
 */
export function inventoryAgentText(root) {
  const items = [];
  const walk = (dir, depth = 0) => {
    if (depth > 6 || !existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (SKIP_DIRS.has(entry.name) || isIgnoredRuntimeDir(dir, entry.name)) continue;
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
      else if (rel.startsWith("docs/handovers/")) category = null;
      else if (name.endsWith(".md") && !HUMAN_DOCS.test(name)) category = "docs";
      if (category) items.push({ path: rel, bytes: Buffer.byteLength(readFileSync(full)), category });
    }
  };
  walk(root);
  const order = ["always", "scoped", "rules", "on-demand", "docs"];
  return items.sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category) || b.bytes - a.bytes);
}

/**
 * 加载仓库专属检查 .harness/checks/*.mjs。
 * 每个文件 export default (root) => [{ message, fix, file?, line?, severity? }]（支持 async）。
 */
async function loadCustomChecks(root, addFinding) {
  const dir = join(root, ".harness", "checks");
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir).filter((f) => f.endsWith(".mjs")).sort()) {
    const id = "custom:" + name.replace(/\.mjs$/, "");
    try {
      const mod = await import(pathToFileURL(join(dir, name)).href);
      const results = (await mod.default(root)) || [];
      for (const r of results) {
        addFinding(id, r.severity || "warning", r.file || ".harness/checks/" + name, r.line || 0, r.message, r.fix ? "修复：" + r.fix : "");
      }
    } catch (e) {
      addFinding("custom_check_error", "warning", ".harness/checks/" + name, 0, "专属检查运行出错: " + e.message, "修复：确认文件 export default 一个接收 root、返回数组的函数");
    }
  }
}

/**
 * 执行健康扫描，返回结构化结果。
 */
export async function scan(projectRoot) {
  const root = projectRoot || defaultProjectRoot;

  const run = (cmd) => {
    try {
      return execSync(cmd, { cwd: root, encoding: "utf-8", timeout: 5000, stdio: ["pipe", "pipe", "ignore"] }).trim();
    } catch {
      return "";
    }
  };

  const findings = [];
  const addFinding = (type, severity, file, line, message, detail) => {
    findings.push({ type, severity, file, line, message, detail, ts: new Date().toISOString() });
  };

  // ── 1. 根指令 ──────────────────────────────

  const agentsPath = join(root, "AGENTS.md");
  const claudePath = join(root, "CLAUDE.md");
  const activeRulePath = existsSync(agentsPath) ? agentsPath : existsSync(claudePath) ? claudePath : null;

  if (!activeRulePath) {
    addFinding("missing_file", "critical", "AGENTS.md", 0, "缺少规则文件 (AGENTS.md)", "修复：在项目根目录创建 AGENTS.md，或运行 npx github:k1ein-chen/Harness-Starter");
  } else {
    const existingRoots = [agentsPath, claudePath].filter((p) => existsSync(p));
    const rootBytes = existingRoots.reduce((n, p) => n + Buffer.byteLength(readFileSync(p, "utf-8")), 0);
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
    for (const p of existingRoots) {
      const lines = readFileSync(p, "utf-8").split("\n");
      const todoLine = lines.findIndex((l) => l.includes("【待填写"));
      if (todoLine !== -1) {
        addFinding("placeholder", "warning", relative(root, p), todoLine + 1, "存在未填写占位符", lines[todoLine].trim());
      }
    }
  }

  // ── 2. Git 状态 ────────────────────────────

  const gitRoot = run("git rev-parse --show-toplevel");
  if (gitRoot) {
    const uncommittedLines = run("git status --short").split("\n").filter(Boolean);
    if (uncommittedLines.length > 10) {
      addFinding("many_uncommitted", "info", ".", 0, `大量未提交变更 (${uncommittedLines.length} 个文件)`, "建议分批及时提交");
    }

    // 只看业务代码新增行（跳过 .harness/ 脚本、安装器与测试文件）
    const isExempt = (p) =>
      p.startsWith(".harness/") || p === "scripts/init.mjs" || /(^|\/)(tests?|__tests__)\//.test(p) || /\.(test|spec)\.\w+$/.test(p);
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
      addFinding("debug_residue", "warning", "(diff)", 0, "调试残留: console.log", "修复：清理新增代码中的调试打印语句");
    }
    if (/\bdebugger\b/.test(diffContent)) {
      addFinding("debug_residue", "warning", "(diff)", 0, "调试残留: debugger", "修复：移除新增代码中的 debugger 断点");
    }

    // 依赖变更必须同步 lock 文件
    const pkgPath = join(root, "package.json");
    const lockfile = LOCKFILES.find((f) => existsSync(join(root, f)));
    const headPkgRaw = existsSync(pkgPath) && lockfile ? run("git show HEAD:package.json") : "";
    if (headPkgRaw) {
      try {
        const headPkg = JSON.parse(headPkgRaw);
        const curPkg = JSON.parse(readFileSync(pkgPath, "utf-8"));
        const depsChanged = DEP_FIELDS.some((k) => JSON.stringify(headPkg[k] || {}) !== JSON.stringify(curPkg[k] || {}));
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

  // ── 3. .gitignore 健康 ─────────────────────

  const gitignorePath = join(root, ".gitignore");
  if (existsSync(gitignorePath)) {
    const giLines = readFileSync(gitignorePath, "utf-8").split(/\r?\n/).map((l) => l.trim());
    if (giLines.some((l) => l === ".harness" || l === ".harness/")) {
      addFinding(
        "gitignore_blocks_harness",
        "warning",
        ".gitignore",
        0,
        ".gitignore 忽略了整个 .harness/ 目录",
        "修复：改为只忽略 .harness/.upgrade-backups/，否则 .harness/gc-scan.mjs 无法提交到 Git，CI 会找不到脚本"
      );
    }
    const giContent = giLines.join("\n");
    for (const entry of ["node_modules/", ".harness/.upgrade-backups/"]) {
      if (!giContent.includes(entry) && existsSync(join(root, entry.replace(/\/$/, "")))) {
        addFinding("gitignore_missing", "info", ".gitignore", 0, ".gitignore 建议添加: " + entry, entry + " 存在但未被忽略");
      }
    }
  } else {
    addFinding("missing_file", "warning", ".gitignore", 0, ".gitignore 缺失", "修复：创建 .gitignore 忽略依赖与临时目录");
  }

  // ── 4. Claude Code Hook 注册状态（仅启用了 --claude 时检查）──

  const harnessDir = join(root, ".harness");
  const settingsPath = join(root, ".claude", "settings.json");
  const harnessFiles = existsSync(harnessDir) ? readdirSync(harnessDir).filter((f) => f.endsWith(".mjs")) : [];
  const required = { "pre-tool-check.mjs": "PreToolUse", "session-context.mjs": "SessionStart" };
  const claudeHooksEnabled = existsSync(settingsPath) || Object.keys(required).some((h) => harnessFiles.includes(h));

  if (claudeHooksEnabled) {
    for (const h of Object.keys(required)) {
      if (!harnessFiles.includes(h)) {
        addFinding("missing_hook", "critical", ".harness", 0, "缺失 Hook: " + h, "修复：运行 npx github:k1ein-chen/Harness-Starter --claude --upgrade 补回核心 Hook");
      }
    }

    if (existsSync(settingsPath)) {
      let settings = null;
      try {
        settings = JSON.parse(readFileSync(settingsPath, "utf-8"));
      } catch {
        addFinding("settings_invalid", "critical", ".claude/settings.json", 0, "settings.json 不是合法 JSON", "修复：删掉注释和尾逗号（Claude Code 只接受严格 JSON，解析失败时所有 hook 都不会生效）");
      }
      const commandsOf = (ev) =>
        ((settings && settings.hooks && settings.hooks[ev]) || []).flatMap((g) =>
          Array.isArray(g.hooks) ? g.hooks.map((h) => h.command || "") : [g.command || ""]
        );
      for (const [h, ev] of settings ? Object.entries(required) : []) {
        if (!commandsOf(ev).some((c) => c.includes(h))) {
          addFinding(
            "hook_not_registered",
            "warning",
            ".claude/settings.json",
            0,
            "Hook 未注册: " + h,
            `修复：在 hooks.${ev} 中加入 { "hooks": [{ "type": "command", "command": "node .harness/${h}" }] }`
          );
        }
      }
    }
  }

  // ── 5. 文档引用漂移 ───────────────────────

  const archivedHandover = (p) =>
    relative(root, p).replace(/\\/g, "/").startsWith("docs/handovers/") && !p.endsWith("README.md");

  for (const mdPath of collectMarkdown(root).filter((p) => !archivedHandover(p))) {
    const mdDir = dirname(mdPath);
    for (const ref of extractPathRefs(readFileSync(mdPath, "utf-8"))) {
      const clean = ref.replace(/^\.\//, "");
      const explicitRelative = /^\.\.?\//.test(ref);
      const bases = explicitRelative ? [mdDir] : [mdDir, root];
      if (bases.some((b) => existsSync(join(b, clean)))) continue;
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

  // ── 6. 交接索引一致性 ─────────────────────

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

  // ── 7. 仓库专属检查 ──────────────────────

  await loadCustomChecks(root, addFinding);

  // ── 汇总 ──────────────────────────────────

  const bySeverity = { critical: [], warning: [], info: [] };
  for (const f of findings) bySeverity[f.severity].push(f);

  return {
    scanId: "gc-" + Date.now(),
    timestamp: new Date().toISOString(),
    summary: {
      total: findings.length,
      critical: bySeverity.critical.length,
      warning: bySeverity.warning.length,
      info: bySeverity.info.length,
    },
    context: {
      branch: gitRoot ? run("git rev-parse --abbrev-ref HEAD") : "n/a",
      lastCommit: gitRoot ? run("git log -1 --oneline") : "n/a",
    },
    findings,
  };
}

// ═══════════════════════════════════════════════════════════════════
// CLI 入口
// ═══════════════════════════════════════════════════════════════════

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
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
    console.log(`  总计: ${result.summary.total}  (${result.summary.critical} critical, ${result.summary.warning} warning, ${result.summary.info} info)`);
    console.log("");
    for (const f of result.findings) {
      const icon = f.severity === "critical" ? "[CRIT]" : f.severity === "warning" ? "[WARN]" : "[INFO]";
      console.log("  " + icon + " " + f.message);
      if (f.file) console.log("      文件: " + f.file + (f.line ? ":" + f.line : ""));
      if (f.detail) console.log("      " + f.detail.slice(0, 140));
      console.log("");
    }
  }

  if (isCi && result.summary.critical > 0) process.exit(1);
}
