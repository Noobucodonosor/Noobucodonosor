// Squadra 07 — Presidio Versanti, Muri a Secco & Gestione Faunistica
// Safe DOM construction (createElement + textContent), Leaflet critical trail layer, live /api/team/07 sync.

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined) continue;
    if (k === 'className') node.className = v;
    else if (k === 'textContent') node.textContent = v;
    else if (k === 'onclick' && typeof v === 'function') node.addEventListener('click', v);
    else node.setAttribute(k, String(v));
  }
  for (const ch of children) {
    if (typeof ch === 'string') node.appendChild(document.createTextNode(ch));
    else if (ch) node.appendChild(ch);
  }
  return node;
}

const fmtInt = new Intl.NumberFormat('it-IT');
const fmtKm = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtEuro = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const fmtEuroExact = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 });

let mapInstance = null;
let bgLayerGroup = null;
let alertLayerGroup = null;
let poiLayerGroup = null;
let yearsInitialized = false;

function initMap() {
  const mapEl = document.getElementById('team07-map');
  if (!mapEl || typeof window.L === 'undefined') return;

  mapInstance = window.L.map(mapEl, {
    scrollWheelZoom: false,
    zoomControl: true,
  }).setView([44.3210, 9.1805], 13);

  window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: '&copy; OpenStreetMap contributors · Ente Parco di Portofino',
  }).addTo(mapInstance);

  bgLayerGroup = window.L.layerGroup().addTo(mapInstance);
  poiLayerGroup = window.L.layerGroup().addTo(mapInstance);
  alertLayerGroup = window.L.layerGroup().addTo(mapInstance);

  document.getElementById('btn-focus-bacio')?.addEventListener('click', () => {
    mapInstance.setView([44.3245, 9.1560], 15);
  });
  document.getElementById('btn-focus-niasca')?.addEventListener('click', () => {
    mapInstance.setView([44.3080, 9.2105], 16);
  });
  document.getElementById('btn-focus-all')?.addEventListener('click', () => {
    mapInstance.setView([44.3210, 9.1805], 13);
  });
}

function updateMapLayers(slice) {
  if (!mapInstance || !slice) return;
  bgLayerGroup.clearLayers();
  poiLayerGroup.clearLayers();
  alertLayerGroup.clearLayers();

  const L = window.L;

  for (const tr of slice.background_trails || []) {
    for (const seg of tr.lines || []) {
      const latlngs = seg.map(pt => [pt[1], pt[0]]);
      if (latlngs.length < 2) continue;
      L.polyline(latlngs, {
        color: '#5c6b54',
        weight: 2,
        opacity: 0.42,
      }).addTo(bgLayerGroup);
    }
  }

  const catLabels = {
    peak: 'Vetta / Crinale',
    shelter: 'Rifugio / Bivacco',
    alpine_hut: 'Presidio Alpino',
    spring: 'Sorgente / Vena idrica',
    cliff: 'Falesia / Parete rocciosa',
  };

  for (const p of slice.mountain_pois || []) {
    const marker = L.circleMarker([p.lat, p.lon], {
      radius: 5,
      color: '#1d4ed8',
      fillColor: '#3b82f6',
      fillOpacity: 0.85,
      weight: 1.5,
    });
    const popupBox = el('div', {}, [
      el('strong', { textContent: p.name }),
      el('div', {
        textContent: `${catLabels[p.cat] || p.cat}${p.elev ? ` · quota ${Math.round(p.elev)} m` : ''} · ${fmtKm.format(p.dist_from_vetta_km)} km dalla Vetta`,
      }),
    ]);
    marker.bindPopup(popupBox);
    marker.addTo(poiLayerGroup);
  }

  const boundsPts = [];
  for (const segObj of slice.alert_segments || []) {
    for (const line of segObj.lines || []) {
      const latlngs = line.map(pt => {
        boundsPts.push([pt[1], pt[0]]);
        return [pt[1], pt[0]];
      });
      if (latlngs.length < 2) continue;
      const poly = L.polyline(latlngs, {
        color: '#b91c1c',
        weight: 5,
        opacity: 0.92,
      });
      const pop = el('div', {}, [
        el('strong', { textContent: `${segObj.name}${segObj.ref ? ` (Sentiero ${segObj.ref})` : ''}` }),
        el('div', { textContent: `Comune: ${segObj.municipality} · Tratto ${fmtKm.format(segObj.km)} km` }),
        el('div', { style: 'margin-top:4px;', textContent: segObj.alert }),
      ]);
      poly.bindPopup(pop);
      poly.addTo(alertLayerGroup);
    }
  }

  if (boundsPts.length > 2) {
    mapInstance.fitBounds(boundsPts, { padding: [28, 28], maxZoom: 15 });
  }
}

