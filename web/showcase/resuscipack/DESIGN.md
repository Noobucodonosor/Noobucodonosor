---
project: resuscipack
contract_version: "2.0"
archetype: editorial-library-and-atlas
palette:
  background: "#ffffff"
  surface: "#f4f4f4"
  foreground: "#111111"
  muted: "#6b6b6b"
  primary_cta_bg: "#1a4be0"
  primary_cta_fg: "#ffffff"
  inverse_bg: "#111111"
  inverse_surface: "#1e1e1e"
  inverse_ink: "#ffffff"
  status_ok_bg: "#e6f2ec"
  status_ok_fg: "#16593b"
  status_err_fg: "#9a3412"
  spectrum:
    c1_storia: "#0369a1"
    c2_telecom: "#0f766e"
    c3_ingegneria: "#b45309"
    c4_fisica: "#2d6a4f"
    c5_societa: "#b93815"
    c6_economia: "#334155"
    c7_diritto: "#9a3412"
    c8_informatica: "#4d7c0f"
typography:
  display_font: "Geist, system-ui, sans-serif"
  body_font: "Geist, system-ui, sans-serif"
  mono_font: "Geist Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
  math_engine: "KaTeX 0.16"
  prose_max_width: "68ch"
  paragraph_max_width: "70ch"
radii:
  sm: "6px"
  md: "10px"
  lg: "12px"
  button: "8px"
  pill: "999px"
breakpoints:
  mobile_min: 320
  mobile_narrow: 360
  mobile_standard: 390
  phablet: 640
  tablet: 768
  laptop_compact: 1024
  laptop_short: 1366
  desktop: 1440
invariants:
  header_max_height_px: 80
  target_min_desktop_px: 24
  target_min_mobile_px: 44
  mobile_input_min_font_px: 16
  max_decor_depth: 2
  max_micro_badges_atf: 4
  horizontal_overflow_px: 0
---

# DESIGN.md — Contratto UI Anti-Slop & Architettura di Sottrazione v2.0 (`resuscipack`)

> Per ogni intervento su `resuscipack/workbench/templates/`, `resuscipack/workbench/static/`, `public/assets/` e sulla build statica GitHub Pages, rispetta questo contratto e aggiorna [`docs/EXCLUSION_REGISTER.md`](./docs/EXCLUSION_REGISTER.md).

## 0. Banned Anti-Slop Tokens (Lista Piatta)
- **Vietata la palette Tailwind Indigo/Violet default** (`#6366f1`, `#4f46e5`, `#4338ca`, `#3730a3`, `#8b5cf6`, `#7c3aed`, `#a855f7`): l'unico accento d'azione autorizzato è il blu editoriale `#1a4be0` su carta `#ffffff` / `#f4f4f4`, affiancato dalle 8 tinte naturali dello spettro disciplinare.
- **Vietato `bg-clip-text` / testo sfumato in gradiente** su `<h1>`, `<h2>`, `<h3>` o bottoni primari; massimo `1` sfondo atmosferico discreto senza glow saturi.
- **Vietate emoji decorative** (`✨`, `🚀`, `🎯`, `⚡`, `🔥`, `💡`) in `<button>`, `<h1>–<h3>`, `<li>`, chip o etichette di navigazione.
- **Vietate card-in-card (`D_box > 2`)** e vietate card arrotondate (`border-radius >= 6px`) combinate con bordo sinistro accentato (`border-left >= 3px`): le citazioni (`blockquote`, `.apparatus-band`) mantengono angolo sinistro vivo (`border-radius: 0 var(--r-sm) var(--r-sm) 0`).
- **Vietato `overflow-x: hidden` su `<html>` o `<body>`** usato per mascherare overflow orizzontali reali (`horizontalOverflow == 0` nativo da `320px` a `1440px`).
- **Vietati identificatori interni di debug** (`block_pk`, `block_uid`, `score`, `G00`, `P0.x`, `Strato`) nelle superfici di lettura dei libri e dell'atlante.
- **Vietati skip-link `1x1px` lasciati dentro il viewport geometrico**: lo skip-link usa `.visually-hidden:where(:not(:focus-within, :active))` e riposa fuori viewport (`transform: translateY(-200%)`, `min-height: 44px`) per diventare visibile in header solo a `:focus-visible`.

---

