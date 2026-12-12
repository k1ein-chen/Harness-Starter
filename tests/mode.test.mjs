/**
 * tests/mode.test.mjs — mode.mjs 状态机测试
 */

import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import {
  VALID_MODES,
  VALID_PHASES,
  readHarnessState,
  setMode,
  setPhase,
  formatStatus,
} from "../scripts/mode.mjs";
import { createVirtualProject } from "./setup.mjs";

describe("mode.mjs: 状态机与耦合规则", () => {
  it("默认状态读取与初始化", () => {
    const { projectRoot, cleanup } = createVirtualProject({});
    const st = readHarnessState(projectRoot);
    expect(st.mode).toBe("full");
    expect(st.phase).toBe("build");
    cleanup();
  });

  it("hotfix 模式自动联动 phase=fix 并持久化", () => {
    const { projectRoot, cleanup } = createVirtualProject({});
    const fixedNow = new Date("2026-12-07T00:00:00.000Z");
    const next = setMode(projectRoot, "hotfix", fixedNow);
    expect(next.mode).toBe("hotfix");
    expect(next.phase).toBe("fix");
    expect(next.since).toBe("2026-12-07T00:00:00.000Z");

    const persisted = JSON.parse(readFileSync(join(projectRoot, ".harness/state.json"), "utf-8"));
    expect(persisted).toEqual(next);
    expect(formatStatus(persisted)).toContain("阶段=fix, 模式=hotfix");
    cleanup();
  });

  it("tweak 模式自动联动 phase=design", () => {
    const { projectRoot, cleanup } = createVirtualProject({});
    const next = setMode(projectRoot, "tweak");
    expect(next.mode).toBe("tweak");
    expect(next.phase).toBe("design");
    cleanup();
  });

  it("setPhase 保留当前 mode 且校验合法阶段", () => {
    const { projectRoot, cleanup } = createVirtualProject({});
    setMode(projectRoot, "full");
    const next = setPhase(projectRoot, "design");
    expect(next.mode).toBe("full");
    expect(next.phase).toBe("design");
    cleanup();
  });

  it("非法 mode 或 phase 抛出明确错误", () => {
    const { projectRoot, cleanup } = createVirtualProject({});
    expect(VALID_MODES).toEqual(["full", "hotfix", "tweak"]);
    expect(VALID_PHASES).toEqual(["design", "build", "fix"]);
    expect(() => setMode(projectRoot, "turbo")).toThrow(/Invalid mode/);
    expect(() => setPhase(projectRoot, "deploy")).toThrow(/Invalid phase/);
    cleanup();
  });
});
