#!/usr/bin/env node
/**
 * repo-to-done.mjs — Deterministic DoD Auditor & Action Planner for Noobucodonosor Ecosystem
 *
 * Implements the 7-Gate Definition of Done (adr-github-methodology + poteri + secai):
 *   G1. Docs-as-Code (AGENTS.md + docs/adr/README.md + CI Gate workflow)
 *   G2. Pre-Release Hygiene (pre_release_check.py: zero .env/.db, secrets, >=100MB files)
 *   G3. FinOps & PII Scrubber (poteri_radar.py --scrub-check: zero /Users/*, IPs, billing leaks)
 *   G4. AppSec & AI AST Guardrails (secai_audit.py --json: zero HIGH/CRITICAL findings)
 *   G5. Automated Test Suite (node --test / pytest / unittest / compileall)
 *   G6. Git & Worktree Cleanliness (clean working tree, no un-PR'd orphaned commits)
 *   G7. Backlog & Issue Convergence (0 open ADR tasks, 0 zombie open GitHub Issues)
 *
 * Respects Apple Silicon 16GB Zero-Freeze governor (poteri_radar.py --guard --json).
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  DEFAULT_OWNER,
  ECOSYSTEM_REPOS,
  PRIVATE_REPOS,
  ACTIVE_DOD_REPOS,
  auditRepositoryDir,
  detectTestCommand,
  parseCliArgs
} from './roadmap-queue.mjs';

const HOME = os.homedir();
const SKILL_PRE_RELEASE = path.join(HOME, '.gemini', 'config', 'skills', 'adr-github-methodology', 'scripts', 'pre_release_check.py');
const SKILL_POTERI = path.join(HOME, '.gemini', 'config', 'skills', 'poteri', 'scripts', 'poteri_radar.py');
const SKILL_SECAI = path.join(HOME, '.gemini', 'config', 'skills', 'secai', 'scripts', 'secai_audit.py');

function runNice(cmd, args, opts = {}) {
  const useNice = fs.existsSync('/usr/bin/nice');
  const bin = useNice ? '/usr/bin/nice' : cmd;
  const fullArgs = useNice ? ['-n', '12', cmd, ...args] : args;
  return execFileSync(bin, fullArgs, {
    encoding: 'utf8',
    timeout: opts.timeout ?? 45000,
    maxBuffer: 20 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
    ...opts
  });
}

export function readMacGuard() {
  if (!fs.existsSync(SKILL_POTERI)) {
    return { state: 'UNKNOWN', recommendedWorkers: 1, agentConcurrency: 1, reason: 'poteri_radar.py not found' };
  }
  try {
    const raw = execFileSync('python3', [SKILL_POTERI, '--guard', '--json'], {
      encoding: 'utf8',
      timeout: 5000,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    const parsed = JSON.parse(raw).macGuard || {};
    const state = parsed.state || 'OK';
    const rec = Number(parsed.recommendedWorkers ?? 1);
    const agentConcurrency = state === 'PAUSE' || state === 'THROTTLE' ? 1 : Math.max(1, Math.min(2, rec));
    return { ...parsed, state, recommendedWorkers: rec, agentConcurrency };
  } catch (err) {
    return { state: 'WARN', recommendedWorkers: 1, agentConcurrency: 1, reason: err.message };
  }
}

export function scanAdrTasks(repoDir) {
  const adrDir = path.join(repoDir, 'docs', 'adr');
  const openTasks = [];
  const doneTaskCodes = new Set();

  if (!fs.existsSync(adrDir)) {
    return { openTasks, doneTaskCodes: [] };
  }

  const files = fs
    .readdirSync(adrDir)
    .filter((f) => f.endsWith('.md') && f !== '0000-adr-template.md')
    .sort();

  for (const file of files) {
    const relFile = `docs/adr/${file}`;
    const lines = fs.readFileSync(path.join(adrDir, file), 'utf8').split('\n');
    lines.forEach((line, idx) => {
      const doneMatch = line.match(/^\s*-\s*\[[xX]\]\s+.*?\*\*(TASK-[A-Z0-9-]+)\*\*/);
      if (doneMatch) {
        doneTaskCodes.add(doneMatch[1]);
      }
      if (/^\s*-\s*\[\s\]\s+/.test(line)) {
        const taskMatch = line.match(/\*\*(TASK-[A-Z0-9-]+)\*\*/);
        const text = line.replace(/^\s*-\s*\[\s\]\s+/, '').trim();
        const isBenchHardware = /su banco|ESP32-S3 reale|hardware reale|oscilloscopio/i.test(text);
        const isExternalVault = /~\/from_baidu|~\/Desktop\/PACK|Google Takeout|Vertex/i.test(text);
        const isP0 = /\bP0\b|P0-critical/i.test(text);
        openTasks.push({
          file: relFile,
          line: idx + 1,
          taskCode: taskMatch ? taskMatch[1] : null,
          text,
          isBenchHardware,
          isExternalVault,
          priority: isP0 ? 'P0-critical' : 'P1-high'
        });
      }
    });
  }

  // Also scan Master Backlog table rows in docs/adr/README.md marked ✅
  const readmePath = path.join(adrDir, 'README.md');
  if (fs.existsSync(readmePath)) {
    const readmeLines = fs.readFileSync(readmePath, 'utf8').split('\n');
    for (const line of readmeLines) {
      if (line.includes('✅')) {
        const m = line.match(/\*\*(TASK-[A-Z0-9-]+)\*\*/);
        if (m) doneTaskCodes.add(m[1]);
      }
    }
  }

  return { openTasks, doneTaskCodes: [...doneTaskCodes].sort() };
}

