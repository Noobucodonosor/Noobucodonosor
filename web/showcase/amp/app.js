// Portofino Mare e Terra — Public Civic & Field Application
// Backed by real-time SQLite FTS5 (/api/place, /api/docs, /api/contracts, /api/species)
// and D.M. 26/04/1999 cartography (data/map_bundle.json).

const state = {
  currentPlace: null,
  civicSummary: null,
  mapData: null,
  leafletMap: null,
  mapInitPromise: null,
  baseTiles: {},
  layerGroups: {},
  focusMarker: null,
  docsLimit: 12,
  contractsLimit: 15,
};

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined) continue;
    if (k === 'className') node.className = v;
    else if (k === 'textContent') node.textContent = v;
    else node.setAttribute(k, String(v));
  }
  for (const ch of children) {
    if (typeof ch === 'string') node.appendChild(document.createTextNode(ch));
    else if (ch) node.appendChild(ch);
  }
  return node;
}

const fmtInt = n => Number(n || 0).toLocaleString('it-IT');
const fmtEuro = n => Number(n || 0).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Contextual real Wikimedia Commons photographs stored locally in assets/img/
const PLACE_PHOTOS = {
  calo_oro: {
    src: 'assets/img/photo-f169998530-960.jpg',
    srcset: 'assets/img/photo-f169998530-500.jpg 500w, assets/img/photo-f169998530-960.jpg 960w',
    alt: 'Scogliera costiera del Promontorio di Portofino vista dal mare lungo il perimetro di tutela',
  },
  portofino: {
    src: 'assets/img/photo-f23016318-500.jpg',
    srcset: 'assets/img/photo-f23016318-500.jpg 500w',
    alt: 'Calata e specchio acqueo del porto di Portofino',
  },
  chiappa: {
    src: 'assets/img/photo-f169998530-960.jpg',
    srcset: 'assets/img/photo-f169998530-500.jpg 500w, assets/img/photo-f169998530-960.jpg 960w',
    alt: 'Scogliera del Promontorio di Portofino vista dal mare lungo la Zona B',
  },
  default: {
    src: 'assets/img/photo-f170006350-960.jpg',
    srcset: 'assets/img/photo-f170006350-500.jpg 500w, assets/img/photo-f170006350-960.jpg 960w',
    alt: 'Fondale marino costiero nella baia di San Fruttuoso nell’Area Marina Protetta di Portofino',
  },
};

function pickPlacePhoto(name = '') {
  const s = name.toLowerCase();
  if (s.includes('fruttuoso') || s.includes('abissi')) return PLACE_PHOTOS.default;
  if (s.includes('oro') || s.includes('bacio') || s.includes('batterie')) return PLACE_PHOTOS.calo_oro;
  if (s.includes('portofino') || s.includes('paraggi')) return PLACE_PHOTOS.portofino;
  if (s.includes('chiappa') || s.includes('camogli') || s.includes('pietre')) return PLACE_PHOTOS.chiappa;
  return PLACE_PHOTOS.default;
}

// --- 1. Light-Dismiss Modal Dialog (Modern Web Guidance `light-dismiss-a-dialog`) ---
function initDialogs() {
  const dialog = document.getElementById('detail-dialog');
  if (!dialog) return;
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside = (
        rect.top <= event.clientY && event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX && event.clientX <= rect.left + rect.width
      );
      if (!inside) dialog.close();
    });
  }
}

function openDetailModal(title, bodyNode) {
  const dialog = document.getElementById('detail-dialog');
  document.getElementById('dialog-title').textContent = title;
  document.getElementById('dialog-body').replaceChildren(bodyNode);
  dialog.showModal();
}

