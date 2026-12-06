# AGENTS.md

# OpenClaw Master-Developer Harness

This is the autonomous master-developer harness. **OpenClaw is the master developer**; OpenCode CLI is the tool it wields.

## How it works
1. `harness/master-dev.js` reads active/recoverable JUCR tasks for project `chrom`.
2. For each task, it scaffolds a project dir under `projects/` with AGENTS.md, CI/CD workflow, and code-review checklist.
3. It invokes OpenCode CLI (`opencode run`) as the master developer to implement the task.
4. Where relevant, it spawns an OpenCode subagent for code review.
5. It commits and pushes to GitHub using the token at `C:\Users\chrom\Documents\git.txt` (account: Snapwave333).
6. It records a JUCR checkpoint with decision + next step.

## Conventions
- OpenClaw is the master developer. OpenCode CLI is the tool. Do not confuse them.
- Every change: JUCR checkpoint → OpenCode run → subagent review → GitHub push → checkpoint.
- NVIDIA nemotron models power OpenCode CLI (configured in `C:\Users\chrom\.opencode\opencode.json`).

## GitHub
- Account: Snapwave333 (authenticated via `gh`, keyring)
- Token: `C:\Users\chrom\Documents\git.txt` (ghp_*, full scopes)
- Repos created under: `https://github.com/Snapwave333/openclaw-<task-id>`
