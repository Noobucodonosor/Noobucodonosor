---
project: Noobucodonosor Hub
version: "2.0"
page_type: software
site_kind: software
locale: it-IT
tokens:
  colors:
    background: "#f6f4ef"
    surface: "#ffffff"
    surface_muted: "#eeebe3"
    foreground: "#15181e"
    foreground_muted: "#4e5664"
    primary_cta_bg: "#c44922"
    primary_cta_hover: "#9e3818"
    primary_cta_fg: "#ffffff"
    secondary_slate: "#1c364d"
    status_ok: "#1b7a46"
    status_ok_bg: "#e6f5ec"
    border: "#dcd7cc"
  typography:
    font_sans: 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
    font_mono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
    measure_max: "70ch"
    lead_measure_max: "58ch"
    mobile_input_min: "16px"
  geometry:
    container_max: "1140px"
    header_height: "56px"
    header_max: "80px"
    radius_card: "12px"
    radius_control: "8px"
    target_desktop_min: "24px"
    target_mobile_min: "44px"
  breakpoints:
    desktop: "1440px"
    laptop: "1366px"
    tablet: "900px"
    mobile_coarse: "768px"
    mobile_sheet: "640px"
    mobile_compact: "420px"
    mobile_min: "320px"
---

# DESIGN.md — Contratto UI Anti-Slop & Architettura di Sottrazione v2.0

> Contratto vincolante per `web/` e `bundles/noobucodonosor-portable.html` (`ux-anti-slop-audit` v2.0 + `mediosito` + `design-taste-frontend` + `modern-web-guidance`). Ogni modifica UI richiede l'aggiornamento preventivo di [`docs/EXCLUSION_REGISTER.md`](./docs/EXCLUSION_REGISTER.md).

## 0. Banned Anti-Slop Tokens (Lista Piatta)
- Nessun hex Tailwind Indigo/Purple di default (`#6366f1..#a855f7`) nei fogli di stile e nei componenti DOM dell'Hub; massimo `12` hex grezzi fuori da `:root`.
- Nessun testo sfumato (`bg-clip-text` / `-webkit-background-clip: text` con gradient) su `<h1>–<h3>` o bottoni; zero glow neon colorati.
- Nessuna emoji decorativa (`✨ 🚀 🎯 ⚡ 🔥 💡`) dentro `<h1>–<h3>`, `<button>` o `<li>`.
- Nessuna card annidata dentro un'altra card (`D_box <= 2`) e nessuna card arrotondata (`r >= 6px`) con bordo sinistro colorato spesso (`>= 3px`).
- Nessun `overflow-x: hidden` o `overflow-x: clip` su `<html>` o `<body>` usato per mascherare overflow orizzontali reali.
- Nessuna azione secondaria con lo stesso peso cromatico della CTA primaria (`--accent` usato `<= 2` volte above-the-fold; le azioni delle card usano `--slate`).
- Nessuna barra filtri o pillola di stato decorativa su una griglia di soli 8 prodotti, nessun puntino animato ad alta frequenza e nessun gergo interno di infrastruttura nella vista primaria a riposo.

## 1. Gerarchia Assoluta di Priorità
1. **Completezza Funzionale, Accessibilità e Sicurezza:** tutti gli 8 prodotti e i 4 playground AI restano raggiungibili in `<= 1` clic dalla vetrina, con sanitizzazione DOM rigorosa e disclosure EU AI Act Art. 50.
2. **Integrità Dati e Onestà Semantica:** conteggi calcolati dal dataset reale (`8` app totali: `4` provabili in pagina, `4` online), esempi prescaricati istantanei senza finte attese di rete.
3. **Sottrazione e Salienza:** hero essenziale, griglia card immediata above-the-fold (prima i 4 progetti provabili subito, poi le 4 app online), dettagli tecnici e opzioni sviluppatori differiti dietro `<details>`.
4. **Identità Editoriale Calda:** carta avorio (`#f6f4ef`), superfici bianche (`#ffffff`), inchiostro ad alto contrasto (`#15181e`), ardesia ligure (`#1c364d`) per navigazione e azioni di card, terracotta (`#c44922` / `#9e3818`) riservato alle CTA primarie di invio/esecuzione.

## 2. Invarianti Accoppiati (Sottrazione L1/L3 ↔ Completezza Anti-Gaming L2)