function openDocRecordModal(r) {
  const metaTags = [
    el('span', { className: `tag-inline ${r.ente === 'amp' ? 'tag-mare' : 'tag-terra'}`, textContent: r.ente_label }),
    ' ',
    el('span', { className: 'tag-inline', textContent: r.category_label }),
  ];
  if (r.ocr_used) {
    metaTags.push(' ', el('span', { className: 'tag-inline tag-warn', textContent: `PDF scansionato sbloccato OCR (${r.ocr_pages || r.page_count} pag.)` }));
  }

  const details = [];
  if (r.municipality) details.push(`Ambito: ${r.municipality}`);
  if (r.year) details.push(`Anno: ${r.year}`);
  if (r.act_ref) details.push(`Riferimento: ${r.act_ref}`);
  if (r.max_euro > 0) details.push(`Importo max rilevato: € ${fmtEuro(r.max_euro)}`);
  if (r.cigs) details.push(`CIG: ${r.cigs}`);
  if (r.cups) details.push(`CUP: ${r.cups}`);

  const body = el('div', { className: 'stack-4' }, [
    el('p', {}, metaTags),
    details.length ? el('p', { className: 't-small muted tabular', textContent: details.join(' · ') }) : null,
    el('div', {
      className: 'dialog-excerpt',
      textContent: r.excerpt || r.snippet || 'Testo indicizzato nel documento originale.',
    }),
    el('div', { className: 'btn-row' }, [
      el('a', {
        href: r.url,
        target: '_blank',
        rel: 'noopener noreferrer',
        className: 'btn btn--primary',
        textContent: 'Apri atto o PDF originale',
      }),
    ]),
  ]);
  openDetailModal(r.title, body);
}

// --- 2. STRUMENTO 1: Cosa si può fare in un punto preciso ---
const RULE_LABELS = [
  ['balneazione', 'Balneazione', 'Acqua'],
  ['navigazione', 'Navigazione e limite velocità', 'Max 5 nodi'],
  ['ormeggio', 'Ormeggio, campi boe e ancoraggio', 'Gavitelli'],
  ['immersioni', 'Immersioni subacquee e snorkeling', 'Subacquea'],
  ['pesca', 'Pesca sportiva e artigianale', 'Prelievo'],
];

