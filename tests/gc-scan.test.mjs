/**
 * tests/gc-scan.test.mjs — gc-scan.mjs 测试
 *
 * 覆盖全部 8 个扫描维度、JSON 输出格式、CI 退出逻辑。
 * 使用 createVirtualProject 为纯文件系统维度创建虚拟项目；
 * 对 git/tsc 维度 mock child_process.execSync。
 */

import { describe, it, expect, vi } from "vitest";
import { scan, inventoryAgentText } from "../.harness/gc-scan.mjs";
import { createVirtualProject, Fixtures } from "./setup.mjs";

const mockExecResults = globalThis.__gcMockExecResults || (globalThis.__gcMockExecResults = {});

vi.mock("child_process", () => ({
  execSync: (cmd, opts) => {
    const cmdStr = String(cmd);
    const results = globalThis.__gcMockExecResults || {};
    for (const [pattern, result] of Object.entries(results)) {
      if (cmdStr.includes(pattern)) {
        if (result instanceof Error) throw result;
        return opts && opts.encoding ? String(result) : Buffer.from(String(result));
      }
    }
    return opts && opts.encoding ? "" : Buffer.from("");
  },
}));

function setMockGit(overrides = {}) {
  Object.assign(mockExecResults, {
    "rev-parse --show-toplevel": "/fake/project",
    "rev-parse --abbrev-ref HEAD": overrides.branch || "main",
    "status --short": overrides.status || "",
    "diff --unified=0": overrides.diff || "",
    "diff --cached --unified=0": overrides.stagedDiff || "",
    "log -1 --oneline": overrides.lastCommit || "abc1234 Initial commit",
  });
  for (const [k, v] of Object.entries(overrides)) {
    if (!["branch", "status", "diff", "stagedDiff", "lastCommit"].includes(k)) {
      mockExecResults[k] = v;
    }
  }
}

// ── Dimension 1: 规则文件完整性 ──

describe("gc-scan: Dimension 1 — 规则文件完整性", () => {
  it("检测缺失的规则文件 → critical", async () => {
    const { projectRoot, cleanup } = createVirtualProject({
      ".claude/settings.json": Fixtures.minimalSettingsJson,
      ".agents/hooks/pre-tool-check.mjs": "// stub",
    });
    setMockGit();
    const result = await scan(projectRoot);
    const f = result.findings.find((f) => f.type === "missing_file" && f.file === "AGENTS.md");
    expect(f).toBeDefined();
    expect(f.severity).toBe("critical");
    cleanup();
  });

  it("根指令超过字节预算 → warning（附修复指南）", async () => {
    const { projectRoot, cleanup } = createVirtualProject({
      "AGENTS.md": "# rules\n" + "- 不要做 X\n".repeat(400),
      ".claude/settings.json": Fixtures.minimalSettingsJson,
      ".agents/hooks/pre-tool-check.mjs": "// stub",
    });
    setMockGit();
    const result = await scan(projectRoot);
    const f = result.findings.find((f) => f.type === "root_over_budget");
    expect(f).toBeDefined();
    expect(f.severity).toBe("warning");
    expect(f.detail).toContain("修复");
    cleanup();
  });

  it("短小的 AGENTS.md → 不再要求固定章节", async () => {
    const { projectRoot, cleanup } = createVirtualProject({
      "AGENTS.md": "# Just a title\nNo rules here.",
      ".claude/settings.json": Fixtures.minimalSettingsJson,
      ".agents/hooks/pre-tool-check.mjs": "// stub",
    });
    setMockGit();
    const result = await scan(projectRoot);
    expect(result.findings.filter((f) => f.file === "AGENTS.md")).toHaveLength(0);
    cleanup();
  });

  it("完整 AGENTS.md → 无警告", async () => {
    const { projectRoot, cleanup } = createVirtualProject({
      "AGENTS.md": Fixtures.completeAgentsMd,
      ".claude/settings.json": Fixtures.minimalSettingsJson,
      ".agents/hooks/pre-tool-check.mjs": "// stub",
    });
    setMockGit();
    const result = await scan(projectRoot);
    const findings = result.findings.filter((f) => f.file === "AGENTS.md");
    expect(findings).toHaveLength(0);
    cleanup();
  });
});

// ── Dimension 2: Git 状态 ──

