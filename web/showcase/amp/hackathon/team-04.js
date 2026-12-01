// Squadra 04 — Osservatorio Pratiche Paesaggistiche L.R. 12/1995 & Precedenti OCR
// Costruzione DOM sicura (esclusivamente createElement e textContent) su API SQLite FTS5 reale.

const API_URL = '../api/team/04';
const fmtInt = new Intl.NumberFormat('it-IT');
const fmtDec = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined) continue;
    if (k === 'className') node.className = v;
    else if (k === 'textContent') node.textContent = String(v);
    else if (k === 'dataset' && typeof v === 'object') {
      for (const [dk, dv] of Object.entries(v)) {
        node.dataset[dk] = String(dv);
      }
    } else {
      node.setAttribute(k, String(v));
    }
  }
  for (const ch of children) {
    if (typeof ch === 'string') node.appendChild(document.createTextNode(ch));
    else if (ch instanceof Node) node.appendChild(ch);
  }
  return node;
}

const state = {
  municipality: 'all',
  work_type: 'all',
  year: '0',
  ocr_only: '0',
  q: '',
  limit: '45',
  initializedStatic: false,
};

const dom = {
  statLr12: document.getElementById('stat-lr12'),
  statOcrPdfs: document.getElementById('stat-ocr-pdfs'),
  statOcrPages: document.getElementById('stat-ocr-pages'),
  statOcrShare: document.getElementById('stat-ocr-share'),
  chipsWrap: document.getElementById('work-type-chips'),
  form: document.getElementById('precedents-form'),
  fWorkType: document.getElementById('f-work-type'),
  fMunicipality: document.getElementById('f-municipality'),
  fYear: document.getElementById('f-year'),
  fQ: document.getElementById('f-q'),
  fOcr: document.getElementById('f-ocr'),
  btnReset: document.getElementById('btn-reset'),
  verdictBanner: document.getElementById('norm-verdict'),
  verdictNorm: document.getElementById('verdict-norm'),
  verdictTitle: document.getElementById('verdict-title'),
  verdictNote: document.getElementById('verdict-note'),
  resultsStatus: document.getElementById('results-status'),
  ftsQueryBadge: document.getElementById('fts-query-badge'),
  tbody: document.getElementById('practices-tbody'),
  munBars: document.getElementById('mun-bars'),
  yearBars: document.getElementById('year-bars'),
  ocrEnteRows: document.getElementById('ocr-ente-rows'),
  guideFocusBanner: document.getElementById('guide-focus-banner'),
  guideFocusTitle: document.getElementById('guide-focus-title'),
  guideFocusText: document.getElementById('guide-focus-text'),
  guideDocsList: document.getElementById('guide-docs-list'),
  dialog: document.getElementById('detail-dialog'),
  dialogMeta: document.getElementById('dialog-meta'),
  dialogTitle: document.getElementById('dialog-title'),
  dialogSubmeta: document.getElementById('dialog-submeta'),
  dialogExcerpt: document.getElementById('dialog-excerpt'),
  dialogUrl: document.getElementById('dialog-url'),
  dialogClose: document.getElementById('dialog-close'),
  dialogCloseBottom: document.getElementById('dialog-close-bottom'),
};

function syncFormFromState() {
  if (dom.fWorkType) dom.fWorkType.value = state.work_type;
  if (dom.fMunicipality) dom.fMunicipality.value = state.municipality;
  if (dom.fYear) dom.fYear.value = state.year;
  if (dom.fOcr) dom.fOcr.value = state.ocr_only;
  if (dom.fQ) dom.fQ.value = state.q;
}

function readStateFromUrl() {
  const sp = new URLSearchParams(window.location.search);
  if (sp.get('municipality')) state.municipality = sp.get('municipality');
  if (sp.get('work_type')) state.work_type = sp.get('work_type');
  if (sp.get('year')) state.year = sp.get('year');
  if (sp.get('ocr_only')) state.ocr_only = sp.get('ocr_only');
  if (sp.get('q')) state.q = sp.get('q');
}

function writeStateToUrl() {
  const sp = new URLSearchParams();
  if (state.municipality !== 'all') sp.set('municipality', state.municipality);
  if (state.work_type !== 'all') sp.set('work_type', state.work_type);
  if (state.year !== '0') sp.set('year', state.year);
  if (state.ocr_only === '1') sp.set('ocr_only', '1');
  if (state.q.trim()) sp.set('q', state.q.trim());
  const qs = sp.toString();
  const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
  window.history.replaceState(null, '', nextUrl);
}

function renderHeroStats(summary) {
  if (!summary) return;
  dom.statLr12.textContent = fmtInt.format(summary.nulla_osta_lr12_total || 881);
  dom.statOcrPdfs.textContent = fmtInt.format(summary.ocr_pdfs_total || 586);
  dom.statOcrPages.textContent = fmtInt.format(summary.ocr_pages_total || 4070);
  dom.statOcrShare.textContent = `${fmtDec.format(summary.ocr_share_of_pdfs_pct || 14.2)}%`;
}