function populateYears(years, selectedYear) {
  if (yearsInitialized) return;
  const sel = document.getElementById('f-year');
  if (!sel || !Array.isArray(years)) return;
  const opts = [el('option', { value: '0', textContent: 'Tutti gli anni disponibili' })];
  for (const y of years) {
    opts.push(el('option', { value: String(y), textContent: `Anno ${y}` }));
  }
  sel.replaceChildren(...opts);
  sel.value = String(selectedYear || 0);
  yearsInitialized = true;
}

function renderHeroAndVerdict(data) {
  const kpis = data.kpis || {};
  document.getElementById('stat-trails').textContent = fmtInt.format(kpis.alert_trails_count || 0);
  document.getElementById('stat-km').textContent = `${fmtKm.format(kpis.alert_map_km || 0)} km`;
  document.getElementById('stat-acts').textContent = fmtInt.format(kpis.matched_archive_acts || 0);
  document.getElementById('stat-euro').textContent = fmtEuro.format(kpis.total_detected_euro || 0);

  const banner = document.getElementById('ordinance-verdict');
  const vTitle = document.getElementById('verdict-title');
  const vBody = document.getElementById('verdict-body');
  const ordinances = data.active_ordinances || [];

  if (!ordinances.length) {
    banner.setAttribute('data-state', 'allowed');
    vTitle.textContent = 'Nessuna interdizione sentieristica attiva per il filtro comunale selezionato';
    vBody.textContent = 'Non risultano ordinanze di chiusura temporanea sui tratti sentieristici ricadenti nel filtro corrente; resta attiva la consultazione degli atti paesaggistici e manutentivi.';
  } else {
    banner.setAttribute('data-state', ordinances.length >= 2 ? 'forbidden' : 'caution');
    vTitle.textContent = `${ordinances.length === 1 ? 'Una ordinanza comunale attiva' : `${ordinances.length} ordinanze comunali attive`} su ${kpis.alert_trails_count || 0} itinerari escursionistici`;
    vBody.textContent = ordinances.map(o => `${o.municipality}: ${o.alert_text}`).join(' — ');
  }
}

function syncTopicChips(activeTopic) {
  document.querySelectorAll('[data-topic-chip]').forEach(btn => {
    const isCurrent = btn.getAttribute('data-topic-chip') === activeTopic;
    btn.setAttribute('aria-pressed', String(isCurrent));
  });
}

function renderSynopticTopics(topics, activeTopic, onSelectTopic) {
  const list = document.getElementById('topics-list');
  if (!Array.isArray(topics) || !topics.length) {
    list.replaceChildren(el('li', {}, [el('span', { className: 'muted', textContent: 'Nessun dato disponibile.' })]));
    return;
  }

  const maxActs = Math.max(1, ...topics.map(t => t.archive_acts_count + t.contracts_count));

  list.replaceChildren(...topics.map(t => {
    const combinedCount = t.archive_acts_count + t.contracts_count;
    const pct = Math.max(4, Math.round((combinedCount / maxActs) * 100));
    const isSelected = activeTopic === t.topic_id;

    const badges = el('span', { className: 'rows__value' }, [
      el('span', {
        className: `tag-inline ${isSelected ? 'tag-warn' : 'tag-terra'} tabular`,
        textContent: `${fmtInt.format(t.archive_acts_count)} atti · ${fmtInt.format(t.contracts_count)} affidamenti`,
      }),
    ]);

    const detailLine = [
      t.nulla_osta_count > 0 ? `${fmtInt.format(t.nulla_osta_count)} Nulla Osta L.R. 12/95` : null,
      t.ocr_acts_count > 0 ? `${fmtInt.format(t.ocr_acts_count)} PDF sbloccati OCR` : null,
      t.distinct_cigs_count > 0 ? `${fmtInt.format(t.distinct_cigs_count)} codici CIG` : null,
      t.intero_ente_acts_count > 0 ? `+${fmtInt.format(t.intero_ente_acts_count)} atti sovracomunali Parco` : null,
      t.total_euro > 0 ? `Volume rilevato: ${fmtEuroExact.format(t.total_euro)}` : 'Affidamenti tecnici / determine senza importo esposto nel titolo',
    ].filter(Boolean).join(' · ');

    return el('li', {}, [
      el('span', { className: 'rows__name' }, [
        el('button', {
          type: 'button',
          className: 'row-btn',
          onclick: () => onSelectTopic(isSelected ? 'all' : t.topic_id),
          textContent: `${t.label}${isSelected ? ' (filtro attivo)' : ''}`,
        }),
      ]),
      badges,
      el('div', { className: 'stack-1', style: 'grid-column: 1 / -1; margin-top: 4px;' }, [
        el('p', { className: 't-small muted', textContent: t.description }),
        el('p', { className: 't-small ink tabular', textContent: detailLine }),
        el('div', { className: 'bar-meter', 'aria-hidden': 'true' }, [
          el('span', { style: `width: ${pct}%` }),
        ]),
      ]),
    ]);
  }));
}

