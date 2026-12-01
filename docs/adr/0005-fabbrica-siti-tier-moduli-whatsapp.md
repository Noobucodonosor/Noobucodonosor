# ADR-0005: Fabbrica Siti a Tier (`autosito`/`mediosito`), Moduli Estratti dai Repo e Hub WhatsApp Dual-Mode

- **Stato:** Accettato
- **Data:** 2026-12-01
- **Autori:** Noobucodonosor
- **Fonti / Riferimenti:** `VISION.md`, `ADR-0003`, `ADR-0004`, skill `autosito`, `mediosito` (corpus 328 domini liguri), `whatsapp`, `secai`, `poteri`

---

## 1. Contesto e Problema

Il portale `Noobucodonosor` (`ADR-0001..0004`) rende già provabili 8 prodotti reali a costo infrastrutturale `~€0`. Per trasformare l'ecosistema in un motore commerciale scalabile guidato da **Eleanor** (vendita di siti finiti e servizi digitali ad attività locali e PMI), servono tre raccordi architetturali che mancavano:

1. **Industrializzazione senza "AI Slop":** generare siti in serie senza controllo umano sulla fotografia e sul taglio del copy produce pagine generiche inutilizzabili; farli interamente a mano non scala.
2. **Riuso modulare dei repository esistenti:** asset ad alto valore già sviluppati in locale (`PACK`, `resuscipack`, `cibo`/`basilico`, `v.i.n.o.`, `genova-settimana`, `mediometeo`/`meteomare`, `leslie-agency-os`, `scooterlab`, `kn5`) devono poter essere innestati nei siti venduti senza istanziare un backend dedicato per ogni cliente.
3. **Sostenibilità WhatsApp Cloud API:** allocare 1 numero Cloud API per ogni sito viola il tetto di **20 numeri per Meta Business Portfolio** e moltiplica i costi fissi; usare bridge non ufficiali (`Baileys`, `whatsmeow`, `Evolution API`) espone a ban permanente.

---

## 2. Decisione Architetturale

### 2.1 Pipeline a 3 Tier con Gate Deterministici e Governatore Hardware
La produzione dei siti clienti è organizzata in tre livelli commerciali e tecnici:
- **Tier 1 — Presenza & Stampa (`autosito`):** vetrina statica monopagina (`tasteskill 2.5.1`), SSOT `data/site.json`, Dossier PDF mobile-first (1p + 3p) e kit QR CMYK `0/0/0/100 K` (`25×25 mm`, `ISO/IEC 18004:2024 Model 2`) + `card.vcf`. Budget umano target: `25–35 min`.
- **Tier 2 — Sito Operativo (`mediosito`):** multi-reparto con filtro istantaneo `< 16ms` (`data/catalog.json`), badge **Aperto ora** (`Europe/Rome` con orario spezzato), preventivatore guidato a 5–6 campi, router `https://wa.me/...`, `Schema.org` specifico e aggiornamento titolare via WhatsApp (`WhatsApp-to-PR`). Budget umano target: `55–75 min`.
- **Tier 3 — Ecosistema Verticale Potenziato (`mediosito` + Moduli Repo + Concierge AI):** innesta 1–3 moduli verticali compilati staticamente (`data/*.json` + Web Component vanilla `< 15 KB`) o collegati al gateway multi-tenant `packages/ai-gateway/`:
  - **Orientatore Tecnico/Normativo Citato (`PACK` + `resuscipack`):** estrazione build-time di PDF/listini/normative del cliente in `data/diagnostic-tree.json` + `data/verified-kb.json` con citazione obbligatoria delle fonti e zero allucinazioni.
  - **Menu Scientifico CREA & Food Cost (`cibo` + `basilico`):** `menu_ocr.py` + allergeni/valori CREA lato pubblico e calcolatore `dish_bom` in `area-personale.html` (`noindex`) per il ristoratore.
  - **Comparatore Usato/Selezioni (`v.i.n.o.`):** scoring deterministico su `data/inventory.json`.
  - **Widget Territoriali & Officina (`genova-settimana`, `mediometeo`, `scooterlab`):** storia della via ed eventi del comune, condizioni meteo/mare da 199 sensori OMIRL e stato lavorazione officina pseudonimizzato.

**Loop Commerciale Eleanor a 2 Stadi:**
- **Stadio A (`0 min` umani — `scripts/eleanor-xray-pack.mjs`):** incrocia i 4.966 esercenti di `genova-settimana` con `xray_site.mjs` (Chrome Headless CDP) e i 9 playbook empirici di `mediosito`, generando una **Scheda Raggi-X del Vecchio Sito** basata su metriche DOM misurate (overflow `390px`, cookie wall, assenza CTA/orari/HTTPS) e una bozza `data/site.json` popolata coi soli fatti reali pubblicati (`Zero invenzioni`).
- **Stadio B (`25+ min` umani — solo su lead qualificati):** generazione anteprima isolata su Cloud Run (`nginx:alpine`, `noindex`) dopo selezione fotografica su contact sheet e superamento dei gate (`copy-lint`, `gate.mjs`, `audit_l1_v2.mjs`, `rasoio`, `secai_audit.py`).