function renderWorkTypeChips(workTypes) {
  if (!Array.isArray(workTypes) || !dom.chipsWrap) return;
  const buttons = workTypes.map((wt) => {
    const isActive = wt.key === state.work_type;
    const countLabel = state.ocr_only === '1'
      ? `${fmtInt.format(wt.ocr_count)} OCR`
      : `${fmtInt.format(wt.lr12_count)} N.O.`;
    const btn = el('button', {
      type: 'button',
      className: 'chip-btn tabular',
      'aria-pressed': isActive ? 'true' : 'false',
      dataset: { wt: wt.key },
      textContent: `${wt.short_label} (${countLabel})`,
    });
    btn.addEventListener('click', () => {
      state.work_type = wt.key;
      syncFormFromState();
      writeStateToUrl();
      fetchAndRender();
    });
    return btn;
  });
  dom.chipsWrap.replaceChildren(...buttons);
}

function renderVerdictAndGuideFocus(filters, summary) {
  if (!filters) return;
  const isSanatoria = filters.work_type === 'sanatoria_accertamento';
  dom.verdictBanner.setAttribute('data-state', isSanatoria ? 'caution' : 'allowed');
  dom.verdictNorm.textContent = filters.norm_ref || '';
  dom.verdictTitle.textContent = `${filters.work_type_label} — ${fmtInt.format(summary.matched_total || 0)} precedenti individuati (${fmtInt.format(summary.matched_lr12 || 0)} Nulla Osta L.R. 12/1995 · ${fmtInt.format(summary.matched_ocr || 0)} PDF OCR)`;
  dom.verdictNote.textContent = filters.checklist_note || '';

  dom.guideFocusBanner.setAttribute('data-state', isSanatoria ? 'caution' : 'allowed');
  dom.guideFocusTitle.textContent = `${filters.work_type_label} · ${filters.norm_ref}`;
  dom.guideFocusText.textContent = filters.checklist_note || '';
}

function openPracticeDialog(item) {
  if (!dom.dialog) return;
  const ocrInfo = item.ocr_used
    ? `PDF scansionato sbloccato via OCR (${fmtInt.format(item.ocr_pages || item.page_count || 1)} pagine)`
    : `Testo nativo digitale (${fmtInt.format(item.page_count || 1)} pag.)`;

  dom.dialogMeta.textContent = `${item.ente_label} · ${item.category_label}`;
  dom.dialogTitle.textContent = item.act_ref || 'Provvedimento ufficiale';
  dom.dialogSubmeta.textContent = `Località: ${item.municipality || 'Promontorio'} · Anno: ${item.year || 'n.d.'} · Fonte: ${ocrInfo}`;
  dom.dialogExcerpt.textContent = item.excerpt || item.title || '';

  if (item.url) {
    dom.dialogUrl.setAttribute('href', item.url);
    dom.dialogUrl.hidden = false;
  } else {
    dom.dialogUrl.hidden = true;
  }

  if (typeof dom.dialog.showModal === 'function') {
    dom.dialog.showModal();
  } else {
    dom.dialog.setAttribute('open', '');
  }
}

