#!/usr/bin/env node
/**
 * verify-goal.mjs — 机械化目标定义校验与验证门
 *
 * 强制执行 Goal-Driven Execution 四要素：
 *   1. 可机器验证的命令清单 (checks)
 *   2. 显式边界条件 (forbiddenPaths / boundaries)
 *   3. 失败降级熔断 (maxRetries, 默认 3 次连续失败触发 Circuit Breaker)
 *   4. 目标分层 (goal / longTermGoal)
 *
 * 用法:
 *   node scripts/verify-goal.mjs --spec <goal-spec.json> [--json]
 */

import { execSync } from "child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { dirname, join, resolve } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const defaultProjectRoot = resolve(__dirname, "..");

/**
 * 校验 GoalSpec 对象是否满足四项硬性要求。
 *
 * @param {object} spec
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validateGoalSpec(spec) {
  const errors = [];
  if (!spec || typeof spec !== "object") {
    return { valid: false, errors: ["GoalSpec must be a JSON object"] };
  }
  if (typeof spec.goal !== "string" || !spec.goal.trim()) {
    errors.push("Missing non-empty 'goal'");
  }
  if (!Array.isArray(spec.checks) || spec.checks.length === 0) {
    errors.push("Missing non-empty 'checks' array of verifiable commands");
  } else {
    spec.checks.forEach((c, idx) => {
      if (!c || typeof c.name !== "string" || !c.name.trim()) {
        errors.push(`checks[${idx}] missing 'name'`);
      }
      if (!c || typeof c.command !== "string" || !c.command.trim()) {
        errors.push(`checks[${idx}] missing 'command'`);
      }
    });
  }
  const hasForbidden = Array.isArray(spec.forbiddenPaths);
  const hasBoundaries = Array.isArray(spec.boundaries) && spec.boundaries.length > 0;
  if (!hasForbidden && !hasBoundaries) {
    errors.push("Missing boundary definition ('forbiddenPaths' or non-empty 'boundaries')");
  }
  if (spec.maxRetries !== undefined && (!Number.isInteger(spec.maxRetries) || spec.maxRetries < 1)) {
    errors.push("'maxRetries' must be a positive integer");
  }
  return { valid: errors.length === 0, errors };
}

function defaultRunCmd(command, cwd) {
  try {
    const stdout = execSync(command, { cwd, encoding: "utf-8", stdio: "pipe", timeout: 30000 });
    return { ok: true, output: stdout.trim() };
  } catch (err) {
    const out = [err.stdout, err.stderr, err.message].filter(Boolean).join("\n").trim();
    return { ok: false, output: out };
  }
}

function matchForbiddenPath(changedFile, pattern) {
  const normFile = changedFile.replace(/\\/g, "/").replace(/^\.\//, "");
  const normPattern = pattern.replace(/\\/g, "/").replace(/^\.\//, "");
  if (normPattern.endsWith("/")) {
    return normFile.startsWith(normPattern);
  }
  if (normPattern.includes("*")) {
    const regex = new RegExp(
      "^" + normPattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$"
    );
    return regex.test(normFile);
  }
  return normFile === normPattern;
}

/**
 * 执行目标验证并维护 3 次失败熔断计数。
 *
 * @param {object} spec
 * @param {{ projectRoot?: string, runCmd?: Function, statePath?: string }} [options]
 */
