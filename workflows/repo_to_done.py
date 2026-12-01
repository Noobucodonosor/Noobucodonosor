"""
Antigravity Multi-Agent Workflow: Repo-to-Done Orchestrator
===========================================================
Executes the deterministic 7-Gate DoD Audit across the workspace, respects the
Apple Silicon 16GB Zero-Freeze hardware governor (`poteri`), and dispatches
isolated worker agents (`git worktree` + Draft PR, NEVER auto-merging to `main`)
for every actionable repository.

Usage via Antigravity `run_workflow`:
  run_workflow(
      ScriptPath="<workspace>/Noobucodonosor/workflows/repo_to_done.py",
      Args={"mode": "audit_and_execute", "repos": "", "max_repos": 5},
      Description="Run Repo-to-Done DoD audit and Draft PR convergence pipeline"
  )
"""

import json
import os

DEFAULT_WS = WORKSPACES[0] if "WORKSPACES" in dir() and WORKSPACES else os.getcwd()
WORKSPACE_ROOT = args.get("workspace", DEFAULT_WS) if "args" in dir() and args else DEFAULT_WS
MODE = (args.get("mode", "audit_and_execute") if "args" in dir() and args else "audit_and_execute")
REPOS_ARG = (args.get("repos", "") if "args" in dir() and args else "")
MAX_REPOS = int(args.get("max_repos", 6) if "args" in dir() and args else 6)
SCRIPT_CANDIDATES = [
    f"{WORKSPACE_ROOT}/.worktrees/Noobucodonosor-repo-to-done/scripts/repo-to-done.mjs",
    f"{WORKSPACE_ROOT}/Noobucodonosor/scripts/repo-to-done.mjs",
]

phase("1. Deterministic 7-Gate DoD Audit & Hardware Guard")

cmd_parts = [
    f'SCRIPT=""; for c in {" ".join(SCRIPT_CANDIDATES)}; do if [ -f "$c" ]; then SCRIPT="$c"; break; fi; done;',
    f'node "$SCRIPT" json --workspace "{WORKSPACE_ROOT}"'
    + (f' --repos "{REPOS_ARG}"' if REPOS_ARG else "")
]
audit_raw = await call_tool(
    "run_command",
    CommandLine=" ".join(cmd_parts),
    WaitMsBeforeAsync=10000,
    toolSummary="Run 7-gate DoD audit across repositories",
)

# Extract JSON payload from run_command output
json_start = audit_raw.find("{")
if json_start == -1:
    raise RuntimeError(f"Failed to parse JSON from repo-to-done.mjs:\n{audit_raw}")
report = json.loads(audit_raw[json_start:])

mac_guard = report.get("macGuard", {})
concurrency = int(mac_guard.get("agentConcurrency", 1))
summary = report.get("summary", {})
log(
    f"Mac Guard: {mac_guard.get('state')} (workers={concurrency}) | "
    f"Done={summary.get('doneRepos')}/{summary.get('totalRepos')} | "
    f"AutoActions={summary.get('autoActionsCount')} | HumanActions={summary.get('humanActionsCount')}"
)

if MODE == "audit_only":
    print(json.dumps({"auditSummary": summary, "macGuard": mac_guard, "actionQueue": report.get("actionQueue", [])}, indent=2))
