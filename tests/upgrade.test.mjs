/**
 * tests/upgrade.test.mjs — manifest 契约 + upgrade.mjs 离线端到端（--source 本仓库）
 */

import { describe, it, expect } from "vitest";
import { execSync } from "child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "fs";
import { join, dirname } from "path";
import { tmpdir } from "os";
import { randomUUID } from "crypto";
import { fileURLToPath } from "url";
import { KERNEL_FILES } from "../scripts/manifest.mjs";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

describe("manifest.mjs 契约", () => {
  it("每个 src 都在仓库里真实存在，dest 不重复", () => {
    for (const f of KERNEL_FILES) expect(existsSync(join(repoRoot, f.src)), f.src).toBe(true);
    const dests = KERNEL_FILES.map((f) => f.dest);
    expect(new Set(dests).size).toBe(dests.length);
  });

  it("每个 src 都会被 npm 打包（npx github: 安装走的就是打包结果）", () => {
    const packed = JSON.parse(execSync("npm pack --dry-run --json", { cwd: repoRoot, encoding: "utf-8", stdio: ["pipe", "pipe", "ignore"] }))[0].files.map((f) => f.path);
    for (const f of KERNEL_FILES) expect(packed, `${f.src} 不在 package.json files 里`).toContain(f.src);
  }, 30000);

  it("用户数据只装一次，永不随升级覆盖", () => {
    const owned = KERNEL_FILES.filter((f) => f.userOwned).map((f) => f.dest);
    for (const d of ["AGENTS.md", "CLAUDE.md", ".claude/settings.json", "docs/handovers/README.md"]) {
      expect(owned).toContain(d);
    }
  });

  it("不会把本仓库自身的文件装进用户项目", () => {
    const dests = KERNEL_FILES.map((f) => f.dest);
    for (const d of ["package.json", "README.md", "LICENSE", "scripts/init.mjs", ".github/workflows/harness-check.yml"]) {
      expect(dests).not.toContain(d);
    }
  });
});

describe("upgrade.mjs 端到端（离线）", () => {
  function setup() {
    const target = join(tmpdir(), "harness-upgrade-" + randomUUID().slice(0, 8));
    mkdirSync(target, { recursive: true });
    execSync(`node "${join(repoRoot, "scripts/init.mjs")}" "${target}"`, { encoding: "utf-8" });
    writeFileSync(join(target, "package.json"), '{"name":"user-app"}', "utf-8");
    writeFileSync(join(target, "AGENTS.md"), "# 用户自己的规则", "utf-8");
    writeFileSync(join(target, "scripts/gc-scan.mjs"), "// 旧版本", "utf-8");
    return target;
  }
  const upgrade = (target, extra = "") =>
    execSync(`node "${join(target, "scripts/upgrade.mjs")}" --source "${repoRoot}" ${extra}`, { encoding: "utf-8" });

  it("--dry-run 不改任何文件", () => {
    const target = setup();
    try {
      const out = upgrade(target, "--dry-run");
      expect(out).toContain("scripts/gc-scan.mjs");
      expect(readFileSync(join(target, "scripts/gc-scan.mjs"), "utf-8")).toBe("// 旧版本");
    } finally {
      rmSync(target, { recursive: true, force: true });
    }
  });

  it("更新内核文件并备份；用户的 AGENTS.md / package.json 原样保留", () => {
    const target = setup();
    try {
      upgrade(target);
      expect(readFileSync(join(target, "scripts/gc-scan.mjs"), "utf-8")).toBe(
        readFileSync(join(repoRoot, "scripts/gc-scan.mjs"), "utf-8")
      );
      expect(readFileSync(join(target, ".harness/.upgrade-backups/scripts_gc-scan.mjs"), "utf-8")).toBe("// 旧版本");
      expect(readFileSync(join(target, "AGENTS.md"), "utf-8")).toBe("# 用户自己的规则");
      expect(readFileSync(join(target, "package.json"), "utf-8")).toBe('{"name":"user-app"}');
      expect(JSON.parse(readFileSync(join(target, ".harness/version.json"), "utf-8"))).toHaveProperty("upgraded");
    } finally {
      rmSync(target, { recursive: true, force: true });
    }
  });
});
