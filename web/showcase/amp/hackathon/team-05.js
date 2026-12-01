// Squadra 05 — Laboratorio Forense Appalti, Codici CIG & Fornitori
// Safe DOM construction (createElement / textContent only) + real CSV export.

const API_URL = '../api/team/05';

const fmtInt = new Intl.NumberFormat('it-IT');
const fmtEuro = new Intl.NumberFormat('it-IT', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 2,
});
const fmtEuroCompact = new Intl.NumberFormat('it-IT', {
  style: 'currency',
  currency: 'EUR',
  notation: 'compact',
  maximumFractionDigits: 2,
});
const fmtPct = new Intl.NumberFormat('it-IT', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function formatMoney(val, zeroLabel = 'n.d. (0 €)') {
  const n = Number(val || 0);
  if (!Number.isFinite(n) || n <= 0) return zeroLabel;
  return fmtEuro.format(n);
}

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined) continue;
    if (k === 'className') node.className = v;
    else if (k === 'textContent') node.textContent = String(v);
    else if (k === 'hidden') node.hidden = Boolean(v);
    else node.setAttribute(k, String(v));
  }
  for (const ch of children) {
    if (ch === null || ch === undefined || ch === false) continue;
    if (typeof ch === 'string') node.appendChild(document.createTextNode(ch));
    else node.appendChild(ch);
  }
  return node;
}

function meter(pct, titleText = '') {
  const safePct = Math.max(0, Math.min(100, Number(pct || 0)));
  const span = el('span', { style: `width: ${safePct.toFixed(1)}%` });
  return el('div', { className: 'bar-meter', title: titleText || `${safePct.toFixed(1)}%` }, [span]);
}

const state = {
  ente: 'all',
  band: 'all',
  cig_filter: 'all',
  year: 0,
  q: '',
  sort: 'euro_desc',
  limit: 80,
  yearsPopulated: false,
  lastPayload: null,
};

const PRESETS = {
  all: { ente: 'all', band: 'all', cig_filter: 'all', year: 0, q: '', sort: 'euro_desc', limit: 80 },
  missing_priced: { ente: 'all', band: 'all', cig_filter: 'missing_cig_priced', year: 0, q: '', sort: 'euro_desc', limit: 100 },
  amp_sotto40: { ente: 'amp', band: 'sotto_40k', cig_filter: 'all', year: 0, q: '', sort: 'euro_desc', limit: 100 },
  amp_near140: { ente: 'amp', band: 'sotto_140k', cig_filter: 'all', year: 0, q: '', sort: 'euro_desc', limit: 100 },
  halley: { ente: 'all', band: 'all', cig_filter: 'all', year: 0, q: 'HALLEY INFORMATICA', sort: 'year_desc', limit: 100 },
  with_cig: { ente: 'all', band: 'all', cig_filter: 'with_cig', year: 0, q: '', sort: 'euro_desc', limit: 100 },
};

function syncFormFromState() {
  document.getElementById('f-q').value = state.q;
  document.getElementById('f-ente').value = state.ente;
  document.getElementById('f-band').value = state.band;
  document.getElementById('f-cig').value = state.cig_filter;
  document.getElementById('f-year').value = String(state.year || 0);
  document.getElementById('f-sort').value = state.sort;
}

function readStateFromForm() {
  state.q = (document.getElementById('f-q').value || '').trim();
  state.ente = document.getElementById('f-ente').value || 'all';
  state.band = document.getElementById('f-band').value || 'all';
  state.cig_filter = document.getElementById('f-cig').value || 'all';
  state.year = parseInt(document.getElementById('f-year').value || '0', 10) || 0;
  state.sort = document.getElementById('f-sort').value || 'euro_desc';
}

function syncPresetButtons(activeKey = null) {
  document.querySelectorAll('[data-preset]').forEach(btn => {
    btn.setAttribute('aria-pressed', String(btn.dataset.preset === activeKey));
  });
}

function buildQueryParams(overrideLimit = null) {
  const params = new URLSearchParams();
  if (state.ente !== 'all') params.set('ente', state.ente);
  if (state.band !== 'all') params.set('band', state.band);
  if (state.cig_filter !== 'all') params.set('cig_filter', state.cig_filter);
  if (state.year > 0) params.set('year', String(state.year));
  if (state.q) params.set('q', state.q);
  if (state.sort !== 'euro_desc') params.set('sort', state.sort);
  params.set('limit', String(overrideLimit || state.limit));
  return params;
}