export function runTriadGates(repoDir, repoName, { skipTests = false } = {}) {
  const localPreRelease = path.join(repoDir, 'scripts', 'pre_release_check.py');
  const preReleaseScript = fs.existsSync(localPreRelease) ? localPreRelease : SKILL_PRE_RELEASE;

  let preRelease = { ok: false, detail: 'script missing' };
  if (fs.existsSync(preReleaseScript)) {
    try {
      runNice('python3', [preReleaseScript, repoDir], { cwd: repoDir });
      preRelease = { ok: true };
    } catch (err) {
      const out = `${err.stdout || ''}\n${err.stderr || ''}`.trim().slice(-400);
      preRelease = { ok: false, exitCode: err.status ?? 1, detail: out };
    }
  }

  let poteriScrub = { ok: false, leaks: [], detail: 'script missing' };
  if (fs.existsSync(SKILL_POTERI)) {
    try {
      const raw = runNice('python3', [SKILL_POTERI, '--scrub-check', repoDir, '--json'], { cwd: repoDir });
      const parsed = JSON.parse(raw);
      poteriScrub = { ok: Boolean(parsed.ok), leaks: parsed.leaks || [] };
    } catch (err) {
      const raw = `${err.stdout || ''}`.trim();
      try {
        const parsed = JSON.parse(raw);
        poteriScrub = { ok: Boolean(parsed.ok), leaks: parsed.leaks || [] };
      } catch {
        poteriScrub = { ok: false, leaks: [], detail: (err.stderr || err.message || '').slice(-300) };
      }
    }
  }

  let secaiAudit = { ok: false, highCount: 0, warnCount: 0, findings: [] };
  if (fs.existsSync(SKILL_SECAI)) {
    try {
      const raw = runNice('python3', [SKILL_SECAI, repoDir, '--json'], { cwd: repoDir });
      const parsed = JSON.parse(raw);
      secaiAudit = {
        ok: parsed.status === 'PASS' && (parsed.highCount || 0) === 0,
        status: parsed.status,
        scannedFiles: parsed.scannedFiles || 0,
        highCount: parsed.highCount || 0,
        warnCount: parsed.warnCount || 0,
        findings: parsed.findings || []
      };
    } catch (err) {
      const raw = `${err.stdout || ''}`.trim();
      try {
        const parsed = JSON.parse(raw);
        secaiAudit = {
          ok: false,
          status: parsed.status || 'FAIL',
          scannedFiles: parsed.scannedFiles || 0,
          highCount: parsed.highCount ?? 1,
          warnCount: parsed.warnCount || 0,
          findings: parsed.findings || []
        };
      } catch {
        secaiAudit = { ok: false, highCount: 1, warnCount: 0, findings: [], detail: (err.stderr || err.message || '').slice(-300) };
      }
    }
  }

  let testSuite = { ok: true, skipped: true, detail: 'Skipped by flag' };
  if (!skipTests) {
    const spec = detectTestCommand(repoDir, repoName);
    if (!spec) {
      testSuite = { ok: true, skipped: true, detail: 'No automated test suite configured' };
    } else {
      const t0 = Date.now();
      try {
        runNice(spec.cmd, spec.args, {
          cwd: repoDir,
          env: { ...process.env, ...spec.env },
          timeout: 60000
        });
        testSuite = {
          ok: true,
          skipped: false,
          durationMs: Date.now() - t0,
          command: `${path.basename(spec.cmd)} ${spec.args.join(' ')}`
        };
      } catch (err) {
        testSuite = {
          ok: false,
          skipped: false,
          durationMs: Date.now() - t0,
          command: `${path.basename(spec.cmd)} ${spec.args.join(' ')}`,
          detail: `${err.stdout || ''}\n${err.stderr || ''}`.trim().slice(-400)
        };
      }
    }
  }

  return { preRelease, poteriScrub, secaiAudit, testSuite };
}

