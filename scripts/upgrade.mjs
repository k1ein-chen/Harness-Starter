#!/usr/bin/env node
/**
 * Harness Starter — 内核升级脚本
 *
 * 只升级 manifest 里的内核文件；userOwned 文件（AGENTS.md、settings.json、交接索引等）永不覆盖。
 * 被覆盖的文件先备份到 .harness/.upgrade-backups/。
 *
 * 用法：
 *   node scripts/upgrade.mjs                  # 从 GitHub 拉取最新模板并升级
 *   node scripts/upgrade.mjs --dry-run        # 仅预览
 *   node scripts/upgrade.mjs --source <dir>   # 用本地模板目录代替 GitHub（离线 / 测试用）
 */

import { existsSync, readFileSync, writeFileSync, mkdirSync, rmSync } from "fs";
import { join, dirname, resolve } from "path";
import { fileURLToPath } from "url";
import { execSync } from "child_process";
import { KERNEL_FILES, REPO } from "./manifest.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, "..");

const args = process.argv.slice(2);
const isDryRun = args.includes("--dry-run");
const sourceIdx = args.indexOf("--source");
const localSource = sourceIdx !== -1 ? resolve(args[sourceIdx + 1] || "") : null;
const TMP_DIR = join(projectRoot, ".harness", ".upgrade-tmp");

function cleanup() {
  if (existsSync(TMP_DIR)) {
    try {
      rmSync(TMP_DIR, { recursive: true, force: true });
    } catch {}
  }
}

console.log(`\n=== Harness Starter 升级检查${isDryRun ? " (预览模式)" : ""} ===\n`);

// 1. 准备模板来源
let sourceDir = localSource;
if (!sourceDir) {
  console.log(`📥 正在拉取 ${REPO}@main ...`);
  cleanup();
  try {
    execSync(`git clone --depth 1 https://github.com/${REPO}.git "${TMP_DIR}"`, { stdio: "pipe", timeout: 60000 });
  } catch (e) {
    console.log("❌ 拉取失败（需要 git 和网络）：" + e.message.split("\n")[0]);
    process.exit(1);
  }
  sourceDir = TMP_DIR;
}
if (!existsSync(join(sourceDir, "scripts", "manifest.mjs"))) {
  console.log(`❌ 模板来源无效: ${sourceDir}`);
  cleanup();
  process.exit(1);
}

// 2. 对比内核文件
const pending = [];
for (const { src, dest, userOwned } of KERNEL_FILES) {
  if (userOwned) continue;
  const upstreamPath = join(sourceDir, src);
  const localPath = join(projectRoot, dest);
  if (!existsSync(upstreamPath)) continue;
  const upstream = readFileSync(upstreamPath, "utf-8");
  if (!existsSync(localPath)) {
    pending.push({ dest, upstream, kind: "new" });
  } else if (readFileSync(localPath, "utf-8") !== upstream) {
    pending.push({ dest, upstream, kind: "changed", local: readFileSync(localPath, "utf-8") });
  }
}

if (pending.length === 0) {
  console.log("✅ 内核文件已是最新\n");
  cleanup();
  process.exit(0);
}

console.log(`发现 ${pending.length} 个内核文件需要更新:`);
for (const p of pending) console.log(`  ${p.kind === "new" ? "🆕" : "📝"} ${p.dest}`);

if (isDryRun) {
  console.log("\n🔍 预览模式 — 未修改任何文件（实际升级会先备份到 .harness/.upgrade-backups/）\n");
  cleanup();
  process.exit(0);
}

// 3. 应用（先备份）
for (const p of pending) {
  const localPath = join(projectRoot, p.dest);
  if (p.kind === "changed") {
    const backupPath = join(projectRoot, ".harness", ".upgrade-backups", p.dest.replace(/[/\\]/g, "_"));
    mkdirSync(dirname(backupPath), { recursive: true });
    writeFileSync(backupPath, p.local, "utf-8");
  }
  mkdirSync(dirname(localPath), { recursive: true });
  writeFileSync(localPath, p.upstream, "utf-8");
  console.log(`  ✅ ${p.kind === "new" ? "已创建" : "已更新"}: ${p.dest}`);
}

// 4. 更新版本标记
const upstreamPkg = JSON.parse(readFileSync(join(sourceDir, "package.json"), "utf-8"));
const versionPath = join(projectRoot, ".harness", "version.json");
let prev = {};
try {
  prev = JSON.parse(readFileSync(versionPath, "utf-8"));
} catch {}
mkdirSync(dirname(versionPath), { recursive: true });
writeFileSync(
  versionPath,
  JSON.stringify(
    { version: upstreamPkg.version || "1.0.0", installed: prev.installed || new Date().toISOString(), upgraded: new Date().toISOString() },
    null,
    2
  ) + "\n",
  "utf-8"
);

console.log(`\n📊 已更新 ${pending.length} 个文件；备份在 .harness/.upgrade-backups/\n`);
cleanup();
