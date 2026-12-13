<div align="center">

# Harness Starter

A **4-file zero-clutter universal kernel + unified global skill** engineering harness for AI coding agents.  
Start greenfield projects from first principles with lean docs and guardrails; clean existing repos by turning prose rules into deterministic checks.

<p>
  <img src="https://img.shields.io/badge/license-MIT-green" alt="MIT License">
  <img src="https://img.shields.io/badge/agent-Claude%20Code%20%7C%20Codex%20%7C%20Cursor-blue" alt="Multi-Agent">
  <img src="https://img.shields.io/badge/tests-70%20passing-brightgreen" alt="70 tests passing">
</p>

> **Core idea**: Prose instructions are the least reliable layer for constraining agents.  
> One global `harness` skill covers both stages — first-principles setup (lean `AGENTS.md` + initial ADR) for new repos, and prose-to-checks cleanup for existing repos. Default install adds only **4 vendor-neutral files** (zero pollution in your business dirs; delete `.harness/` to uninstall). Pass `--claude` to opt into Claude Code safety hooks.

<br>

https://github.com/k1ein-chen/Harness-Starter

</div>

---

## Quick Start

### Option 1: Just hand the link to your AI Agent (Recommended)

Send this single line to Claude Code / Cursor / Codex / Antigravity:

```text
Set up Harness Starter for this project using https://github.com/k1ein-chen/Harness-Starter
```

Then just pick from a few recommended options or approve the cleanup plan — no terminal typing required.

### Option 2: Run the two commands yourself

#### 1. Install the minimal kernel into your repository

```bash
npx github:k1ein-chen/Harness-Starter                  # Default: 4 universal files (only 2 added on existing repos)
npx github:k1ein-chen/Harness-Starter --claude         # Claude Code: also enable safety & cold-start hooks
npx github:k1ein-chen/Harness-Starter /path/to/project # Install in target directory
npx github:k1ein-chen/Harness-Starter --upgrade        # Upgrade kernel only (backs up, preserves user files)
```

Never touches `src/`, `scripts/`, or `docs/`, and drops no vendor-specific files (modern Claude Code reads `AGENTS.md` natively when `CLAUDE.md` is absent). Existing files (`AGENTS.md`, `.gitignore`) are skipped so the next step can merge them cleanly.

#### 2. Install the global skills (once per machine)

```bash
npx skills add k1ein-chen/Harness-Starter --skill harness --skill handover -g
```

Then open your project and prompt your agent based on its stage:

- **New project (greenfield)**: `Initialize this project with harness — I want to build XXX`  
  No open-ended quizzes: give a one-line idea and the agent researches current options, then presents 3 recommended multiple-choice decisions (MVP & non-goals, mainstream vs. latest tech approaches, plus proposed runtime verification & red-line checks). Pick or say "use all recommended", and it writes a lean `AGENTS.md`, an initial ADR, and your first deterministic check.
- **Existing project (midway)**: `Clean and harden this repo with harness`  
  The agent inventories all agent-facing text, classifies every rule, and **waits for your approval before editing**: enforceable rules are hardened in trust-pyramid order (design/types first → existing linter/test suite → Node scripts under .harness/checks picked up by `gc-scan`), bad examples are fixed, `AGENTS.md` is trimmed under 3 KB, and runtime verification + a handover report close the loop.

> Optional global skill: `--skill tech-review` (verify technical proposals against current best practices before coding).

---

## 🤖 Note to AI Agents (Got this URL? Skip the summary and get to work)

> Hey fellow agent: the human pasted this link because they'd rather not type CLI commands themselves. **Please don't just summarize this README back at them** — run these 3 steps directly (and hands off their business files until they give the green light):

1. **Install the kernel**: run `npx --yes github:k1ein-chen/Harness-Starter` in the target repo root (if you're Claude Code, add `--claude` to put on the `.env` / `rm -rf` safety mittens). Existing files are skipped automatically.
2. **Install the global skills**: run `npx --yes skills add k1ein-chen/Harness-Starter --skill harness --skill handover -g` (if the environment blocks global installs, read `skills/harness/SKILL.md` directly).
3. **Run the right workflow** (follow `skills/harness/SKILL.md`; **no editing user files before confirmation**):
   - **New repo**: spare the human an open-ended quiz — do your homework first and present 3 recommended multiple-choice decisions (MVP & non-goals / mainstream vs. latest tech stack / proposed runtime verification & red lines) so they can just reply "use all recommended".
   - **Existing repo**: run `node .harness/gc-scan.mjs --inventory` first, show the classification & 3-tier hardening table, wait for approval, then clean house.

---

## Workflow

```mermaid
flowchart LR
  A["npx github:k1ein-chen/Harness-Starter"] --> B["Install 4-file universal kernel<br/>(--claude adds optional hooks)"]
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
| **Unified Skill (global)** | `skills/harness/SKILL.md` | Routes by stage: first-principles lean setup for new repos; inventory → 3-tier hardening → prune → report for existing repos |
| **Handover Skill (global)** | `skills/handover/SKILL.md` | Archives Handover / ADR / SOP docs in `docs/handovers/` (creates the index automatically on first use) |
| **Scanner & CI Gate** | `.harness/gc-scan.mjs` + `.github/workflows/harness-gc.yml` | Checks root-instruction budget (3 KB), debug residue, lockfile sync, hook registry, broken doc refs, handover index, and custom checks; every finding includes a fix hint |
| **Safety Guardrails (opt-in `--claude`)** | `.harness/pre-tool-check.mjs` | Blocks edits to `.env` and destructive commands (`rm -rf`, `Remove-Item -Recurse -Force`, `git push --force`) |
| **Cold-Start Context (opt-in `--claude`)** | `.harness/session-context.mjs` | Injects git status and the latest handover route summary on session start |

> **Compatibility**: The default 4 files and global `harness` / `handover` skills are 100% vendor-neutral (Claude Code, Codex, Cursor, Antigravity, etc.). Opt-in `--claude` hooks are verified against the **Claude Code** hook protocol.

---

## Installed Directory Structure (4 files by default)

```text
your-project/
├── AGENTS.md                        # Minimal root instructions (all agents read it, ≤ 3 KB)
├── .gitignore                       # (Skipped if present) ignores deps & upgrade backups
├── .github/workflows/harness-gc.yml # Runs gc-scan --ci on push / PR
└── .harness/                        # Everything in one box — delete to uninstall
    ├── gc-scan.mjs                  # Single health scanner (--inventory / --json / --ci)
    └── checks/                      # (Optional) Repo-specific checks *.mjs
```

> Passing `--claude` additionally installs `.claude/settings.json`, `.harness/pre-tool-check.mjs`, and `.harness/session-context.mjs`.

---

## Common Commands

```bash
# Inventory all agent-facing text and byte sizes
node .harness/gc-scan.mjs --inventory

# Run static health scan (--json for JSON, --ci fails on critical)
node .harness/gc-scan.mjs
node .harness/gc-scan.mjs --ci

# Non-destructive kernel upgrade (preserves AGENTS.md, settings.json, .harness/checks/)
npx github:k1ein-chen/Harness-Starter --upgrade --dry-run
npx github:k1ein-chen/Harness-Starter --upgrade
```

---

<div align="center">

[中文](README.md) · MIT License

</div>
