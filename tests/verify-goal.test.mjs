/**
 * tests/verify-goal.test.mjs — verify-goal.mjs 校验与熔断测试
 */

import { describe, it, expect } from "vitest";
import { validateGoalSpec, verifyGoal, formatReport } from "../scripts/verify-goal.mjs";
import { createVirtualProject } from "./setup.mjs";

describe("verify-goal.mjs: GoalSpec 校验", () => {
  it("拒绝缺少 goal、checks 或 boundary 的 spec", () => {
    const res = validateGoalSpec({ goal: "", checks: [] });
    expect(res.valid).toBe(false);
    expect(res.errors.length).toBeGreaterThanOrEqual(3);
  });

  it("接受完整合法的 GoalSpec", () => {
    const res = validateGoalSpec({
      goal: "修复模式脚本",
      longTermGoal: "全部规则代码化",
      checks: [{ name: "unit tests", command: "npm test" }],
      forbiddenPaths: ["CLAUDE.md"],
      maxRetries: 3,
    });
    expect(res.valid).toBe(true);
    expect(res.errors).toEqual([]);
  });
});

describe("verify-goal.mjs: 执行、边界检查与 3 次熔断", () => {
  const baseSpec = {
    goal: "测试目标门",
    checks: [
      { name: "lint", command: "npm run lint" },
      { name: "test", command: "npm test" },
    ],
    forbiddenPaths: ["tests/"],
    maxRetries: 3,
  };

  it("全部通过且未触及禁止路径 → PASS", () => {
    const { projectRoot, cleanup } = createVirtualProject({});
    const result = verifyGoal(baseSpec, {
      projectRoot,
      runCmd: (cmd) => {
        if (cmd.startsWith("git diff")) return { ok: true, output: "scripts/mode.mjs\n" };
        return { ok: true, output: "ok" };
      },
    });
    expect(result.status).toBe("PASS");
    expect(result.consecutiveFailures).toBe(0);
    expect(result.circuitBreakerTripped).toBe(false);
    expect(formatReport(result)).toContain("验证结果：PASS");
    cleanup();
  });

  it("修改 forbiddenPaths → 降级为 PARTIAL 并记录边界违规", () => {
    const { projectRoot, cleanup } = createVirtualProject({});
    const result = verifyGoal(baseSpec, {
      projectRoot,
      runCmd: (cmd) => {
        if (cmd.startsWith("git diff")) return { ok: true, output: "tests/mode.test.mjs\n" };
        return { ok: true, output: "ok" };
      },
    });
    expect(result.status).toBe("PARTIAL");
    expect(result.boundaryViolations).toHaveLength(1);
    expect(result.boundaryViolations[0].file).toBe("tests/mode.test.mjs");
    cleanup();
  });

  it("连续 3 次失败触发 Circuit Breaker，PASS 后清零", () => {
    const { projectRoot, cleanup } = createVirtualProject({});
    const failingRunner = (cmd) => {
      if (cmd.startsWith("git diff")) return { ok: true, output: "" };
      return { ok: false, output: "failed" };
    };

    const r1 = verifyGoal(baseSpec, { projectRoot, runCmd: failingRunner });
    const r2 = verifyGoal(baseSpec, { projectRoot, runCmd: failingRunner });
    const r3 = verifyGoal(baseSpec, { projectRoot, runCmd: failingRunner });
    expect(r1.consecutiveFailures).toBe(1);
    expect(r2.circuitBreakerTripped).toBe(false);
    expect(r3.consecutiveFailures).toBe(3);
    expect(r3.circuitBreakerTripped).toBe(true);
    expect(formatReport(r3)).toContain("CIRCUIT BREAKER");

    const r4 = verifyGoal(baseSpec, {
      projectRoot,
      runCmd: (cmd) => ({ ok: true, output: cmd.startsWith("git diff") ? "" : "ok" }),
    });
    expect(r4.status).toBe("PASS");
    expect(r4.consecutiveFailures).toBe(0);
    expect(r4.circuitBreakerTripped).toBe(false);
    cleanup();
  });
});
