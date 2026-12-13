/**
 * tests/harness-context.test.mjs — .harness/session-context.mjs 上下文读取测试
 */

import { describe, it, expect, vi } from "vitest";
import {
  getGitContext,
  getLatestHandoverSummary,
  getClaudeMdStatus,
  buildSessionContext,
} from "../.harness/session-context.mjs";
import { createVirtualProject } from "./setup.mjs";

vi.mock("child_process", () => ({
  execSync: vi.fn(() => {
    throw new Error("no git");
  }),
}));

describe("getGitContext", () => {
  it("非 git 目录 → 返回 null", () => {
    const { projectRoot, cleanup } = createVirtualProject({});
    expect(getGitContext(projectRoot)).toBeNull();
    cleanup();
  });
});

describe("getLatestHandoverSummary", () => {
  it("空仓无交接记录 → 返回 null", () => {
    const { projectRoot, cleanup } = createVirtualProject({});
    expect(getLatestHandoverSummary(projectRoot)).toBeNull();
    cleanup();
  });

  it("有交接 README 但无数据行 → 返回 null", () => {
    const { projectRoot, cleanup } = createVirtualProject({
      "docs/handovers/README.md": "# 索引\n| 归档日期 | 文档索引 | 核心主题摘要 | 状态标签 |\n| :--- | :--- | :--- | :--- |\n",
    });
    expect(getLatestHandoverSummary(projectRoot)).toBeNull();
    cleanup();
  });

  it("有交接记录 → 解析首行摘要与路由式摘要", () => {
    const { projectRoot, cleanup } = createVirtualProject({
      "docs/handovers/README.md": `# 索引
| 归档日期 | 文档索引 | 核心主题摘要 | 状态标签 |
| :--- | :--- | :--- | :--- |
| 2026-09-24 | [2026-09-24 重构完成](./2026-09-24_refactor.md) | 完成架构重构 | 生产基准 |
`,
      "docs/handovers/2026-09-24_refactor.md": `# 交接
## 🗺️ 路由式摘要
- **当前系统状态**：已完成重构
- **接班即刻动作**：运行 npm test
`,
    });
    const result = getLatestHandoverSummary(projectRoot);
    expect(result).not.toBeNull();
    expect(result.date).toBe("2026-09-24");
    expect(result.title).toBe("2026-09-24 重构完成");
    expect(result.summary).toBe("完成架构重构");
    expect(result.routeMap).toHaveLength(2);
    cleanup();
  });
});

describe("getClaudeMdStatus & buildSessionContext", () => {
  it("规则文件缺失 → exists=false", () => {
    const { projectRoot, cleanup } = createVirtualProject({});
    expect(getClaudeMdStatus(projectRoot).exists).toBe(false);
    cleanup();
  });

  it("CLAUDE.md 为 @AGENTS.md 且 AGENTS.md 含占位符 → 检出 AGENTS.md 占位符", () => {
    const { projectRoot, cleanup } = createVirtualProject({
      "CLAUDE.md": "@AGENTS.md\n",
      "AGENTS.md": "测试：【待填写】",
    });
    const result = getClaudeMdStatus(projectRoot);
    expect(result.exists).toBe(true);
    expect(result.hasPlaceholders).toBe(true);
    expect(result.file).toBe("AGENTS.md");
    expect(buildSessionContext(projectRoot)).toContain("待填写");
    cleanup();
  });

  it("AGENTS.md 无占位符 → hasPlaceholders=false", () => {
    const { projectRoot, cleanup } = createVirtualProject({
      "AGENTS.md": "# AGENTS.md\n- 测试：npm test\n",
    });
    expect(getClaudeMdStatus(projectRoot).hasPlaceholders).toBe(false);
    cleanup();
  });
});