describe("gc-scan: Dimension 2 — Git 状态", () => {
  it("大量未提交变更 → info", async () => {
    const manyFiles = Array.from({ length: 15 }, (_, i) => ` M file${i}.ts`).join("\n");
    const { projectRoot, cleanup } = createVirtualProject({
      "AGENTS.md": Fixtures.completeAgentsMd,
      ".claude/settings.json": Fixtures.minimalSettingsJson,
      ".agents/hooks/pre-tool-check.mjs": "// stub",
    });
    setMockGit({ status: manyFiles });
    const result = await scan(projectRoot);
    const f = result.findings.find((f) => f.type === "many_uncommitted");
    expect(f).toBeDefined();
    expect(f.severity).toBe("info");
    cleanup();
  });

  it("调试残留 console.log → warning", async () => {
    const { projectRoot, cleanup } = createVirtualProject({
      "AGENTS.md": Fixtures.completeAgentsMd,
      ".claude/settings.json": Fixtures.minimalSettingsJson,
      ".agents/hooks/pre-tool-check.mjs": "// stub",
    });
    setMockGit({ diff: "+  console.log('debug');" });
    const result = await scan(projectRoot);
    const f = result.findings.find((f) => f.type === "debug_residue" && f.message.includes("console.log"));
    expect(f).toBeDefined();
    expect(f.severity).toBe("warning");
    cleanup();
  });

  it("内核脚本与测试文件里新增的 console.log 不算残留，业务代码里的算", async () => {
    const { projectRoot, cleanup } = createVirtualProject({ "AGENTS.md": Fixtures.completeAgentsMd });
    setMockGit({
      diff: [
        "+++ b/.harness/gc-scan.mjs", "+  console.log('cli output');",
        "+++ b/tests/a.test.mjs", "+  console.log('fixture'); debugger;",
      ].join("\n"),
    });
    let result = await scan(projectRoot);
    expect(result.findings.find((f) => f.type === "debug_residue")).toBeUndefined();

    setMockGit({ diff: "+++ b/src/app.js\n+  console.log('oops');" });
    result = await scan(projectRoot);
    expect(result.findings.find((f) => f.type === "debug_residue")).toBeDefined();
    cleanup();
  });

  it("删除行里的 console.log / debugger 不算残留", async () => {
    const { projectRoot, cleanup } = createVirtualProject({ "AGENTS.md": Fixtures.completeAgentsMd });
    setMockGit({ diff: "-  console.log('old');\n-  debugger;" });
    const result = await scan(projectRoot);
    expect(result.findings.find((f) => f.type === "debug_residue")).toBeUndefined();
    cleanup();
  });

  it("依赖变更但 lock 文件未变 → warning", async () => {
    const { projectRoot, cleanup } = createVirtualProject({
      "AGENTS.md": Fixtures.completeAgentsMd,
      "package.json": '{"dependencies":{"left-pad":"^1.0.0"}}',
      "package-lock.json": "{}",
    });
    setMockGit({ status: " M package.json", "show HEAD:package.json": '{"dependencies":{}}' });
    const result = await scan(projectRoot);
    const f = result.findings.find((f) => f.type === "lockfile_out_of_sync");
    expect(f).toBeDefined();
    expect(f.detail).toContain("npm install");
    cleanup();
  });

  it("依赖与 lock 文件一起变更 / 只改 scripts → 不告警", async () => {
    const { projectRoot, cleanup } = createVirtualProject({
      "AGENTS.md": Fixtures.completeAgentsMd,
      "package.json": '{"scripts":{"x":"y"},"dependencies":{"left-pad":"^1.0.0"}}',
      "package-lock.json": "{}",
    });
    setMockGit({ status: " M package.json\n M package-lock.json", "show HEAD:package.json": '{"dependencies":{}}' });
    let result = await scan(projectRoot);
    expect(result.findings.find((f) => f.type === "lockfile_out_of_sync")).toBeUndefined();

    setMockGit({ status: " M package.json", "show HEAD:package.json": '{"dependencies":{"left-pad":"^1.0.0"}}' });
    result = await scan(projectRoot);
    expect(result.findings.find((f) => f.type === "lockfile_out_of_sync")).toBeUndefined();
    cleanup();
  });
});

// ── Dimension 3: .gitignore 健康 ──

describe("gc-scan: Dimension 3 — .gitignore 健康", () => {
  it("缺少 .gitignore → warning", async () => {
    const { projectRoot, cleanup } = createVirtualProject({
      "AGENTS.md": Fixtures.completeAgentsMd,
      ".claude/settings.json": Fixtures.minimalSettingsJson,
      ".harness/pre-tool-check.mjs": "// stub",
    });
    setMockGit();
    const result = await scan(projectRoot);
    const f = result.findings.find((f) => f.type === "missing_file" && f.file === ".gitignore");
    expect(f).toBeDefined();
    expect(f.severity).toBe("warning");
    cleanup();
  });

  it(".gitignore 误忽略整个 .harness/ → warning（附修复指南）", async () => {
    const { projectRoot, cleanup } = createVirtualProject({
      "AGENTS.md": Fixtures.completeAgentsMd,
      ".gitignore": "node_modules/\n.harness/\n",
    });
    setMockGit();
    const result = await scan(projectRoot);
    const f = result.findings.find((f) => f.type === "gitignore_blocks_harness");
    expect(f).toBeDefined();
    expect(f.severity).toBe("warning");
    expect(f.detail).toContain(".harness/.upgrade-backups/");
    cleanup();
  });
});

