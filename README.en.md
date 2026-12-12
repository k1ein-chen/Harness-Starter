<div align="center">

# Harness Starter

A **minimal kernel + global cleanup skill** engineering harness for AI coding agents.  
Turn bloated prose rules into deterministic scripts, tests, and safety hooks.

<p>
  <img src="https://img.shields.io/badge/license-MIT-green" alt="MIT License">
  <img src="https://img.shields.io/badge/agent-Claude%20Code%20%7C%20Codex%20%7C%20Cursor-blue" alt="Multi-Agent">
  <img src="https://img.shields.io/badge/tests-74%20passing-brightgreen" alt="74 tests passing">
</p>

> **Core idea**: Prose instructions are the least reliable layer for constraining agents.  
> Run the global `harness-clean` skill to convert enforceable rules into code, delete restatements and stale prose, and shrink `AGENTS.md`; then let the 12-file kernel enforce invariants continuously.

<br>

https://github.com/k1ein-chen/Harness-Starter

</div>

---

## Quick Start (Two Steps)

### Step 1: Install the minimal kernel into your repository

```bash
npx github:k1ein-chen/Harness-Starter                  # Install in current directory
npx github:k1ein-chen/Harness-Starter /path/to/project # Install in target directory
npx github:k1ein-chen/Harness-Starter --force          # Overwrite existing files
```

Existing files (such as your current `AGENTS.md` or `.gitignore`) are skipped by default so Step 2 can merge them cleanly.

### Step 2: Install the global skills (once per machine)

```bash
npx skills add k1ein-chen/Harness-Starter --skill harness-clean --skill handover -g
```

Then open your project and tell your agent:

```text
Clean and harden this repo with harness-clean
```

The agent inventories all agent-facing text, classifies every rule, and **waits for your approval before editing**: enforceable rules become checks (in your existing linter/test suite, or as Node scripts under scripts/checks picked up by `gc-scan`), bad examples are fixed, `AGENTS.md` is trimmed under 3 KB, and a handover report is written.

> Optional global skill: `--skill tech-review` (verify technical proposals against current best practices before coding).

---

## Workflow

```mermaid
flowchart LR
  A["npx github:k1ein-chen/Harness-Starter"] --> B["Install 12-file kernel<br/>hooks + gc-scan + CI + handover index"]
  C["npx skills add ... -g<br/>Global harness-clean & handover"] --> D["Inventory & clean repo"]
  D --> E["Prune prose<br/>Shrink AGENTS.md"]
  D --> F["Generate repo-specific checks"]
  F --> B
  B --> G["Continuous enforcement in dev & CI"]
  G -.Drift / over budget.-> D
```

## Core Components

| Module | Location | Responsibility |
|---|---|---|
| **Cleanup Skill (global)** | `skills/harness-clean/SKILL.md` | Inventory → classify → build & prove checks → prune prose → write report |
| **Handover Skill (global)** | `skills/handover/SKILL.md` | Archives Handover / ADR / SOP docs in `docs/handovers/` and maintains the index |
| **Scanner & CI Gate** | `scripts/gc-scan.mjs` + `.github/workflows/harness-gc.yml` | Checks root-instruction budget (3 KB), debug residue, lockfile sync, hook registry, broken doc refs, handover index, and custom checks; every finding includes a fix hint |
| **Safety Guardrails (Hooks)** | `.agents/hooks/pre-tool-check.mjs` | Blocks edits to `.env` and destructive commands (`rm -rf`, `Remove-Item -Recurse -Force`, `git push --force`) |
| **Cold-Start Context** | `.agents/hooks/session-context.mjs` | Injects git status and the latest handover route summary on session start |
| **Non-destructive Upgrades** | `scripts/upgrade.mjs` | Upgrades kernel files with backups without touching user-owned files |

> **Compatibility**: `AGENTS.md`, `gc-scan`, `harness-clean`, and `handover` work with any coding agent (Claude Code, Codex, Cursor, Pi, etc.). `PreToolUse` / `SessionStart` hooks are verified against the **Claude Code** hook protocol.

---

## Installed Directory Structure (12 files)

```text
your-project/
├── AGENTS.md                        # Minimal root instructions (commands + judgment calls, ≤ 3 KB)
├── CLAUDE.md                        # Single-line facade: @AGENTS.md
├── .gitignore                       # Ignores runtime state & upgrade backups
├── .github/workflows/harness-gc.yml # Runs gc-scan --ci on push / PR
├── docs/handovers/README.md         # Handover index (user-owned, never overwritten on upgrade)
├── .claude/settings.json            # Claude Code hook registry
├── .agents/hooks/
│   ├── pre-tool-check.mjs           # Safety interceptor (.env & dangerous commands)
│   ├── session-context.mjs          # Session-start breakpoint injection
│   └── lib/harness-context.mjs      # Shared utility functions
└── scripts/                         # Pure Node.js standard library, zero runtime deps
    ├── manifest.mjs                 # Kernel vs user-owned file manifest
    ├── gc-scan.mjs                  # Single health scanner (--inventory / --json / --ci)
    ├── upgrade.mjs                  # Kernel upgrade engine (--dry-run supported)
    └── checks/                      # (Optional) Repo-specific checks *.mjs
```

---

## Common Commands

```bash
# Inventory all agent-facing text and byte sizes
node scripts/gc-scan.mjs --inventory

# Run static health scan (--json for JSON, --ci fails on critical)
node scripts/gc-scan.mjs
node scripts/gc-scan.mjs --ci

# Upgrade kernel files (never overwrites AGENTS.md, settings.json, or handover index)
node scripts/upgrade.mjs --dry-run
node scripts/upgrade.mjs
```

---

<div align="center">

[中文](README.md) · MIT License

</div>