async function loadPlace(query) {
  const q = (query || '').trim() || 'San Fruttuoso';
  document.querySelectorAll('[data-place-q]').forEach(btn => {
    btn.setAttribute('aria-current', String(btn.dataset.placeQ.toLowerCase() === q.toLowerCase()));
  });

  const res = await fetch(`./api/place?q=${encodeURIComponent(q)}`);
  const data = await res.json();
  state.currentPlace = data.place;

  const p = data.place;
  const pill = document.getElementById('place-zone-pill');
  pill.textContent = p.zone_code;
  pill.style.background = p.zone_color || '#5c6b54';

  document.getElementById('place-coords').textContent = `${p.lat.toFixed(4)}° N, ${p.lon.toFixed(4)}° E`;
  document.getElementById('place-title').textContent = p.name;
  document.getElementById('place-summary').textContent = p.summary;
  document.getElementById('link-place-reg').href = p.regulation_url;

  const photoMeta = pickPlacePhoto(p.name);
  const photoEl = document.getElementById('place-photo');
  if (photoEl) {
    photoEl.src = photoMeta.src;
    photoEl.srcset = photoMeta.srcset;
    photoEl.alt = photoMeta.alt;
  }

  // Active ordinance / closure alert banner
  const alertBox = document.getElementById('place-alerts-banner');
  if (data.alerts && data.alerts.length > 0) {
    alertBox.hidden = false;
    alertBox.replaceChildren(
      el('strong', { textContent: 'Ordinanze o chiusure sentieristiche attive nell’area: ' }),
      ...data.alerts.map(a => el('div', { style: 'margin-top:4px;' }, [
        `${a.alert} (`,
        el('a', { href: a.url, target: '_blank', rel: 'noopener noreferrer', textContent: a.trail }),
        ')',
      ]))
    );
  } else {
    alertBox.hidden = true;
  }

  // Sea rules rendered as flat tasteskill `.rows`
  const rulesList = document.getElementById('place-rules-list');
  rulesList.replaceChildren(...RULE_LABELS.map(([key, label]) =>
    el('li', {}, [
      el('span', { className: 'rows__name', textContent: label }),
      el('span', { className: 'rows__value t-small muted', textContent: p.zone_code }),
      el('p', { className: 't-small', textContent: (p.rules && p.rules[key]) || 'Secondo disciplina generale AMP Portofino.' }),
    ])
  ));

  // Nearby dive sites & delimitation buoys
  const divesWrap = document.getElementById('place-dives-wrap');
  const divesList = document.getElementById('place-dives-list');
  if (data.dive_sites && data.dive_sites.length) {
    divesWrap.hidden = false;
    divesList.replaceChildren(...data.dive_sites.slice(0, 5).map(d => {
      const jumpBtn = el('button', { type: 'button', className: 'row-btn', textContent: d.name });
      jumpBtn.addEventListener('click', () => flyToOnMap(d.lat, d.lon, 16, `${d.name} (Zona ${d.zone})`, d.notes));
      const kindLbl = d.kind === 'sito_immersione' ? 'Sito sub' : (d.kind === 'boa_delimitazione' ? 'Boa confine' : 'Rilievo');
      return el('li', {}, [
        el('span', { className: 'rows__name' }, [jumpBtn]),
        el('span', { className: 'rows__value' }, [
          el('span', { className: 'tag-inline tag-mare', textContent: `${kindLbl} · Zona ${d.zone}` }),
        ]),
        el('p', { className: 't-small muted tabular', textContent: `${d.notes} (${d.lat.toFixed(4)}°N, ${d.lon.toFixed(4)}°E)` }),
      ]);
    }));
  } else {
    divesWrap.hidden = true;
  }

  // Land trails rendered as flat tasteskill `.rows`
  const trailsList = document.getElementById('place-trails-list');
  if (data.trails && data.trails.length) {
    trailsList.replaceChildren(...data.trails.slice(0, 6).map(t => {
      const metaParts = [];
      if (t.difficulty) metaParts.push(`Difficoltà ${t.difficulty}`);
      if (t.distance_km) metaParts.push(`${t.distance_km} km`);
      if (t.duration) metaParts.push(`Durata ${t.duration}`);
      if (t.start_point) metaParts.push(`Da ${t.start_point}`);

      const nameNode = t.url
        ? el('a', { href: t.url, target: '_blank', rel: 'noopener noreferrer', className: 'row-btn', textContent: t.name })
        : el('span', { textContent: t.name });

      const statusBadge = t.status_alert
        ? el('span', { className: 'tag-inline tag-warn', textContent: 'Con ordinanza' })
        : el('span', { className: 'tag-inline tag-terra', textContent: 'Aperto' });

      return el('li', {}, [
        el('span', { className: 'rows__name' }, [nameNode]),
        el('span', { className: 'rows__value' }, [statusBadge]),
        el('p', {
          className: 't-small muted tabular',
          textContent: [metaParts.join(' · '), t.status_alert].filter(Boolean).join(' · '),
        }),
      ]);
    }));
  } else {
    trailsList.replaceChildren(
      el('li', {}, [
        el('span', { className: 'rows__name', textContent: 'Rete sentieristica collegata' }),
        el('span', { className: 'rows__value t-small muted', textContent: 'Parco' }),
        el('p', { className: 't-small muted', textContent: 'Nessun sentiero omonimo diretto; consulta la Mappa costiera per tutti gli 856 segmenti GPS.' }),
      ])
    );
  }

  // Official documents linked to this locality
  const docs = data.official_docs || [];
  document.getElementById('place-docs-count').textContent = fmtInt(docs.length);
  document.getElementById('place-docs-tbody').replaceChildren(...docs.slice(0, 10).map(r => {
    const titleBtn = el('button', { type: 'button', className: 'row-btn', textContent: r.title });
    titleBtn.addEventListener('click', () => openDocRecordModal(r));
    return el('tr', {}, [
      el('th', { scope: 'row' }, [titleBtn]),
      el('td', { 'data-label': 'Ente' }, [el('span', { className: `tag-inline ${r.ente === 'amp' ? 'tag-mare' : 'tag-terra'}`, textContent: r.ente === 'amp' ? 'AMP Mare' : 'Parco Terra' })]),
      el('td', { 'data-label': 'Tipologia', textContent: r.category_label }),
      el('td', { 'data-label': 'Anno', className: 'num', textContent: r.year ? String(r.year) : 'n.d.' }),
      el('td', { textContent: r.snippet || '' }),
    ]);
  }));
}

