import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  scanAdrTasks,
  extractTaskCode,
  extractClosedIssueNumbers,
  classifyRepoState,
  formatDoDMarkdown
} from '../scripts/repo-to-done.mjs';

test('scanAdrTasks ignores 0000-adr-template.md and separates open vs done tasks', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dod-adr-'));
  try {
    const adrDir = path.join(tmp, 'docs', 'adr');
    fs.mkdirSync(adrDir, { recursive: true });
    fs.writeFileSync(
      path.join(adrDir, '0000-adr-template.md'),
      '- [ ] **TASK-TEMPLATE-01**: Placeholder\n'
    );
    fs.writeFileSync(
      path.join(adrDir, '0001-core.md'),
      [
        '- [x] **TASK-CORE-01**: Architettura base',
        '- [ ] **TASK-CORE-02**: Endpoint API pubblico',
        '- [ ] **TASK-HW-01**: Driver SPI su ESP32-S3 reale su banco'
      ].join('\n')
    );

    const res = scanAdrTasks(tmp);
    assert.deepEqual(res.doneTaskCodes, ['TASK-CORE-01']);
    assert.equal(res.openTasks.length, 2);
    assert.equal(res.openTasks[0].taskCode, 'TASK-CORE-02');
    assert.equal(res.openTasks[0].isBenchHardware, false);
    assert.equal(res.openTasks[1].taskCode, 'TASK-HW-01');
    assert.equal(res.openTasks[1].isBenchHardware, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('extractTaskCode and extractClosedIssueNumbers parse commits and titles accurately', () => {
  assert.equal(extractTaskCode('[TASK-AMP-04] Test deterministici'), 'TASK-AMP-04');
  assert.equal(extractTaskCode('No task code here'), null);
  assert.deepEqual(
    extractClosedIssueNumbers([
      '41987b2 feat(TASK-AMP-01): fuse map (closes #39, closes #40, fixes #41)',
      '8660cd5 docs: update (resolves #42)'
    ]),
    [39, 40, 41, 42]
  );
});

test('classifyRepoState quarantines dirty worktrees and detects zombie issues & unpushed branches', () => {
  const dirtyClassified = classifyRepoState({
    repo: 'basilico',
    structureFindings: [],
    triad: {
      preRelease: { ok: true },
      poteriScrub: { ok: true, leaks: [] },
      secaiAudit: { ok: true, highCount: 0 },
      testSuite: { ok: true, skipped: false }
    },
    git: {
      branch: 'feat/cibo-team104',
      defaultBranch: 'main',
      dirtyFiles: ['M src/App.jsx'],
      aheadCommits: [],
      openIssues: [],
      openPrs: []
    },
    adr: { openTasks: [], doneTaskCodes: [] }
  });
  assert.equal(dirtyClassified.status, 'QUARANTINED');
  assert.equal(dirtyClassified.actions[0].kind, 'QUARANTINE_DIRTY_WORKTREE');

  const branchAndZombie = classifyRepoState({
    repo: 'mediometeo',
    structureFindings: [],
    triad: {
      preRelease: { ok: true },
      poteriScrub: { ok: true, leaks: [] },
      secaiAudit: { ok: true, highCount: 0 },
      testSuite: { ok: true, skipped: false }
    },
    git: {
      branch: 'feat/adr-0014-amp',
      defaultBranch: 'main',
      dirtyFiles: [],
      aheadCommits: ['41987b2 feat(TASK-AMP-01): fuse map (closes #39)'],
      openIssues: [
        { number: 39, title: '[TASK-AMP-01] Map fusion', labels: [], url: 'https://example.com/39' },
        { number: 20, title: '[TASK-OLD-01] Already done task', labels: [], url: 'https://example.com/20' }
      ],
      openPrs: []
    },
    adr: {
      openTasks: [{ file: 'docs/adr/0014-amp.md', line: 81, taskCode: 'TASK-AMP-01', text: 'Map fusion', priority: 'P1-high' }],
      doneTaskCodes: ['TASK-OLD-01']
    }
  });

  assert.equal(branchAndZombie.status, 'ACTIONABLE');
  assert.ok(branchAndZombie.actions.some((a) => a.kind === 'PUBLISH_LOCAL_BRANCH_PR'));
  assert.ok(branchAndZombie.actions.some((a) => a.kind === 'ZOMBIE_OPEN_ISSUE' && a.issueNumber === 20));

  const coveredByPrBody = classifyRepoState({
    repo: 'mediometeo',
    structureFindings: [],
    triad: {
      preRelease: { ok: true },
      poteriScrub: { ok: true, leaks: [] },
      secaiAudit: { ok: true, highCount: 0 },
      testSuite: { ok: true, skipped: false }
    },
    git: {
      branch: 'main',
      defaultBranch: 'main',
      dirtyFiles: [],
      aheadCommits: [],
      openIssues: [{ number: 35, title: '[TASK-HPC-01] Mesoscale grid', labels: [], url: 'https://example.com/35' }],
      openPrs: [
        {
          number: 44,
          title: 'feat(ADR-0015): Split-Compute HPC',
          body: 'Implements HPC suite (closes #35)',
          isDraft: true,
          headRefName: 'feat/adr-0015-hpc',
          url: 'https://example.com/pull/44',
          statusCheckRollup: [{ conclusion: 'SUCCESS' }]
        }
      ]
    },
    adr: { openTasks: [], doneTaskCodes: [] }
  });
  assert.equal(coveredByPrBody.status, 'AWAITING_MERGE');
  assert.equal(coveredByPrBody.actions.length, 1);
  assert.equal(coveredByPrBody.actions[0].kind, 'PR_AWAITING_HUMAN_MERGE');
});

test('formatDoDMarkdown produces a readable dashboard table', () => {
  const md = formatDoDMarkdown({
    macGuard: { state: 'THROTTLE', agentConcurrency: 1, compressedGb: 6.9 },
    repositories: [
      {
        repo: 'kn5',
        present: true,
        status: 'DONE',
        dodScore: 100,
        passedGates: 7,
        totalGates: 7,
        gates: {
          docsAndCi: true,
          preRelease: true,
          poteriScrub: true,
          secaiAudit: true,
          testSuite: true,
          gitClean: true,
          backlogZero: true
        },
        triad: { testSuite: { skipped: false } },
        actions: []
      }
    ]
  });
  assert.match(md, /\| `kn5` \| \*\*DONE\*\* \| \*\*100%\*\*/);
});
