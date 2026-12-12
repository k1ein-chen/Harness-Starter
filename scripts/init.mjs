#!/usr/bin/env node
/**
 * Harness Starter — 内核安装脚本
 *
 * 用法:
 *   npx github:k1ein-chen/Harness-Starter                    # 安装到当前目录
 *   npx github:k1ein-chen/Harness-Starter /path/to/project   # 安装到指定目录
 *   npx github:k1ein-chen/Harness-Starter --force            # 覆盖已有文件
 *
 * 文件清单见 scripts/manifest.mjs；已存在的文件默认跳过。
 */

import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { join, dirname, resolve } from "path";
import { fileURLToPath } from "url";
import { KERNEL_FILES, SKILL_INSTALL_CMD } from "./manifest.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const templateRoot = join(__dirname, "..");

const args = process.argv.slice(2);
const force = args.includes("--force");
const targetArg = args.filter((a) => a !== "--force")[0];
const target = targetArg ? resolve(targetArg) : process.cwd();

console.log("\n=== Harness Starter 内核安装 ===\n");
console.log(`目标路径: ${target}\n`);

if (!existsSync(target)) {
  mkdirSync(target, { recursive: true });
  console.log("✅ 已创建目标目录");
}

let installed = 0;
let skipped = 0;

for (const { src, dest } of KERNEL_FILES) {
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

// 写入版本标记
const pkg = JSON.parse(readFileSync(join(templateRoot, "package.json"), "utf-8"));
mkdirSync(join(target, ".harness"), { recursive: true });
writeFileSync(
  join(target, ".harness", "version.json"),
  JSON.stringify({ version: pkg.version || "1.0.0", installed: new Date().toISOString() }, null, 2) + "\n",
  "utf-8"
);
console.log("\n✅ 版本标记: .harness/version.json");

console.log(`\n📊 结果: ${installed} 已安装, ${skipped} 已跳过\n`);
console.log("💡 下一步:");
console.log(`   1. 安装全局 Skill（只需一次）: ${SKILL_INSTALL_CMD}`);
console.log("   2. 在 Agent 里说：帮我用 harness 初始化（新项目）或清洗（老项目）这个仓库");
console.log("   3. 之后随时运行 node scripts/gc-scan.mjs 体检\n");

if (skipped > 0) {
  console.log("💡 已有文件被跳过（例如你原来的 AGENTS.md），harness 技能会帮你合并。--force 可强制覆盖。\n");
}
