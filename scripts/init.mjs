#!/usr/bin/env node
/**
 * Harness Starter — 极简小内核安装与升级脚本
 *
 * 用法:
 *   npx github:k1ein-chen/Harness-Starter [目录]                 # 默认安装 4 个通用文件（已有跳过）
 *   npx github:k1ein-chen/Harness-Starter [目录] --claude        # 额外安装 Claude Code 安全/断点 Hook（共 7 个文件）
 *   npx github:k1ein-chen/Harness-Starter [目录] --force         # 安装并覆盖已有文件
 *   npx github:k1ein-chen/Harness-Starter [目录] --upgrade       # 只升级内核文件（先备份，不碰用户文件）
 *   npx github:k1ein-chen/Harness-Starter [目录] --upgrade --dry-run  # 仅预览升级变更
 */

import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { join, dirname, resolve } from "path";
import { fileURLToPath } from "url";
import { CORE_FILES, CLAUDE_FILES, SKILL_INSTALL_CMD } from "./manifest.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const templateRoot = join(__dirname, "..");

const args = process.argv.slice(2);
const force = args.includes("--force");
const withClaude = args.includes("--claude");
const isUpgrade = args.includes("--upgrade");
const isDryRun = args.includes("--dry-run");
const targetArg = args.find((a) => !a.startsWith("--"));
const target = targetArg ? resolve(targetArg) : process.cwd();

const pkg = JSON.parse(readFileSync(join(templateRoot, "package.json"), "utf-8"));
const versionPath = join(target, ".harness", "version.json");

function writeVersion(isUpgrading, claudeEnabled) {
  let prev = {};
  try {
    prev = JSON.parse(readFileSync(versionPath, "utf-8"));
  } catch {}
  const now = new Date().toISOString();
  const data = {
    version: pkg.version || "1.0.0",
    claude: claudeEnabled || Boolean(prev.claude),
    installed: prev.installed || now,
    ...(isUpgrading ? { upgraded: now } : {}),
  };
  mkdirSync(dirname(versionPath), { recursive: true });
  writeFileSync(versionPath, JSON.stringify(data, null, 2) + "\n", "utf-8");
}

if (isUpgrade) {
  console.log(`\n=== Harness Starter 内核升级${isDryRun ? " (预览模式)" : ""} ===\n`);
  console.log(`目标路径: ${target}\n`);

  const hasClaude =
    withClaude ||
    existsSync(join(target, ".claude", "settings.json")) ||
    existsSync(join(target, ".harness", "pre-tool-check.mjs"));
  const activeFiles = hasClaude ? [...CORE_FILES, ...CLAUDE_FILES] : CORE_FILES;

  const pending = [];
  for (const { src, dest, userOwned } of activeFiles) {
    if (userOwned) continue;
    const srcPath = join(templateRoot, src);
    const destPath = join(target, dest);
    if (!existsSync(srcPath)) continue;
    const upstream = readFileSync(srcPath, "utf-8");
    if (!existsSync(destPath)) {
      pending.push({ dest, upstream, kind: "new" });
    } else if (readFileSync(destPath, "utf-8") !== upstream) {
      pending.push({ dest, upstream, kind: "changed", local: readFileSync(destPath, "utf-8") });
    }
  }

  if (pending.length === 0) {
    console.log("✅ 内核文件已是最新\n");
    process.exit(0);
  }

  console.log(`发现 ${pending.length} 个内核文件需要更新:`);
  for (const p of pending) console.log(`  ${p.kind === "new" ? "🆕" : "📝"} ${p.dest}`);

  if (isDryRun) {
    console.log("\n🔍 预览模式 — 未修改任何文件（实际升级会先备份到 .harness/.upgrade-backups/）\n");
    process.exit(0);
  }

  for (const p of pending) {
    const destPath = join(target, p.dest);
    if (p.kind === "changed") {
      const backupPath = join(target, ".harness", ".upgrade-backups", p.dest.replace(/[/\\]/g, "_"));
      mkdirSync(dirname(backupPath), { recursive: true });
      writeFileSync(backupPath, p.local, "utf-8");
    }
    mkdirSync(dirname(destPath), { recursive: true });
    writeFileSync(destPath, p.upstream, "utf-8");
    console.log(`  ✅ ${p.kind === "new" ? "已创建" : "已更新"}: ${p.dest}`);
  }

  writeVersion(true, hasClaude);
  console.log(`\n📊 已更新 ${pending.length} 个文件；备份在 .harness/.upgrade-backups/（用户自有文件未动）\n`);
  process.exit(0);
}

// ── 首次安装模式 ──

const filesToInstall = withClaude ? [...CORE_FILES, ...CLAUDE_FILES] : CORE_FILES;

console.log(`\n=== Harness Starter 小内核安装${withClaude ? " (+ Claude Code Hook)" : ""} ===\n`);
console.log(`目标路径: ${target}\n`);

if (!existsSync(target)) {
  mkdirSync(target, { recursive: true });
  console.log("✅ 已创建目标目录");
}

let installed = 0;
let skipped = 0;

for (const { src, dest } of filesToInstall) {
  const srcPath = join(templateRoot, src);
  const destPath = join(target, dest);

  if (!existsSync(srcPath)) {
    console.log(`❌ 模板文件不存在: ${src}`);
    continue;
  }

  if (existsSync(destPath) && !force) {
    console.log(`⏭️  已存在，跳过: ${dest}`);
    skipped++;
    continue;
  }

  try {
    mkdirSync(dirname(destPath), { recursive: true });
    cpSync(srcPath, destPath);
    console.log(`✅ 已安装: ${dest}`);
    installed++;
  } catch (e) {
    console.log(`❌ 安装失败: ${dest} — ${e.message}`);
  }
}

writeVersion(false, withClaude);
console.log("\n✅ 版本标记: .harness/version.json");
console.log(`\n📊 结果: ${installed} 已安装, ${skipped} 已跳过\n`);
console.log("💡 下一步:");
console.log(`   1. 安装全局 Skill（每台电脑只需一次）: ${SKILL_INSTALL_CMD}`);
console.log("   2. 在 Agent 里说：帮我用 harness 初始化（新项目）或清洗（老项目）这个仓库");
if (!withClaude) {
  console.log("   3. 用 Claude Code？可补跑 --claude 启用 .env / rm -rf 硬拦截与冷启动断点");
}
console.log("   • 随时运行 node .harness/gc-scan.mjs 体检；卸载只需删掉 .harness/ 目录\n");

if (skipped > 0) {
  console.log("💡 已有文件被跳过（例如你原来的 AGENTS.md），harness 技能会帮你合并。--force 可强制覆盖。\n");
}