function renderCriticalTrails(trails) {
  const list = document.getElementById('critical-trails-list');
  if (!Array.isArray(trails) || !trails.length) {
    list.replaceChildren(el('li', {}, [
      el('span', { className: 'muted', textContent: 'Nessun sentiero interdetto corrispondente ai filtri attuali.' }),
    ]));
    return;
  }

  list.replaceChildren(...trails.map(tr => {
    const metaParts = [
      `Comune: ${tr.municipality}`,
      tr.distance_km ? `${fmtKm.format(tr.distance_km)} km` : null,
      tr.duration ? `Durata ${tr.duration}` : null,
      tr.difficulty ? `Difficoltà ${tr.difficulty}` : null,
      tr.ref_code ? `Segnavia ${tr.ref_code}` : null,
    ].filter(Boolean).join(' · ');

    return el('li', {}, [
      el('span', { className: 'rows__name' }, [
        el('button', {
          type: 'button',
          className: 'row-btn',
          onclick: () => {
            if (mapInstance && tr.lat && tr.lon) {
              mapInstance.setView([tr.lat, tr.lon], 15);
              document.getElementById('team07-map')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
          },
          textContent: tr.name,
        }),
      ]),
      el('span', { className: 'rows__value' }, [
        el('span', { className: 'tag-inline tag-warn', textContent: 'Ordinanza chiusura' }),
      ]),
      el('div', { className: 'stack-1', style: 'grid-column: 1 / -1; margin-top: 4px;' }, [
        el('p', { className: 't-small ink', textContent: tr.status_alert }),
        el('p', { className: 't-small muted tabular' }, [
          metaParts,
          tr.url ? ' · ' : '',
          tr.url ? el('a', {
            href: tr.url,
            target: '_blank',
            rel: 'noopener noreferrer',
            style: 'text-decoration:underline;',
            textContent: 'Scheda tracciato ufficiale',
          }) : null,
        ]),
      ]),
    ]);
  }));
}

function openDetailDialog(rec) {
  const dlg = document.getElementById('detail-dialog');
  if (!dlg) return;
  document.getElementById('dialog-meta').textContent = `${rec.topic_label} · ${rec.record_type} · ${rec.ente_label} (${rec.year || 's.d.'})`;
  document.getElementById('dialog-title').textContent = rec.title;
  const refParts = [
    `Comune: ${rec.municipality}`,
    `Rif.: ${rec.ref_or_cig}`,
    rec.operator ? `Operatore: ${rec.operator}` : null,
    rec.amount_euro > 0 ? `Importo rilevato: ${fmtEuroExact.format(rec.amount_euro)}` : null,
  ].filter(Boolean).join(' · ');
  document.getElementById('dialog-ref').textContent = refParts;
  document.getElementById('dialog-excerpt').textContent = rec.excerpt || 'Estratto testuale non presente; apri il documento originale per il testo integrale.';

  const link = document.getElementById('dialog-link');
  if (rec.url) {
    link.href = rec.url;
    link.hidden = false;
  } else {
    link.hidden = true;
  }
  dlg.showModal();
}

function renderUnifiedTable(records, totalCount, filters) {
  const statusEl = document.getElementById('table-status');
  const tbody = document.getElementById('records-tbody');

  const activeDesc = [
    filters.risk_topic !== 'all' ? `tema "${filters.risk_topic}"` : 'tutti i 5 temi',
    filters.municipality !== 'all' ? `ambito ${filters.municipality}` : 'intero Promontorio',
    filters.year > 0 ? `anno ${filters.year}` : null,
    filters.q ? `ricerca "${filters.q}"` : null,
  ].filter(Boolean).join(', ');

  statusEl.textContent = `Visualizzati ${fmtInt.format(records.length)} provvedimenti su ${fmtInt.format(totalCount)} individuati (${activeDesc}). Clicca sul titolo per leggere l'estratto.`;

  if (!records.length) {
    tbody.replaceChildren(el('tr', {}, [
      el('th', { scope: 'row', className: 'num', textContent: '–' }),
      el('td', { colspan: '6', textContent: 'Nessun atto o affidamento trovato con i filtri correnti. Prova ad allargare Comune o anno.' }),
    ]));
    return;
  }

  tbody.replaceChildren(...records.map(rec => {
    const badgeClass = rec.source_table === 'contracts' ? 'tag-warn' : 'tag-terra';
    const euroText = rec.amount_euro > 0 ? fmtEuroExact.format(rec.amount_euro) : '–';

    return el('tr', {}, [
      el('th', { scope: 'row', className: 'num', textContent: rec.year > 0 ? String(rec.year) : 's.d.' }),
      el('td', { 'data-label': 'Tema e tipo' }, [
        el('span', { className: `tag-inline ${badgeClass}`, textContent: rec.topic_label }),
        el('div', { className: 't-small muted', style: 'margin-top:4px;', textContent: rec.record_type + (rec.ocr_used ? ' · OCR' : '') }),
      ]),
      el('td', { 'data-label': 'Comune ed Ente' }, [
        el('span', { className: 'ink', textContent: rec.municipality }),
        el('div', { className: 't-small muted', textContent: rec.ente === 'parco' ? 'Ente Parco Portofino' : 'Consorzio AMP' }),
      ]),
      el('td', { 'data-label': 'Oggetto' }, [
        el('button', {
          type: 'button',
          className: 'row-btn',
          onclick: () => openDetailDialog(rec),
          textContent: rec.title,
        }),
        rec.operator ? el('div', { className: 't-small muted', textContent: `Affidatario: ${rec.operator}` }) : null,
      ]),
      el('td', { 'data-label': 'Rif. / CIG', className: 'tabular', textContent: rec.ref_or_cig }),
      el('td', { 'data-label': 'Importo', className: 'num tabular', textContent: euroText }),
      el('td', { 'data-label': 'Fonte' }, [
        rec.url
          ? el('a', {
              href: rec.url,
              target: '_blank',
              rel: 'noopener noreferrer',
              className: 'row-btn',
              textContent: 'Atto',
            })
          : el('span', { className: 'muted', textContent: 'Archivio' }),
      ]),
    ]);
  }));
}

async function loadMonitorData() {
  const topicSel = document.getElementById('f-topic');
  const muniSel = document.getElementById('f-muni');
  const yearSel = document.getElementById('f-year');
  const qInput = document.getElementById('f-query');

  const params = new URLSearchParams();
  if (topicSel.value && topicSel.value !== 'all') params.set('risk_topic', topicSel.value);
  if (muniSel.value && muniSel.value !== 'all') params.set('municipality', muniSel.value);
  if (yearSel.value && yearSel.value !== '0') params.set('year', yearSel.value);
  if (qInput.value.trim()) params.set('q', qInput.value.trim());

  const qs = params.toString();
  const url = `../api/team/07${qs ? `?${qs}` : ''}`;

  try {
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    populateYears(data.filters?.available_years || [], data.filters?.year || 0);
    syncTopicChips(data.filters?.risk_topic || 'all');
    renderHeroAndVerdict(data);
    renderSynopticTopics(data.risk_topics || [], data.filters?.risk_topic || 'all', chosenTopic => {
      topicSel.value = chosenTopic;
      loadMonitorData();
    });
    renderCriticalTrails(data.critical_trails || []);
    updateMapLayers(data.map_bundle_slice);
    renderUnifiedTable(data.unified_records || [], data.unified_records_total || 0, data.filters || {});
  } catch (err) {
    const statusEl = document.getElementById('table-status');
    if (statusEl) {
      statusEl.textContent = `Impossibile caricare i dati dal server (${err.message}). Verifica la connessione locale.`;
    }
  }
}

function setupInteractions() {
  const form = document.getElementById('risk-filter-form');
  const topicSel = document.getElementById('f-topic');
  const muniSel = document.getElementById('f-muni');
  const yearSel = document.getElementById('f-year');
  const qInput = document.getElementById('f-query');

  form?.addEventListener('submit', e => {
    e.preventDefault();
    loadMonitorData();
  });

  topicSel?.addEventListener('change', () => loadMonitorData());
  muniSel?.addEventListener('change', () => loadMonitorData());
  yearSel?.addEventListener('change', () => loadMonitorData());

  document.getElementById('btn-reset')?.addEventListener('click', () => {
    topicSel.value = 'all';
    muniSel.value = 'all';
    yearSel.value = '0';
    qInput.value = '';
    loadMonitorData();
  });

  document.querySelectorAll('[data-topic-chip]').forEach(btn => {
    btn.addEventListener('click', () => {
      topicSel.value = btn.getAttribute('data-topic-chip') || 'all';
      loadMonitorData();
    });
  });

  const dlg = document.getElementById('detail-dialog');
  document.getElementById('dialog-close')?.addEventListener('click', () => dlg?.close());
  dlg?.addEventListener('click', e => {
    if (e.target === dlg) dlg.close();
  });
}

initMap();
setupInteractions();
loadMonitorData();
