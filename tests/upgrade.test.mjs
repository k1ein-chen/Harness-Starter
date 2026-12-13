/**
 * tests/upgrade.test.mjs — manifest 契约 + init.mjs --upgrade 端到端测试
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
const initScript = join(repoRoot, "scripts", "init.mjs");

describe("manifest.mjs 契约", () => {
  it("每个 src 都在仓库里真实存在，dest 不重复，总数 ≤ 8", () => {
    for (const f of KERNEL_FILES) expect(existsSync(join(repoRoot, f.src)), f.src).toBe(true);
    const dests = KERNEL_FILES.map((f) => f.dest);
    expect(new Set(dests).size).toBe(dests.length);
    expect(KERNEL_FILES.length).toBeLessThanOrEqual(8);
  });

  it("每个 src 都会被 npm 打包（npx github: 安装走的就是打包结果）", () => {
    const packed = JSON.parse(
      execSync("npm pack --dry-run --json", { cwd: repoRoot, encoding: "utf-8", stdio: ["pipe", "pipe", "ignore"] })
    )[0].files.map((f) => f.path);
    for (const f of KERNEL_FILES) expect(packed, `${f.src} 不在 package.json files 里`).toContain(f.src);
  }, 30000);

  it("用户数据只装一次，永不随 --upgrade 覆盖", () => {
    const owned = KERNEL_FILES.filter((f) => f.userOwned).map((f) => f.dest);
    for (const d of ["AGENTS.md", "CLAUDE.md", ".claude/settings.json", ".gitignore"]) {
      expect(owned).toContain(d);
    }
  });

  it("不污染用户的 scripts/、docs/、.agents/ 目录", () => {
    for (const f of KERNEL_FILES) {
      expect(f.dest).not.toMatch(/^(scripts|docs|\.agents)\//);
    }
  });
});

describe("init.mjs --upgrade 端到端", () => {
  function setup() {
    const target = join(tmpdir(), "harness-upgrade-" + randomUUID().slice(0, 8));
    mkdirSync(target, { recursive: true });
    execSync(`node "${initScript}" "${target}"`, { encoding: "utf-8" });
    writeFileSync(join(target, "AGENTS.md"), "# 用户自己的规则", "utf-8");
    writeFileSync(join(target, ".harness/gc-scan.mjs"), "// 旧版本", "utf-8");
    mkdirSync(join(target, ".harness/checks"), { recursive: true });
    writeFileSync(join(target, ".harness/checks/my-rule.mjs"), "export default () => [];", "utf-8");
    return target;
  }

  const runUpgrade = (target, extra = "") =>
    execSync(`node "${initScript}" "${target}" --upgrade ${extra}`, { encoding: "utf-8" });

  it("--upgrade --dry-run 不改任何文件", () => {
    const target = setup();
    try {
      const out = runUpgrade(target, "--dry-run");
      expect(out).toContain(".harness/gc-scan.mjs");
      expect(readFileSync(join(target, ".harness/gc-scan.mjs"), "utf-8")).toBe("// 旧版本");
    } finally {
      rmSync(target, { recursive: true, force: true });
    }
  });

  it("--upgrade 更新内核文件并备份；用户的 AGENTS.md 与 .harness/checks/ 原样保留", () => {
    const target = setup();
    try {
      runUpgrade(target);
      expect(readFileSync(join(target, ".harness/gc-scan.mjs"), "utf-8")).toBe(
        readFileSync(join(repoRoot, ".harness/gc-scan.mjs"), "utf-8")
      );
      expect(readFileSync(join(target, ".harness/.upgrade-backups/.harness_gc-scan.mjs"), "utf-8")).toBe("// 旧版本");
      expect(readFileSync(join(target, "AGENTS.md"), "utf-8")).toBe("# 用户自己的规则");
      expect(readFileSync(join(target, ".harness/checks/my-rule.mjs"), "utf-8")).toBe("export default () => [];");
      expect(JSON.parse(readFileSync(join(target, ".harness/version.json"), "utf-8"))).toHaveProperty("upgraded");
    } finally {
      rmSync(target, { recursive: true, force: true });
    }
  });
});
