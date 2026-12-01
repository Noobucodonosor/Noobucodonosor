// Squadra 02 — Pianificatore Immersioni & Regole REO Subacquea
// Zero innerHTML untrusted injection: all DOM built via document.createElement / textContent.

const state = {
  payload: null,
  selectedSiteId: null,
  pointOverride: null,
  map: null,
  zonesLayer: null,
  hotspotsLayer: null,
  markersLayer: null,
  focusRingLayer: null,
  markerById: new Map(),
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
const fmtEuro = n => Number(n || 0).toLocaleString('it-IT', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

const VERDICT_COLORS = {
  allowed: '#15803d',
  caution: '#b45309',
  forbidden: '#b91c1c',
};

function initDialog() {
  const dialog = document.getElementById('act-dialog');
  if (!dialog) return;
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY && event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX && event.clientX <= rect.left + rect.width;
      if (!inside) dialog.close();
    });
  }
}

function openActDialog(act) {
  const dialog = document.getElementById('act-dialog');
  if (!dialog) return;
  document.getElementById('act-dialog-title').textContent = act.title;

  const metaBits = [];
  if (act.ente_label) metaBits.push(act.ente_label);
  if (act.year) metaBits.push(`Anno ${act.year}`);
  if (act.act_ref) metaBits.push(act.act_ref);
  if (act.max_euro > 0) metaBits.push(`Valore max rilevato: € ${fmtEuro(act.max_euro)}`);
  if (act.cigs) metaBits.push(`CIG: ${act.cigs}`);
  if (act.cups) metaBits.push(`CUP: ${act.cups}`);

  const tags = [
    el('span', { className: 'tag-inline tag-mare', textContent: act.category_label || act.doc_kind }),
  ];
  if (act.ocr_used) {
    tags.push(' ', el('span', {
      className: 'tag-inline tag-warn',
      textContent: `Scansione sbloccata via OCR (${act.ocr_pages} pag.)`,
    }));
  }

  const body = el('div', { className: 'stack-4' }, [
    el('p', {}, tags),
    el('p', { className: 't-small muted tabular', textContent: metaBits.join(' · ') }),
    el('div', {
      className: 'dialog-excerpt',
      textContent: act.excerpt || 'Testo ufficiale registrato in archivio.',
    }),
    el('div', { className: 'btn-row' }, [
      el('a', {
        href: act.url,
        target: '_blank',
        rel: 'noopener noreferrer',
        className: 'btn btn--primary',
        textContent: 'Apri documento originale',
      }),
    ]),
  ]);

  document.getElementById('act-dialog-body').replaceChildren(body);
  dialog.showModal();
}

function ensureMap() {
  if (state.map) return state.map;
  if (!window.L) return null;

  const map = window.L.map('dive-map', {
    center: [44.3155, 9.1795],
    zoom: 13,
    scrollWheelZoom: false,
  });

  window.L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    {
      maxZoom: 19,
      attribution: 'Tiles &copy; Esri · D.M. 26/04/1999 & REO D.M. 01/07/2008',
    }
  ).addTo(map);

  state.zonesLayer = window.L.layerGroup().addTo(map);
  state.hotspotsLayer = window.L.layerGroup().addTo(map);
  state.focusRingLayer = window.L.layerGroup().addTo(map);
  state.markersLayer = window.L.layerGroup().addTo(map);

  map.on('click', async ev => {
    const { lat, lng } = ev.latlng;
    await runPointCheck(lat, lng);
  });

  state.map = map;
  return map;
}