function populateYearsOnce(years) {
  if (state.yearsPopulated || !Array.isArray(years)) return;
  const sel = document.getElementById('f-year');
  for (const y of years) {
    sel.appendChild(el('option', { value: String(y), textContent: String(y) }));
  }
  sel.value = String(state.year || 0);
  state.yearsPopulated = true;
}

function renderActiveFilterNote(filters, summary) {
  const banner = document.getElementById('active-filter-banner');
  const txt = document.getElementById('active-filter-text');
  const parts = [];
  if (filters.q) parts.push(`Ricerca fornitore/codice: "${filters.q}"`);
  if (filters.ente !== 'all') parts.push(`Ente: ${filters.ente === 'amp' ? 'Consorzio AMP (Mare)' : 'Ente Parco (Terra)'}`);
  if (filters.band !== 'all') parts.push(`Fascia: ${filters.band}`);
  if (filters.cig_filter !== 'all') parts.push(`Filtro CIG: ${filters.cig_filter}`);
  if (filters.year > 0) parts.push(`Anno: ${filters.year}`);

  if (!parts.length) {
    banner.hidden = true;
    txt.textContent = '';
    return;
  }
  banner.hidden = false;
  txt.textContent = `Filtro attivo (${parts.join(' · ')}) — ${fmtInt.format(summary.matching_acts)} atti individuati (${fmtInt.format(summary.with_cig_acts)} con CIG, ${fmtInt.format(summary.missing_cig_priced_acts)} con importo senza CIG).`;
}

function renderHeroAndVerdict(data) {
  const base = data.corpus_baseline || {};
  const ov = data.overlap_matrix || {};
  const fs = data.filtered_summary || {};

  document.getElementById('kpi-total-contracts').textContent = fmtInt.format(base.total_contracts || 2116);
  document.getElementById('kpi-subthreshold').textContent = `${fmtInt.format(base.subthreshold_priced || 499)} (${fmtPct.format(base.subthreshold_share_of_priced_pct || 54.4)}%)`;
  document.getElementById('kpi-shared-cig').textContent = `${ov.shared_cigs_count ?? 0} CIG / ${ov.shared_cups_count ?? 0} CUP`;
  document.getElementById('kpi-missing-cig').textContent = fmtInt.format(base.missing_cig_priced || 886);

  const verdict = document.getElementById('forensic-verdict');
  const headline = document.getElementById('verdict-headline');
  const body = document.getElementById('verdict-body');

  const isFiltered = state.q || state.ente !== 'all' || state.band !== 'all' || state.cig_filter !== 'all' || state.year > 0;
  if (!isFiltered) {
    verdict.setAttribute('data-state', 'caution');
    headline.textContent = 'Evidenza strutturale sull\'intero archivio dei due enti gestori';
    body.textContent = `Su ${fmtInt.format(base.total_contracts || 2116)} provvedimenti economici, Consorzio AMP ed Ente Parco non condividono alcun codice CIG né CUP (0 su ${fmtInt.format((ov.corpus_amp_cigs || 156) + (ov.corpus_parco_cigs || 215))} CIG d'archivio), pur affidando separatamente forniture agli stessi operatori ricorrenti. Tra i ${fmtInt.format(base.priced_contracts || 917)} atti con importo esposto in Euro, il ${fmtPct.format(base.subthreshold_share_of_priced_pct || 54.4)}% ricade sotto la soglia di 140.000 € e ${fmtInt.format(base.missing_cig_priced || 886)} atti riportano valori in Euro senza codice CIG estratto.`;
  } else {
    const stateTone = fs.missing_cig_priced_acts > fs.with_cig_acts ? 'caution' : 'allowed';
    verdict.setAttribute('data-state', stateTone);
    headline.textContent = `Esito istruttorio sulla selezione corrente: ${fmtInt.format(fs.matching_acts)} atti`;
    body.textContent = `Ripartizione: ${fmtInt.format(fs.amp_acts)} atti Consorzio AMP e ${fmtInt.format(fs.parco_acts)} atti Ente Parco. Atti con codice CIG tracciato: ${fmtInt.format(fs.with_cig_acts)} (con CUP: ${fmtInt.format(fs.with_cup_acts)}). Atti con importo in Euro privi di codice CIG estratto: ${fmtInt.format(fs.missing_cig_priced_acts)}. Volume massimo singolo nella selezione: ${formatMoney(fs.max_euro)}.`;
  }
}