### 2.2 Architettura WhatsApp Multi-Sito su Singolo Numero Hub (`BSUID`)
1. **Un solo numero Hub Meta Cloud API** serve da 20 a 100+ siti:
   - Nei **Tier 1 e Tier 2 (Modello Ibrido)** i clienti finali scrivono sul WhatsApp diretto del titolare (`wa.me/<E164_titolare>`, costo API `€0,00`), mentre i titolari scrivono al Numero Hub per aggiornare il sito (rientrando nella franchigia gratuita di **1.000 service msg/mese**).
   - Nei **Tier 3 (Full Concierge Hub)** i QR/link usano il prefisso `[SITO:<slug>]` verso il Numero Hub per attivare il Concierge AI dominio-chiuso (con canone mensile che copre i `\$0.0300 USD/msg` oltre franchigia).
2. **Chiave utente `BSUID` (`messages[].user_id`):** indicizzazione primaria su `BSUID` + pairing monouso `ADMIN-<token_csprng>` per i titolari; divieto assoluto di trasferire il Numero Hub tra diversi Meta Business Portfolio.

### 2.3 Sicurezza, FinOps & Threat Model `STRIDE` (`secai` + `poteri`)
- **Trust Boundaries & Prevenzione *Confused Deputy* (`[SECAI-G14, G15]`):** i messaggi dei visitatori non possono mai invocare tool di modifica repository; il flusso `WhatsApp-to-PR` accetta solo `BSUID` con ruolo `OWNER`, genera JSON validato da `site.schema.json` e scrive esclusivamente in `allowed_paths` (`data/site.json`, `data/catalog.json`, `data/inventory.json`, `assets/img/*` con verifica magic bytes e strip EXIF/GPS entro 5 min), aprendo sempre una **Draft PR** (mai push diretto su `main`).
- **Invariante `Fail-Closed` (`[SECAI-G16, G18]`):** verifica HMAC `X-Hub-Signature-256` sui byte grezzi prima del parsing, deduplicazione atomica su `wamid`, protezione anti-SSRF su `xray_site.mjs` (blocco IP privati RFC 1918, loopback e metadata cloud post-DNS) e blocco deploy in `--prod` (`exit 2`) se restano asset `stand-in` o conferme pendenti.
- **Compliance UE (`[SECAI-G08]`):** primo messaggio del Concierge AI conforme a **EU AI Act Art. 50** (dichiarazione esplicita AI) + handover immediato `UMANO`; notifiche CI/CD separate su Telegram/Discord.
- **FinOps & Governatore Mac 16 GB (`poteri`):** API Gemini pubbliche isolate su progetto GCP **No-Billing** (`€0,00` matematico), Cloud Run con `--min-instances=0 --max-instances=1..2 --cpu-throttling`, e concorrenza locale governata da `poteri_radar.py --guard` (`concurrency = 1` e `nice -n 12` quando `compressedGb >= 4.96 GB`).

---

## 3. Conseguenze

- **Positive:** scalabilità da 1 a 100 siti clienti senza costi fissi per repository, differenziazione tecnica netta sul mercato locale grazie ai moduli `PACK`/`cibo`/`v.i.n.o.`/`mediometeo`, e protezione totale da allucinazioni e derive "AI slop".
- **Trade-off:** richiede disciplina rigorosa sui due checkpoint umani (contact sheet fotografico e sign-off PR) e vieta scorciatoie con scraper o bridge WhatsApp non ufficiali.

---

## 4. Task Operativi Collegati

- [x] **TASK-FACTORY-01**: Consolidamento branch `Noobucodonosor` (`PR #22` + `fix/multi-skill-audit`) e allineamento vetrina ai pacchetti Siti a Tier + WhatsApp (`VISION.md`, `showcase.config.json`, `web/`).
- [x] **TASK-FACTORY-02**: Script MVP `scripts/eleanor-xray-pack.mjs` (governato da `poteri` + anti-SSRF) per generare la **Scheda Raggi-X Prospect** + bozza `data/site.json` zero-invenzioni dai dati `xray_site.mjs` / `genova-settimana`, con test automatici (`tests/eleanor-xray-pack.test.mjs`).
- [x] **TASK-FACTORY-03**: Primo Sito Pilota Tier 3 completo al 100% (`web/pilot/`) esposto in vetrina per il ciclo commerciale di Eleanor, con kit QR CMYK `ISO/IEC 18004:2024 Model 2` e console `area-personale.html`.
- [x] **TASK-FACTORY-04**: Estrattore build-time `PACK` (`scripts/pack-static-compiler.mjs`) → `data/diagnostic-tree.json` + `data/verified-kb.json` per l'Orientatore Tecnico Citato client-side.
- [x] **TASK-FACTORY-05**: Core `whatsapp-hub` (`scripts/whatsapp-hub-core.mjs`: `X-Hub-Signature-256`, `BSUID`, magic-bytes media check, debouncer e guardia `WhatsApp-to-PR` su `allowed_paths` + EU AI Act Art. 50).
