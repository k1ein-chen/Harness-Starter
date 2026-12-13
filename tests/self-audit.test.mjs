/**
 * tests/self-audit.test.mjs — 仓库自检门禁（dogfooding）
 *
 * Harness Starter 自己必须通过自己的 gc-scan：根指令在预算内、文档无失效引用、交接索引一致。
 */

import { describe, it, expect } from "vitest";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { scan } from "../.harness/gc-scan.mjs";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

const GATED_TYPES = [
  "root_over_budget",
  "doc_ref_broken",
  "handover_bad_name",
  "handover_not_indexed",
  "handover_no_route_map",
  "settings_invalid",
  "missing_hook",
  "lockfile_out_of_sync",
  "gitignore_blocks_harness",
];

describe("self-audit: 本仓库通过自己的 gc-scan", () => {
  it("0 critical，且门禁类 finding 为空", async () => {
    const result = await scan(repoRoot);
    const gated = result.findings.filter((f) => GATED_TYPES.includes(f.type));
    expect(gated.map((f) => `${f.type} ${f.file}: ${f.message}`)).toEqual([]);
    expect(result.summary.critical).toBe(0);
  });
});