| Area | Invariante di Sottrazione (L1/L3) | Contro-Invariante Anti-Gaming (L2) |
| :--- | :--- | :--- |
| **Budget a Riposo** | `3` numeri chiave integrati nel `.lead` (`tabular-nums`), `0` filtri superflui, `1` CTA per card. | `VPAR = 1.0`: il `100%` delle azioni primarie supera `checkVisibility`, contrasto WCAG AA `>= 4.5:1` e target `>= 24×24px` desktop / `>= 44×44px` mobile. |
| **Chrome & Header** | `<header>` sticky su singola riga `56px` (`<= 80px`), `CCR_atf >= 0.55` desktop / `>= 0.50` mobile. | Navigazione primaria sempre visibile (`Progetti`, `Chiedi`) senza hamburger opachi anche a `320px`. |
| **Profondità Box** | `D_box <= 2` nella vista principale; zero card-in-card. | Separazione tramite spazio bianco (`whitespaceRatio` in `[0.22, 0.78]`), tipografia e bordi `1px solid var(--border)`. |
| **Tipografia & Input** | `2` famiglie di sistema (`--font-sans`, `--font-mono`), `max-width: 70ch` su tutti i `<p>` (`58ch` su `.lead`), `text-wrap: balance/pretty`. | `<input>`, `<select>`, `<textarea>` con `font-size: max(1rem, 16px)` e `min-height: 44px` (zero auto-zoom mobile); `horizontalOverflow == 0` a `1440px`, `1366px`, `390px`, `360px` e `320px`. |
| **Raggiungibilità** | Playground AI, stack tecnico, kit offline e BYOK differiti fuori dal flusso di lettura iniziale. | `ClickDepth <= 2` per qualsiasi funzione (`1` clic per aprire il playground dalla card o il dialogo BYOK; `1` clic per i dettagli tecnici). |
| **Integrità A11y & Stati** | Controlli HTML5 nativi (`<button>`, `<a>`, `<dialog closedby="any">`, `<details>/<summary>`). | `:focus-visible` ad alto contrasto (`2px solid var(--slate)`, `> 11:1`), `[hidden] { display: none !important }`, supporto `prefers-reduced-motion: reduce`. |

## 3. Matrice di Progressive Disclosure
- **Livello 0 — Vetrina Primaria (`idle`):** Header compatto + Hero sintetico + Griglia 8 Card (anteprima `1200×630` con `aspect-ratio` fisso e riserva `CLS = 0`, titolo, pitch in italiano piano, 1 bottone d'azione) + Form Assistente AI.
- **Livello 1 — Drawer Progetto (`<dialog id="pg-drawer">`):** un solo playground attivo alla volta (pannello laterale `580px` su desktop, bottom-sheet `92dvh` con `safe-area-inset-bottom` su `< 640px`), pre-popolato con esempio istantaneo a costo `€0`.
- **Livello 2 — Micro-Disclosure Contestuale (`<details>`):**
  - `Come è fatto` (dentro ogni card): architettura, tag stack e link al codice sorgente GitHub.
  - `Dati e grafico del giro` / `Testo usato per l'analisi`: telemetria SVG e sorgenti modificabili dentro il drawer.
  - `Dati tecnici` / `Come è stata generata`: frontmatter YAML/JSON grezzi e trasparenza modello AI / cache / fallback locale.
  - `Per sviluppatori: kit offline, gateway e stato del motore AI`: download `noobucodonosor-portable.html`, quickstart CLI e pillola stato proxy.
- **Dialogo Modale Dedicato (`<dialog id="byok-dialog">`):** configurazione chiave AI personale (OpenRouter, Groq, Anthropic, Ollama locale) con `<details>Opzioni avanzate</details>` per modello custom, modalità solo-RAM ed export/import JSON.

## 4. Gate di Verifica Pre-Merge
- `0` classi CSS orfane tra `web/styles.css`, `web/index.html`, `web/app.js` e `web/ai-client.js` (con rigenerazione obbligatoria di `bundles/noobucodonosor-portable.html` via `node scripts/build-bundles.mjs`).
- `0` violazioni P0 su `audit_l1_v2.mjs` (`1440×900`, `1366×768`, `390×844`, `360×800`) e `horizontalOverflow == 0` fino a `320px`.
- Suite `node --test tests/*.test.mjs packages/ai-gateway/tests/*.test.mjs` al `100%` verde.