function renderMapZonesAndHotspots(payload) {
  const map = ensureMap();
  if (!map) return;

  if (state.zonesLayer.getLayers().length === 0) {
    for (const z of (payload.zones || [])) {
      const latlngs = (z.coords || []).map(([lon, lat]) => [lat, lon]);
      const isBan = z.zone === 'BAN_SUB';
      const strokeColor = isBan ? '#9333ea' : z.color;
      const poly = window.L.polygon(latlngs, {
        color: strokeColor,
        weight: isBan ? 2.8 : 2.1,
        dashArray: isBan ? '6, 4' : null,
        fillColor: strokeColor,
        fillOpacity: z.zone === 'A' ? 0.34 : (isBan ? 0.36 : 0.14),
      });
      poly.on('click', ev => {
        window.L.DomEvent.stopPropagation(ev);
        runPointCheck(ev.latlng.lat, ev.latlng.lng);
      });
      poly.bindTooltip(
        isBan
          ? 'Fascia interdetta 150 m (Punta Cannette – Scogli Grossi): immersioni sempre vietate'
          : `${z.code} — ${z.name}`,
        { sticky: true }
      );
      poly.addTo(state.zonesLayer);
    }

    for (const h of (payload.hotspots || [])) {
      if ((h.count || 0) < 10) continue;
      const r = Math.min(12, 4 + Math.log2(h.count + 1) * 1.1);
      const circle = window.L.circleMarker([h.lat, h.lon], {
        radius: r,
        color: '#0369a1',
        weight: 0.8,
        fillColor: '#38bdf8',
        fillOpacity: 0.22,
        interactive: false,
      });
      circle.addTo(state.hotspotsLayer);
    }
  }
}

function renderMapMarkers(payload) {
  const map = ensureMap();
  if (!map) return;

  state.markersLayer.clearLayers();
  state.markerById.clear();

  const filteredIds = new Set((payload.sites || []).map(s => s.id));
  const allSites = payload.all_sites_map || [];

  for (const s of allSites) {
    const inFilter = filteredIds.has(s.id);
    const fill = VERDICT_COLORS[s.verdict_state] || '#0284c7';
    const isBuoy = s.kind === 'sito_immersione';
    const isBoundary = s.kind === 'boa_delimitazione';

    const marker = window.L.circleMarker([s.lat, s.lon], {
      radius: isBuoy ? 7 : (isBoundary ? 6 : 4.8),
      color: s.id === state.selectedSiteId ? '#1e1d1b' : '#ffffff',
      weight: s.id === state.selectedSiteId ? 2.8 : 1.4,
      fillColor: isBoundary ? '#eab308' : fill,
      fillOpacity: inFilter ? 0.94 : 0.24,
      opacity: inFilter ? 1.0 : 0.35,
    });

    marker.bindTooltip(`${s.name} · Zona ${s.effective_zone} (${s.verdict_badge})`, { direction: 'top' });
    marker.on('click', ev => {
      window.L.DomEvent.stopPropagation(ev);
      selectSiteById(s.id, true);
    });

    marker.addTo(state.markersLayer);
    state.markerById.set(s.id, marker);
  }
}

function drawFocusRings(lat, lon, effectiveZone, kind) {
  if (!state.focusRingLayer || !window.L) return;
  state.focusRingLayer.clearLayers();

  // 300m biodiversity lookup radius
  window.L.circle([lat, lon], {
    radius: 300,
    color: '#0284c7',
    weight: 1.4,
    dashArray: '5, 5',
    fillColor: '#0284c7',
    fillOpacity: 0.06,
    interactive: false,
  }).addTo(state.focusRingLayer);

  // In Zone B on official buoy sites, REO mandates diving within a 50m radius of the mooring buoy
  if (effectiveZone === 'B' && kind === 'sito_immersione') {
    window.L.circle([lat, lon], {
      radius: 50,
      color: '#15803d',
      weight: 2,
      fillColor: '#16a34a',
      fillOpacity: 0.18,
      interactive: false,
    }).addTo(state.focusRingLayer);
  }

  window.L.circleMarker([lat, lon], {
    radius: 10,
    color: '#1e1d1b',
    weight: 2.4,
    fillOpacity: 0,
    interactive: false,
  }).addTo(state.focusRingLayer);
}