// --- 3. STRUMENTO 2: Pratiche, Permessi & PDF OCR ---
async function runDocsSearch() {
  const q = document.getElementById('docs-q').value.trim();
  const ente = document.getElementById('docs-ente').value;
  const kind = document.getElementById('docs-kind').value;
  const mun = document.getElementById('docs-mun').value;
  const year = document.getElementById('docs-year').value;
  const ocr = document.getElementById('docs-ocr-only').checked ? '1' : '0';

  const params = new URLSearchParams({ q, ente, kind, municipality: mun, year, ocr, limit: String(state.docsLimit) });
  const res = await fetch(`./api/docs?${params}`);
  const data = await res.json();

  document.getElementById('docs-total-count').textContent = fmtInt(data.total);
  document.getElementById('docs-shown-count').textContent = fmtInt(data.count);
  const moreBtn = document.getElementById('btn-docs-more');
  if (moreBtn) {
    moreBtn.hidden = data.total <= data.count;
    moreBtn.textContent = state.docsLimit > 12 ? 'Riduci a 12 atti' : 'Mostra fino a 45 atti';
    if (state.docsLimit > 12 && data.total > 12) moreBtn.hidden = false;
  }

  const tbody = document.getElementById('docs-tbody');
  if (!data.results || !data.results.length) {
    tbody.replaceChildren(el('tr', {}, [
      el('th', { scope: 'row', textContent: 'Nessun documento trovato con questi filtri.' }),
      el('td', { colspan: '4', textContent: 'Allarga Comune o Anno, oppure prova un termine più generale.' }),
    ]));
    return;
  }

  tbody.replaceChildren(...data.results.map(r => {
    const btn = el('button', { type: 'button', className: 'row-btn', textContent: r.title });
    btn.addEventListener('click', () => openDocRecordModal(r));

    const metaLine = [r.category_label];
    if (r.ocr_used) metaLine.push(`Sbloccato OCR (${r.ocr_pages || r.page_count} pag.)`);

    const refBits = [r.act_ref];
    if (r.max_euro > 0) refBits.push(`€ ${fmtEuro(r.max_euro)}`);
    if (r.cigs) refBits.push(`CIG ${r.cigs}`);

    return el('tr', {}, [
      el('th', { scope: 'row' }, [
        btn,
        el('div', { className: 't-small muted', style: 'margin-top:2px;', textContent: metaLine.join(' · ') }),
      ]),
      el('td', { 'data-label': 'Ente' }, [el('span', { className: `tag-inline ${r.ente === 'amp' ? 'tag-mare' : 'tag-terra'}`, textContent: r.ente === 'amp' ? 'AMP Mare' : 'Parco Terra' })]),
      el('td', { 'data-label': 'Ambito', className: 'num', textContent: `${r.municipality}${r.year ? ' · ' + r.year : ''}` }),
      el('td', { 'data-label': 'Estremi', className: 'num', textContent: refBits.filter(Boolean).join(' · ') || 'n.d.' }),
      el('td', { textContent: r.snippet || '' }),
    ]);
  }));
}

