# Noobucodonosor — Officina Digitale, AI Agentica & Sistemi IoT

Progetto e sviluppo **prodotti web reali**, **flussi di AI agentica a costo controllato** e **sistemi IoT** (Genova & Rapallo).
Tutti i 9 prodotti qui sotto sono esplorabili subito online (con repository sorgenti privati e vetrine pubbliche); i 4 playground AI girano sulla [plancia interattiva statica](https://noobucodonosor.github.io/Noobucodonosor/) con gateway Node.js 22 on-demand.

## 9 Prodotti Reali

<!-- SHOWCASE:START -->
| Progetto | Problema risolto | Stack | Live / Playground |
| :--- | :--- | :--- | :--- |
| [**Cosa faccio questa settimana a Genova**](https://github.com/Noobucodonosor/genova-settimana) | Cinema, mostre, musica, biblioteche, ~5.000 attività locali e storia delle vie su 67 comuni. | `Static Web · ETL · GitHub Pages` | [**Apri Live**](https://noobucodonosor.github.io/Noobucodonosor/showcase/genova-settimana/) |
| [**MedioMeteo Genova**](https://github.com/Noobucodonosor/mediometeo) | Meteo terra e mare su 67 comuni della provincia di Genova basato su 199 sensori reali sul territorio. | `Python · Cloud Run · 199 sensori OMIRL` | [**Apri Live**](https://mediometeo-664856461640.europe-west1.run.app) |
| [**Basilico (C.I.B.O.) — Rapallo**](https://github.com/Noobucodonosor/basilico) | Food intelligence offline-first: offerte reali di 14 supermercati di Rapallo, nutrizione CREA (832 alimenti), dispensa e spesa zero-sprechi. | `React 19 · PWA Offline · CREA · Hub Pages` | [**Apri C.I.B.O.**](https://noobucodonosor.github.io/Noobucodonosor/showcase/basilico/?room=room-6-pianificatore) |
| [**v.i.n.o. — Annate Smartphone NOS**](https://github.com/Noobucodonosor/v.i.n.o.) | Comparatore e market tracker Git-backed per valutare le migliori annate di smartphone New Old Stock con scoring deterministico. | `Astro · TypeScript · Zod · GitHub Pages` | [**Apri Live**](https://noobucodonosor.github.io/Noobucodonosor/showcase/vino/) |
| [**resuscipack**](https://github.com/Noobucodonosor/resuscipack) | Decompressione pedagogica, due volumi in 20 capitoli e ricerca verificabile su 1.370+ volumi tecnici con formule KaTeX. | `FTS5 · KaTeX · Playground AI` | [**Prova Live**](https://noobucodonosor.github.io/Noobucodonosor/?app=resuscipack) · [Vista Libro](https://noobucodonosor.github.io/Noobucodonosor/showcase/resuscipack/) |
| [**Leslie — Agency OS**](https://github.com/Noobucodonosor/leslie-agency-os) | Scouting e qualificazione B2B con score 0–10 e bozze outreach per agenzie e team commerciali. | `Flask · AI Scoring · Playground AI` | [**Prova Live**](https://noobucodonosor.github.io/Noobucodonosor/?app=leslie) · [Scheda Live](https://noobucodonosor.github.io/Noobucodonosor/showcase/leslie/) |
| [**kn5 — Knowledge Ingestor**](https://github.com/Noobucodonosor/kn5) | Trasforma video YouTube e articoli in schede Markdown Obsidian con controllo budget API. | `Python · Obsidian MD · Telegram` | [**Prova Live**](https://noobucodonosor.github.io/Noobucodonosor/?app=kn5) · [Scheda Live](https://noobucodonosor.github.io/Noobucodonosor/showcase/kn5/) |
| [**ScooterLab — Telemetria IoT (ESP32-S3)**](https://noobucodonosor.github.io/Noobucodonosor/showcase/scooterlab/) | Kit hardware/software personale (non affiliato a UTSA ScooterLab) con ESP32-S3, Smart IMU, GNSS .slab e Smart Garage Web App Officina. | `ESP32-S3 · IMU/GNSS · .slab · 8 ADR` | [**Prova Live**](https://noobucodonosor.github.io/Noobucodonosor/?app=scooterlab) · [Scheda Live](https://noobucodonosor.github.io/Noobucodonosor/showcase/scooterlab/) |
| [**AMP & Parco di Portofino**](https://noobucodonosor.github.io/Noobucodonosor/showcase/amp/) | Acquisizione multi-sorgente (deep-harvest), OCR, GPU RAG e mappa interattiva su atti, specie e sentieri di Portofino. | `Python · SQLite FTS5 · GPU RAG · Hub Pages` | [**Apri Live**](https://noobucodonosor.github.io/Noobucodonosor/showcase/amp/) |
<!-- SHOWCASE:END -->

## Altri Progetti dell'Ecosistema (Repo Privati)

| Progetto | Ambito | Stack | Stato |
| :--- | :--- | :--- | :--- |
| **Eleanor (`eleanor`)** | Boutique Agency & Fabbrica Siti a Tier (`ADR-0005`) | `Next.js 16 · React 19` | Repo privato + Sito Pilota su [`/pilot/`](https://noobucodonosor.github.io/Noobucodonosor/pilot/) |
| **Cosimo (`cosimo`)** | Property Cloud affitti brevi (Airbnb/Booking, Alloggiati, Vikey) | `React · Vite · Node.js` | Repo privato (`PRIVATE`) |
| **Magic Engine (`magic`)** | Motore regole MTG deterministico (`mtgvm`) & Coach Mac T2 | `Python · Zero-Deps` | Repo privato (`PRIVATE`) |
| **daniele.ai (`daniele.ai`)** | Telemetria costi FinOps (Chrome Side Panel MV3) & Diario | `Chrome MV3 · Static Web` | Repo privato (`PRIVATE`) |
| **instagen (`instagen`)** | Montaggio ritagli per Reel & strategia hashtag | `Python · Media Pipeline` | Repo privato (`PRIVATE`) |

## Plancia Interattiva, Motore AI & Consulenza

- **Plancia Playground AI (zero cold-start):** [noobucodonosor.github.io/Noobucodonosor](https://noobucodonosor.github.io/Noobucodonosor/) — 4 playground AI prescaricati + Assistente, collegati al gateway on-demand (`packages/ai-gateway/`, difesa 3 livelli: Spend Cap + rate limit + ALTCHA PoW).
- **Offline / Data-Sovereignty Kit:** file HTML autonomo scaricabile dalle [GitHub Releases](https://github.com/Noobucodonosor/Noobucodonosor/releases) o da [`bundles/noobucodonosor-portable.html`](./bundles/noobucodonosor-portable.html) (BYOK diretto su OpenRouter, Groq, Anthropic o Ollama locale).
- **Consulenza IT & AI Agentica:** automazione flussi documentali/B2B, gateway AI white-label a costo controllato (`packages/ai-gateway/`), prodotti web/PWA su misura. Scrivimi aprendo una discussione o issue su [github.com/Noobucodonosor](https://github.com/Noobucodonosor).

<details>
<summary><strong>Stato dei Progetti in Tempo Reale & Dettagli Architetturali (ADR-0001..0004)</strong></summary>

<!-- PULSE:START -->
> **9** progetti attivi in vetrina · **0** miglioramenti negli ultimi 7 giorni · **0** aggiornati oggi · *Ultimo controllo automatico: 02 dic 2026, 18:30*

| Progetto | Ambito | Stato | Ultimo aggiornamento | Attività (7 giorni) |
| :--- | :--- | :--- | :--- | :---: |
| [**Cosa faccio questa settimana a Genova**](https://noobucodonosor.github.io/Noobucodonosor/showcase/genova-settimana/) | Agenda & Territorio | ⚪ Stabile | N/D | 0 aggiornamenti |
| [**MedioMeteo Genova**](https://mediometeo-664856461640.europe-west1.run.app) | Meteo & Sensori | ⚪ Stabile | N/D | 0 aggiornamenti |
| [**Basilico (C.I.B.O.) — Rapallo**](https://noobucodonosor.github.io/Noobucodonosor/showcase/basilico/?room=room-6-pianificatore) | Consumer & Spesa | ⚪ Stabile | N/D | 0 aggiornamenti |
| [**v.i.n.o. — Annate Smartphone NOS**](https://noobucodonosor.github.io/Noobucodonosor/showcase/vino/) | Market Tracker & Dati | ⚪ Stabile | N/D | 0 aggiornamenti |
| [**resuscipack**](https://noobucodonosor.github.io/Noobucodonosor/?app=resuscipack) | Ricerca & Editoria | ⚪ Stabile | N/D | 0 aggiornamenti |
| [**Leslie — Agency OS**](https://noobucodonosor.github.io/Noobucodonosor/?app=leslie) | AI Commerciale B2B | ⚪ Stabile | N/D | 0 aggiornamenti |
| [**kn5 — Knowledge Ingestor**](https://noobucodonosor.github.io/Noobucodonosor/?app=kn5) | AI & Knowledge | ⚪ Stabile | N/D | 0 aggiornamenti |
| [**ScooterLab — Telemetria IoT (ESP32-S3)**](https://noobucodonosor.github.io/Noobucodonosor/?app=scooterlab) | Telemetria & IoT | ⚪ Stabile | N/D | 0 aggiornamenti |
| [**AMP & Parco di Portofino**](https://noobucodonosor.github.io/Noobucodonosor/showcase/amp/) | Territorio & Knowledge Graph | ⚪ Stabile | N/D | 0 aggiornamenti |
<!-- PULSE:END -->

- **Architettura ADR-Driven:** [`docs/adr/README.md`](./docs/adr/README.md) · [`docs/adr/0004-split-static-hub-and-ai-gateway.md`](./docs/adr/0004-split-static-hub-and-ai-gateway.md)

</details>