function renderHeroAndProfileStats(payload) {
  const st = payload.stats || {};
  document.getElementById('stat-total-sites').textContent = fmtInt(st.total_dive_records);
  document.getElementById('stat-buoys').textContent = `${fmtInt(st.official_buoy_sites)} + ${fmtInt(st.boundary_buoys)}`;
  document.getElementById('stat-obs').textContent = fmtInt(st.biodiversity_observations);
  document.getElementById('stat-centers').textContent = fmtInt(st.authorized_diving_centers);

  const pInfo = payload.profile_info || {};
  const strip = document.getElementById('profile-rule-strip');
  strip.replaceChildren(
    el('strong', { textContent: `${pInfo.label} (${pInfo.norm_ref}): ` }),
    document.createTextNode(`${pInfo.operational_rules} · `),
    el('span', { className: 'ink', textContent: pInfo.tariff_summary || '' })
  );

  document.getElementById('table-profile-label').textContent = pInfo.label || '';
  document.getElementById('sites-shown-count').textContent = fmtInt(st.filtered_count);
  document.getElementById('sites-total-count').textContent = fmtInt(st.total_dive_records);

  const byV = st.by_verdict_for_profile || {};
  document.getElementById('count-allowed').textContent = fmtInt(byV.allowed);
  document.getElementById('count-caution').textContent = fmtInt(byV.caution);
  document.getElementById('count-forbidden').textContent = fmtInt(byV.forbidden);
}

function renderBriefingForSite(site) {
  if (!site) return;
  state.pointOverride = null;

  const v = site.verdict || {};
  const banner = document.getElementById('briefing-verdict');
  banner.setAttribute('data-state', v.state || 'caution');

  const badge = document.getElementById('briefing-badge');
  badge.textContent = v.badge || 'VERIFICA';
  badge.style.background = VERDICT_COLORS[v.state] || '#5c6b54';

  document.getElementById('briefing-zone-code').textContent = `${site.zone_code} · ${site.borgo}`;
  document.getElementById('briefing-site-name').textContent = site.name;
  document.getElementById('briefing-verdict-title').textContent = v.title || '';
  document.getElementById('briefing-verdict-detail').textContent = v.detail || '';

  const specs = [
    ['Tipologia punto', site.kind_label],
    ['Coordinate gavitello / punto', `${site.lat.toFixed(5)}° N, ${site.lon.toFixed(5)}° E`],
    ['Fascia batimetrica indicativa', site.depth_range || '10–35 m'],
    ['Corrispettivo e titolo richiesto', v.cost_note || 'Secondo tariffario AMP'],
    [
      'Raggio operativo e ormeggio',
      site.effective_zone === 'B' && site.kind === 'sito_immersione'
        ? 'Cerchio di 50 m attorno al gavitello · Vietato ancoraggio libero'
        : (site.sea_rules?.ormeggio || 'Rispettare perimetrazione AMP'),
    ],
  ];

  const specsUl = document.getElementById('briefing-specs');
  specsUl.replaceChildren(...specs.map(([k, val]) =>
    el('li', {}, [
      el('span', { className: 'rows__name', textContent: k }),
      el('span', { className: 'rows__value t-small ink', style: 'max-width:28ch;white-space:normal;', textContent: val }),
    ])
  ));

  const bio = site.biodiversity || {};
  const hsSummary = document.getElementById('briefing-hotspot-summary');
  const obsCount = bio.observations_within_350m || bio.nearest_hotspot_count || 0;
  hsSummary.textContent =
    `Cella biologica più vicina a ${bio.nearest_hotspot_distance_m} m (${fmtInt(obsCount)} rilievi censiti nel settore).` +
    (site.monograph_excerpt ? ` Morfologia fondale: ${site.monograph_excerpt}` : '');

  const spList = document.getElementById('briefing-species-list');
  const species = bio.observed_species || [];
  if (species.length) {
    spList.replaceChildren(...species.map(sp =>
      el('li', {}, [
        el('span', { className: 'rows__name' }, [
          el('a', {
            href: sp.url,
            target: '_blank',
            rel: 'noopener noreferrer',
            className: 'row-btn',
            textContent: sp.common_name,
          }),
          ' ',
          el('em', { className: 't-small muted', textContent: `(${sp.scientific_name})` }),
        ]),
        el('span', { className: 'rows__value tag-inline tag-mare', textContent: `${sp.distance_m} m` }),
        sp.note ? el('p', { className: 't-small muted', textContent: sp.note }) : null,
      ])
    ));
  } else {
    const fallbackLabels = (bio.nearest_hotspot_labels || []).join(' · ') || 'Comunità coralligena e prateria costiera';
    spList.replaceChildren(
      el('li', {}, [
        el('span', { className: 'rows__name', textContent: 'Stazione di monitoraggio biologico AMP' }),
        el('span', { className: 'rows__value tag-inline tag-mare', textContent: `${fmtInt(bio.nearest_hotspot_count)} rilievi` }),
        el('p', { className: 't-small muted', textContent: `Unità censita: ${fallbackLabels}` }),
      ])
    );
  }

  const offLink = document.getElementById('briefing-official-link');
  offLink.href = site.official_url || 'https://www.portofinoamp.it';
  offLink.textContent = site.monograph_title ? `Scheda: ${site.monograph_title}` : 'Scheda ufficiale AMP';

  const aspimLink = document.getElementById('briefing-aspim-link');
  aspimLink.href = site.aspim_url || 'http://www.specieaspim.it/aspim/mappa/portofino';

  drawFocusRings(site.lat, site.lon, site.effective_zone, site.kind);
}

