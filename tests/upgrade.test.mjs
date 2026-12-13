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
import { CORE_FILES, CLAUDE_FILES, ALL_FILES } from "../scripts/manifest.mjs";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const initScript = join(repoRoot, "scripts", "init.mjs");

describe("manifest.mjs 契约", () => {
  it("默认 4 个通用文件 + 3 个 --claude 文件，每个 src 真实存在、dest 不重复", () => {
    expect(CORE_FILES).toHaveLength(4);
    expect(CLAUDE_FILES).toHaveLength(3);
    for (const f of ALL_FILES) expect(existsSync(join(repoRoot, f.src)), f.src).toBe(true);
    const dests = ALL_FILES.map((f) => f.dest);
    expect(new Set(dests).size).toBe(dests.length);
    expect(dests).not.toContain("CLAUDE.md");
  });

  it("每个 src 都会被 npm 打包（npx github: 安装走的就是打包结果）", () => {
    const packed = JSON.parse(
      execSync("npm pack --dry-run --json", { cwd: repoRoot, encoding: "utf-8", stdio: ["pipe", "pipe", "ignore"] })
    )[0].files.map((f) => f.path);
    for (const f of ALL_FILES) expect(packed, `${f.src} 不在 package.json files 里`).toContain(f.src);
  }, 30000);

  it("用户数据只装一次，永不随 --upgrade 覆盖；不污染业务目录", () => {
    const owned = ALL_FILES.filter((f) => f.userOwned).map((f) => f.dest);
    for (const d of ["AGENTS.md", ".gitignore", ".claude/settings.json"]) expect(owned).toContain(d);
    for (const f of ALL_FILES) expect(f.dest).not.toMatch(/^(scripts|docs|\.agents)\//);
  });
});

describe("init.mjs --upgrade 端到端", () => {
  function setup(withClaude = false) {
    const target = join(tmpdir(), "harness-upgrade-" + randomUUID().slice(0, 8));
    mkdirSync(target, { recursive: true });
    execSync(`node "${initScript}" "${target}" ${withClaude ? "--claude" : ""}`, { encoding: "utf-8" });
    writeFileSync(join(target, "AGENTS.md"), "# 用户自己的规则", "utf-8");
    writeFileSync(join(target, ".harness/gc-scan.mjs"), "// 旧版本", "utf-8");
    mkdirSync(join(target, ".harness/checks"), { recursive: true });
    writeFileSync(join(target, ".harness/checks/my-rule.mjs"), "export default () => [];", "utf-8");
    return target;
  }

  const runUpgrade = (target, extra = "") =>
    execSync(`node "${initScript}" "${target}" --upgrade ${extra}`, { encoding: "utf-8" });

  it("--upgrade --dry-run 不改任何文件", () => {
    const target = setup(false);
    try {
      const out = runUpgrade(target, "--dry-run");
      expect(out).toContain(".harness/gc-scan.mjs");
      expect(readFileSync(join(target, ".harness/gc-scan.mjs"), "utf-8")).toBe("// 旧版本");
    } finally {
      rmSync(target, { recursive: true, force: true });
    }
  });

  it("默认 4 文件项目升级：只更新通用内核并备份，绝不偷偷塞入 .claude/ 或 Hook", () => {
    const target = setup(false);
    try {
      runUpgrade(target);
      expect(readFileSync(join(target, ".harness/gc-scan.mjs"), "utf-8")).toBe(
        readFileSync(join(repoRoot, ".harness/gc-scan.mjs"), "utf-8")
      );
      expect(readFileSync(join(target, ".harness/.upgrade-backups/.harness_gc-scan.mjs"), "utf-8")).toBe("// 旧版本");
      expect(readFileSync(join(target, "AGENTS.md"), "utf-8")).toBe("# 用户自己的规则");
      expect(readFileSync(join(target, ".harness/checks/my-rule.mjs"), "utf-8")).toBe("export default () => [];");
      expect(existsSync(join(target, ".claude"))).toBe(false);
      expect(existsSync(join(target, ".harness/pre-tool-check.mjs"))).toBe(false);
    } finally {
      rmSync(target, { recursive: true, force: true });
    }
  });

  it("启用了 --claude 的项目升级：同步升级 Hook 脚本且保留用户 settings.json", () => {
    const target = setup(true);
    try {
      writeFileSync(join(target, ".harness/pre-tool-check.mjs"), "// 旧 hook", "utf-8");
      writeFileSync(join(target, ".claude/settings.json"), '{"custom":true}', "utf-8");
      runUpgrade(target);
      expect(readFileSync(join(target, ".harness/pre-tool-check.mjs"), "utf-8")).toBe(
        readFileSync(join(repoRoot, ".harness/pre-tool-check.mjs"), "utf-8")
      );
      expect(readFileSync(join(target, ".claude/settings.json"), "utf-8")).toBe('{"custom":true}');
    } finally {
      rmSync(target, { recursive: true, force: true });
    }
  });
});
