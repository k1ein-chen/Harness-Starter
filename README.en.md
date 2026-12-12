<div align="center">

# Harness Starter

A **small kernel + cleanup skill** engineering harness for AI coding agents.  
Turn bloated prose rules into deterministic scripts, tests, and safety hooks.

<p>
  <img src="https://img.shields.io/badge/license-MIT-green" alt="MIT License">
  <img src="https://img.shields.io/badge/agent-Claude%20Code%20%7C%20Codex%20%7C%20Cursor-blue" alt="Multi-Agent">
  <img src="https://img.shields.io/badge/tests-107%20passing-brightgreen" alt="107 tests passing">
</p>

> **Core idea**: Prose instructions are the least reliable layer for constraining agents.  
> Run the global `harness-clean` skill to convert enforceable rules into code, delete restatements and stale prose, and shrink `AGENTS.md`; then let the lightweight kernel enforce invariants continuously.

<br>

https://github.com/k1ein-chen/Harness-Starter

</div>

---

## Quick Start (Two Steps)

### Step 1: Install the kernel into your repository

```bash
npx github:k1ein-chen/Harness-Starter                  # Install in current directory
npx github:k1ein-chen/Harness-Starter /path/to/project # Install in target directory
npx github:k1ein-chen/Harness-Starter --force          # Overwrite existing files
```

Existing files (such as your current `AGENTS.md` or `.gitignore`) are skipped by default so Step 2 can merge them cleanly.

### Step 2: Install the global cleanup skill (once per machine)

```bash
npx skills add k1ein-chen/Harness-Starter --skill harness-clean -g
```

Then open your project and tell your agent:

```text
Clean and harden this repo with harness-clean
```

The agent inventories all agent-facing text, classifies every rule, and **waits for your approval before editing**: enforceable rules become checks (in your existing linter/test suite, or as Node scripts under scripts/checks picked up by `gc-scan`), bad examples are fixed, `AGENTS.md` is trimmed under 3 KB, and a handover report is written.

> Optional global skill for checking technical proposals before coding: `npx skills add k1ein-chen/Harness-Starter --skill tech-review -g`.

---

## Workflow

```mermaid
flowchart LR
  A["npx github:k1ein-chen/Harness-Starter"] --> B["Install kernel<br/>hooks + gc-scan + CI + handover"]
  C["npx skills add ... -g<br/>Global harness-clean"] --> D["Inventory & clean repo"]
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
| **Static Scanner & CI Gate** | `scripts/gc-scan.mjs` + `.github/workflows/harness-gc.yml` | Checks root-instruction budget (3 KB), lockfile sync, broken doc refs, handover index, debug residue, hook registry, and custom checks; every finding includes a fix hint |
| **Safety Guardrails (Hooks)** | `.agents/hooks/pre-tool-check.mjs` | Blocks edits to `.env` and destructive commands (`rm -rf`, `Remove-Item -Recurse -Force`, `git push --force`) |
| **Cold-Start Context** | `.agents/hooks/session-context.mjs` | Injects git status and the latest handover route summary on session start |
| **Handoff Workflow (HDD)** | `.agents/skills/handover/SKILL.md` | Archives ADR / SOP / Handover docs in `docs/handovers/` and maintains the index |
| **Goal Verification Gate** | `scripts/verify-goal.mjs` | Validates JSON goal specs (checks + forbidden paths) with a 3-failure circuit breaker |
| **Mode Switch & Upgrades** | `scripts/mode.mjs` / `scripts/upgrade.mjs` | Temporarily relax command blocking; upgrade kernel files without touching user-owned files |

> **Compatibility**: `AGENTS.md`, `gc-scan`, `verify-goal`, `handover`, and `harness-clean` work with any coding agent (Claude Code, Codex, Cursor, Pi, etc.). `PreToolUse` / `SessionStart` hooks are verified against the **Claude Code** hook protocol.

---

## Installed Directory Structure

```text
your-project/
├── AGENTS.md                        # Minimal root instructions (commands + judgment calls, ≤ 3 KB)
├── CLAUDE.md                        # Single-line facade: @AGENTS.md
├── .lsp.json                        # Language Server config (optional)
├── .gitignore                       # Ignores runtime state & upgrade backups
├── .github/workflows/harness-gc.yml # Runs gc-scan --ci on push / PR
│
├── docs/handovers/
│   └── README.md                    # Handover index (user-owned, never overwritten on upgrade)
│
├── scripts/                         # Pure Node.js standard library, zero runtime deps
│   ├── manifest.mjs                 # Kernel vs user-owned file manifest
│   ├── check.mjs                    # Environment & setup check
│   ├── gc-scan.mjs                  # Static scanner (--inventory / --json / --ci)
│   ├── verify-goal.mjs              # Goal verification gate
│   ├── mode.mjs                     # Mode / phase switch
│   ├── upgrade.mjs                  # Kernel upgrade engine (--dry-run supported)
│   └── checks/                      # (Optional) Repo-specific checks *.mjs
│
├── .agents/
│   ├── hooks/                       # Safety interceptors & session-start context
│   └── skills/handover/             # Handover skill & ADR / SOP / Handover templates
│
└── .claude/
    └── settings.json                # Claude Code hook registry
```

> Optional hooks (`post-tool-check.mjs` / `pre-compact.mjs`) are off by default. Follow the `gc-scan` info hint to register them in `.claude/settings.json`.

---

## Common Commands

```bash
# Inventory all agent-facing text and byte sizes
node scripts/gc-scan.mjs --inventory

# Run static health scan (--json for JSON, --ci fails on critical)
node scripts/gc-scan.mjs
node scripts/gc-scan.mjs --ci

# Run environment check
node scripts/check.mjs

# Temporarily relax dangerous-command blocking (.env protection stays on)
node scripts/mode.mjs mode tweak
node scripts/mode.mjs mode full

# Upgrade kernel files (never overwrites AGENTS.md, settings.json, or handover index)
node scripts/upgrade.mjs --dry-run
node scripts/upgrade.mjs
```

---

<div align="center">

[中文](README.md) · MIT License

</div>