## 1. Gerarchia Assoluta di Priorità
1. **Verificabilità Filologica & Sicurezza**: ogni affermazione didattica rimanda alla pagina originale verificata; nessuna sottrazione grafica può rimuovere l'accesso alla fonte primaria o degradare un controllo `secai`.
2. **Leggibilità Editoriale Continua**: il testo scorre come un vero libro universitario di matematica e informatica (`68ch`, `line-height: 1.72`, formule KaTeX nitide), non come una dashboard frammentata in riquadri.
3. **Sottrazione & Progressive Disclosure**: apparato critico, esercizi simbolici e pagina integrale dell'opera si aprono su richiesta senza affollare la colonna di lettura.
4. **Coerenza Cromatica e Tipografica**: coppia `Geist` + `Geist Mono`, `tabular-nums` obbligatorio su percentuali dello spettro, indici di capitolo e riferimenti di pagina.

---

## 2. Invarianti Accoppiati (Sottrazione L1/L3 ↔ Completezza Anti-Gaming L2)

| Area | Invariante di Sottrazione (L1/L3) | Contro-Invariante Anti-Gaming (L2) |
| :--- | :--- | :--- |
| **Header & Chrome** | `<header> <= 80px` (`72px` effettivi), `CCR_atf >= 0.55` desktop / `>= 0.50` mobile. | Navigazione primaria esplicita su desktop (`Biblioteca`, `Metodo`, `Atlante`, `Domande` / `Libri`, `Atlante`) e drawer `<nav>` completo su mobile (`44x44px`). |
| **Target Interattivi (`L1-07`)** | Superficie pulita senza bottoni ridondanti. | `100%` dei link, apici nota (`.fn-trigger`), pill e link footer `>= 24x24px` desktop (`min-height: 28px`) e `>= 44x44px` mobile; skip-link `>= 44px` al focus e fuori viewport a riposo (`bottom <= 0`). |
| **Input & Form Mobile** | Controlli essenziali per ricerca e verifica simbolica. | `font-size >= 16px` (`1rem`) e `min-block-size: 44px` su tutti gli `<input>`, `<select>` e `<textarea>` per prevenire auto-zoom su iOS. |
| **Profondità Box (`L1-02`)** | `D_box <= 2`; zero card-in-card; zero `borderTopLeftRadius >= 6px` con `borderLeft >= 3px`. | Separazione tramite ritmo verticale, filetti sottili (`1px solid var(--line)`) e tipografia. |
| **Micro-Badge (`L1-04`)** | `<= 4` micro-badge decorativi non interattivi above-the-fold (`1` chip semantico `[data-status="verified"]` + riferimenti testuali `Nota N`). | Tutte le informazioni bibliografiche (autore, opera, anno, pagina, numero nota) restano integralmente leggibili nella riga. |
| **Tipografia & Overflow** | Paragrafi `max-width: 70ch` (`68ch` nel lettore); `tabular-nums` su percentuali e contatori. | `horizontalOverflow == 0` da `320px` a `1440px` senza `overflow-x: hidden` mascherante. |
| **Progressive Disclosure** | Apparato fonti, esercizi simbolici e 30 quesiti OFA racchiusi in `<details class="editorial-details">` a fine capitolo. | `ClickDepth <= 2` per aprire qualsiasi pagina originale o verifica simbolica; `<dialog>` nativo (`sourceDrawer`, `probeDrawer`, `tocDrawer`) con `closedby="any"` e gestione focus. |

---

## 3. Matrice di Progressive Disclosure & Sintesi Verbale-Numerica

- **Colonna Primaria (Vista a Riposo)**:
  - *Home (`/`) & Landing*: proposizione chiara in 5 secondi, 1 CTA primaria (`Apri i libri`) + 1 secondaria tonale (`Apri l'atlante`), anteprima fedele del lettore e dello Spettro Disciplinare di *Guglielmo Marconi* (`Storia 31.6% · 302 passaggi`, `Telecomunicazioni 20.3% · 208 passaggi`, ecc.).
  - *Lettore (`/libro` & GitHub Pages)*: indice laterale sticky su desktop (drawer `<dialog>` su mobile `< 1024px`) + prosa continua con apici interattivi `[1]..[N]`.
- **Contenitori Differiti (`< 3` livelli)**:
  - *Inline `<details>/<summary>`*: Apparato delle fonti, Area pratica simbolica e 30 quesiti reali d'ingresso.
  - *Drawer `<dialog>` laterale*: lettura integrale del blocco originale con citazione evidenziata (`<mark class="verbatim-highlight">`) e sonda testuale nei volumi.
- **Sintesi Verbale-Numerica**: nell'Atlante ogni disciplina combina **Etichetta Disciplinare + Quota Percentuale (`tabular-nums`) + Conteggio Passaggi Verificati** (es. `Telecomunicazioni e Segnali · 20.3% · 208 passaggi`), evitando sia indicatori vaghi privi di misura sia dump JSON grezzi.