// --- 4. STRUMENTO 3: Controllo Civico su Conti, Gare e Appalti ---
async function initCivicSummary() {
  const res = await fetch('./data/civic_summary.json');
  const sum = await res.json();
  state.civicSummary = sum;

  document.getElementById('kpi-amp-cig').textContent = fmtInt(sum.counts.amp_cigs);
  document.getElementById('kpi-parco-cig').textContent = fmtInt(sum.counts.parco_cigs);
  document.getElementById('kpi-shared-cig').textContent = `${fmtInt(sum.counts.shared_cigs)} CIG / ${fmtInt(sum.counts.shared_cups)} CUP`;
  document.getElementById('kpi-shared-ops').textContent = fmtInt((sum.shared_operators || []).length);

  document.getElementById('shared-ops-tbody').replaceChildren(...(sum.shared_operators || []).map(op => {
    const btn = el('button', { type: 'button', className: 'row-btn', textContent: op.operator });
    btn.addEventListener('click', () => {
      document.getElementById('contracts-q').value = op.operator.split(/\s+S\./i)[0];
      document.getElementById('contracts-ente').value = 'all';
      runContractsSearch();
      document.getElementById('contracts-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return el('tr', {}, [
      el('th', { scope: 'row' }, [btn]),
      el('td', { 'data-label': 'Atti AMP', className: 'num', textContent: fmtInt(op.amp_mentions) }),
      el('td', { 'data-label': 'Atti Parco', className: 'num', textContent: fmtInt(op.parco_mentions) }),
      el('td', { 'data-label': 'Totale', className: 'num' }, [el('strong', { textContent: fmtInt(op.total_mentions) })]),
    ]);
  }));

  document.getElementById('annual-acts-tbody').replaceChildren(...(sum.annual_acts || []).slice().reverse().map(a =>
    el('tr', {}, [
      el('th', { scope: 'row', className: 'num', textContent: String(a.year) }),
      el('td', { 'data-label': 'Albo AMP', className: 'num', textContent: fmtInt(a.amp_albo_acts) }),
      el('td', { 'data-label': 'Atti Parco', className: 'num', textContent: fmtInt(a.parco_acts) }),
      el('td', { 'data-label': 'Totale', className: 'num' }, [el('strong', { textContent: fmtInt(a.amp_albo_acts + a.parco_acts) })]),
    ])
  ));

  const spSel = document.getElementById('species-group');
  for (const g of (sum.species_groups || [])) {
    spSel.appendChild(el('option', { value: g.label, textContent: `${g.label} (${g.count})` }));
  }
}

async function runContractsSearch() {
  const q = document.getElementById('contracts-q').value.trim();
  const ente = document.getElementById('contracts-ente').value;
  const sort = document.getElementById('contracts-sort').value;
  const only_cig = document.getElementById('contracts-only-cig').checked ? '1' : '0';

  const params = new URLSearchParams({ q, ente, sort, only_cig, limit: String(state.contractsLimit) });
  const res = await fetch(`./api/contracts?${params}`);
  const data = await res.json();

  document.getElementById('contracts-total').textContent = fmtInt(data.total);
  const moreBtn = document.getElementById('btn-contracts-more');
  if (moreBtn) {
    moreBtn.hidden = data.total <= data.count;
    moreBtn.textContent = state.contractsLimit > 15 ? 'Riduci a 15 spese' : 'Mostra fino a 50 spese';
    if (state.contractsLimit > 15 && data.total > 15) moreBtn.hidden = false;
  }

  const tbody = document.getElementById('contracts-tbody');
  if (!data.results || !data.results.length) {
    tbody.replaceChildren(el('tr', {}, [
      el('th', { scope: 'row', textContent: 'Nessuna spesa o gara corrispondente.' }),
      el('td', { colspan: '4', textContent: 'Deseleziona il filtro CIG o usa una parola chiave più ampia.' }),
    ]));
    return;
  }

  tbody.replaceChildren(...data.results.map(r => {
    const link = el('a', { href: r.url, target: '_blank', rel: 'noopener noreferrer', className: 'row-btn', textContent: r.title });
    const cigOp = [];
    if (r.cig) cigOp.push(`CIG ${r.cig}`);
    if (r.operator) cigOp.push(r.operator);

    return el('tr', {}, [
      el('th', { scope: 'row' }, [
        link,
        el('div', { className: 't-small muted', style: 'margin-top:2px;', textContent: r.category }),
      ]),
      el('td', { 'data-label': 'Ente' }, [el('span', { className: `tag-inline ${r.ente === 'amp' ? 'tag-mare' : 'tag-terra'}`, textContent: r.ente === 'amp' ? 'AMP Mare' : 'Parco Terra' })]),
      el('td', { 'data-label': 'Importo', className: 'num' }, [el('strong', { textContent: r.amount_euro > 0 ? `€ ${fmtEuro(r.amount_euro)}` : 'n.d.' })]),
      el('td', { 'data-label': 'CIG / Operatore', textContent: cigOp.join(' · ') || 'n.d.' }),
      el('td', { 'data-label': 'Anno', className: 'num', textContent: r.year ? String(r.year) : 'n.d.' }),
    ]);
  }));
}

// --- 5. STRUMENTO 4: Mappa Costiera (Leaflet) & Atlante 808 Specie ---
async function ensureMapInitialized() {
  if (state.leafletMap) return state.leafletMap;
  if (state.mapInitPromise) return state.mapInitPromise;

  state.mapInitPromise = (async () => {
    const res = await fetch('./data/map_bundle.json');
    const mb = await res.json();
    state.mapData = mb;

    const map = window.L.map('leaflet-map', {
      center: mb.center || [44.3165, 9.1835],
      zoom: 13,
      scrollWheelZoom: false,
    });
    state.leafletMap = map;

    const streets = window.L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      attribution: 'Tiles &copy; Esri',
    });
    const sat = window.L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 18,
      attribution: 'Tiles &copy; Esri, Maxar',
    });
    streets.addTo(map);
    state.baseTiles = { streets, sat };

    // 1) Official Decree Marine Zones (A, B, C + 150m Diving Ban)
    const zonesGroup = window.L.layerGroup().addTo(map);
    for (const z of (mb.zones || [])) {
      const latlngs = z.coords.map(([lon, lat]) => [lat, lon]);
      const isBan = z.zone === 'BAN_SUB';
      const poly = window.L.polygon(latlngs, {
        color: z.color,
        weight: isBan ? 2 : 2.2,
        dashArray: isBan ? '6, 5' : null,
        fillColor: z.color,
        fillOpacity: z.zone === 'A' ? 0.34 : (isBan ? 0.28 : 0.16),
      });
      const popupNode = el('div', { style: 'max-width:280px;font-size:13px;line-height:1.45;' }, [
        el('strong', { textContent: z.name }),
        el('div', { style: 'color:#625f5b;margin-bottom:6px;', textContent: z.subtitle }),
        el('div', {}, [el('strong', { textContent: 'Balneazione: ' }), z.rules.balneazione]),
        el('div', {}, [el('strong', { textContent: 'Navigazione: ' }), z.rules.navigazione]),
        el('div', {}, [el('strong', { textContent: 'Ormeggio: ' }), z.rules.ormeggio]),
        el('div', {}, [el('strong', { textContent: 'Immersioni: ' }), z.rules.immersioni]),
        el('div', { style: 'margin-top:6px;' }, [
          el('a', { href: z.url, target: '_blank', rel: 'noopener noreferrer', style: 'text-decoration:underline;', textContent: 'Apri testo normativo AMP' }),
        ]),
      ]);
      poly.bindPopup(popupNode);
      poly.addTo(zonesGroup);
    }

    // 2) Marine Species Hotspots (9,411 observations)
    const hotspotsGroup = window.L.layerGroup().addTo(map);
    for (const h of (mb.marine_hotspots || [])) {
      const radius = Math.min(11, 3 + Math.log2(h.count + 1) * 1.35);
      const cm = window.L.circleMarker([h.lat, h.lon], {
        radius,
        color: '#0284c7',
        weight: 1,
        fillColor: '#38bdf8',
        fillOpacity: 0.42,
      });
      cm.bindPopup(el('div', { style: 'font-size:13px;max-width:250px;' }, [
        el('strong', { textContent: `Cella biodiversità (${h.count} rilievi)` }),
        el('div', { style: 'margin-top:4px;', textContent: `Specie: ${h.top_species.join('; ')}` }),
      ]));
      cm.addTo(hotspotsGroup);
    }

    // 3) GPS Land Trails (Open vs Active Closure Ordinance)
    const trailsGroup = window.L.layerGroup().addTo(map);
    for (const t of (mb.trails || [])) {
      const hasAlert = Boolean(t.alert);
      for (const seg of t.lines) {
        const latlngs = seg.map(([lon, lat]) => [lat, lon]);
        const line = window.L.polyline(latlngs, {
          color: hasAlert ? '#b45309' : '#15803d',
          weight: hasAlert ? 3.4 : 2.1,
          dashArray: hasAlert ? '7, 5' : null,
          opacity: hasAlert ? 0.95 : 0.78,
        });
        line.bindPopup(el('div', { style: 'font-size:13px;max-width:260px;' }, [
          el('strong', { textContent: t.name }),
          el('div', { style: 'color:#625f5b;', textContent: [t.diff && `Difficoltà ${t.diff}`, t.km && `${t.km} km`].filter(Boolean).join(' · ') }),
          hasAlert ? el('div', { style: 'color:#b45309;font-weight:600;margin-top:4px;', textContent: t.alert }) : null,
          t.url ? el('div', { style: 'margin-top:4px;' }, [el('a', { href: t.url, target: '_blank', rel: 'noopener noreferrer', style: 'text-decoration:underline;', textContent: 'Apri scheda sentiero' })]) : null,
        ]));
        line.addTo(trailsGroup);
      }
    }

    // 4) Official Dive Sites & Delimitation Buoys
    const divesGroup = window.L.layerGroup().addTo(map);
    for (const d of (mb.dive_sites || [])) {
      const isBuoy = d.kind === 'boa_delimitazione';
      const marker = window.L.circleMarker([d.lat, d.lon], {
        radius: isBuoy ? 6.5 : 5.5,
        color: '#1e1d1b',
        weight: 1.3,
        fillColor: isBuoy ? '#eab308' : '#0284c7',
        fillOpacity: 0.95,
      });
      marker.bindPopup(el('div', { style: 'font-size:13px;max-width:260px;' }, [
        el('strong', { textContent: d.name }),
        el('div', { style: 'color:#625f5b;', textContent: `Zona ${d.zone} · ${d.borgo} (${d.lat.toFixed(4)}°N, ${d.lon.toFixed(4)}°E)` }),
        el('div', { style: 'margin-top:4px;', textContent: d.notes }),
        d.url ? el('div', { style: 'margin-top:4px;' }, [el('a', { href: d.url, target: '_blank', rel: 'noopener noreferrer', style: 'text-decoration:underline;', textContent: 'Scheda ufficiale AMP' })]) : null,
      ]));
      marker.addTo(divesGroup);
    }

    // 5) Mountain POIs
    const poisGroup = window.L.layerGroup();
    for (const p of (mb.pois || [])) {
      const m = window.L.circleMarker([p.lat, p.lon], {
        radius: 4,
        color: '#333231',
        weight: 1,
        fillColor: '#5c6b54',
        fillOpacity: 0.88,
      });
      m.bindPopup(el('div', { style: 'font-size:13px;' }, [
        el('strong', { textContent: p.name }),
        el('div', { textContent: `${p.cat}${p.elev ? ' · ' + p.elev + ' m s.l.m.' : ''}` }),
      ]));
      m.addTo(poisGroup);
    }

    state.layerGroups = {
      'chk-zones': zonesGroup,
      'chk-dives': divesGroup,
      'chk-trails': trailsGroup,
      'chk-hotspots': hotspotsGroup,
      'chk-pois': poisGroup,
    };

    for (const [chkId, grp] of Object.entries(state.layerGroups)) {
      document.getElementById(chkId)?.addEventListener('change', e => {
        if (e.currentTarget.checked) grp.addTo(map);
        else map.removeLayer(grp);
      });
    }

    document.querySelectorAll('[data-map-base]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.mapBase;
        document.querySelectorAll('[data-map-base]').forEach(x => x.setAttribute('aria-pressed', String(x === btn)));
        if (mode === 'sat') {
          map.removeLayer(streets);
          sat.addTo(map);
        } else {
          map.removeLayer(sat);
          streets.addTo(map);
        }
      });
    });

    document.getElementById('btn-map-fit')?.addEventListener('click', () => {
      map.setView([44.3165, 9.1835], 13);
    });

    return map;
  })();

  return state.mapInitPromise;
}

