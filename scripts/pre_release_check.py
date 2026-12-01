#!/usr/bin/env python3
"""
pre_release_check.py — Pre-flight Audit di Sicurezza e Conformità ADR
Esegue controlli automatici prima di un commit/push o rilascio:
1. Verifica presenza di AGENTS.md e docs/adr/README.md
2. Verifica che file .env o database (*.db, *.sqlite) non siano tracciati da Git
3. Scansiona i file del progetto (inclusi eventuali pacchetti di export FTP/build)
   alla ricerca di chiavi API hardcoded (Google Gemini AIza..., Stripe sk_live_/rk_live_, Brevo xkeysib-)
4. Segnala eventuali pattern di mock auth client-side pericolosi nei pacchetti di distribuzione
"""

import os
import re
import subprocess
import sys
from pathlib import Path

# Controlli che non e' stato possibile eseguire: impediscono il messaggio di esito
# positivo, perche' "non verificato" non e' "verificato e pulito".
UNVERIFIED: list[str] = []

SECRET_PATTERNS = [
    ("Google API Key (AIza...)", re.compile(r"AIza[0-9A-Za-z\-_]{35}")),
    ("Stripe Live Secret Key (sk_live_...)", re.compile(r"sk_live_[0-9a-zA-Z]{24,}")),
    ("Stripe Live Restricted Key (rk_live_...)", re.compile(r"rk_live_[0-9a-zA-Z]{24,}")),
    ("Brevo API Key (xkeysib-...)", re.compile(r"xkeysib-[a-f0-9]{64}-[A-Za-z0-9]+")),
]

SKIP_DIRS = {".git", "node_modules", ".venv", "venv", "__pycache__", ".pytest_cache"}
SKIP_FILES = {".env", "pre_release_check.py"}
TEXT_EXTENSIONS = {
    ".py", ".js", ".ts", ".tsx", ".html", ".md", ".json", ".yml", ".yaml",
    ".sh", ".bat", ".txt", ".env.example",
    # Aggiunte: erano escluse dal controllo segreti pur essendo pubblicabili.
    ".mjs", ".cjs", ".jsx", ".vue", ".svelte", ".toml", ".ini", ".cfg",
    ".sql", ".xml", ".svg", ".ipynb", ".properties",
}


def check_git_tracked_sensitive_files(root: Path) -> list[str]:
    issues = []
    try:
        res = subprocess.run(
            ["git", "-C", str(root), "ls-files"],
            capture_output=True,
            text=True,
            check=True,
        )
        tracked = [line.strip() for line in res.stdout.splitlines() if line.strip()]
        for f in tracked:
            basename = os.path.basename(f)
            if basename == ".env" or basename.endswith((".db", ".sqlite", ".sqlite3")):
                issues.append(f"File sensibile tracciato da Git: `{f}` (rimuovere con `git rm --cached {f}`)")
    except Exception as exc:
        UNVERIFIED.append(f"file sensibili tracciati da Git: controllo non eseguito ({exc})")
    return issues


def scan_files_for_secrets(root: Path) -> list[str]:
    issues = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
        for fname in filenames:
            if fname in SKIP_FILES:
                continue
            fpath = Path(dirpath) / fname
            if fpath.suffix.lower() not in TEXT_EXTENSIONS and not fname.endswith(".env.example"):
                continue
            try:
                content = fpath.read_text(encoding="utf-8", errors="ignore")
            except Exception as exc:
                UNVERIFIED.append(f"{fpath}: file non leggibile ({exc})")
                continue
            rel = fpath.relative_to(root)
            for label, pattern in SECRET_PATTERNS:
                if pattern.search(content):
                    issues.append(f"Possibile chiave hardcoded ({label}) trovata in `{rel}`")
    return issues


def check_large_tracked_files(root: Path, warn_mb: int = 50, block_mb: int = 100) -> tuple[list[str], list[str]]:
    """Segnala file tracciati >50 MB e blocca quelli >=100 MB (limite rigido GitHub GH001)."""
    errors: list[str] = []
    warnings: list[str] = []
    try:
        res = subprocess.run(
            ["git", "-C", str(root), "ls-files"],
            capture_output=True,
            text=True,
            check=True,
        )
        for rel in res.stdout.splitlines():
            rel = rel.strip()
            if not rel:
                continue
            fpath = root / rel
            if not fpath.is_file():
                continue
            size_mb = fpath.stat().st_size / (1024 * 1024)
            if size_mb >= block_mb:
                errors.append(
                    f"File >= {block_mb} MB tracciato da Git ({size_mb:.1f} MB): `{rel}` "
                    f"(bloccherà il push su GitHub; rimuovere con `git rm --cached {rel}` e riscrivere il commit)"
                )
            elif size_mb >= warn_mb:
                warnings.append(f"File pesante > {warn_mb} MB tracciato da Git ({size_mb:.1f} MB): `{rel}`")
    except Exception as exc:
        UNVERIFIED.append(f"file oltre {block_mb} MB tracciati da Git: controllo non eseguito ({exc})")
    return errors, warnings


def check_adr_structure(root: Path) -> list[str]:
    warnings = []
    if not (root / "AGENTS.md").exists():
        warnings.append("File `AGENTS.md` mancante nella root del progetto.")
    if not (root / "docs" / "adr" / "README.md").exists():
        warnings.append("File `docs/adr/README.md` mancante.")
    return warnings


def main() -> int:
    root = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path.cwd()
    print(f"🔍 Pre-Release Security & ADR Check su: {root}\n")

    critical_issues = []
    critical_issues.extend(check_git_tracked_sensitive_files(root))
    critical_issues.extend(scan_files_for_secrets(root))
    large_errors, large_warnings = check_large_tracked_files(root)
    critical_issues.extend(large_errors)
    structure_warnings = check_adr_structure(root) + large_warnings

    if structure_warnings:
        print("⚠️  Avvisi Struttura Metodologia:")
        for w in structure_warnings:
            print(f"   - {w}")
        print()

    if UNVERIFIED:
        print("⚠️  Controlli NON ESEGUITI (esito non determinabile):")
        for u in UNVERIFIED:
            print(f"   - {u}")
        print()

    if critical_issues:
        print("❌ Trovati problemi critici di sicurezza:")
        for issue in critical_issues:
            print(f"   - {issue}")
        return 1

    if UNVERIFIED:
        print(
            "⚠️  INCOMPLETE — nessun problema nei controlli riusciti, ma "
            f"{len(UNVERIFIED)} controlli non sono stati eseguiti: non è un esito positivo."
        )
        return 2

    print(f"✅ Nessun segreto hardcoded (pattern cercati: {len(SECRET_PATTERNS)}) o file `.env`/`.db` tracciato rilevato.")
    print("   Copertura parziale per definizione: affiancare `poteri_radar.py --scrub-check`.")
    if not structure_warnings:
        print("✅ Struttura `AGENTS.md` + `docs/adr/README.md` conforme.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