export function inspectGitAndGitHub(repoDir, owner, repoName, { skipGitHub = false } = {}) {
  let branch = 'unknown';
  let defaultBranch = 'main';
  let dirtyFiles = [];
  let aheadCommits = [];

  try {
    branch = execFileSync('git', ['-C', repoDir, 'rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8', stdio: 'pipe' }).trim();
    try {
      const sym = execFileSync('git', ['-C', repoDir, 'symbolic-ref', 'refs/remotes/origin/HEAD'], { encoding: 'utf8', stdio: 'pipe' }).trim();
      defaultBranch = sym.replace('refs/remotes/origin/', '') || 'main';
    } catch {
      defaultBranch = 'main';
    }
    const statusOut = execFileSync('git', ['-C', repoDir, 'status', '--porcelain'], { encoding: 'utf8', stdio: 'pipe' }).trim();
    dirtyFiles = statusOut ? statusOut.split('\n').map((l) => l.trim()).filter(Boolean) : [];

    const baseRef = `origin/${defaultBranch}`;
    const logOut = execFileSync('git', ['-C', repoDir, 'log', `${baseRef}..HEAD`, '--oneline'], { encoding: 'utf8', stdio: 'pipe' }).trim();
    aheadCommits = logOut ? logOut.split('\n').filter(Boolean) : [];
  } catch {
    // ignore if no origin ref
  }

  let openIssues = [];
  let openPrs = [];
  if (!skipGitHub) {
    try {
      openIssues = JSON.parse(
        execFileSync('gh', ['issue', 'list', '-R', `${owner}/${repoName}`, '--state', 'open', '--limit', '50', '--json', 'number,title,labels,url'], {
          encoding: 'utf8',
          timeout: 15000,
          stdio: ['ignore', 'pipe', 'pipe']
        })
      );
    } catch {
      openIssues = [];
    }
    try {
      openPrs = JSON.parse(
        execFileSync(
          'gh',
          ['pr', 'list', '-R', `${owner}/${repoName}`, '--state', 'open', '--limit', '20', '--json', 'number,title,body,isDraft,headRefName,url,statusCheckRollup'],
          { encoding: 'utf8', timeout: 15000, stdio: ['ignore', 'pipe', 'pipe'] }
        )
      );
    } catch {
      openPrs = [];
    }
  }

  return { branch, defaultBranch, dirtyFiles, aheadCommits, openIssues, openPrs };
}

export function extractTaskCode(str = '') {
  const m = String(str).match(/\b(TASK-[A-Z0-9-]+)\b/);
  return m ? m[1] : null;
}