async function flyToOnMap(lat, lon, zoom, title, subtitle) {
  document.getElementById('mappa')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  await ensureMapInitialized();
  setTimeout(() => {
    state.leafletMap.invalidateSize();
    state.leafletMap.setView([lat, lon], zoom || 15);
    if (state.focusMarker) state.leafletMap.removeLayer(state.focusMarker);
    state.focusMarker = window.L.circleMarker([lat, lon], {
      radius: 9,
      color: '#dc2626',
      weight: 2.5,
      fillColor: '#fca5a5',
      fillOpacity: 0.9,
    }).addTo(state.leafletMap);
    state.focusMarker.bindPopup(el('div', { style: 'font-size:13px;max-width:250px;' }, [
      el('strong', { textContent: title }),
      subtitle ? el('div', { style: 'margin-top:4px;', textContent: subtitle }) : null,
    ])).openPopup();
  }, 120);
}

async function runSpeciesSearch() {
  const q = document.getElementById('species-q').value.trim();
  const group = document.getElementById('species-group').value;
  const params = new URLSearchParams({ q, group, limit: q ? '24' : '12' });
  const res = await fetch(`./api/species?${params}`);
  const data = await res.json();

  const totalEl = document.getElementById('species-total');
  if (totalEl) totalEl.textContent = fmtInt(data.total);

  const list = document.getElementById('species-list');
  if (!data.results || !data.results.length) {
    list.replaceChildren(
      el('li', {}, [
        el('span', { className: 'rows__name', textContent: 'Nessuna specie trovata' }),
        el('span', { className: 'rows__value t-small muted', textContent: '0 risultati' }),
        el('p', { className: 't-small muted', textContent: 'Prova con un altro nome comune o seleziona Tutti i gruppi.' }),
      ])
    );
    return;
  }

  list.replaceChildren(...data.results.map(s => {
    const rightBadge = s.sightings_count > 0
      ? el('span', { className: 'tag-inline tag-mare tabular', textContent: `${fmtInt(s.sightings_count)} rilievi` })
      : el('span', { className: 'tag-inline', textContent: s.group_label });
    const rawDesc = (s.description || 'Scheda tassonomica archivio AMP Portofino.').trim();
    const shortDesc = rawDesc.length > 185 ? `${rawDesc.slice(0, 182).trimEnd()}...` : rawDesc;

    return el('li', {}, [
      el('span', { className: 'rows__name' }, [
        el('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer', className: 'row-btn', textContent: s.common_name }),
      ]),
      el('span', { className: 'rows__value' }, [rightBadge]),
      el('p', {
        className: 't-small muted',
        textContent: `${s.scientific_name} (${s.group_label}) · ${shortDesc}`,
      }),
    ]);
  }));
}