function renderBriefingForPointCheck(pc) {
  if (!pc) return;
  const v = pc.verdict || {};
  const cls = pc.classification || {};
  const banner = document.getElementById('briefing-verdict');
  banner.setAttribute('data-state', v.state || 'caution');

  const badge = document.getElementById('briefing-badge');
  badge.textContent = v.badge || 'PUNTO MARE';
  badge.style.background = VERDICT_COLORS[v.state] || '#5c6b54';

  document.getElementById('briefing-zone-code').textContent = cls.code || 'VERIFICA COORDINATE';
  document.getElementById('briefing-site-name').textContent = cls.in_diving_ban_150m
    ? 'Tratto interdetto Punta Cannette – Scogli Grossi (0–150 m)'
    : (cls.name || 'Punto selezionato in mare');
  document.getElementById('briefing-verdict-title').textContent = v.title || '';
  document.getElementById('briefing-verdict-detail').textContent = v.detail || '';

  const nb = pc.nearest_official_buoy;
  const specs = [
    ['Coordinate verificate', `${pc.lat.toFixed(5)}° N, ${pc.lon.toFixed(5)}° E`],
    ['Fascia interdizione 150 m Camogli', cls.in_diving_ban_150m ? 'DENTRO FASCIA VIETATA (BAN_SUB)' : 'Fuori dalla fascia interdetta 150 m'],
    ['Regola immersioni REO', cls.rules?.immersioni || ''],
    ['Navigazione mezzi appoggio', cls.rules?.navigazione || ''],
    [
      'Gavitello sub più vicino',
      nb ? `${nb.name} (${nb.borgo}) a ${nb.distance_m} m (${nb.distance_nm} NM)` : 'n.d.',
    ],
  ];

  document.getElementById('briefing-specs').replaceChildren(...specs.map(([k, val]) =>
    el('li', {}, [
      el('span', { className: 'rows__name', textContent: k }),
      el('span', { className: 'rows__value t-small ink', style: 'max-width:28ch;white-space:normal;', textContent: val }),
    ])
  ));

  document.getElementById('briefing-hotspot-summary').textContent =
    'Verifica puntuale con poligoni ministeriali D.M. 26/04/1999 e fascia costiera interdetta 150 m.';

  const spList = document.getElementById('briefing-species-list');
  if (nb) {
    const jumpBtn = el('button', {
      type: 'button',
      className: 'row-btn',
      textContent: `Apri briefing gavitello più vicino: ${nb.name}`,
    });
    jumpBtn.addEventListener('click', () => selectSiteById(nb.id, true));
    spList.replaceChildren(
      el('li', {}, [
        el('span', { className: 'rows__name' }, [jumpBtn]),
        el('span', { className: 'rows__value tag-inline tag-mare', textContent: `${nb.distance_m} m` }),
        el('p', { className: 't-small muted', textContent: `Settore ${nb.borgo} · Clicca per vedere specie osservate e batimetria.` }),
      ])
    );
  }

  document.getElementById('briefing-official-link').href = cls.url || 'https://www.portofinoamp.it';
  document.getElementById('briefing-official-link').textContent = 'Regolamento zonazione AMP';

  drawFocusRings(pc.lat, pc.lon, cls.zone, 'punto_libero');
}