function renderPracticesTable(practices, summary, filters) {
  const shown = practices.length;
  const tot = summary.matched_total || 0;
  const munLabel = filters.municipality === 'all' ? 'tutti i Comuni' : filters.municipality;
  const yearLabel = filters.year > 0 ? `anno ${filters.year}` : 'anni 2019–2026';
  const ocrLabel = filters.ocr_only ? 'solo scansioni OCR' : 'archivio completo Nulla Osta + OCR';

  dom.resultsStatus.textContent = `Visualizzati ${fmtInt.format(shown)} atti su ${fmtInt.format(tot)} pertinenti (${munLabel}, ${yearLabel}, ${ocrLabel}).`;
  dom.ftsQueryBadge.textContent = filters.effective_fts
    ? `Indice FTS5 attivo: ${filters.effective_fts.slice(0, 72)}${filters.effective_fts.length > 72 ? '…' : ''}`
    : 'Indice SQLite ordinato per rilevanza normativa e data';

  if (!shown) {
    dom.tbody.replaceChildren(
      el('tr', {}, [
        el('th', { scope: 'row', textContent: 'Nessun precedente trovato' }),
        el('td', { colspan: '4', textContent: 'Prova ad ampliare il filtro comunale, selezionare tutti gli anni o disattivare il filtro esclusivo OCR.' }),
      ])
    );
    return;
  }

  const rows = practices.map((p) => {
    const sourceBadge = p.ocr_used
      ? el('span', {
          className: 'tag-inline tag-warn tabular',
          textContent: `OCR · ${fmtInt.format(p.ocr_pages || p.page_count || 1)} pag.`,
        })
      : el('span', {
          className: 'tag-inline tag-terra',
          textContent: p.category_label === 'Nulla Osta L.R. 12/1995' ? 'Nulla Osta L.R. 12' : p.category_label,
        });

    const openBtn = el('button', {
      type: 'button',
      className: 'row-btn',
      textContent: 'Leggi estratto integrale',
    });
    openBtn.addEventListener('click', () => openPracticeDialog(p));

    const extLink = p.url
      ? el('a', {
          href: p.url,
          target: '_blank',
          rel: 'noopener noreferrer',
          className: 't-small muted',
          style: 'display:block; margin-top:4px; text-decoration:underline; text-underline-offset:3px;',
          textContent: 'Atto originale Ente',
        })
      : null;

    return el('tr', {}, [
      el('th', { scope: 'row', className: 'tabular' }, [
        el('div', { textContent: p.act_ref || 'Atto ufficiale' }),
        el('div', { className: 't-label muted', textContent: p.ente_label || '' }),
      ]),
      el('td', { 'data-label': 'Comune e anno', className: 'tabular' }, [
        el('strong', { textContent: p.municipality || 'Promontorio' }),
        el('div', { className: 't-small muted', textContent: p.year ? `Anno ${p.year}` : 'Anno n.d.' }),
      ]),
      el('td', { 'data-label': 'Oggetto ed estratto' }, [
        el('div', { style: 'font-weight:500;', textContent: p.title || '' }),
        p.snippet && p.snippet !== p.title
          ? el('p', { className: 't-small muted', style: 'margin-top:4px;', textContent: p.snippet })
          : null,
      ]),
      el('td', { 'data-label': 'Origine / OCR' }, [sourceBadge]),
      el('td', { 'data-label': 'Consultazione' }, [openBtn, extLink]),
    ]);
  });

  dom.tbody.replaceChildren(...rows);
}

function renderDistributions(distributions, summary) {
  if (!distributions) return;

  // 1. Barre orizzontali comparative per Comune
  const munList = distributions.by_municipality || [];
  const maxMun = Math.max(1, ...munList.map((m) => m.count || 0));

  dom.munBars.replaceChildren(
    ...munList.map((m) => {
      const barWidth = Math.max(2, Math.round(((m.count || 0) * 100) / maxMun));
      const selectable = ['Portofino', 'Santa Margherita Ligure', 'Camogli'].includes(m.municipality);
      const isSelected = state.municipality === m.municipality;

      const nameNode = selectable
        ? el('button', {
            type: 'button',
            className: 'row-btn',
            textContent: isSelected ? `${m.municipality} (filtro attivo)` : m.municipality,
          })
        : el('span', { textContent: m.municipality });

      if (selectable) {
        nameNode.addEventListener('click', () => {
          state.municipality = state.municipality === m.municipality ? 'all' : m.municipality;
          syncFormFromState();
          writeStateToUrl();
          fetchAndRender();
          document.getElementById('ricerca')?.scrollIntoView({ behavior: 'smooth' });
        });
      }

      const barFill = el('span', { style: `width: ${barWidth}%;` });
      const meter = el('div', { className: 'bar-meter', style: 'grid-column: 1 / -1;' }, [barFill]);

      return el('li', {}, [
        el('span', { className: 'rows__name' }, [nameNode]),
        el('span', {
          className: 'rows__value tabular',
          textContent: `${fmtInt.format(m.count)} (${fmtDec.format(m.share_pct)}%)`,
        }),
        el('p', { className: 't-small muted', textContent: m.note || '' }),
        meter,
      ]);
    })
  );

  // 2. Barre orizzontali comparative per Anno (2019-2026)
  const yearList = distributions.by_year || [];
  dom.yearBars.replaceChildren(
    ...yearList.map((y) => {
      const isSelected = Number(state.year) === Number(y.year);
      const yearBtn = el('button', {
        type: 'button',
        className: 'row-btn tabular',
        textContent: isSelected ? `Anno ${y.year} (filtro attivo)` : `Anno ${y.year}`,
      });
      yearBtn.addEventListener('click', () => {
        state.year = Number(state.year) === Number(y.year) ? '0' : String(y.year);
        syncFormFromState();
        writeStateToUrl();
        fetchAndRender();
        document.getElementById('ricerca')?.scrollIntoView({ behavior: 'smooth' });
      });

      const barFill = el('span', { style: `width: ${Math.max(2, y.bar_pct || 0)}%;` });
      const meter = el('div', { className: 'bar-meter', style: 'grid-column: 1 / -1;' }, [barFill]);

      return el('li', {}, [
        el('span', { className: 'rows__name' }, [yearBtn]),
        el('span', {
          className: 'rows__value tabular',
          textContent: `${fmtInt.format(y.count)} pratiche (${fmtDec.format(y.share_pct)}%)`,
        }),
        meter,
      ]);
    })
  );

  // 3. Riepilogo OCR per Ente
  const ocrByEnte = (summary && summary.ocr_by_ente) || [];
  const totalOcrPdfs = Math.max(1, summary?.ocr_pdfs_total || 586);
  dom.ocrEnteRows.replaceChildren(
    ...ocrByEnte.map((e) => {
      const pct = Math.round((e.pdf_count * 100) / totalOcrPdfs);
      const barFill = el('span', { style: `width: ${Math.max(4, pct)}%;` });
      return el('li', {}, [
        el('span', { className: 'rows__name', textContent: `${e.ente_label} — Fascicoli PDF scansionati sbloccati via OCR` }),
        el('span', {
          className: 'rows__value tabular',
          textContent: `${fmtInt.format(e.pdf_count)} PDF · ${fmtInt.format(e.pages_count)} pagine`,
        }),
        el('p', {
          className: 't-small muted',
          textContent: `Pari al ${pct}% dei ${fmtInt.format(totalOcrPdfs)} documenti immagine recuperati nell'archivio unificato (${fmtInt.format(summary.ocr_pages_total || 4070)} pagine complessive).`,
        }),
        el('div', { className: 'bar-meter', style: 'grid-column: 1 / -1;' }, [barFill]),
      ]);
    })
  );
}

