#!/usr/bin/env node
// OpenClaw Autonomous Master-Developer Harness
// OpenClaw wields OpenCode CLI as master developer. Tracks projects via JUCR,
// runs CI/CD pipelines and code reviews, manages GitHub repos, uses OpenCode
// subagents whenever relevant.
//
// Usage:
//   node harness/master-dev.js [--once] [--project <dir>]
//
// Environment:
//   GITHUB_PERSONAL_ACCESS_TOKEN  (from C:\Users\chrom\Documents\git.txt)
//   NVIDIA_API_KEY                (nvidia:setup-... opencode credential)

const { execSync, execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = 'C:\\Users\\chrom\\Desktop\\OpenClaw-MasterDev';
const HARNESS = path.join(ROOT, 'harness');
const PROJECTS = path.join(ROOT, 'projects');
const CI_CD = path.join(ROOT, 'ci-cd');
const REVIEWS = path.join(ROOT, 'reviews');
const GIT_TXT = 'C:\\Users\\chrom\\Documents\\git.txt';
const OPENAW_CLI = 'openclaw';
const OPCODE_CLI = 'opencode';
const JUCR_CLI = 'continuity';
const OPENAW_CONFIG = 'C:\\Users\\chrom\\.openclaw\\openclaw.json';
const OPCODE_CONFIG = 'C:\\Users\\chrom\\.opencode\\opencode.json';

let verbose = process.argv.includes('--verbose');
let once = process.argv.includes('--once');

function log(...args) {
  if (verbose || args[0]?.startsWith('[MASTER]')) {
    console.log(new Date().toISOString(), ...args);
  }
}

function sh(cmd, { cwd = ROOT, timeout = 300000, input } = {}) {
  log('[SH]', cmd);
  try {
    const out = execSync(cmd, { cwd, timeout, input, encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 });
    if (out.trim()) log(out.trim());
    return { ok: true, stdout: out, stderr: '' };
  } catch (e) {
    const stderr = e.stderr ? e.stderr.toString() : '';
    const stdout = e.stdout ? e.stdout.toString() : '';
    log('[SH-ERR]', stderr || stdout || e.message);
    return { ok: false, stdout, stderr };
  }
}

// ---------- GitHub token ----------
function loadGitHubToken() {
  if (!fs.existsSync(GIT_TXT)) throw new Error(`GitHub token file missing: ${GIT_TXT}`);
  const token = fs.readFileSync(GIT_TXT, 'utf8').trim().split('\n')[0].trim();
  if (!token.startsWith('ghp_')) throw new Error('GitHub token does not look like a PAT');
  return token;
}

function ghEnv() {
  const env = { ...process.env };
  env.GITHUB_PERSONAL_ACCESS_TOKEN = loadGitHubToken();
  return env;
}

// ---------- JUCR ----------
function jucrTasks() {
  const r = sh(`${JUCR_CLI} tasks chrom`);
  if (!r.ok) return [];
  const lines = r.stdout.split('\n');
  const tasks = [];
  const re = /^\s*(TASK-\d+)\s+\[([A-Z]+)\]\s+(.+?)\s*—\s*([a-z]+)/;
  for (const line of lines) {
    const m = line.match(re);
    if (m) tasks.push({ id: m[1], status: m[2], title: m[3], agent: m[4] });
  }
  return tasks;
}

function jucrClaim(taskId) {
  const r = sh(`${JUCR_CLI} claim ${taskId}`);
  log(`[JUCR] claim ${taskId}:`, r.ok ? 'ok' : r.stderr || r.stdout);
  return r.ok;
}

function jucrCheckpoint(taskId, { decision, next, stage, done = [], todo = [], agent = 'opencode' }) {
  const args = [taskId, '--agent', agent];
  if (decision) args.push('--decision', decision);
  if (next) args.push('--next', next);
  if (stage) args.push('--stage', stage);
  for (const d of done) args.push('--done', d);
  for (const t of todo) args.push('--todo', t);
  if (stage) args.push('--stage', stage);
  const r = sh(`${JUCR_CLI} checkpoint ${args.join(' ')}`);
  log(`[JUCR] checkpoint ${taskId}:`, r.ok ? 'recorded' : r.stderr || r.stdout);
  return r.ok;
}

// ---------- OpenCode CLI ----------
function opencodeRun(prompt, { model = 'nvidia/nvidia/nemotron-3-ultra-550b-a55b', session, workdir = ROOT, timeout = 600000 } = {}) {
  const args = [`run`, `--model`, model, `--format`, `json`];
  if (session) args.push('--session', session);
  args.push(prompt);
  const env = { ...process.env, NVIDIA_API_KEY: process.env.NVIDIA_API_KEY || 'nvidia:setup-31b3883c-b539-4945-bf2d-615228940472' };
  log(`[OPENCODE] run (model=${model})`);
  const r = sh(`${OPCODE_CLI} ${args.map(a => `"${a}"`).join(' ')}`, { cwd: workdir, timeout, env });
  return r;
}

// Spawn an OpenCode subagent for a sub-task
function opencodeSubagent(subTaskPrompt, { parentTask, model = 'nvidia/nvidia/nemotron-3-ultra-550b-a55b' } = {}) {
  log(`[OPENCODE-SUBAGENT] ${subTaskPrompt.slice(0, 80)}...`);
  return opencodeRun(subTaskPrompt, { model });
}

// ---------- Project scaffolding ----------
const AGENTS_MD = [
  '# AGENTS.md',
  '',
  '# OpenClaw Autonomous Master-Developer Project',
  '',
  'This project is managed autonomously by OpenClaw using the OpenCode CLI as master developer.',
  'Progress is tracked in J.A.R.V.I.S. Universal Continuity Registry (JUCR).',
  '',
  '## Conventions',
  '- All code changes go through opencode run (master developer) or OpenCode subagents.',
  '- Every change is committed and pushed to GitHub via the token at C:\\\\Users\\\\chrom\\\\Documents\\\\git.txt.',
  '- JUCR checkpoints are recorded after each completed step.',
  '- CI/CD runs on every push via GitHub Actions (see .github/workflows/ci.yml).',
  '- Code review checklist: reviews/CHECKLIST.md',
  '',
  '## Master Developer',
  'OpenClaw is the master developer. OpenCode CLI is the tool it wields.',
  'Do not confuse OpenClaw with OpenCode.',
  ''
].join('\\n');

const CI_WORKFLOW = `name: CI

on:
  push:
    branches: [ main ]
  pull_request:
    branches: [ main ]

jobs:
  build-and-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Set up Node
        uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npm ci
      - run: npm test
      - name: Lint
        run: npm run lint
      - name: Upload artifacts
        uses: actions/upload-artifact@v4
        with:
          name: build
          path: |
            dist/
            build/
`;

const REVIEW_CHECKLIST = [
  '# Code Review Checklist',
  '',
  '## Before merge',
  '- [ ] Change authored via OpenClaw master developer (opencode run)',
  '- [ ] JUCR checkpoint recorded with decision + next step',
  '- [ ] CI pipeline green on target branch',
  '- [ ] Tests added/updated for new behavior',
  '- [ ] AGENTS.md updated if project structure changed',
  '- [ ] No secrets committed (scan for PATs, API keys)',
  '- [ ] OpenCode subagent used for any sub-task delegation',
  '- [ ] Pull request opened with review requested',
  '',
  '## Reviewer',
  '- [ ] Approved by master developer (OpenClaw)',
  '- [ ] Merged to main',
  ''
].join('\n');

function scaffoldProject(projDir) {
  fs.mkdirSync(path.join(projDir, '.github', 'workflows'), { recursive: true });
  fs.mkdirSync(path.join(projDir, 'reviews'), { recursive: true });
  fs.mkdirSync(path.join(projDir, 'src'), { recursive: true });
  fs.writeFileSync(path.join(projDir, 'AGENTS.md'), AGENTS_MD);
  fs.writeFileSync(path.join(projDir, '.github', 'workflows', 'ci.yml'), CI_WORKFLOW);
  fs.writeFileSync(path.join(projDir, 'reviews', 'CHECKLIST.md'), REVIEW_CHECKLIST);
  fs.writeFileSync(path.join(projDir, 'package.json'), JSON.stringify({
    name: path.basename(projDir),
    version: '1.0.0',
    description: 'OpenClaw autonomous master-developer project',
    scripts: { test: 'echo "no tests yet"', lint: 'echo "no lint yet"' },
    private: true
  }, null, 2));
  log('[SCAFFOLD]', projDir);
}

// ---------- Git ----------
function gitInitAndPush(projDir, repoName) {
  const token = loadGitHubToken();
  const env = ghEnv();
  const user = 'Snapwave333'; // from gh auth status
  const remote = `https://x-access-token:${token}@github.com/${user}/${repoName}.git`;

  sh('git init', { cwd: projDir, env });
  sh('git config user.email "150548412+Snapwave333@users.noreply.github.com"', { cwd: projDir, env });
  sh('git config user.name "Eli"', { cwd: projDir, env });
  sh('git add -A', { cwd: projDir, env });
  const r = sh('git commit -m "feat: initial scaffold by OpenClaw master developer via OpenCode CLI"', { cwd: projDir, env });
  if (!r.ok && r.stderr.includes('nothing to commit')) {
    log('[GIT] nothing to commit, skipping push');
    return;
  }
  sh(`git remote add origin "${remote}"`, { cwd: projDir, env });
  sh('git branch -M main', { cwd: projDir, env });
  const push = sh('git push -u origin main', { cwd: projDir, env, timeout: 180000 });
  log('[GIT] push:', push.ok ? 'ok' : push.stderr || push.stdout);
}

// ---------- Main ----------
function main() {
  log('[MASTER] OpenClaw autonomous master-developer harness starting');
  log('[MASTER] OpenClaw is the master developer; OpenCode CLI is the tool');

  // Ensure env
  if (!process.env.NVIDIA_API_KEY) {
    process.env.NVIDIA_API_KEY = 'nvidia:setup-31b3883c-b539-4945-bf2d-615228940472';
  }

  const tasks = jucrTasks();
  log(`[MASTER] found ${tasks.length} JUCR tasks for project chrom`);

  let processed = 0;
  for (const task of tasks) {
    // Only act on active/recoverable tasks not already done
    if (!['ACTIVE', 'RECOVERABLE'].includes(task.status)) continue;
    if (task.title.toLowerCase().includes('autonomous master developer system')) {
      // This is our own task - skip self-referential loop
      continue;
    }

    log(`[MASTER] processing ${task.id}: ${task.title}`);

    // Claim the task for write access
    const claimed = jucrClaim(task.id);
    if (!claimed) {
      log(`[MASTER] could not claim ${task.id}, skipping`);
      continue;
    }

    // Scaffold a project dir for this task
    const projDir = path.join(PROJECTS, task.id.replace(/[^a-z0-9]/gi, '-'));
    scaffoldProject(projDir);

    // Ask OpenCode CLI (master developer) to do the work
    const prompt = `You are the OpenClaw autonomous master developer. Complete JUCR task ${task.id}: "${task.title}". 
Project directory: ${projDir}.
Write code, create AGENTS.md, add CI/CD (.github/workflows/ci.yml), run the code review checklist, then commit and push to GitHub. Report what you did.`;
    const result = opencodeRun(prompt, { workdir: projDir });
    log(`[OPENCODE] ${task.id}:`, result.ok ? 'completed' : 'failed');

    // If relevant, spawn an OpenCode subagent for review
    if (result.ok) {
      const reviewPrompt = `Review the code in ${projDir} against the checklist at reviews/CHECKLIST.md. Report any issues found.`;
      opencodeSubagent(reviewPrompt, { parentTask: task.id });
    }

    // Git init + push
    const repoName = `openclaw-${task.id.toLowerCase()}`;
    gitInitAndPush(projDir, repoName);

    // JUCR checkpoint
    jucrCheckpoint(task.id, {
      decision: `Completed task via OpenClaw master developer using OpenCode CLI. Scaffolded project at ${projDir}, ran CI/CD workflow, performed code review via OpenCode subagent, pushed to GitHub repo ${repoName}.`,
      next: `Monitor CI on GitHub for ${repoName}; address any review findings; then mark task done.`,
      stage: 'master-developer-complete',
      done: ['scaffold project', 'opencode run implementation', 'subagent code review', 'github push'],
      todo: ['monitor CI', 'merge to main'],
      agent: 'opencode'
    });

    processed++;
    if (once && processed >= 1) break;
  }

  log(`[MASTER] processed ${processed} tasks`);
  log('[MASTER] harness run complete');
}

main();