export function extractClosedIssueNumbers(commits = []) {
  const nums = new Set();
  for (const line of commits) {
    const matches = String(line).matchAll(/(?:closes|fixes|resolves)\s+#(\d+)/gi);
    for (const m of matches) nums.add(Number(m[1]));
  }
  return [...nums].sort((a, b) => a - b);
}

export function classifyRepoState(audit) {
  const {
    repo,
    structureFindings = [],
    triad,
    git,
    adr
  } = audit;

  const actions = [];
  const doneSet = new Set(adr.doneTaskCodes || []);
  const isDirty = (git.dirtyFiles || []).length > 0;
  const onFeatureBranch = git.branch !== git.defaultBranch;
  const aheadCount = (git.aheadCommits || []).length;
  const prBranches = new Set((git.openPrs || []).map((p) => p.headRefName));
  const branchClosedIssues = new Set(extractClosedIssueNumbers(git.aheadCommits || []));

  if (isDirty) {
    actions.push({
      id: `${repo}:dirty-worktree`,
      repo,
      kind: 'QUARANTINE_DIRTY_WORKTREE',
      executionMode: 'ASK_HUMAN',
      priority: 'P1-high',
      summary: `Worktree sporco su branch \`${git.branch}\` (${git.dirtyFiles.length} file modificati): messo in quarantena per non sovrascrivere lavoro umano in corso.`,
      files: git.dirtyFiles
    });
  }

  // Gate failures
  for (const f of structureFindings) {
    actions.push({
      id: `${repo}:gate:${f.scannerId}`,
      repo,
      kind: 'FIX_DOD_GATE',
      executionMode: isDirty ? 'BLOCKED_BY_DIRTY' : 'AUTO_DRAFT_PR',
      priority: f.priority || 'P1-high',
      taskCode: f.taskCode,
      summary: `[${f.scannerId}] ${f.detail}`
    });
  }
  if (!triad.preRelease.ok) {
    actions.push({
      id: `${repo}:gate:pre-release`,
      repo,
      kind: 'FIX_DOD_GATE',
      executionMode: isDirty ? 'BLOCKED_BY_DIRTY' : 'AUTO_DRAFT_PR',
      priority: 'P0-critical',
      summary: `pre_release_check.py fallito: ${triad.preRelease.detail || 'controllare file tracciati/segreti'}`
    });
  }
  if (!triad.poteriScrub.ok) {
    actions.push({
      id: `${repo}:gate:poteri-scrub`,
      repo,
      kind: 'FIX_DOD_GATE',
      executionMode: isDirty ? 'BLOCKED_BY_DIRTY' : 'AUTO_DRAFT_PR',
      priority: 'P0-critical',
      summary: `poteri_radar --scrub-check ha rilevato ${triad.poteriScrub.leaks.length} leak`
    });
  }
  if (!triad.secaiAudit.ok) {
    actions.push({
      id: `${repo}:gate:secai-audit`,
      repo,
      kind: 'FIX_DOD_GATE',
      executionMode: isDirty ? 'BLOCKED_BY_DIRTY' : 'AUTO_DRAFT_PR',
      priority: 'P0-critical',
      summary: `secai_audit.py ha rilevato ${triad.secaiAudit.highCount} finding HIGH/CRITICAL`
    });
  }
  if (!triad.testSuite.ok) {
    actions.push({
      id: `${repo}:gate:tests`,
      repo,
      kind: 'FIX_DOD_GATE',
      executionMode: isDirty ? 'BLOCKED_BY_DIRTY' : 'AUTO_DRAFT_PR',
      priority: 'P1-high',
      summary: `Test suite fallita (${triad.testSuite.command})`
    });
  }

  // Local feature branch with commits ahead and no open PR yet
  if (!isDirty && onFeatureBranch && aheadCount > 0 && !prBranches.has(git.branch)) {
    actions.push({
      id: `${repo}:publish-branch:${git.branch}`,
      repo,
      kind: 'PUBLISH_LOCAL_BRANCH_PR',
      executionMode: 'AUTO_DRAFT_PR',
      priority: 'P1-high',
      branch: git.branch,
      aheadCount,
      closesIssues: [...branchClosedIssues],
      summary: `Branch locale \`${git.branch}\` con ${aheadCount} commit pronti ma senza Draft PR aperta (allineare checkbox ADR, rieseguire gate e aprire Draft PR).`
    });
  }

  // Existing open PRs awaiting human Squash Merge
  for (const pr of git.openPrs || []) {
    const checks = (pr.statusCheckRollup || []).map((c) => c.conclusion || c.status);
    const allGreen = checks.length === 0 || checks.every((c) => c === 'SUCCESS');
    actions.push({
      id: `${repo}:pr:${pr.number}`,
      repo,
      kind: 'PR_AWAITING_HUMAN_MERGE',
      executionMode: 'READY_FOR_USER_MERGE',
      priority: 'P1-high',
      prNumber: pr.number,
      prUrl: pr.url,
      isDraft: pr.isDraft,
      ciGreen: allGreen,
      summary: `${pr.isDraft ? 'Draft PR' : 'PR'} #${pr.number} (\`${pr.headRefName}\`) aperta su GitHub (CI: ${allGreen ? 'SUCCESS' : checks.join(',')}) — pronta per revisione/Squash Merge umano.`
    });
  }

  // Cross-check Open GitHub Issues
  const coveredTaskCodes = new Set();
  const prClosedIssues = new Set();
  for (const pr of git.openPrs || []) {
    const combined = `${pr.title || ''}\n${pr.headRefName || ''}\n${pr.body || ''}`;
    for (const m of combined.matchAll(/\b(TASK-[A-Z0-9-]+)\b/g)) {
      coveredTaskCodes.add(m[1]);
    }
    for (const num of extractClosedIssueNumbers([combined])) {
      prClosedIssues.add(num);
    }
  }

  for (const issue of git.openIssues || []) {
    const tc = extractTaskCode(issue.title);
    if (branchClosedIssues.has(issue.number) || prClosedIssues.has(issue.number)) {
      if (tc) coveredTaskCodes.add(tc);
      continue; // Already covered by local branch or open PR
    }
    if (tc && coveredTaskCodes.has(tc)) {
      continue; // Already has an open PR
    }
    if (tc && doneSet.has(tc)) {
      actions.push({
        id: `${repo}:zombie-issue:${issue.number}`,
        repo,
        kind: 'ZOMBIE_OPEN_ISSUE',
        executionMode: 'AUTO_SYNC_ISSUE',
        priority: 'P2-medium',
        issueNumber: issue.number,
        issueUrl: issue.url,
        taskCode: tc,
        summary: `Issue #${issue.number} (${tc}) è rimasta OPEN su GitHub, ma risulta già completata \`[x]\` in \`docs/adr/\` su \`${git.defaultBranch}\`.`
      });
      continue;
    }

    // Check if there is a matching open ADR task
    const matchingAdr = (adr.openTasks || []).find((t) => t.taskCode === tc);
    if (matchingAdr) {
      coveredTaskCodes.add(tc);
      const execMode = isDirty
        ? 'BLOCKED_BY_DIRTY'
        : matchingAdr.isBenchHardware
          ? 'ASK_HARDWARE_BENCH'
          : matchingAdr.isExternalVault
            ? 'AUTO_CODE_HARNESS_PR'
            : matchingAdr.priority === 'P0-critical'
              ? 'ASK_HUMAN'
              : 'AUTO_DRAFT_PR';
      actions.push({
        id: `${repo}:issue:${issue.number}`,
        repo,
        kind: 'OPEN_BACKLOG_TASK',
        executionMode: execMode,
        priority: matchingAdr.priority,
        issueNumber: issue.number,
        issueUrl: issue.url,
        taskCode: tc,
        adrFile: matchingAdr.file,
        summary: `Issue #${issue.number} [${tc}]: ${matchingAdr.text}`
      });
    } else {
      // Open issue without an open ADR checkbox (either ADR already merged or standalone issue)
      actions.push({
        id: `${repo}:standalone-issue:${issue.number}`,
        repo,
        kind: 'OPEN_GITHUB_ISSUE_TRIAGE',
        executionMode: isDirty ? 'BLOCKED_BY_DIRTY' : 'AUTO_TRIAGE_AND_PR',
        priority: (issue.labels || []).some((l) => l.name === 'P0-critical') ? 'P0-critical' : 'P1-high',
        issueNumber: issue.number,
        issueUrl: issue.url,
        taskCode: tc,
        summary: `Issue #${issue.number}: ${issue.title} (verificare se già implementata su \`main\` o da sviluppare su branch isolato)`
      });
    }
  }

  // Remaining ADR open checkboxes without a GitHub Issue
  for (const t of adr.openTasks || []) {
    if (t.taskCode && coveredTaskCodes.has(t.taskCode)) continue;
    // Also skip if local branch commits explicitly mention this taskCode or ADR
    if (onFeatureBranch && aheadCount > 0 && t.taskCode && (git.aheadCommits || []).some((c) => c.includes(t.taskCode) || git.branch.toLowerCase().includes(t.file.slice(9, 13)))) {
      continue;
    }
    const execMode = isDirty
      ? 'BLOCKED_BY_DIRTY'
      : t.isBenchHardware
        ? 'ASK_HARDWARE_BENCH'
        : t.isExternalVault
          ? 'AUTO_CODE_HARNESS_PR'
          : 'AUTO_DRAFT_PR';
    actions.push({
      id: `${repo}:adr:${t.file}:${t.line}`,
      repo,
      kind: 'OPEN_BACKLOG_TASK',
      executionMode: execMode,
      priority: t.priority,
      taskCode: t.taskCode,
      adrFile: t.file,
      summary: `${t.file}:${t.line} — ${t.text}`
    });
  }

  const gates = {
    docsAndCi: structureFindings.length === 0,
    preRelease: triad.preRelease.ok,
    poteriScrub: triad.poteriScrub.ok,
    secaiAudit: triad.secaiAudit.ok,
    testSuite: triad.testSuite.ok,
    gitClean: !isDirty && !(onFeatureBranch && aheadCount > 0 && !prBranches.has(git.branch)),
    backlogZero: (adr.openTasks || []).length === 0 && (git.openIssues || []).length === 0 && (git.openPrs || []).length === 0
  };

  const passedGates = Object.values(gates).filter(Boolean).length;
  const totalGates = Object.keys(gates).length;
  const dodScore = Math.round((passedGates / totalGates) * 100);

  let status = 'DONE';
  if (isDirty) status = 'QUARANTINED';
  else if (!gates.docsAndCi || !gates.preRelease || !gates.poteriScrub || !gates.secaiAudit || !gates.testSuite) status = 'GATE_FAIL';
  else if (actions.some((a) => a.executionMode.startsWith('AUTO_'))) status = 'ACTIONABLE';
  else if ((git.openPrs || []).length > 0) status = 'AWAITING_MERGE';
  else if (actions.length > 0) status = 'BLOCKED_EXTERNAL';

  return { gates, passedGates, totalGates, dodScore, status, actions };
}

export function auditSingleRepository(workspaceRoot, repoName, options = {}) {
  const repoDir = path.join(workspaceRoot, repoName);
  if (!fs.existsSync(repoDir)) {
    return { repo: repoName, present: false, status: 'MISSING', dodScore: 0, actions: [] };
  }
  const baseAudit = auditRepositoryDir(repoDir, repoName);
  const triad = runTriadGates(repoDir, repoName, { skipTests: options.skipTests });
  const git = inspectGitAndGitHub(repoDir, options.owner || DEFAULT_OWNER, repoName, { skipGitHub: options.skipGitHub });
  const adr = scanAdrTasks(repoDir);

  const raw = {
    repo: repoName,
    present: true,
    visibility: PRIVATE_REPOS.includes(repoName) ? 'private' : 'public',
    structureFindings: baseAudit.findings,
    triad,
    git,
    adr
  };
  const classified = classifyRepoState(raw);
  return { ...raw, ...classified };
}

export function formatDoDMarkdown(report) {
  const lines = [];
  const mg = report.macGuard;
  lines.push(`# Cruscotto Audit DoD — Ecosistema Noobucodonosor`);
  lines.push('');
  lines.push(
    `> **Mac Guard (\`poteri\`):** stato \`${mg.state}\` · Concorrenza agenti: \`${mg.agentConcurrency}\` worker · Compressor: \`${mg.compressedGb ?? '?'} GB\``
  );
  lines.push('');
  lines.push('| Repo | Stato DoD | Score | Docs/CI | Pre-Rel | Scrub | SecAI | Test | Git | Backlog |');
  lines.push('| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |');

  const icon = (b) => (b ? '✅' : '❌');
  for (const r of report.repositories) {
    if (!r.present) {
      lines.push(`| \`${r.repo}\` | MISSING | 0% | — | — | — | — | — | — | — |`);
      continue;
    }
    const testCell = r.triad.testSuite.skipped ? '➖' : icon(r.gates.testSuite);
    lines.push(
      `| \`${r.repo}\` | **${r.status}** | **${r.dodScore}%** (${r.passedGates}/${r.totalGates}) | ${icon(r.gates.docsAndCi)} | ${icon(r.gates.preRelease)} | ${icon(r.gates.poteriScrub)} | ${icon(r.gates.secaiAudit)} | ${testCell} | ${icon(r.gates.gitClean)} | ${icon(r.gates.backlogZero)} |`
    );
  }

  const allActions = report.repositories.flatMap((r) => r.actions || []);
  lines.push('');
  lines.push(`## Coda Operativa Convergenza a Done (${allActions.length} item rilevati)`);
  lines.push('');
  if (allActions.length === 0) {
    lines.push('Tutti i repository selezionati sono al 100% di Definition of Done.');
  } else {
    lines.push('| # | Repo | Modalità | Tipo | Dettaglio Operativo |');
    lines.push('| :---: | :--- | :--- | :--- | :--- |');
    allActions.forEach((a, i) => {
      lines.push(`| ${i + 1} | \`${a.repo}\` | \`${a.executionMode}\` | \`${a.kind}\` | ${a.summary} |`);
    });
  }

  return lines.join('\n');
}

export function runWorkspaceDoDAudit(workspaceRoot, repos = ACTIVE_DOD_REPOS, options = {}) {
  const macGuard = readMacGuard();
  const repositories = repos.map((repo) => auditSingleRepository(workspaceRoot, repo, options));
  const actionQueue = repositories.flatMap((r) => r.actions || []);
  const summary = {
    totalRepos: repositories.length,
    doneRepos: repositories.filter((r) => r.status === 'DONE').length,
    awaitingMergeRepos: repositories.filter((r) => r.status === 'AWAITING_MERGE').length,
    actionableRepos: repositories.filter((r) => r.status === 'ACTIONABLE' || r.status === 'GATE_FAIL').length,
    quarantinedRepos: repositories.filter((r) => r.status === 'QUARANTINED').length,
    autoActionsCount: actionQueue.filter((a) => a.executionMode.startsWith('AUTO_')).length,
    humanActionsCount: actionQueue.filter((a) => !a.executionMode.startsWith('AUTO_')).length
  };
  return {
    generatedAt: new Date().toISOString(),
    workspaceRoot,
    macGuard,
    summary,
    repositories,
    actionQueue
  };
}

async function main() {
  const rawArgs = process.argv.slice(2);
  const normalizedArgs = rawArgs[0]?.startsWith('--') ? ['audit', ...rawArgs] : rawArgs;
  const { command, flags } = parseCliArgs(normalizedArgs);
  const workspaceRoot = flags.workspace
    ? path.resolve(flags.workspace)
    : fs.existsSync(path.join(process.cwd(), 'Noobucodonosor'))
      ? process.cwd()
      : path.resolve(process.cwd(), '..');

  let repos = ACTIVE_DOD_REPOS;
  if (flags.repos) {
    repos = String(flags.repos)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  } else if (flags.scope === 'all') {
    repos = [...ECOSYSTEM_REPOS, ...PRIVATE_REPOS];
  } else if (flags.scope === 'public') {
    repos = ECOSYSTEM_REPOS;
  }

  const report = runWorkspaceDoDAudit(workspaceRoot, repos, {
    owner: flags.owner || DEFAULT_OWNER,
    skipTests: Boolean(flags['skip-tests']),
    skipGitHub: Boolean(flags['skip-github'])
  });

  if (flags.out) {
    fs.writeFileSync(path.resolve(flags.out), JSON.stringify(report, null, 2));
  }

  if (command === 'json' || flags.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(formatDoDMarkdown(report));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