// ── Dimension 4: Hook 注册状态 ──

describe("gc-scan: Dimension 4 — Hook 注册状态", () => {
  it("未启用 --claude（无 settings.json 且无 Hook 文件）→ 不报 missing_hook", async () => {
    const { projectRoot, cleanup } = createVirtualProject({
      "AGENTS.md": Fixtures.completeAgentsMd,
      ".harness/gc-scan.mjs": "// stub",
    });
    setMockGit();
    const result = await scan(projectRoot);
    expect(result.findings.filter((f) => f.type === "missing_hook")).toEqual([]);
    cleanup();
  });

  it("缺失关键 Hook → critical", async () => {
    const { projectRoot, cleanup } = createVirtualProject({
      "AGENTS.md": Fixtures.completeAgentsMd,
      ".claude/settings.json": Fixtures.minimalSettingsJson,
      ".harness/": null, // 空目录
    });
    setMockGit();
    const result = await scan(projectRoot);
    const criticalHooks = result.findings.filter((f) => f.severity === "critical" && f.type === "missing_hook");
    expect(criticalHooks.length).toBeGreaterThan(0);
    cleanup();
  });

  it("settings.json 含注释（非严格 JSON）→ critical", async () => {
    const { projectRoot, cleanup } = createVirtualProject({
      "AGENTS.md": Fixtures.completeAgentsMd,
      ".claude/settings.json": '{\n  // comment\n  "hooks": {}\n}',
      ".harness/pre-tool-check.mjs": "// stub",
      ".harness/session-context.mjs": "// stub",
    });
    setMockGit();
    const result = await scan(projectRoot);
    const f = result.findings.find((f) => f.type === "settings_invalid");
    expect(f).toBeDefined();
    expect(f.severity).toBe("critical");
    cleanup();
  });

  it("必备 hook 未注册 → warning", async () => {
    const { projectRoot, cleanup } = createVirtualProject({
      "AGENTS.md": Fixtures.completeAgentsMd,
      ".claude/settings.json": '{"hooks":{"SessionStart":[{"hooks":[{"type":"command","command":"node .harness/session-context.mjs"}]}]}}',
      ".harness/pre-tool-check.mjs": "// stub",
      ".harness/session-context.mjs": "// stub",
    });
    setMockGit();
    const result = await scan(projectRoot);
    const reg = result.findings.filter((f) => f.type === "hook_not_registered");
    expect(reg.find((f) => f.message.includes("pre-tool-check")).severity).toBe("warning");
    expect(reg.find((f) => f.message.includes("session-context"))).toBeUndefined();
    cleanup();
  });
});

// ── Dimension 9: 文档引用漂移 ──

describe("gc-scan: Dimension 9 — 文档引用漂移", () => {
  it("引用已删除的脚本 / 相对链接 → warning；示例路径、URL、斜杠命令不报", async () => {
    const { projectRoot, cleanup } = createVirtualProject({
      "AGENTS.md": [
        "运行 `node scripts/gone.mjs`，参考 `scripts/real.mjs`。",
        "示例：`src/components/Button.tsx`，命令 `/loop 24h`，链接 [x](https://a.b/c)。",
        "见 [指南](./docs/missing.md)。",
        "```\n`scripts/in-code-block.mjs`\n```",
      ].join("\n"),
      "scripts/real.mjs": "",
      "docs/.keep": "",
    });
    setMockGit();
    const result = await scan(projectRoot);
    const broken = result.findings.filter((f) => f.type === "doc_ref_broken").map((f) => f.message);
    expect(broken).toHaveLength(2);
    expect(broken.join()).toContain("scripts/gone.mjs");
    expect(broken.join()).toContain("./docs/missing.md");
    cleanup();
  });

  it("已归档的交接文档引用旧路径不报；交接索引 README 的失效链接照报", async () => {
    const { projectRoot, cleanup } = createVirtualProject({
      "AGENTS.md": "# ok",
      "docs/handovers/README.md": "| a | [x](./2026-01-01_gone.md) | s | t |",
      "docs/handovers/2026-01-02_old.md": "## 路由式摘要\n删除了 `docs/guides/old.md`",
    });
    setMockGit();
    const result = await scan(projectRoot);
    const broken = result.findings.filter((f) => f.type === "doc_ref_broken");
    expect(broken.map((f) => f.file.replace(/\\/g, "/"))).toEqual(["docs/handovers/README.md"]);
    cleanup();
  });

  it("skill 内相对自身目录的引用可以解析", async () => {
    const { projectRoot, cleanup } = createVirtualProject({
      "AGENTS.md": "# ok",
      ".agents/skills/x/SKILL.md": "查阅 `references/t.md`",
      ".agents/skills/x/references/t.md": "",
    });
    setMockGit();
    const result = await scan(projectRoot);
    expect(result.findings.filter((f) => f.type === "doc_ref_broken")).toHaveLength(0);
    cleanup();
  });
});

