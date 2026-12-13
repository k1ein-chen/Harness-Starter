<div align="center">

# Harness Starter

Let code govern your AI, instead of piling more rules into `AGENTS.md`.

<p>
  <img src="https://img.shields.io/badge/license-MIT-green" alt="MIT License">
  <img src="https://img.shields.io/badge/agent-Claude%20Code%20%7C%20Codex%20%7C%20Cursor-blue" alt="Multi-Agent">
</p>

[中文](README.md)

</div>

---

Every time a coding agent makes a mistake, the usual reflex is to append another "never do X" line to a Markdown file. Over time, the docs bloat, models still ignore them, and context gets wasted. Meanwhile, heavy agent frameworks dump dozens of workflow files into your repo and take control away from you.

**Harness Starter goes the other way.** Anything a type, test, or script can catch doesn't belong in prose. For new projects, it helps you lock in direction through quick recommended choices; for existing repos, it turns verbal rules into automated checks — while staying light enough to leave your source directories untouched. Don't want it anymore? Delete `.harness/` and it's gone.

Model-agnostic and agent-agnostic. Hand this repo URL to your agent and let it handle the rest — hack on it and make it your own.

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

## 🤖 For AI Agents

> The human didn't want to type commands — don't just summarize this README, run these 4 steps (hands off business files until approved):

1. **Install kernel**: run `npx --yes github:k1ein-chen/Harness-Starter` (add `--claude` in Claude Code for safety hooks).
2. **Install skills**: run `npx --yes skills add k1ein-chen/Harness-Starter --skill harness --skill handover -g -y` (or read `skills/harness/SKILL.md` directly).
3. **New repo**: no open-ended quizzes — research first, present 3 recommended choices (MVP & non-goals / mainstream vs. latest stack / verification & red lines), then write files.
4. **Existing repo**: run `node .harness/gc-scan.mjs --inventory`, present the classification & 3-tier hardening table, wait for approval, then clean.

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
