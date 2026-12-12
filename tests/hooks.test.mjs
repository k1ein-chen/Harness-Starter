/**
 * tests/hooks.test.mjs — 用 Claude Code 真实协议验证 Hook 是否真的拦得住
 *
 * 协议：stdin = { hook_event_name, tool_name, tool_input }；拦截 = exit 2 + stderr。
 */

import { describe, it, expect } from "vitest";
import { spawnSync } from "child_process";
import { cpSync, existsSync, mkdirSync, readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { createVirtualProject } from "./setup.mjs";
import { setMode } from "../scripts/mode.mjs";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

function makeProject(mode) {
  const proj = createVirtualProject({});
  mkdirSync(join(proj.projectRoot, ".agents"), { recursive: true });
  cpSync(join(repoRoot, ".agents", "hooks"), join(proj.projectRoot, ".agents", "hooks"), { recursive: true });
  // 用 mode.mjs 写状态，顺带验证 mode.mjs ↔ hook 的状态文件契约
  if (mode) setMode(proj.projectRoot, mode);
  return proj;
}

function preTool(projectRoot, tool_name, tool_input) {
  const res = spawnSync("node", [join(projectRoot, ".agents/hooks/pre-tool-check.mjs")], {
    input: JSON.stringify({ hook_event_name: "PreToolUse", tool_name, tool_input }),
    encoding: "utf-8",
    timeout: 5000,
  });
  return { code: res.status, stderr: res.stderr };
}

describe("pre-tool-check.mjs（Claude Code 协议）", () => {
  const blocked = [
    ["Write", { file_path: ".env", content: "X=1" }, ".env"],
    ["Edit", { file_path: "config/.env.local", old_string: "a", new_string: "b" }, ".env.local"],
    ["MultiEdit", { file_path: ".env", edits: [] }, ".env"],
    ["Bash", { command: "rm -rf build" }, "rm -rf"],
    ["Bash", { command: "rm -fr build" }, "rm -rf"],
    ["PowerShell", { command: "Remove-Item dist -Recurse -Force" }, "Remove-Item"],
    ["Bash", { command: "git push --force origin main" }, "git push --force"],
    ["Bash", { command: "git push -f" }, "git push --force"],
  ];
  for (const [tool, input, label] of blocked) {
    it(`拦截 ${tool}: ${JSON.stringify(input).slice(0, 50)}`, () => {
      const { projectRoot, cleanup } = makeProject();
      const r = preTool(projectRoot, tool, input);
      expect(r.code).toBe(2);
      expect(r.stderr).toContain(label);
      cleanup();
    });
  }

  const allowed = [
    ["Write", { file_path: "src/env.ts", content: "" }],
    ["Write", { file_path: ".env.example", content: "" }],
    ["Bash", { command: "npm test" }],
    ["Bash", { command: "git push --force-with-lease" }],
    ["Read", { file_path: ".env" }],
  ];
  for (const [tool, input] of allowed) {
    it(`放行 ${tool}: ${JSON.stringify(input).slice(0, 50)}`, () => {
      const { projectRoot, cleanup } = makeProject();
      expect(preTool(projectRoot, tool, input).code).toBe(0);
      cleanup();
    });
  }

  it("node scripts/mode.mjs mode tweak 后放行危险命令，但 .env 仍被拦截", () => {
    const { projectRoot, cleanup } = makeProject("tweak");
    expect(preTool(projectRoot, "Bash", { command: "rm -rf build" }).code).toBe(0);
    expect(preTool(projectRoot, "Write", { file_path: ".env" }).code).toBe(2);
    cleanup();
  });
});

describe(".claude/settings.json 契约", () => {
  const raw = readFileSync(join(repoRoot, ".claude", "settings.json"), "utf-8");

  it("是严格 JSON（不含注释）", () => {
    expect(() => JSON.parse(raw)).not.toThrow();
  });

  it("每个事件都使用 { matcher?, hooks: [...] } 结构，且命令指向存在的文件", () => {
    const { hooks } = JSON.parse(raw);
    for (const [event, groups] of Object.entries(hooks)) {
      for (const g of groups) {
        expect(Array.isArray(g.hooks), `${event} 缺少 hooks 数组`).toBe(true);
        for (const h of g.hooks) {
          expect(h.type).toBe("command");
          const file = h.command.match(/node\s+(\S+\.mjs)/)?.[1];
          expect(file && existsSync(join(repoRoot, file)), `${event} 指向不存在的 ${file}`).toBe(true);
        }
      }
    }
  });

  it("PreToolUse matcher 覆盖 hook 内部处理的全部工具", () => {
    const matcher = JSON.parse(raw).hooks.PreToolUse[0].matcher;
    for (const t of ["Write", "Edit", "MultiEdit", "Bash", "PowerShell"]) {
      expect(matcher.split("|")).toContain(t);
    }
  });
});