// ── Dimension 10: 交接索引 ──

describe("gc-scan: Dimension 10 — 交接索引一致性", () => {
  it("未登记 / 命名不规范 / 缺路由式摘要 → 各自 warning", async () => {
    const { projectRoot, cleanup } = createVirtualProject({
      "AGENTS.md": "# ok",
      "docs/handovers/README.md": "| a | [ok](./2026-01-01_ok.md) | s | t |\n",
      "docs/handovers/2026-01-01_ok.md": "## 🗺️ 路由式摘要\n- x",
      "docs/handovers/notes.md": "no summary",
    });
    setMockGit();
    const result = await scan(projectRoot);
    const types = result.findings.filter((f) => f.file === "docs/handovers/notes.md").map((f) => f.type).sort();
    expect(types).toEqual(["handover_bad_name", "handover_no_route_map", "handover_not_indexed"]);
    expect(result.findings.filter((f) => f.file === "docs/handovers/2026-01-01_ok.md")).toHaveLength(0);
    cleanup();
  });
});

// ── Dimension 11: 仓库专属检查 ──

describe("gc-scan: Dimension 7 — .harness/checks/*.mjs", () => {
  it("专属检查报告违规（附修复指南）；抛错的检查单独报告且不中断扫描", async () => {
    const { projectRoot, cleanup } = createVirtualProject({
      "AGENTS.md": "# ok",
      "src/ui/Button.js": "import db from '../server/db.js'",
      ".harness/checks/ui-no-server.mjs": [
        "import { readFileSync } from 'fs';",
        "import { join } from 'path';",
        "export default (root) => readFileSync(join(root, 'src/ui/Button.js'), 'utf-8').includes('/server/')",
        "  ? [{ file: 'src/ui/Button.js', message: 'UI 层直接引用了 server', fix: '改为调用 src/api/', severity: 'critical' }] : [];",
      ].join("\n"),
      ".harness/checks/broken.mjs": "export default () => { throw new Error('boom') }",
    });
    setMockGit();
    const result = await scan(projectRoot);
    const f = result.findings.find((f) => f.type === "custom:ui-no-server");
    expect(f.severity).toBe("critical");
    expect(f.detail).toContain("src/api/");
    expect(result.findings.find((f) => f.type === "custom_check_error").message).toContain("boom");
    cleanup();
  });
});

// ── --inventory ──

describe("gc-scan: inventoryAgentText", () => {
  it("按加载方式分类，忽略 README 与交接归档", () => {
    const { projectRoot, cleanup } = createVirtualProject({
      "AGENTS.md": "a",
      ".cursorrules": "b",
      "packages/web/AGENTS.md": "c",
      ".cursor/rules/style.mdc": "d",
      ".claude/skills/x/SKILL.md": "e",
      ".claude/commands/deploy.md": "f",
      "docs/architecture.md": "g",
      "docs/handovers/2026-01-01_x.md": "h",
      "README.md": "i",
    });
    const byPath = Object.fromEntries(inventoryAgentText(projectRoot).map((i) => [i.path, i.category]));
    expect(byPath).toEqual({
      "AGENTS.md": "always",
      ".cursorrules": "always",
      "packages/web/AGENTS.md": "scoped",
      ".cursor/rules/style.mdc": "rules",
      ".claude/skills/x/SKILL.md": "on-demand",
      ".claude/commands/deploy.md": "on-demand",
      "docs/architecture.md": "docs",
    });
    cleanup();
  });
});

// ── 输出格式与汇总 ──

describe("gc-scan: 输出格式", () => {
  it("返回结构化 result 对象", async () => {
    const { projectRoot, cleanup } = createVirtualProject({
      "AGENTS.md": Fixtures.completeAgentsMd,
      ".claude/settings.json": Fixtures.minimalSettingsJson,
      ".agents/hooks/pre-tool-check.mjs": "// stub",
      ".agents/hooks/session-context.mjs": "// stub",
    });
    setMockGit();
    const result = await scan(projectRoot);
    expect(result).toHaveProperty("scanId");
    expect(result).toHaveProperty("timestamp");
    expect(result).toHaveProperty("summary");
    expect(result).toHaveProperty("context");
    expect(result).toHaveProperty("findings");
    expect(Array.isArray(result.findings)).toBe(true);
    expect(result.summary.total).toBe(result.findings.length);
    cleanup();
  });
});
