---
project: leslie-agency-os-pages
contract_version: "2.0"
surface_type: static-concierge-showcase
runtime_ai_used: false
palette:
  paper: "#F7F4EE"
  surface: "#FFFDF9"
  surface_subtle: "#F2EDE3"
  sea: "#0B2545"
  ink: "#1A2433"
  muted: "#4A5568"
  brass: "#6E521F"
  emerald: "#165B3E"
  amber: "#8A3B08"
  hairline: "#E4DDD0"
typography:
  display: "Cormorant Garamond"
  ui: "Inter"
  prose_max_width: "70ch"
  mobile_input_min_font_size: "16px"
radii:
  sm: "8px"
  md: "11px"
  lg: "14px"
  pill: "999px"
breakpoints:
  mobile_min: 320
  mobile_narrow: 360
  mobile_std: 390
  tablet_split: 960
  laptop: 1366
  desktop: 1440
invariants:
  header_max_height_px: 80
  target_min_desktop_px: 24
  target_min_mobile_px: 44
  max_decor_depth: 2
  horizontal_overflow_px: 0
---

# DESIGN.md — Contratto UI Anti-Slop v2.0 (`leslie-agency-os-pages`)

## 0. Banned Anti-Slop Tokens (Lista Piatta)
- Nessun hex Tailwind Indigo/Violet default (`#6366f1..#a855f7`).
- Nessun `bg-clip-text` su heading `h1–h3`.
- Nessuna emoji decorativa (`✨ 🚀 🎯 ⚡ 🔥 💡`) in `<button>`, `<h1>–<h3>` o `<li>`.
- Nessuna card annidata oltre `D_box <= 2` né card arrotondata con bordo sinistro accentato (`>= 3px`).
- Nessun `overflow-x: hidden` su `html` o `body` per mascherare sforamenti orizzontali reali.

## 1. Invarianti Accoppiati L1/L2
- **Contrasto WCAG 2.2 AA (`>= 4.5:1`):** tutti i token testuali (`--ink`, `--muted: #4A5568`, `--brass: #6E521F`, `--amber: #8A3B08`, `--emerald: #165B3E`) garantiscono rapporto `> 5.5:1` sia su `--surface` sia su `--paper` e superfici soft.
- **Header Compatto:** `<header class="mobile-topbar">` (`54px`) e `<header class="top-header">` (`<= 76px` desktop, `<= 72px` mobile) rispettano rigorosamente `<header> <= 80px`.
- **Target & Input Mobile:** tutti i controlli interattivi misurano `>= 24px` su desktop e `>= 44px` su mobile; `<input>` usa `font-size >= 16px`.
- **Prosa & Layout Fluido:** paragrafi limitati a `max-width: 70ch` e `horizontalOverflow == 0` fino a `320px`.
- **Trasparenza AI (EU AI Act Art. 50):** nota esplicita esposta accanto agli score di affinità B2B e alle bozze outreach.
