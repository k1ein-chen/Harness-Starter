<div align="center">

# Harness Starter

A lightweight, controllable **AI Agent Harness Engineering** starter template.  
Equips AI coding assistants with operational safety guardrails (Hooks), unified behavior guidelines (`AGENTS.md`), and an engineering handoff workflow (HDD).

<p>
  <img src="https://img.shields.io/badge/license-MIT-green" alt="MIT License">
  <img src="https://img.shields.io/badge/agent-Codex%20%7C%20Claude%20Code%20%7C%20Pi%20%7C%20dsh-blue" alt="Multi-Agent">
  <img src="https://img.shields.io/badge/tests-99%20passing-brightgreen" alt="99 tests passing">
</p>

> **Agent Architecture Model**: `Agent = LLM (Compute/Brain) + Harness (Control/Chassis)`  
> Compatible with **OpenAI Codex, Claude Code, Pi Coding Agent, DeepSeek dsh, ZCode**, and other mainstream Agent runtimes.

<br>

https://github.com/k1ein-chen/Harness-Starter

</div>

---

## Key Features

- **Short root instructions + machine enforcement (`AGENTS.md`)**: Root instructions only hold commands and judgment calls a machine can't check (3 KB budget, gated by `gc-scan`). Anything mechanically checkable lives in hooks / scripts / tests instead of prose.
- **Handoff-Driven Development (HDD)**: Built-in `handover` skill specification. Milestone completions and daily wrap-ups archive high-fidelity engineering records (ADR / SOP / Handover) with an automated reverse index table and route summaries.
- **Operational Safety Guardrails (Hooks)**:
  - `PreToolUse`: Hardware-level physical interceptor. Deterministically blocks modifications to `.env` files and destructive commands like `rm -rf`.
  - `SessionStart`: 5ms instant cold start. Injects the latest handover route summary (includes graceful empty-repo fallback, 100% prompt cache friendly).
- **Static Health Scanner (`gc-scan.mjs`)**: Deterministic checks for root-instruction budget, Git status and debug residue, dependency/lockfile sync, hook registration, broken doc references, and handover index consistency. Every finding includes a fix hint.
- **Goal Verification Gate (`verify-goal.mjs`)**: Describe goal, check commands and forbidden paths in JSON; the script verifies each item and trips a circuit breaker after 3 consecutive failures.
- **Mode Switch (`mode.mjs`)**: `node scripts/mode.mjs mode tweak` temporarily relaxes dangerous-command blocking (`.env` protection always stays on).
- **Non-destructive Upgrades (`upgrade.mjs`)**: Version tracking mechanism (`.harness/version.json`) with `--dry-run` preview. Distinguishes custom user files from template defaults.

---

## Quick Start

### Method 1: npm Install (Recommended)

```bash
npx harness-starter              # Install in current directory
npx harness-starter /path/to/proj  # Install in target directory
npx harness-starter --force      # Overwrite existing template files
```

### Method 2: Manual Clone

```bash
# 1. Clone repository
git clone https://github.com/k1ein-chen/Harness-Starter.git /tmp/harness

# 2. Copy files to project
cp -r /tmp/harness/.agents/ /tmp/harness/.claude/ /tmp/harness/scripts/ /tmp/harness/docs/ /tmp/harness/AGENTS.md /tmp/harness/CLAUDE.md /tmp/harness/.lsp.json /path/to/your-project/

# 3. Verify health
cd /path/to/your-project && node scripts/check.mjs
```

---

## Directory Structure

```text
your-project/
├── AGENTS.md                  # Unified behavior guidelines (Codex / Claude Code / Pi / dsh)
├── CLAUDE.md                  # Claude entry facade: Declares stack + imports AGENTS.md
├── .lsp.json                  # Language Server configuration
├── .gitignore                  # Git ignore rules
│
├── docs/                      # Documentation & Deliverables Center
│   └── handovers/             #   - HDD Engineering Handover (README.md index table)
│
├── scripts/                   # Automated Tooling (Pure Node.js standard library)
│   ├── check.mjs              # Environment & setup health check
│   ├── gc-scan.mjs            # Static health scanner
│   ├── verify-goal.mjs        # Goal verification gate
│   ├── mode.mjs               # Mode / phase switch
│   ├── init.mjs               # Project initializer
│   └── upgrade.mjs            # Template upgrade engine
│
├── .agents/                   # Universal Core Asset Center
│   ├── hooks/                 # Safety interceptors & context scripts
│   │   ├── pre-tool-check.mjs # Safety interceptor (.env protection & dangerous commands)
│   │   ├── session-context.mjs# Cold start breakpoint injection
│   │   ├── post-tool-check.mjs# (Optional) Auto-formatting
│   │   ├── pre-compact.mjs    # (Optional) State checkpoint before compaction
│   │   └── lib/harness-context.mjs # Shared utility functions
│   └── skills/
│       └── handover/          # Handover skill specification (ADR / SOP / Handover templates)
│
└── .claude/                   # Claude Code First-Class Adapter Layer
    ├── settings.json          # Hook routing registry
    └── skills/                # Claude native Slash commands (harness-init / tech-review)
```

> Optional hooks (post-tool-check / pre-compact) are off by default. Register them in `.claude/settings.json` to enable; `gc-scan` prints a ready-to-paste JSON snippet as an info finding.

---

## Common Workflows

### 1. Task Handover and Wrap-up
Prompt your Agent:
```text
Please hand over the current task (following the .agents/skills/handover/ specification)
```
The AI will verify physical changes (`git status -s`), generate a structured handover document with route summaries in `docs/handovers/`, and update the index table automatically.

### 2. Project Health Scan
```bash
# Run local console scan
node scripts/gc-scan.mjs

# Output structured JSON
node scripts/gc-scan.mjs --json

# CI Gate Check (non-zero exit on critical findings)
node scripts/gc-scan.mjs --ci
```

### 3. Template Upgrade
```bash
# Preview changes without modifying files
node scripts/upgrade.mjs --dry-run

# Perform smart upgrade
node scripts/upgrade.mjs
```

---

<div align="center">

[中文](README.md) · MIT License

</div>
