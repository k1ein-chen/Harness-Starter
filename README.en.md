<div align="center">

# Harness Starter

A **minimal 12-file kernel + unified global skill** engineering harness for AI coding agents.  
Start greenfield projects from first principles with lean docs and guardrails; clean existing repos by turning prose rules into deterministic checks.

<p>
  <img src="https://img.shields.io/badge/license-MIT-green" alt="MIT License">
  <img src="https://img.shields.io/badge/agent-Claude%20Code%20%7C%20Codex%20%7C%20Cursor-blue" alt="Multi-Agent">
  <img src="https://img.shields.io/badge/tests-74%20passing-brightgreen" alt="74 tests passing">
</p>

> **Core idea**: Prose instructions are the least reliable layer for constraining agents.  
> One global `harness` skill covers both stages — first-principles setup (lean `AGENTS.md` + initial ADR) for new repos, and prose-to-checks cleanup for existing repos — backed by a 12-file kernel that enforces invariants continuously.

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
npx skills add k1ein-chen/Harness-Starter --skill harness --skill handover -g
```

Then open your project and prompt your agent based on its stage:

- **New project (greenfield)**: `Initialize this project with harness from first principles`  
  The agent aligns on 4 core questions (root problem, MVP & non-goals, stack & runtime verification command, hard red lines) before writing a lean `AGENTS.md`, an initial ADR in `docs/handovers/`, and your first deterministic check.
- **Existing project (midway)**: `Clean and harden this repo with harness`  
  The agent inventories all agent-facing text, classifies every rule, and **waits for your approval before editing**: enforceable rules are hardened in trust-pyramid order (design/types first → existing linter/test suite → Node scripts under scripts/checks picked up by `gc-scan`), bad examples are fixed, `AGENTS.md` is trimmed under 3 KB, and runtime verification + a handover report close the loop.

> Optional global skill: `--skill tech-review` (verify technical proposals against current best practices before coding).

---

## Workflow

```mermaid
flowchart LR
  A["npx github:k1ein-chen/Harness-Starter"] --> B["Install 12-file kernel<br/>hooks + gc-scan + CI + handover index"]
  C["npx skills add ... -g<br/>Global harness & handover"] --> D{"New / Existing"}
  D -->|Greenfield| E["First-principles dialog<br/>Lean AGENTS.md + initial ADR"]
  D -->|Midway| F["Inventory & clean<br/>Prose rules -> code checks"]
  E --> B
  F --> B
  B --> G["Continuous enforcement in dev & CI"]
  G -.Drift / over budget.-> F
```

## Core Components

| Module | Location | Responsibility |
|---|---|---|
| **Unified Skill (global)** | `skills/harness/SKILL.md` | Routes by stage: first-principles lean setup for new repos; inventory → checks → prune → report for existing repos |
| **Handover Skill (global)** | `skills/handover/SKILL.md` | Archives Handover / ADR / SOP docs in `docs/handovers/` and maintains the index |
| **Scanner & CI Gate** | `scripts/gc-scan.mjs` + `.github/workflows/harness-gc.yml` | Checks root-instruction budget (3 KB), debug residue, lockfile sync, hook registry, broken doc refs, handover index, and custom checks; every finding includes a fix hint |
| **Safety Guardrails (Hooks)** | `.agents/hooks/pre-tool-check.mjs` | Blocks edits to `.env` and destructive commands (`rm -rf`, `Remove-Item -Recurse -Force`, `git push --force`) |
| **Cold-Start Context** | `.agents/hooks/session-context.mjs` | Injects git status and the latest handover route summary on session start |
| **Non-destructive Upgrades** | `scripts/upgrade.mjs` | Upgrades kernel files with backups without touching user-owned files |

> **Compatibility**: `AGENTS.md`, `gc-scan`, `harness`, and `handover` work with any coding agent (Claude Code, Codex, Cursor, Pi, etc.). `PreToolUse` / `SessionStart` hooks are verified against the **Claude Code** hook protocol.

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
