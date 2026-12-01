# SECURITY.md — Vetrina Statica GitHub Pages (`leslie-agency-os-pages`)

## 1. Superficie & Trust Boundaries (`secai`)
- **Natura della Superficie:** anteprima statica dimostrativa (`index.html`) pubblicata su GitHub Pages (`https://noobucodonosor.github.io/leslie-agency-os/`).
- **Zero Backend / Zero Segreti (`poteri`):** nessuna chiamata a database reali, nessuna API key (`Google Maps`, `DeepSeek`, `GCS`) e nessun dato personale reale (`*.example` fittizi).
- **Invariante Fail-Closed (`[SECAI-G16, G18]`):** zero `eval()`, zero input esterni iniettati in `innerHTML` e zero dipendenze runtime da server terzi per i dati operativi.

## 2. Dichiarazione di Trasparenza EU AI Act — Articolo 50 (`[SECAI-G08]`)
- **Classificazione Statica:** `minimal-risk` — `runtimeAiUsed: false` su questa vetrina GitHub Pages (tutti i punteggi di affinità e le bozze mostrate sono fixture dimostrative statiche pre-calcolate).
- **Disclosure Esplicita:** la sezione *Chi contattare oggi* e la modale di anteprima bozza espongono esplicitamente la nota conforme a **EU AI Act Art. 50**, ricordando che nella piattaforma operativa completa score e bozze sono generati con supporto di intelligenza artificiale e richiedono verifica umana prima dell'invio.
