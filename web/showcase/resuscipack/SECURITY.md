# SECURITY.md — Modello di Sicurezza, Trust Boundaries & Trasparenza AI

Questo documento definisce i confini di fiducia, gli invarianti `Fail-Closed` (`secai` Gate `G02–G18`), l'igiene dei dati/segreti (`poteri`) e la dichiarazione di trasparenza **EU AI Act Art. 50** per `resuscipack`.

---

## 1. Confini di Fiducia (Trust Boundaries)

| Confine | Sorgenti Non Fidate (Untrusted Input) | Asset Critici Protetti | Presidio Deterministico |
| :--- | :--- | :--- | :--- |
| **TB-1 · HTTP Workbench (`resuscipack.workbench.app`)** | Query string (`q`, `discipline`, `book_pk`, `limit`, `wishlist_only`), payload JSON di verifica esercizi ed espressioni matematiche inserite dallo studente. | Integrità di `data/pack_corpus.db` (`mode=ro`), stato locale `data/student_state.db`, disponibilità del processo Flask. | Limiti interi espliciti (`min/max`), connessione corpus aperta in sola lettura (`?mode=ro`), query SQLite 100% parametrizzate (`?` + `json_each(?)`), parser simbolico `SymPy` ristretto senza `eval`/`exec`. |
| **TB-2 · Pipeline Corpus & Ingestione (`resuscipack.corpus`)** | Testi OCR Baidu, file EPUB/PDF/DjVu esterni, metadati bibliografici grezzi. | Immutabilità di `block_pk` / `block_uid` e pulizia del database FTS5. | Normalizzazione deterministica, validazione rigorosa `BlockExtraction v2.1` (`schema_v21.py`) e hash non crittografici marcati `usedforsecurity=False` (`SECAI-G09`). |
| **TB-3 · Verifica Citazioni & Build Statica (`scripts/export_static_book.py`)** | Schede Markdown, JSON dei capitoli e output di batch offline. | Veridicità parola per parola delle fonti esposte nella Vista Libro e su GitHub Pages. | Validatore deterministico a 6 Gate (`verifica_citazioni.py`) e autoescape Jinja2 abilitato su HTML/XML. |

---

## 2. Invariante `Fail-Closed` (`secai` Gate `G16`, `G10`, `G12`)

- **Negazione predefinita su errore (`SECAI-G16`)**: se il database del corpus non è presente (`HTTP 503`), se un parametro obbligatorio manca/eccede i limiti (`HTTP 400/404`), o se una citazione fallisce anche uno solo dei 6 Gate di `verifica_citazioni.py`, l'operazione viene rifiutata senza generare dati mock o fallback silenziosi.
- **Confine rigido Dati vs Codice (`SECAI-G10`, `SECAI-G12`)**:
  - Nessuna query SQL viene costruita tramite f-string o concatenazione di stringhe dentro `.execute(...)`; le liste di identificatori usano `IN (SELECT value FROM json_each(?))` con parametro JSON serializzato.
  - Vietati `eval()`, `exec()`, `pickle.loads()` e `subprocess(..., shell=True)`.
- **Superficie statica minimale**: l'esportazione GitHub Pages non espone endpoint server-side, database completi protetti da diritto d'autore o chiavi API; pubblica esclusivamente i 20 capitoli curati, i 30 quesiti d'ingresso e un atlante dimostrativo di 15 classici di pubblico dominio.

---

## 3. Matrice Rapida `STRIDE`

| Minaccia | Vettore sul progetto | Mitigazione adottata | Gate `secai` |
| :--- | :--- | :--- | :--- |
| **S — Spoofing** | Contenuto o citazione attribuita falsamente a un classico. | Verifica testuale esatta su `block_pk`/`block_uid` tramite `verifica_citazioni.py`. | `G09, G16` |
| **T — Tampering** | SQL injection su filtri catalogo/bibliografie o mutazione del corpus. | Query SQLite statiche con `?` / `json_each(?)` e apertura URI `mode=ro` su `pack_corpus.db`. | `G10, G12` |
| **R — Repudiation** | Modifiche non tracciate a schede o capitoli. | Tracciabilità Git atomica associata ad ADR (`docs/adr/0001..0004`) e checksum deterministici. | `G08, G17` |
| **I — Info Disclosure** | Esposizione accidentale di `.env`, DB locali, path host o PII nei commit. | `.gitignore` rigoroso su `.env`, `.venv/`, `data/*.db*`; gate pre-commit `poteri_radar.py --scrub-check .` e `pre_release_check.py`. | `G08, G16` |
| **D — Denial of Service** | Query massive su catalogo o espressioni simboliche patologiche. | Clamping severo di `limit` (`1..100`), indici FTS5/SQLite e lunghezze massime sugli input degli esercizi. | `G02, G04` |
| **E — Elevation of Privilege** | Prompt injection indiretta da brani OCR durante job batch offline. | Separazione tra istruzioni di sistema e brano sorgente delimitato come dato non fidato + validazione schema JSON rigorosa post-generazione. | `G14, G15` |

---

## 4. Zero Segreti & Igiene FinOps / Dati (`poteri`)

- **Zero segreti nel codice**: nessuna API key, credenziale cloud, indirizzo IP privato o percorso locale utente è salvato nei file tracciati. Eventuali chiavi per job CLI offline vengono lette esclusivamente da variabili d'ambiente locali non versionate.
- **Costo infrastrutturale ~€0**: la Vista Libro pubblica gira come sito statico su GitHub Pages (`runtimeAiUsed: false`), mentre il Workbench di studio gira in locale su SQLite + `SymPy`.

---

## 5. Dichiarazione di Trasparenza AI — EU AI Act Art. 50 (`SECAI-G08`)

In conformità all'**Articolo 50 del Regolamento (UE) 2024/1689 (EU AI Act)**:

1. **Sito Statico Pubblico (`Vista Libro` su GitHub Pages) & Workbench Locale (`resuscipack.workbench`)**:
   - **Classificazione**: `minimal-risk`
   - **Uso AI a runtime**: `runtimeAiUsed: false`
   - La navigazione dei capitoli, la ricerca testuale, lo Spettro Disciplinare visualizzato e la verifica degli esercizi simbolici (`SymPy` / rubriche dimostrative) sono **100% deterministici** e non effettuano chiamate a modelli di Intelligenza Artificiale durante la consultazione.
2. **Pipeline Offline di Redazione Assistita & Playground Hub (`Noobucodonosor/?app=resuscipack`)**:
   - **Disclosure sui contenuti assistiti offline**: l'estrazione strutturale preliminare del corpus (Wave 1–4) e la stesura redazionale assistita dei *Nuovi Libri* impiegano pipeline offline supervisionate, in cui ogni citazione è validata deterministicamente parola per parola (`verifica_citazioni.py`) contro la pagina originale dell'opera.
   - **Disclosure sull'interazione AI nel Playground Hub**: quando l'utente sceglie di aprire il servizio prescaricato esterno su **Noobucodonosor Hub** (`?app=resuscipack`, profilo `compact-json`), interagisce esplicitamente con un sistema di Intelligenza Artificiale generativa dichiarato nell'interfaccia dell'Hub, con possibilità di fallback deterministico locale.

---

## 6. Segnalazione Vulnerabilità

Per segnalare vulnerabilità di sicurezza o problemi di integrità delle citazioni, aprire una segnalazione riservata tramite la tab **Security Advisories** del repository GitHub `Noobucodonosor/resuscipack` evitando di pubblicare exploit o dati sensibili in issue pubbliche.