else:
    # Group AUTO_* actions by repository so at most 1 agent operates per repository
    by_repo = {}
    for item in report.get("actionQueue", []):
        if str(item.get("executionMode", "")).startswith("AUTO_"):
            by_repo.setdefault(item["repo"], []).append(item)

    target_repos = list(by_repo.keys())[:MAX_REPOS]
    log(f"Actionable repositories queued ({len(target_repos)}): {target_repos}")

    RESULT_SCHEMA = {
        "type": "object",
        "properties": {
            "repo": {"type": "string"},
            "outcomes": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "actionId": {"type": "string"},
                        "status": {"type": "string", "enum": ["DRAFT_PR_OPENED", "ISSUE_SYNCED", "SKIPPED_NEEDS_HUMAN", "ALREADY_DONE"]},
                        "prUrl": {"type": "string"},
                        "detail": {"type": "string"}
                    },
                    "required": ["actionId", "status", "detail"]
                }
            },
            "triadPassed": {"type": "boolean"}
        },
        "required": ["repo", "outcomes", "triadPassed"]
    }

    def make_repo_agent(repo_name):
        repo_actions = by_repo[repo_name]
        actions_json = json.dumps(repo_actions, indent=2, ensure_ascii=False)
        prompt = f"""Sei un agente esecutore della pipeline **Repo-to-Done** per il repository `{WORKSPACE_ROOT}/{repo_name}`.

Regole tassative (`adr-github-methodology` + `poteri` + `secai`):
1. **MAI committare o fare merge su `main`**. Lavora SOLO su un git worktree isolato in `{WORKSPACE_ROOT}/.worktrees/{repo_name}-dod` (oppure sul branch feature esistente se l'azione è `PUBLISH_LOCAL_BRANCH_PR` e il worktree principale è pulito).
2. Leggi sempre prima `{WORKSPACE_ROOT}/{repo_name}/AGENTS.md` e l'ADR coinvolto in `docs/adr/`.
3. Usa `nice -n 12` per test e script Python per rispettare il governatore RAM 16GB (`poteri`).
4. Per azioni `ZOMBIE_OPEN_ISSUE` o `OPEN_GITHUB_ISSUE_TRIAGE`: verifica nel codice e nel `git log` di `main` se il task è davvero già implementato e testato; se è già su `main` con evidenza di commit/codice, commenta sulla GitHub Issue citando il commit/file di completamento e chiudila (`gh issue close <N> --comment "..."`); se invece manca codice, implementalo su branch isolato e apri una **Draft PR** (`gh pr create --draft`).
5. Per azioni `PUBLISH_LOCAL_BRANCH_PR`: verifica che tutte le checkbox dell'ADR sul branch riflettano il lavoro svolto, esegui i test del repo + la triade deterministica, fai push del branch con `-u origin <branch>` e apri una **Draft PR** (`gh pr create --draft`) con `closes #N` nel corpo.
6. Per azioni `AUTO_CODE_HARNESS_PR` / `AUTO_DRAFT_PR`: crea un worktree isolato (`git worktree add -b feat/<slug> {WORKSPACE_ROOT}/.worktrees/{repo_name}-dod origin/main`), implementa in modo chirurgico e testato la parte eseguibile nel repo (senza toccare vault esterni read-only o P0/billing), esegui i test, passa la triade deterministica:
   - `nice -n 12 python3 ~/.gemini/config/skills/adr-github-methodology/scripts/pre_release_check.py <dir>`
   - `nice -n 12 python3 ~/.gemini/config/skills/poteri/scripts/poteri_radar.py --scrub-check <dir>`
   - `nice -n 12 python3 ~/.gemini/config/skills/secai/scripts/secai_audit.py <dir>`
   poi fai push del branch e apri una **Draft PR** (`gh pr create --draft`), e rimuovi il worktree temporaneo se pulito.

Azioni assegnate su `{repo_name}`:
```json
{actions_json}
```

Restituisci il risultato strutturato tramite `finish`."""
        return agent(prompt=prompt, schema=RESULT_SCHEMA, role=f"Repo-to-Done: {repo_name}", workspace="inherit")

    phase(f"2. Executing Convergence Actions (concurrency={concurrency})")
    if not target_repos:
        results = []
    elif concurrency <= 1:
        results = await pipeline(target_repos, make_repo_agent)
    else:
        # Process in chunks of `concurrency`
        results = []
        for idx in range(0, len(target_repos), concurrency):
            batch = target_repos[idx:idx + concurrency]
            batch_res = await parallel(batch, make_repo_agent)
            results.extend(batch_res)

    for res in results:
        log(f"[{res['repo']}] triadPassed={res['triadPassed']} | outcomes={len(res['outcomes'])}")

    print(json.dumps({"macGuard": mac_guard, "auditSummaryBefore": summary, "executionResults": results}, indent=2, ensure_ascii=False))
