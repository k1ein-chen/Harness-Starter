/**
 * tests/init.test.mjs — 4 文件默认通用内核 + --claude 可选扩展安装测试
 */

import { describe, it, expect } from "vitest";
import { existsSync, readFileSync, mkdirSync, rmSync } from "fs";
import { join, dirname } from "path";
import { tmpdir } from "os";
import { randomUUID } from "crypto";
import { execSync } from "child_process";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, "..");
const initScript = join(projectRoot, "scripts", "init.mjs");

function createTempDir() {
  const dir = join(tmpdir(), "harness-init-test-" + randomUUID().slice(0, 8));
  mkdirSync(dir, { recursive: true });
  return dir;
}

function cleanup(dir) {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {}
}

describe("init.mjs: 默认 4 文件通用安装（零厂商绑定、零业务目录污染）", () => {
  it("默认安装只建 4 个通用文件，不创建 CLAUDE.md、.claude/、scripts/、docs/、.agents/", () => {
    const target = createTempDir();
    try {
      execSync(`node "${initScript}" "${target}"`, { cwd: projectRoot, encoding: "utf-8", timeout: 10000 });
      for (const f of [
        "AGENTS.md",
        ".gitignore",
        ".github/workflows/harness-gc.yml",
        ".harness/gc-scan.mjs",
        ".harness/version.json",
      ]) {
        expect(existsSync(join(target, f)), f).toBe(true);
      }
      for (const absent of ["CLAUDE.md", ".claude", ".harness/pre-tool-check.mjs", "scripts", "docs", ".agents"]) {
        expect(existsSync(join(target, absent)), absent).toBe(false);
      }
    } finally {
      cleanup(target);
    }
  });

  it("默认 4 文件安装后通过 gc-scan：0 critical、不因未装 Claude Hook 报错", async () => {
    const target = createTempDir();
    try {
      execSync(`node "${initScript}" "${target}"`, { cwd: projectRoot, encoding: "utf-8", timeout: 10000 });
      const { scan } = await import("../.harness/gc-scan.mjs");
      const result = await scan(target);
      expect(result.summary.critical).toBe(0);
      const bad = result.findings.filter((f) =>
        ["doc_ref_broken", "root_over_budget", "settings_invalid", "gitignore_blocks_harness", "missing_hook"].includes(f.type)
      );
      expect(bad.map((f) => `${f.file}: ${f.message}`)).toEqual([]);
    } finally {
      cleanup(target);
    }
  });

  it("--claude 额外安装 .claude/settings.json 与 2 个 Hook 且通过 gc-scan", async () => {
    const target = createTempDir();
    try {
      execSync(`node "${initScript}" "${target}" --claude`, { cwd: projectRoot, encoding: "utf-8", timeout: 10000 });
      for (const f of [".claude/settings.json", ".harness/pre-tool-check.mjs", ".harness/session-context.mjs"]) {
        expect(existsSync(join(target, f)), f).toBe(true);
      }
      expect(existsSync(join(target, "CLAUDE.md"))).toBe(false);
      const { scan } = await import("../.harness/gc-scan.mjs");
      const result = await scan(target);
      expect(result.summary.critical).toBe(0);
      expect(result.findings.filter((f) => f.type === "hook_not_registered")).toEqual([]);
    } finally {
      cleanup(target);
    }
  });

  it("安装后写入版本标记，目标目录不存在自动创建", () => {
    const parent = createTempDir();
    const target = join(parent, "nested", "project");
    try {
      execSync(`node "${initScript}" "${target}"`, { cwd: projectRoot, encoding: "utf-8", timeout: 10000 });
      const ver = JSON.parse(readFileSync(join(target, ".harness", "version.json"), "utf-8"));
      expect(ver).toHaveProperty("version");
      expect(ver).toHaveProperty("installed");
      expect(ver.claude).toBe(false);
    } finally {
      cleanup(parent);
    }
  });

  it("已存在的文件 → 跳过；--force → 覆盖", () => {
    const target = createTempDir();
    try {
      execSync(`node "${initScript}" "${target}"`, { cwd: projectRoot, encoding: "utf-8", timeout: 10000 });
      const skippedOut = execSync(`node "${initScript}" "${target}"`, { cwd: projectRoot, encoding: "utf-8", timeout: 10000 });
      expect(skippedOut).toContain("已存在，跳过");
      const forceOut = execSync(`node "${initScript}" "${target}" --force`, { cwd: projectRoot, encoding: "utf-8", timeout: 10000 });
      expect(forceOut).toContain("已安装");
    } finally {
      cleanup(target);
    }
  });
});
