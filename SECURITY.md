# Security Policy, FinOps Guardrails & EU AI Act Compliance — Noobucodonosor Hub

Questo documento definisce i confini di fiducia (*Trust Boundaries*), gli invarianti **Fail-Closed** (`secai` Gate `G02–G18`), l'architettura di isolamento costi a tre livelli (`poteri` `~€0`) e gli obblighi di trasparenza **EU AI Act Art. 50** per l'Hub `Noobucodonosor` (`web/`, `server/`, `packages/ai-gateway/`, `bundles/`).

---

## 1. Trust Boundaries & Modello delle Minacce (`secai` STRIDE)

| Zona / Componente | Livello di Fiducia | Regola di Confine |
| :--- | :--- | :--- |
| **Configurazione & Dataset statici** (`showcase.config.json`, `web/data/preloaded-services.json`, system prompt server-side) | **Fidato (Versionato)** | I system prompt risiedono esclusivamente lato server (o nel client BYOK locale) e non accettano override dal payload HTTP del client. |
| **Input Utente & Querystring** (`?app=`, `?task=`, `?url=`, `POST /api/ai/complete`, `POST /api/kn5/extract`) | **Non fidato** | Validazione su allowlist immutabile (`serviceId`), limite stream `16 KB` (`413`), `userQuery <= 2.000` caratteri incapsulata in `<user_query>...</user_query>` (`[SECAI-G14, G15]`). |
| **Fonti URL esterne (`url-ingestor.mjs`)** | **Non fidato** | Solo `http:`/`https:`, blocco SSRF pre e post risoluzione DNS (anti-rebinding), stream cappato a `512 KB`, rimozione `<script>`/`<style>` (`[SECAI-G04, G18]`). |
| **Output grezzo dei modelli LLM / Fallback** | **Non fidato** | Vietato `innerHTML` e `setHTMLUnsafe`: rendering solo tramite `Element.setHTML()` + `Document.parseHTML` con allowlist rigorosa o costruzione DOM via `createElement()` / `textContent` (`[SECAI-G18]`). |
| **Chiavi BYOK Utente (`web/ai-client.js`)** | **Locale Browser** | Mai inviate al backend Noobucodonosor; custodite in `sessionStorage` protetto da `try/catch` o solo in `Map` volatile (`ramVault`), inviate ai provider con `credentials: 'omit'` (`[SECAI-G09]`). |

---

## 2. Invarianti Deterministici `Fail-Closed` (`[SECAI-G16]`)

Ogni controllo di sicurezza, quota o integrità nega l'operazione in caso di errore, timeout o input ambiguo:

1. **Anti-Open-Relay:** `FreeTierRouter` rifiuta con `400 invalid_service` qualsiasi `serviceId` non censito nella configurazione server.
2. **Limiti Payload & Anti-DoS:** `readJsonBody` interrompe lo stream con `req.destroy()` e `413 Payload Too Large` appena il body supera `16.384` byte.
3. **Anti-SSRF & Anti-DNS-Rebinding (`url-ingestor.mjs`):** blocca preventivamente localhost, indirizzi link-local / cloud metadata (`169.254.x.x/16`), range privati RFC 1918 (`10.x.x.x/8`, `172.16-31.x.x/12`, `192.168.x.x/16`) e IPv6 locali (`::1`, `fc00::/7`, `fe80::/10`) sia sull'host sia sugli IP restituiti dal resolver DNS.
4. **Anti-Spoofing IP & Rate-Limit Bounded:** `extractClientIp()` legge `X-Forwarded-For` da destra verso sinistra ignorando hop interni/privati; la `Map` per-IP ha cap fisso (`5.000` chiavi) oltre al `DAILY_FREE_CAP` globale.
5. **CORS Allowlist & ALTCHA Proof-of-Work (`packages/ai-gateway/`):**
   - `ALLOWED_ORIGINS` applica corrispondenza esatta con `Vary: Origin` (mai `*` o `Origin: null` in produzione).
   - Quando `ALTCHA_ENABLED=1`, `POST /api/ai/complete` verifica la sfida SHA-256 HMAC (`X-Altcha-Payload`) con protezione anti-replay prima di invocare qualsiasi provider AI (`403` fail-closed).
6. **Approval Gate Firmato (`approval-gate.mjs`):** le decisioni via webhook/link firmato verificano HMAC in tempo costante; firme mancanti, scadute o alterate restituiscono `403` con zero chiamate AI.

---

## 3. Governance FinOps & Isolamento Billing a 3 Livelli (`poteri`)

Per garantire costo infrastrutturale **~€0** verificabile anche in caso di picchi di traffico o abusi automatizzati:

| Livello `poteri` | Scopo nell'Hub | Guardrail Obbligatorio |
| :--- | :--- | :--- |
| **🟢 Livello 1 — Sandbox No-Billing** | Chiavi Gemini API usate dal `FreeTierRouter` pubblico | Progetto GCP dedicato con **fatturazione disattivata (`billingEnabled: false`)**: costo matematicamente `€0,00` anche sotto saturazione. |
| **🟡 Livello 2 — Cloud Run Scale-to-Zero** | Runtime `packages/ai-gateway` (`us-central1`) | `--min-instances=0 --max-instances=2 --concurrency=40 --cpu=1 --memory=256Mi --timeout=30s --cpu-throttling` + **GCP Hard Spend Cap** (`EXCLUDE_ALL_CREDITS`) e alert Pub/Sub + pulizia immagini Artifact Registry `< 0,50 GB`. |
| **🔵 Livello 3 — Studio & Crediti Dev** | Sviluppo e benchmark offline | **Vietato** collegare chiavi di progetti con crediti o fatturazione aperta a variabili d'ambiente del gateway pubblico. |

### Zero Segreti & Zero PII Tracciati
- Nessun file `.env`, chiave API, Billing ID in chiaro, path utente locale o IP privato è ammesso nei file tracciati da Git (verificato pre-commit con `poteri_radar.py --scrub-check .` e `pre_release_check.py`).
- Il deploy CI/CD verso Cloud Run usa esclusivamente **Workload Identity Federation (OIDC)** keyless vincolata al repository e al branch `main` (`.github/workflows/deploy-gateway.yml`).
- I log del gateway emettono solo metriche operative anonime (`event`, `serviceId`, `status`, `mode`, `cached`, `latencyMs`), senza mai registrare prompt utente, URL privati o indirizzi IP in chiaro.

---

## 4. Dichiarazione di Trasparenza AI — EU AI Act Art. 50 & GDPR (`[SECAI-G08]`)

Ai sensi dell'**Articolo 50 del Regolamento (UE) 2024/1689 (EU AI Act)** e del principio di minimizzazione **GDPR**:

1. **Vetrina Statica & Snapshot Prescaricati (`minimal-risk`, `runtimeAiUsed: false` a riposo):**
   - L'apertura della pagina `web/index.html`, l'esplorazione delle 8 card prodotto e l'apertura iniziale dei pannelli dimostrativi non effettuano alcuna inferenza AI e mostrano esempi statici prescaricati o regole deterministiche locali (`offline-rules-v1`).
2. **Assistente Vetrina & 4 Playground Interattivi (`limited-risk` — Obbligo di Trasparenza Art. 50):**
   - Quando l'utente invia esplicitamente una richiesta nella sezione **Assistente** (`#assistente`) o preme **Analizza** nel drawer dei playground (`Leslie`, `kn5`, `resuscipack`, `ScooterLab` e quick-task collegati), il sistema può generare testo tramite modelli linguistici di terze parti (pool gratuito `Gemini`, `Groq`, `OpenRouter :free` o provider scelto dall'utente in modalità `BYOK`).
   - **Disclosure esplicita in interfaccia:** la UI dichiara prima dell'invio che la risposta è generata da un assistente AI automatico e, sotto ogni output (`Come è stata generata`), espone in modo trasparente se il contenuto proviene da un modello AI (indicando provider e modello) oppure dal motore deterministico locale, invitando l'utente a verificare sempre i risultati.
3. **Protezione dei Dati Personali e Riservati:**
   - I provider gratuiti upstream possono applicare politiche di conservazione o addestramento proprie sui prompt ricevuti: l'interfaccia avvisa esplicitamente di **non inserire dati personali (PII) o informazioni aziendali riservate** nei campi di prova pubblici.
   - Per l'elaborazione sovrana di dati reali senza passare dal gateway pubblico è disponibile il **Kit Locale Portabile** (`bundles/noobucodonosor-portable.html`), utilizzabile offline o collegato a **Ollama locale** (`localhost:11434`).

---

## 5. Segnalazione Vulnerabilità & Verifiche Automatiche

Per segnalare vulnerabilità di sicurezza, apri un'issue di sicurezza o contatta il maintainer tramite il profilo GitHub [@Noobucodonosor](https://github.com/Noobucodonosor) evitando di pubblicare exploit o dati sensibili in chiaro.

Prima di ogni rilascio devono risultare `PASS` (`exit 0`):
```bash
nice -n 12 python3 ~/.gemini/config/skills/adr-github-methodology/scripts/pre_release_check.py
nice -n 12 python3 ~/.gemini/config/skills/poteri/scripts/poteri_radar.py --scrub-check .
nice -n 12 python3 ~/.gemini/config/skills/secai/scripts/secai_audit.py . --strict
nice -n 12 node --test tests/*.test.mjs packages/ai-gateway/tests/*.test.mjs
```