export function verifyGoal(spec, options = {}) {
  const validation = validateGoalSpec(spec);
  if (!validation.valid) {
    throw new Error("Invalid GoalSpec: " + validation.errors.join("; "));
  }

  const projectRoot = options.projectRoot || defaultProjectRoot;
  const runCmd = options.runCmd || defaultRunCmd;
  const statePath = options.statePath || join(projectRoot, ".harness", "goal-state.json");
  const maxRetries = spec.maxRetries ?? 3;

  const checkResults = spec.checks.map((c) => {
    const res = runCmd(c.command, projectRoot);
    return {
      name: c.name,
      command: c.command,
      ok: Boolean(res && res.ok),
      output: (res && res.output ? String(res.output) : "").slice(0, 400),
    };
  });

  const boundaryViolations = [];
  const forbidden = Array.isArray(spec.forbiddenPaths) ? spec.forbiddenPaths : [];
  if (forbidden.length > 0) {
    const diffRes = runCmd("git diff --name-only", projectRoot);
    const stagedRes = runCmd("git diff --cached --name-only", projectRoot);
    const changed = new Set(
      [diffRes?.output || "", stagedRes?.output || ""]
        .join("\n")
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean)
    );
    for (const file of changed) {
      for (const pat of forbidden) {
        if (matchForbiddenPath(file, pat)) {
          boundaryViolations.push({ file, rule: pat });
        }
      }
    }
  }

  const passedChecks = checkResults.filter((c) => c.ok).length;
  const allChecksPassed = passedChecks === checkResults.length && boundaryViolations.length === 0;
  const status = allChecksPassed ? "PASS" : passedChecks > 0 ? "PARTIAL" : "FAIL";

  let prevFailures = 0;
  if (existsSync(statePath)) {
    try {
      const prev = JSON.parse(readFileSync(statePath, "utf-8"));
      if (prev.goal === spec.goal && typeof prev.consecutiveFailures === "number") {
        prevFailures = prev.consecutiveFailures;
      }
    } catch {
      prevFailures = 0;
    }
  }

  const consecutiveFailures = status === "PASS" ? 0 : prevFailures + 1;
  const circuitBreakerTripped = consecutiveFailures >= maxRetries;

  mkdirSync(dirname(statePath), { recursive: true });
  writeFileSync(
    statePath,
    JSON.stringify(
      {
        goal: spec.goal,
        status,
        consecutiveFailures,
        circuitBreakerTripped,
        updatedAt: new Date().toISOString(),
      },
      null,
      2
    ) + "\n",
    "utf-8"
  );

  return {
    goal: spec.goal,
    longTermGoal: spec.longTermGoal || null,
    status,
    checks: checkResults,
    boundaryViolations,
    consecutiveFailures,
    maxRetries,
    circuitBreakerTripped,
  };
}

/**
 * 格式化验证报告。
 *
 * @param {ReturnType<typeof verifyGoal>} result
 * @returns {string}
 */
export function formatReport(result) {
  const lines = [
    `目标：${result.goal}`,
    result.longTermGoal ? `长期目标：${result.longTermGoal}` : null,
    `验证结果：${result.status}`,
    "",
    "逐项验证：",
  ].filter(Boolean);

  result.checks.forEach((c, idx) => {
    lines.push(`  ${idx + 1}. [${c.name}] ${c.ok ? "PASS" : "FAIL"} — ${c.command}`);
  });

  if (result.boundaryViolations.length > 0) {
    lines.push("", "边界违规：");
    for (const v of result.boundaryViolations) {
      lines.push(`  - ${v.file} (matched ${v.rule})`);
    }
  }

  if (result.circuitBreakerTripped) {
    lines.push("", `CIRCUIT BREAKER: 连续 ${result.consecutiveFailures}/${result.maxRetries} 次失败，停止自动重试并汇报人类。`);
  }

  return lines.join("\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const specIdx = args.indexOf("--spec");
  const isJson = args.includes("--json");
  if (specIdx === -1 || !args[specIdx + 1]) {
    console.error("用法: node scripts/verify-goal.mjs --spec <goal-spec.json> [--json]");
    process.exit(1);
  }
  try {
    const spec = JSON.parse(readFileSync(resolve(args[specIdx + 1]), "utf-8"));
    const result = verifyGoal(spec, { projectRoot: defaultProjectRoot });
    if (isJson) {
      process.stdout.write(JSON.stringify(result, null, 2) + "\n");
    } else {
      console.log(formatReport(result));
    }
    if (result.status !== "PASS") {
      process.exit(1);
    }
  } catch (err) {
    console.error("❌ " + err.message);
    process.exit(1);
  }
}