// --- 6. Event Wiring & Initial Boot ---
function bindEvents() {
  document.getElementById('place-form').addEventListener('submit', e => {
    e.preventDefault();
    loadPlace(document.getElementById('place-input').value);
  });

  document.querySelectorAll('[data-place-q]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.getElementById('place-input').value = btn.dataset.placeQ;
      loadPlace(btn.dataset.placeQ);
    });
  });

  document.getElementById('btn-place-on-map').addEventListener('click', () => {
    const p = state.currentPlace;
    if (p) flyToOnMap(p.lat, p.lon, p.zoom || 15, p.name, p.zone_name);
  });

  document.getElementById('docs-form').addEventListener('submit', e => {
    e.preventDefault();
    runDocsSearch();
  });
  ['docs-ente', 'docs-kind', 'docs-mun', 'docs-year', 'docs-ocr-only'].forEach(id => {
    document.getElementById(id).addEventListener('change', runDocsSearch);
  });

  document.querySelectorAll('[data-doc-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      const [kind, ente, mun, q] = btn.dataset.docPreset.split('|');
      document.getElementById('docs-kind').value = kind;
      document.getElementById('docs-ente').value = ente;
      document.getElementById('docs-mun').value = mun;
      document.getElementById('docs-q').value = q;
      document.getElementById('docs-ocr-only').checked = (kind === 'pdf_ocr');
      runDocsSearch();
    });
  });

  document.getElementById('btn-docs-more')?.addEventListener('click', () => {
    state.docsLimit = state.docsLimit > 12 ? 12 : 45;
    runDocsSearch();
  });

  document.getElementById('btn-contracts-more')?.addEventListener('click', () => {
    state.contractsLimit = state.contractsLimit > 15 ? 15 : 50;
    runContractsSearch();
  });

  document.getElementById('contracts-form').addEventListener('submit', e => {
    e.preventDefault();
    runContractsSearch();
  });
  ['contracts-ente', 'contracts-sort', 'contracts-only-cig'].forEach(id => {
    document.getElementById(id).addEventListener('change', runContractsSearch);
  });

  document.getElementById('species-form').addEventListener('submit', e => {
    e.preventDefault();
    runSpeciesSearch();
  });
  document.getElementById('species-group').addEventListener('change', runSpeciesSearch);

  // Lazy-mount Leaflet cartography when #mappa enters 600px of viewport
  const mapEl = document.getElementById('mappa');
  if (mapEl && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries, obs) => {
      if (entries.some(en => en.isIntersecting)) {
        obs.disconnect();
        ensureMapInitialized().then(m => setTimeout(() => m.invalidateSize(), 80));
      }
    }, { rootMargin: '600px 0px' });
    io.observe(mapEl);
  } else {
    ensureMapInitialized();
  }

  // Cmd+K / Ctrl+K quick jump to locality search
  const jumpToSearch = () => {
    document.getElementById('luoghi')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const inp = document.getElementById('place-input');
    inp?.focus();
    inp?.select();
  };
  document.getElementById('btn-cmdk')?.addEventListener('click', jumpToSearch);
  window.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      jumpToSearch();
    }
  });
}

(async function boot() {
  initDialogs();
  bindEvents();
  await Promise.all([
    loadPlace('San Fruttuoso'),
    initCivicSummary(),
    runDocsSearch(),
    runContractsSearch(),
    runSpeciesSearch(),
  ]);
})();