function renderSitesTable(payload) {
  const tbody = document.getElementById('sites-tbody');
  const sites = payload.sites || [];

  if (!sites.length) {
    tbody.replaceChildren(
      el('tr', {}, [
        el('th', { scope: 'row', textContent: 'Nessun sito corrisponde ai filtri impostati.' }),
        el('td', { colspan: '5', textContent: 'Usa "Mostra tutti i 65 punti" oppure seleziona Tutte le Zone.' }),
      ])
    );
    return;
  }

  tbody.replaceChildren(...sites.map(s => {
    const btn = el('button', { type: 'button', className: 'row-btn', textContent: s.name });
    btn.addEventListener('click', () => {
      selectSiteById(s.id, true);
      document.getElementById('console')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    const vState = s.verdict?.state || 'caution';
    const tagClass = vState === 'allowed' ? 'tag-terra' : (vState === 'forbidden' ? 'tag-warn' : 'tag-mare');
    const obsCount = s.biodiversity?.observations_within_350m || s.biodiversity?.nearest_hotspot_count || 0;

    return el('tr', {}, [
      el('th', { scope: 'row' }, [
        btn,
        s.notes ? el('div', { className: 't-small muted', style: 'margin-top:2px;', textContent: s.notes.slice(0, 95) }) : null,
      ]),
      el('td', { 'data-label': 'Settore' }, [
        el('span', { textContent: `${s.borgo} · ` }),
        el('span', { className: 'muted', textContent: s.kind_label }),
      ]),
      el('td', { 'data-label': 'Zona REO' }, [
        el('span', { className: 'tag-inline', textContent: `Zona ${s.effective_zone}` }),
      ]),
      el('td', { 'data-label': 'Esito profilo' }, [
        el('span', { className: `tag-inline ${tagClass}`, textContent: s.verdict?.badge || '' }),
      ]),
      el('td', { 'data-label': 'Coordinate', className: 'num mono', textContent: `${s.lat.toFixed(4)}°N, ${s.lon.toFixed(4)}°E` }),
      el('td', { 'data-label': 'Cella bio / Prof.', className: 'num', textContent: `${fmtInt(obsCount)} oss. · ${s.depth_range}` }),
    ]);
  }));
}

function renderActsAndCenters(payload) {
  const acts = payload.official_acts || [];
  document.getElementById('acts-count').textContent = fmtInt(acts.length);

  document.getElementById('acts-tbody').replaceChildren(...acts.map(act => {
    const btn = el('button', { type: 'button', className: 'row-btn', textContent: act.title });
    btn.addEventListener('click', () => openActDialog(act));

    const badges = [el('span', { textContent: act.category_label || act.doc_kind })];
    if (act.ocr_used) {
      badges.push(' ', el('span', { className: 'tag-inline tag-warn', textContent: 'OCR' }));
    }

    return el('tr', {}, [
      el('th', { scope: 'row' }, [
        btn,
        act.excerpt ? el('div', { className: 't-small muted', style: 'margin-top:2px;', textContent: act.excerpt.slice(0, 110) + '…' }) : null,
      ]),
      el('td', { 'data-label': 'Categoria' }, badges),
      el('td', { 'data-label': 'Anno', className: 'num', textContent: act.year ? String(act.year) : 'n.d.' }),
      el('td', { 'data-label': 'Fonte' }, [
        el('a', {
          href: act.url,
          target: '_blank',
          rel: 'noopener noreferrer',
          className: 'link',
          textContent: 'Apri PDF/Atto',
        }),
      ]),
    ]);
  }));

  const centers = payload.diving_centers || [];
  document.getElementById('centers-list').replaceChildren(...centers.map(c =>
    el('li', {}, [
      el('span', { className: 'rows__name' }, [
        el('a', {
          href: c.website,
          target: '_blank',
          rel: 'noopener noreferrer',
          className: 'row-btn',
          textContent: c.name,
        }),
      ]),
      el('span', { className: 'rows__value tag-inline tag-mare', textContent: c.municipality }),
      el('p', { className: 't-small muted tabular', textContent: `${c.address} · Tel. ${c.phone}` }),
    ])
  ));
}

function selectSiteById(siteId, panMap = false) {
  if (!state.payload) return;
  const allSites = state.payload.sites.length ? state.payload.sites : [];
  let found = allSites.find(s => s.id === siteId);
  if (!found && state.payload.all_sites_map) {
    // If clicked a dimmed marker outside current filter, reset zone/borgo filter to load full record
    loadData({ keepSiteId: siteId, resetZoneBorgo: true });
    return;
  }
  if (!found) return;

  state.selectedSiteId = found.id;
  renderBriefingForSite(found);
  renderMapMarkers(state.payload);

  if (panMap && state.map) {
    state.map.setView([found.lat, found.lon], 15);
  }
}

async function runPointCheck(lat, lon, customZoom = null) {
  const profile = document.getElementById('sel-profile').value;
  const zone = document.getElementById('sel-zone').value;
  const borgo = document.getElementById('sel-borgo').value;
  const q = document.getElementById('inp-q').value.trim();

  const params = new URLSearchParams({
    profile,
    zone,
    borgo,
    q,
    lat: lat.toFixed(5),
    lon: lon.toFixed(5),
  });

  const res = await fetch(`../api/team/02?${params}`);
  const data = await res.json();
  state.payload = data;
  state.pointOverride = data.point_check;

  renderHeroAndProfileStats(data);
  renderMapZonesAndHotspots(data);
  renderMapMarkers(data);
  renderSitesTable(data);

  if (data.point_check) {
    renderBriefingForPointCheck(data.point_check);
    if (state.map) {
      state.map.setView([lat, lon], customZoom || Math.max(state.map.getZoom(), 14));
    }
    document.getElementById('map-status-line').textContent =
      `Test coordinate mare (${lat.toFixed(4)}°N, ${lon.toFixed(4)}°E): ${data.point_check.verdict.badge}`;
  }
}

async function loadData(opts = {}) {
  if (opts.resetZoneBorgo) {
    document.getElementById('sel-zone').value = 'all';
    document.getElementById('sel-borgo').value = 'all';
    document.getElementById('inp-q').value = '';
  }

  const profile = document.getElementById('sel-profile').value;
  const zone = document.getElementById('sel-zone').value;
  const borgo = document.getElementById('sel-borgo').value;
  const q = document.getElementById('inp-q').value.trim();

  const params = new URLSearchParams({ profile, zone, borgo, q });
  const res = await fetch(`../api/team/02?${params}`);
  const data = await res.json();
  state.payload = data;

  renderHeroAndProfileStats(data);
  renderMapZonesAndHotspots(data);
  renderSitesTable(data);
  renderActsAndCenters(data);

  const sites = data.sites || [];
  let target = null;
  if (opts.keepSiteId) {
    target = sites.find(s => s.id === opts.keepSiteId) || null;
  }
  if (!target && state.selectedSiteId) {
    target = sites.find(s => s.id === state.selectedSiteId) || null;
  }
  if (!target && sites.length) {
    // Default to iconic Secca dell'Isuela (#61) if available, otherwise first filtered site
    target = sites.find(s => s.id === 61) || sites[0];
  }

  if (target) {
    state.selectedSiteId = target.id;
    renderBriefingForSite(target);
    if (opts.panToTarget && state.map) {
      state.map.setView([target.lat, target.lon], 15);
    }
  }
  renderMapMarkers(data);
}

function bindPresets() {
  const buttons = document.querySelectorAll('[data-preset]');
  const setActive = activeBtn => {
    buttons.forEach(b => b.setAttribute('aria-pressed', String(b === activeBtn)));
  };

  buttons.forEach(btn => {
    btn.addEventListener('click', async () => {
      setActive(btn);
      const code = btn.dataset.preset;
      const selProfile = document.getElementById('sel-profile');
      const selZone = document.getElementById('sel-zone');
      const selBorgo = document.getElementById('sel-borgo');
      const inpQ = document.getElementById('inp-q');

      if (code === 'isuela') {
        selProfile.value = 'diving_autorizzato';
        selZone.value = 'all';
        selBorgo.value = 'all';
        inpQ.value = '';
        await loadData({ keepSiteId: 61, panToTarget: true });
      } else if (code === 'cristo_privato') {
        selProfile.value = 'individuale_ospite';
        selZone.value = 'B';
        selBorgo.value = 'San Fruttuoso';
        inpQ.value = '';
        await loadData({ keepSiteId: 55, panToTarget: true });
      } else if (code === 'ban_150m') {
        selProfile.value = 'diving_autorizzato';
        selZone.value = 'C';
        selBorgo.value = 'all';
        inpQ.value = '';
        await runPointCheck(44.3382, 9.1531, 15);
      } else if (code === 'cala_oro') {
        selProfile.value = 'individuale_residente';
        selZone.value = 'A';
        selBorgo.value = 'all';
        inpQ.value = '';
        await loadData({ keepSiteId: 38, panToTarget: true });
      } else if (code === 'paraggi_c') {
        selProfile.value = 'individuale_ospite';
        selZone.value = 'C';
        selBorgo.value = 'Portofino';
        inpQ.value = '';
        await loadData({ keepSiteId: 3, panToTarget: true });
      } else if (code === 'notturna') {
        selProfile.value = 'snorkeling_notturna';
        selZone.value = 'all';
        selBorgo.value = 'all';
        inpQ.value = '';
        await loadData({ keepSiteId: 45, panToTarget: true });
      }
    });
  });
}

function init() {
  initDialog();
  ensureMap();
  bindPresets();

  const form = document.getElementById('dive-filter-form');
  form.addEventListener('submit', ev => {
    ev.preventDefault();
    loadData();
  });

  ['sel-profile', 'sel-zone', 'sel-borgo'].forEach(id => {
    document.getElementById(id).addEventListener('change', () => {
      if (state.pointOverride && id === 'sel-profile') {
        runPointCheck(state.pointOverride.lat, state.pointOverride.lon);
      } else {
        loadData();
      }
    });
  });

  let debounceTimer = null;
  document.getElementById('inp-q').addEventListener('input', () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => loadData(), 220);
  });

  document.getElementById('btn-reset-filters').addEventListener('click', () => {
    document.getElementById('sel-zone').value = 'all';
    document.getElementById('sel-borgo').value = 'all';
    document.getElementById('inp-q').value = '';
    loadData();
  });

  document.getElementById('btn-fit-amp').addEventListener('click', () => {
    if (state.map) state.map.setView([44.3155, 9.1795], 13);
  });

  loadData({ keepSiteId: 61 });
}

init();