function applyOperatorFilter(queryText) {
  state.q = queryText;
  state.band = 'all';
  syncPresetButtons(null);
  syncFormFromState();
  loadData().then(() => {
    document.getElementById('cruscotto')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

function renderContractsTable(data) {
  const fs = data.filtered_summary || {};
  const rows = data.results || [];

  document.getElementById('res-matching').textContent = fmtInt.format(fs.matching_acts || 0);
  document.getElementById('res-breakdown').textContent = `AMP ${fmtInt.format(fs.amp_acts || 0)} · Parco ${fmtInt.format(fs.parco_acts || 0)}`;
  document.getElementById('res-sum-euro').textContent = fs.sum_euro > 0 ? fmtEuroCompact.format(fs.sum_euro) : '0 €';
  document.getElementById('res-shown').textContent = `${fmtInt.format(rows.length)} su ${fmtInt.format(fs.matching_acts || 0)}`;

  const moreBtn = document.getElementById('btn-more-rows');
  moreBtn.hidden = (fs.matching_acts || 0) <= rows.length;

  const tbody = document.getElementById('contracts-tbody');
  if (!rows.length) {
    tbody.replaceChildren(
      el('tr', {}, [
        el('th', { scope: 'row', textContent: 'Nessun atto trovato' }),
        el('td', { colspan: '5', textContent: 'Modifica o azzera i filtri per allargare il perimetro dell\'inchiesta.' }),
      ])
    );
    return;
  }

  tbody.replaceChildren(
    ...rows.map(r => {
      const enteTagClass = r.ente === 'amp' ? 'tag-inline tag-mare' : 'tag-inline tag-terra';
      const enteShort = r.ente === 'amp' ? 'Consorzio AMP' : 'Ente Parco';

      const cigNodes = [
        el('span', { className: 'tag-inline tabular', textContent: r.band_short || r.band }),
      ];
      if (r.cig) {
        cigNodes.push(el('div', { className: 't-small ink tabular', style: 'margin-top:4px;', textContent: `CIG: ${r.cig}` }));
      } else if (r.missing_cig_with_euro) {
        cigNodes.push(el('div', { style: 'margin-top:4px;' }, [
          el('span', { className: 'tag-inline tag-warn', textContent: 'Senza CIG estratto' }),
        ]));
      } else {
        cigNodes.push(el('div', { className: 't-small muted', style: 'margin-top:4px;', textContent: 'CIG non esposto' }));
      }
      if (r.cup) {
        cigNodes.push(el('div', { className: 't-small muted tabular', textContent: `CUP: ${r.cup}` }));
      }

      let opCellContent;
      if (r.operator_clean) {
        opCellContent = el('button', {
          type: 'button',
          className: 'row-btn t-small',
          title: `Filtra tutti gli atti di ${r.operator_clean}`,
          textContent: r.operator_clean,
        });
        opCellContent.addEventListener('click', () => applyOperatorFilter(r.operator_query || r.operator_clean));
      } else {
        opCellContent = el('span', { className: 't-small muted', textContent: 'Non estratto in metadato' });
      }

      const titleChildren = [
        r.url
          ? el('a', {
              href: r.url,
              target: '_blank',
              rel: 'noopener noreferrer',
              className: 'row-btn',
              textContent: r.title || `Atto #${r.id}`,
            })
          : el('strong', { textContent: r.title || `Atto #${r.id}` }),
        el('div', { className: 't-small muted', textContent: `${r.category}${r.municipality ? ` · ${r.municipality}` : ''}` }),
      ];
      if (r.snippet) {
        titleChildren.push(el('p', { className: 't-small muted', style: 'margin-top:4px;', textContent: r.snippet }));
      }

      return el('tr', {}, [
        el('th', { scope: 'row' }, titleChildren),
        el('td', { 'data-label': 'Ente' }, [el('span', { className: enteTagClass, textContent: enteShort })]),
        el('td', { 'data-label': 'Importo rilevato', className: 'num tabular', textContent: formatMoney(r.amount_euro) }),
        el('td', { 'data-label': 'Fascia e CIG' }, cigNodes),
        el('td', { 'data-label': 'Operatore' }, [opCellContent]),
        el('td', { 'data-label': 'Anno', className: 'num tabular', textContent: r.year > 0 ? String(r.year) : 'n.d.' }),
      ]);
    })
  );
}

function renderBands(data) {
  const sub = data.subthreshold_summary || {};
  const bands = data.bands_distribution || [];

  document.getElementById('sub-acts').textContent = fmtInt.format(sub.acts_count || 0);
  document.getElementById('sub-share-acts').textContent = `${fmtPct.format(sub.share_of_priced_acts_pct || 0)}%`;
  document.getElementById('sub-euro').textContent = sub.total_euro > 0 ? fmtEuroCompact.format(sub.total_euro) : '0 €';
  document.getElementById('sub-cig').textContent = `${fmtInt.format(sub.with_cig_count || 0)} con CIG / ${fmtInt.format(sub.missing_cig_count || 0)} senza`;

  const maxActs = Math.max(1, ...bands.map(b => b.acts_count || 0));
  const tbody = document.getElementById('bands-tbody');

  tbody.replaceChildren(
    ...bands.map(b => {
      const btn = el('button', {
        type: 'button',
        className: 'row-btn',
        textContent: b.label,
        title: `Filtra gli atti nella fascia ${b.short_label}`,
      });
      btn.addEventListener('click', () => {
        state.band = b.band;
        syncPresetButtons(null);
        syncFormFromState();
        loadData().then(() => {
          document.getElementById('cruscotto')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      });

      const subBadge = b.is_subthreshold
        ? el('span', { className: 'tag-inline tag-warn', style: 'margin-left:8px;', textContent: 'Sotto-soglia' })
        : null;

      const relPct = ((b.acts_count || 0) / maxActs) * 100;
      const shareText = b.band !== 'senza_importo'
        ? `${fmtPct.format(b.share_of_priced_acts_pct)}% dei prezzati (${fmtPct.format(b.share_of_all_acts_pct)}% tot.) · CIG nel ${fmtPct.format(b.cig_coverage_pct)}%`
        : `${fmtPct.format(b.share_of_all_acts_pct)}% del totale atti · CIG nel ${fmtPct.format(b.cig_coverage_pct)}% (${fmtInt.format(b.with_cig)} atti)`;

      return el('tr', {}, [
        el('th', { scope: 'row' }, [
          el('div', {}, [btn, subBadge]),
          el('div', { className: 't-small muted', style: 'font-weight:400;margin-top:2px;', textContent: b.legal_note }),
        ]),
        el('td', { 'data-label': 'Atti totali', className: 'num tabular' }, [el('strong', { textContent: fmtInt.format(b.acts_count) })]),
        el('td', { 'data-label': 'AMP / Parco', className: 'num tabular', textContent: `${fmtInt.format(b.amp_acts)} / ${fmtInt.format(b.parco_acts)}` }),
        el('td', { 'data-label': 'Incidenza e CIG' }, [
          el('div', { className: 't-small tabular', textContent: shareText }),
          meter(relPct, `${b.label}: ${b.acts_count} atti`),
        ]),
        el('td', { 'data-label': 'Volume € rilevato', className: 'num tabular', textContent: formatMoney(b.total_euro) }),
        el('td', { 'data-label': 'Picco singolo', className: 'num tabular', textContent: formatMoney(b.max_euro) }),
      ]);
    })
  );
}

function renderTopOperators(data) {
  const ops = data.top_operators || [];
  const tbody = document.getElementById('operators-tbody');

  if (!ops.length) {
    tbody.replaceChildren(
      el('tr', {}, [
        el('th', { scope: 'row', textContent: '–' }),
        el('td', { colspan: '7', textContent: 'Nessun operatore economico rilevato per il filtro selezionato.' }),
      ])
    );
    return;
  }

  const maxOpActs = Math.max(1, ...ops.map(o => o.acts_count || 0));

  tbody.replaceChildren(
    ...ops.map(o => {
      const btn = el('button', {
        type: 'button',
        className: 'row-btn',
        textContent: o.operator,
        title: `Clicca per filtrare i ${o.acts_count} atti di ${o.operator}`,
      });
      btn.addEventListener('click', () => applyOperatorFilter(o.search_query || o.operator));

      const sharedBadge = o.shared_both_enti
        ? el('span', { className: 'tag-inline tag-warn', style: 'margin-left:8px;', textContent: 'AMP + Parco' })
        : null;

      return el('tr', {}, [
        el('th', { scope: 'row', className: 'num tabular', textContent: `#${o.rank}` }),
        el('td', { 'data-label': 'Operatore economico' }, [
          el('div', {}, [btn, sharedBadge]),
          meter((o.acts_count / maxOpActs) * 100, `${o.acts_count} atti`),
        ]),
        el('td', { 'data-label': 'Atti totali', className: 'num tabular' }, [el('strong', { textContent: fmtInt.format(o.acts_count) })]),
        el('td', { 'data-label': 'AMP (Mare)', className: 'num tabular', textContent: fmtInt.format(o.amp_acts) }),
        el('td', { 'data-label': 'Parco (Terra)', className: 'num tabular', textContent: fmtInt.format(o.parco_acts) }),
        el('td', { 'data-label': 'Atti con CIG', className: 'num tabular', textContent: `${fmtInt.format(o.with_cig_count)} (${fmtInt.format(o.distinct_cigs)} CIG)` }),
        el('td', { 'data-label': 'Importo max rilevato', className: 'num tabular', textContent: formatMoney(o.max_euro) }),
        el('td', { 'data-label': 'Periodo', className: 'num tabular', textContent: o.year_span || 'n.d.' }),
      ]);
    })
  );
}

function renderOverlapAndAudit(data) {
  const ov = data.overlap_matrix || {};
  const sharedOps = ov.shared_operators || [];
  const overlapTbody = document.getElementById('overlap-tbody');

  overlapTbody.replaceChildren(
    ...sharedOps.map(item => {
      const btn = el('button', {
        type: 'button',
        className: 'row-btn',
        textContent: item.operator,
        title: `Filtra atti collegati a ${item.operator}`,
      });
      btn.addEventListener('click', () => applyOperatorFilter(item.search_query || item.operator));

      return el('tr', {}, [
        el('th', { scope: 'row' }, [
          btn,
          el('div', { className: 't-small muted', style: 'font-weight:400;margin-top:2px;', textContent: item.role_note || '' }),
        ]),
        el('td', { 'data-label': 'Menzioni d\'archivio', className: 'num tabular', textContent: `${fmtInt.format(item.amp_mentions_corpus)} / ${fmtInt.format(item.parco_mentions_corpus)}` }),
        el('td', { 'data-label': 'Contratti indicizzati', className: 'num tabular', textContent: `${fmtInt.format(item.contracts_amp)} / ${fmtInt.format(item.contracts_parco)}` }),
        el('td', { 'data-label': 'CIG condivisi', className: 'num tabular' }, [
          el('span', { className: 'tag-inline tag-warn tabular', textContent: `${item.shared_cigs} condivisi` }),
        ]),
      ]);
    })
  );

  const audit = data.missing_cig_audit || {};
  document.getElementById('audit-op-count').textContent = fmtInt.format(audit.operational_determinazioni_acts || 0);

  const catTbody = document.getElementById('missing-cat-tbody');
  const cats = audit.by_macro_category || [];
  const maxCatActs = Math.max(1, ...cats.map(c => c.acts_count || 0));

  catTbody.replaceChildren(
    ...cats.map(c =>
      el('tr', {}, [
        el('th', { scope: 'row' }, [
          el('span', { textContent: c.macro_category }),
          meter((c.acts_count / maxCatActs) * 100, `${c.acts_count} atti`),
        ]),
        el('td', { 'data-label': 'Atti senza CIG', className: 'num tabular' }, [el('strong', { textContent: fmtInt.format(c.acts_count) })]),
        el('td', { 'data-label': 'AMP / Parco', className: 'num tabular', textContent: `${fmtInt.format(c.amp_acts)} / ${fmtInt.format(c.parco_acts)}` }),
        el('td', { 'data-label': 'Volume € rilevato', className: 'num tabular', textContent: formatMoney(c.sum_euro) }),
      ])
    )
  );

  const notableList = document.getElementById('missing-notable-list');
  const notables = audit.notable_acts || [];
  notableList.replaceChildren(
    ...notables.slice(0, 8).map(n => {
      const enteLabel = n.ente === 'amp' ? 'Consorzio AMP' : 'Ente Parco';
      const enteClass = n.ente === 'amp' ? 'tag-inline tag-mare' : 'tag-inline tag-terra';
      return el('li', {}, [
        el('span', { className: 'rows__name' }, [
          n.url
            ? el('a', { href: n.url, target: '_blank', rel: 'noopener noreferrer', className: 'row-btn', textContent: n.title })
            : el('strong', { textContent: n.title }),
          el('span', {
            className: 't-small muted',
            style: 'display:block;font-weight:400;margin-top:2px;',
            textContent: `${n.year > 0 ? n.year : 'Anno n.d.'} · ${n.category}${n.operator_clean ? ` · Operatore: ${n.operator_clean}` : ''} — ${n.snippet}`,
          }),
        ]),
        el('span', { className: 'rows__value tabular' }, [
          el('span', { className: enteClass, style: 'margin-right:8px;', textContent: enteLabel }),
          el('strong', { textContent: formatMoney(n.amount_euro) }),
        ]),
      ]);
    })
  );
}

function renderAnnualSeries(data) {
  const series = data.annual_series || [];
  const tbody = document.getElementById('annual-tbody');

  if (!series.length) {
    tbody.replaceChildren(
      el('tr', {}, [
        el('th', { scope: 'row', textContent: '–' }),
        el('td', { colspan: '6', textContent: 'Nessuna annualità disponibile per il filtro corrente.' }),
      ])
    );
    return;
  }

  const maxEuroYear = Math.max(1, ...series.map(s => s.total_euro || 0));

  tbody.replaceChildren(
    ...series.map(s => {
      const yrBtn = el('button', {
        type: 'button',
        className: 'row-btn tabular',
        textContent: String(s.year),
        title: `Filtra tutti gli atti dell'anno ${s.year}`,
      });
      yrBtn.addEventListener('click', () => {
        state.year = s.year;
        syncPresetButtons(null);
        syncFormFromState();
        loadData().then(() => {
          document.getElementById('cruscotto')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      });

      const pctVol = ((s.total_euro || 0) / maxEuroYear) * 100;

      return el('tr', {}, [
        el('th', { scope: 'row', className: 'num tabular' }, [yrBtn]),
        el('td', { 'data-label': 'Atti spesa', className: 'num tabular' }, [el('strong', { textContent: fmtInt.format(s.total_acts) })]),
        el('td', { 'data-label': 'AMP / Parco', className: 'num tabular', textContent: `${fmtInt.format(s.amp_acts)} / ${fmtInt.format(s.parco_acts)}` }),
        el('td', { 'data-label': 'Con CIG', className: 'num tabular', textContent: fmtInt.format(s.with_cig_acts) }),
        el('td', { 'data-label': 'Volume annuo rilevato' }, [
          el('div', { className: 't-small ink tabular', textContent: formatMoney(s.total_euro, '0 €') }),
          meter(pctVol, `${s.year}: ${formatMoney(s.total_euro, '0 €')}`),
        ]),
        el('td', { 'data-label': 'Quota AMP €', className: 'num tabular', textContent: formatMoney(s.amp_euro, '0 €') }),
        el('td', { 'data-label': 'Quota Parco €', className: 'num tabular', textContent: formatMoney(s.parco_euro, '0 €') }),
      ]);
    })
  );
}

function escapeCsvCell(val) {
  const s = String(val ?? '').replace(/\r?\n|\r/g, ' ').trim();
  if (s.includes(';') || s.includes('"') || s.includes(',')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

async function exportCurrentSelectionCsv() {
  const btn = document.getElementById('btn-export-csv');
  const prevLabel = btn.textContent;
  btn.textContent = 'Generazione CSV...';
  btn.disabled = true;
  try {
    const params = buildQueryParams(500);
    const res = await fetch(`${API_URL}?${params.toString()}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = await res.json();
    const rows = payload.results || [];

    const headers = [
      'id_atto',
      'ente_codice',
      'ente_nome',
      'anno',
      'comune_ambito',
      'categoria',
      'titolo_atto',
      'importo_euro',
      'fascia_importo',
      'cig',
      'cup',
      'importo_senza_cig',
      'operatore_normalizzato',
      'operatore_grezzo_albo',
      'url_fonte_ufficiale',
      'estratto_testo',
    ];

    const lines = [headers.join(';')];
    for (const r of rows) {
      lines.push(
        [
          r.id,
          r.ente,
          r.ente_label,
          r.year > 0 ? r.year : '',
          r.municipality,
          r.category,
          r.title,
          r.amount_euro,
          r.band_short || r.band,
          r.cig,
          r.cup,
          r.missing_cig_with_euro ? 'SI' : 'NO',
          r.operator_clean,
          r.operator_raw,
          r.url,
          r.snippet,
        ]
          .map(escapeCsvCell)
          .join(';')
      );
    }

    const csvContent = '\uFEFF' + lines.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const dlUrl = URL.createObjectURL(blob);
    const slugParts = ['portofino_appalti_sq05', state.ente];
    if (state.band !== 'all') slugParts.push(state.band);
    if (state.cig_filter !== 'all') slugParts.push(state.cig_filter);
    if (state.year > 0) slugParts.push(String(state.year));
    if (state.q) slugParts.push(state.q.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 24));

    const a = el('a', {
      href: dlUrl,
      download: `${slugParts.join('-')}.csv`,
    });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(dlUrl), 1500);
  } catch (err) {
    console.error('Errore esportazione CSV:', err);
  } finally {
    btn.textContent = prevLabel;
    btn.disabled = false;
  }
}

async function loadData() {
  const params = buildQueryParams();
  const res = await fetch(`${API_URL}?${params.toString()}`);
  if (!res.ok) {
    throw new Error(`API ${res.status}`);
  }
  const data = await res.json();
  state.lastPayload = data;

  populateYearsOnce(data.available_years);
  renderHeroAndVerdict(data);
  renderActiveFilterNote(data.filters, data.filtered_summary);
  renderContractsTable(data);
  renderBands(data);
  renderTopOperators(data);
  renderOverlapAndAudit(data);
  renderAnnualSeries(data);
}

function bindEvents() {
  const form = document.getElementById('forensic-form');
  form.addEventListener('submit', e => {
    e.preventDefault();
    state.limit = 80;
    readStateFromForm();
    syncPresetButtons(null);
    loadData();
  });

  for (const selId of ['f-ente', 'f-band', 'f-cig', 'f-year', 'f-sort']) {
    document.getElementById(selId).addEventListener('change', () => {
      state.limit = 80;
      readStateFromForm();
      syncPresetButtons(null);
      loadData();
    });
  }

  document.getElementById('btn-reset').addEventListener('click', () => {
    Object.assign(state, PRESETS.all);
    syncFormFromState();
    syncPresetButtons('all');
    loadData();
  });

  document.querySelectorAll('[data-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.preset;
      const preset = PRESETS[key];
      if (!preset) return;
      Object.assign(state, preset);
      syncFormFromState();
      syncPresetButtons(key);
      loadData();
    });
  });

  document.getElementById('btn-more-rows').addEventListener('click', () => {
    state.limit = 250;
    loadData();
  });

  document.getElementById('btn-export-csv').addEventListener('click', exportCurrentSelectionCsv);
  document.getElementById('btn-hero-csv').addEventListener('click', exportCurrentSelectionCsv);

  document.getElementById('btn-inspect-all-missing').addEventListener('click', () => {
    Object.assign(state, PRESETS.missing_priced);
    syncFormFromState();
    syncPresetButtons('missing_priced');
    loadData().then(() => {
      document.getElementById('cruscotto')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
}

bindEvents();
loadData().catch(err => {
  const tbody = document.getElementById('contracts-tbody');
  tbody.replaceChildren(
    el('tr', {}, [
      el('th', { scope: 'row', textContent: 'Errore caricamento API' }),
      el('td', { colspan: '5', textContent: `Impossibile contattare ${API_URL}: ${err.message}` }),
    ])
  );
});
