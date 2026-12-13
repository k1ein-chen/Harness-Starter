/**
 * tests/init.test.mjs — 8 文件小内核安装逻辑测试（零污染业务目录）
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

describe("init.mjs: 基础安装（方案 A 单盒收拢）", () => {
  it("安装到空目录 → 只创建 8 个文件，不污染 scripts/、docs/、.agents/", () => {
    const target = createTempDir();
    try {
      execSync(`node "${initScript}" "${target}"`, { cwd: projectRoot, encoding: "utf-8", timeout: 10000 });
      for (const f of [
        "AGENTS.md",
        "CLAUDE.md",
        ".gitignore",
        ".claude/settings.json",
        ".github/workflows/harness-gc.yml",
        ".harness/gc-scan.mjs",
        ".harness/pre-tool-check.mjs",
        ".harness/session-context.mjs",
        ".harness/version.json",
      ]) {
        expect(existsSync(join(target, f)), f).toBe(true);
      }
      // 业务目录零污染
      expect(existsSync(join(target, "scripts"))).toBe(false);
      expect(existsSync(join(target, "docs"))).toBe(false);
      expect(existsSync(join(target, ".agents"))).toBe(false);
    } finally {
      cleanup(target);
    }
  });

  it("全新安装后的项目通过 gc-scan：文档引用无失效、根指令在预算内、不误忽略 .harness/", async () => {
    const target = createTempDir();
    try {
      execSync(`node "${initScript}" "${target}"`, { cwd: projectRoot, encoding: "utf-8", timeout: 10000 });
      const { scan } = await import("../.harness/gc-scan.mjs");
      const result = await scan(target);
      const bad = result.findings.filter((f) =>
        ["doc_ref_broken", "root_over_budget", "settings_invalid", "gitignore_blocks_harness", "missing_hook"].includes(f.type)
      );
      expect(bad.map((f) => `${f.file}: ${f.message}`)).toEqual([]);
    } finally {
      cleanup(target);
    }
  });

  it("安装后写入版本标记", () => {
    const target = createTempDir();
    try {
      execSync(`node "${initScript}" "${target}"`, { cwd: projectRoot, encoding: "utf-8", timeout: 10000 });
      const ver = JSON.parse(readFileSync(join(target, ".harness", "version.json"), "utf-8"));
      expect(ver).toHaveProperty("version");
      expect(ver).toHaveProperty("installed");
    } finally {
      cleanup(target);
    }
  });

  it("目标目录不存在 → 自动创建", () => {
    const parent = createTempDir();
    const target = join(parent, "nested", "project");
    try {
      execSync(`node "${initScript}" "${target}"`, { cwd: projectRoot, encoding: "utf-8", timeout: 10000 });
      expect(existsSync(join(target, ".harness", "gc-scan.mjs"))).toBe(true);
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
