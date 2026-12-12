#!/usr/bin/env node
/**
 * mode.mjs — Harness 模式与阶段状态机
 *
 * 确定性管理 Harness 状态文件（与 hooks 共用 getHarnessPaths，默认 `.harness/state.json`）。
 * 实际效果：mode=tweak 或 phase=design 时，pre-tool-check 放行危险命令（.env 保护始终生效）。
 *
 * 用法:
 *   node scripts/mode.mjs status
 *   node scripts/mode.mjs mode <full|hotfix|tweak>
 *   node scripts/mode.mjs phase <design|build|fix>
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { dirname, resolve } from "path";
import { fileURLToPath } from "url";
import { getHarnessPaths } from "../.agents/hooks/lib/harness-context.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const defaultProjectRoot = resolve(__dirname, "..");

export const VALID_MODES = ["full", "hotfix", "tweak"];
export const VALID_PHASES = ["design", "build", "fix"];
export const MODE_PHASE_COUPLING = {
  hotfix: "fix",
  tweak: "design",
};

const DEFAULT_STATE = { phase: "build", mode: "full", since: "" };

function stateFilePath(projectRoot) {
  return getHarnessPaths(projectRoot).stateFile;
}

/**
 * 读取当前 Harness 状态；文件缺失时返回默认状态。
 *
 * @param {string} [projectRoot]
 * @returns {{ phase: string, mode: string, since: string }}
 */
export function readHarnessState(projectRoot = defaultProjectRoot) {
  const path = stateFilePath(projectRoot);
  if (!existsSync(path)) {
    return { ...DEFAULT_STATE };
  }
  const parsed = JSON.parse(readFileSync(path, "utf-8"));
  return {
    phase: parsed.phase || "build",
    mode: parsed.mode || "full",
    since: parsed.since || "",
  };
}

function writeHarnessState(projectRoot, state) {
  const path = stateFilePath(projectRoot);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(state, null, 2) + "\n", "utf-8");
}

/**
 * 切换 Harness 模式（hotfix 自动联动 phase=fix，tweak 自动联动 phase=design）。
 *
 * @param {string} projectRoot
 * @param {string} mode
 * @param {Date} [now]
 * @returns {{ phase: string, mode: string, since: string }}
 */
export function setMode(projectRoot, mode, now = new Date()) {
  if (!VALID_MODES.includes(mode)) {
    throw new Error(`Invalid mode "${mode}". Expected one of: ${VALID_MODES.join(", ")}`);
  }
  const current = existsSync(stateFilePath(projectRoot))
    ? readHarnessState(projectRoot)
    : { ...DEFAULT_STATE };
  const coupledPhase = MODE_PHASE_COUPLING[mode];
  const next = {
    phase: coupledPhase || current.phase || "build",
    mode,
    since: now.toISOString(),
  };
  writeHarnessState(projectRoot, next);
  return next;
}

/**
 * 切换开发阶段。
 *
 * @param {string} projectRoot
 * @param {string} phase
 * @param {Date} [now]
 * @returns {{ phase: string, mode: string, since: string }}
 */
export function setPhase(projectRoot, phase, now = new Date()) {
  if (!VALID_PHASES.includes(phase)) {
    throw new Error(`Invalid phase "${phase}". Expected one of: ${VALID_PHASES.join(", ")}`);
  }
  const current = existsSync(stateFilePath(projectRoot))
    ? readHarnessState(projectRoot)
    : { ...DEFAULT_STATE };
  const next = {
    phase,
    mode: current.mode || "full",
    since: now.toISOString(),
  };
  writeHarnessState(projectRoot, next);
  return next;
}

/**
 * 格式化状态摘要。
 *
 * @param {{ phase: string, mode: string, since?: string }} state
 * @returns {string}
 */
export function formatStatus(state) {
  const since = state.since ? ` (since ${state.since})` : "";
  const extra =
    state.mode === "tweak" || state.phase === "design"
      ? " — 危险命令拦截已放行，.env 保护仍生效"
      : " — 全部拦截生效";
  return `当前 Harness 状态：阶段=${state.phase}, 模式=${state.mode}${since}${extra}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd = "status", arg] = process.argv.slice(2);
  try {
    if (cmd === "status") {
      const state = readHarnessState(defaultProjectRoot);
      console.log(formatStatus(state));
    } else if (cmd === "mode") {
      const state = setMode(defaultProjectRoot, arg);
      console.log(formatStatus(state));
    } else if (cmd === "phase") {
      const state = setPhase(defaultProjectRoot, arg);
      console.log(formatStatus(state));
    } else {
      console.error("用法: node scripts/mode.mjs <status|mode <full|hotfix|tweak>|phase <design|build|fix>>");
      process.exit(1);
    }
  } catch (err) {
    console.error("❌ " + err.message);
    process.exit(1);
  }
}