function renderRequiredDocuments(docs) {
  if (state.initializedStatic || !Array.isArray(docs)) return;
  dom.guideDocsList.replaceChildren(
    ...docs.map((d) =>
      el('li', {}, [
        el('span', { className: 'rows__name', textContent: `Passo ${d.step} · ${d.title}` }),
        el('span', { className: 'rows__value tag-inline tabular', textContent: `Allegato ${d.step}` }),
        el('p', { className: 't-small', textContent: d.detail }),
      ])
    )
  );
  state.initializedStatic = true;
}

let activeController = null;

async function fetchAndRender() {
  if (activeController) activeController.abort();
  activeController = new AbortController();

  const sp = new URLSearchParams({
    municipality: state.municipality,
    work_type: state.work_type,
    year: state.year,
    ocr_only: state.ocr_only,
    q: state.q.trim(),
    limit: state.limit,
  });

  dom.resultsStatus.textContent = 'Aggiornamento risultati dal database SQLite in corso...';

  try {
    const res = await fetch(`${API_URL}?${sp.toString()}`, {
      signal: activeController.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`Risposta HTTP ${res.status}`);
    }
    const data = await res.json();
    renderHeroStats(data.summary);
    renderWorkTypeChips(data.distributions?.by_work_type || []);
    renderVerdictAndGuideFocus(data.filters, data.summary);
    renderPracticesTable(data.practices || [], data.summary || {}, data.filters || {});
    renderDistributions(data.distributions, data.summary || {});
    renderRequiredDocuments(data.required_documents || []);
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    dom.resultsStatus.textContent = 'Errore durante il caricamento dei dati dal server civico.';
    dom.tbody.replaceChildren(
      el('tr', {}, [
        el('th', { scope: 'row', textContent: 'Connessione API non riuscita' }),
        el('td', { colspan: '4', textContent: String(err?.message || err) }),
      ])
    );
  }
}

function bindEvents() {
  dom.form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    state.work_type = dom.fWorkType.value;
    state.municipality = dom.fMunicipality.value;
    state.year = dom.fYear.value;
    state.ocr_only = dom.fOcr.value;
    state.q = dom.fQ.value;
    writeStateToUrl();
    fetchAndRender();
  });

  for (const selectEl of [dom.fWorkType, dom.fMunicipality, dom.fYear, dom.fOcr]) {
    selectEl.addEventListener('change', () => {
      state.work_type = dom.fWorkType.value;
      state.municipality = dom.fMunicipality.value;
      state.year = dom.fYear.value;
      state.ocr_only = dom.fOcr.value;
      writeStateToUrl();
      fetchAndRender();
    });
  }

  dom.btnReset.addEventListener('click', () => {
    state.municipality = 'all';
    state.work_type = 'all';
    state.year = '0';
    state.ocr_only = '0';
    state.q = '';
    syncFormFromState();
    writeStateToUrl();
    fetchAndRender();
  });

  const closeDialog = () => {
    if (dom.dialog?.open) dom.dialog.close();
  };
  dom.dialogClose?.addEventListener('click', closeDialog);
  dom.dialogCloseBottom?.addEventListener('click', closeDialog);
  dom.dialog?.addEventListener('click', (ev) => {
    if (ev.target === dom.dialog) closeDialog();
  });
}

readStateFromUrl();
syncFormFromState();
bindEvents();
fetchAndRender();
