// Squadra 03 — Rete Sentieri, Allerte Ordinanze & Ricalcolo Percorsi
// 100% Real Data: /api/team/03 (SQLite trails + archive FTS5) & ../data/map_bundle.json (837 GPS segments).
// Strictly safe DOM construction (document.createElement / textContent).

const state = {
  apiData: null,
  mapBundle: null,
  leafletMap: null,
  baseTiles: {},
  layers: {
    openTrails: null,
    alertTrails: null,
    selectedTrack: null,
    pois: null,
    zones: null,
  },
  selectedTrailId: null,
  selectedTrailDetail: null,
  selectedFeatureCollection: null,
  limit: 50,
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
const fmtKm = n => (n === null || n === undefined || Number(n) <= 0)
  ? 'n.d.'
  : `${Number(n).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} km`;

function slugify(str) {
  return String(str || 'sentiero-portofino')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'sentiero-portofino';
}

function readFiltersFromForm() {
  const hubEl = document.getElementById('flt-hub');
  const diffEl = document.getElementById('flt-difficulty');
  const kmEl = document.getElementById('flt-max-km');
  const statusEl = document.getElementById('flt-status');
  const qEl = document.getElementById('flt-q');
  return {
    hub: hubEl ? hubEl.value : 'all',
    difficulty: diffEl ? diffEl.value : 'all',
    max_km: kmEl ? kmEl.value : '0',
    status: statusEl ? statusEl.value : 'all',
    q: qEl ? qEl.value.trim() : '',
  };
}

function syncHubChips(activeHub) {
  document.querySelectorAll('[data-hub], [data-hub-chip]').forEach(btn => {
    const val = btn.dataset.hub || btn.dataset.hubChip;
    btn.setAttribute('aria-pressed', String(val === activeHub));
  });
}

async function fetchMapBundleOnce() {
  if (state.mapBundle) return state.mapBundle;
  const res = await fetch('../data/map_bundle.json');
  if (!res.ok) throw new Error(`Impossibile caricare map_bundle.json (${res.status})`);
  state.mapBundle = await res.json();
  return state.mapBundle;
}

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

function openActDialog(act) {
  const dialog = document.getElementById('detail-dialog');
  if (!dialog) return;
  document.getElementById('dialog-title').textContent = act.title || 'Atto Ente Parco';
  const meta = [
    act.ente_label || 'Ente Parco di Portofino',
    act.category_label,
    act.municipality ? `Ambito: ${act.municipality}` : null,
    act.year ? `Anno: ${act.year}` : null,
    act.act_ref ? `Estremi: ${act.act_ref}` : null,
    act.cigs ? `CIG: ${act.cigs}` : null,
    act.cups ? `CUP: ${act.cups}` : null,
  ].filter(Boolean).join(' · ');

  const body = document.getElementById('dialog-body');
  body.replaceChildren(
    el('p', { className: 't-small muted tabular', textContent: meta }),
    el('div', {
      className: 'dialog-excerpt',
      textContent: act.snippet || act.excerpt || 'Testo indicizzato nell’archivio ufficiale dell’Ente Parco.',
    }),
    el('div', { className: 'btn-row' }, [
      el('a', {
        href: act.url,
        target: '_blank',
        rel: 'noopener noreferrer',
        className: 'btn btn--primary',
        textContent: 'Apri documento originale sul portale Parco',
      }),
    ])
  );
  dialog.showModal();
}

function initLeafletMap(mb) {
  const mapEl = document.getElementById('trail-leaflet-map');
  if (state.leafletMap || !window.L || !mapEl) return state.leafletMap;

  const map = window.L.map(mapEl.id, {
    center: [44.3245, 9.1815],
    zoom: 13,
    scrollWheelZoom: false,
  });
  state.leafletMap = map;

  const topo = window.L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    { maxZoom: 19, attribution: 'Tiles &copy; Esri' }
  );
  const sat = window.L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    { maxZoom: 18, attribution: 'Tiles &copy; Esri, Maxar' }
  );
  topo.addTo(map);
  state.baseTiles = { topo, sat };

  const zonesGroup = window.L.layerGroup().addTo(map);
  const openGroup = window.L.layerGroup().addTo(map);
  const alertGroup = window.L.layerGroup().addTo(map);
  const poisGroup = window.L.layerGroup();
  const selectedGroup = window.L.layerGroup().addTo(map);

  // 1) Coastal AMP Marine Zones for sea-mountain orientation
  for (const z of (mb.zones || [])) {
    const latlngs = (z.coords || []).map(([lon, lat]) => [lat, lon]);
    if (!latlngs.length) continue;
    const isBan = z.zone === 'BAN_SUB';
    const poly = window.L.polygon(latlngs, {
      color: z.color || '#0284c7',
      weight: 1.6,
      dashArray: isBan ? '5, 5' : null,
      fillColor: z.color || '#0284c7',
      fillOpacity: z.zone === 'A' ? 0.24 : 0.1,
    });
    poly.bindPopup(el('div', { style: 'font-size:13px;max-width:240px;' }, [
      el('strong', { textContent: z.name }),
      el('div', { style: 'color:#625f5b;margin-top:2px;', textContent: z.subtitle || '' }),
    ]));
    poly.addTo(zonesGroup);
  }

  // 2) 837 Real GPS segments: Open (solid green) vs Active Ordinance (dashed amber)
  for (const segObj of (mb.trails || [])) {
    const isAlert = Boolean(segObj.alert);
    const targetGroup = isAlert ? alertGroup : openGroup;
    for (const coords of (segObj.lines || [])) {
      const latlngs = coords.map(([lon, lat]) => [lat, lon]);
      const poly = window.L.polyline(latlngs, {
        color: isAlert ? '#d97706' : '#15803d',
        weight: isAlert ? 4.4 : 2.3,
        dashArray: isAlert ? '8, 6' : null,
        opacity: isAlert ? 0.98 : 0.78,
      });

      const metaLine = [
        segObj.ref ? `Segnavia ${segObj.ref}` : null,
        segObj.diff ? `Grado ${segObj.diff}` : null,
        segObj.km ? fmtKm(segObj.km) : null,
      ].filter(Boolean).join(' · ');

      poly.bindPopup(el('div', { style: 'font-size:13px;max-width:260px;line-height:1.45;' }, [
        el('strong', { textContent: segObj.name || 'Segmento sentieristico GPS' }),
        metaLine ? el('div', { style: 'color:#625f5b;margin-top:2px;', textContent: metaLine }) : null,
        isAlert
          ? el('div', { style: 'color:#b45309;font-weight:600;margin-top:5px;', textContent: segObj.alert })
          : el('div', { style: 'color:#15803d;font-weight:500;margin-top:4px;', textContent: 'Tratto aperto transitabile' }),
        segObj.url
          ? el('div', { style: 'margin-top:5px;' }, [
              el('a', {
                href: segObj.url,
                target: '_blank',
                rel: 'noopener noreferrer',
                style: 'text-decoration:underline;',
                textContent: 'Riferimento catastale OSM',
              }),
            ])
          : null,
      ]));
      poly.addTo(targetGroup);
    }
  }

  // 3) Mountain POIs (763 points)
  for (const p of (mb.pois || [])) {
    const pm = window.L.circleMarker([p.lat, p.lon], {
      radius: 4,
      color: '#333231',
      weight: 1,
      fillColor: '#5c6b54',
      fillOpacity: 0.85,
    });
    pm.bindPopup(el('div', { style: 'font-size:13px;max-width:220px;' }, [
      el('strong', { textContent: p.name || p.cat }),
      el('div', {
        style: 'color:#625f5b;',
        textContent: `${p.cat}${p.elev ? ` · ${p.elev} m s.l.m.` : ''}`,
      }),
    ]));
    pm.addTo(poisGroup);
  }

  state.layers = {
    openTrails: openGroup,
    alertTrails: alertGroup,
    selectedTrack: selectedGroup,
    pois: poisGroup,
    zones: zonesGroup,
  };

  const layerBindings = [
    ['chk-open-trails', openGroup],
    ['chk-alert-trails', alertGroup],
    ['chk-selected-track', selectedGroup],
    ['chk-mountain-pois', poisGroup],
    ['chk-marine-zones', zonesGroup],
  ];
  for (const [chkId, grp] of layerBindings) {
    document.getElementById(chkId)?.addEventListener('change', e => {
      if (e.currentTarget.checked) grp.addTo(map);
      else map.removeLayer(grp);
    });
  }

  document.querySelectorAll('[data-tile-mode], [data-map-base]').forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.tileMode || btn.dataset.mapBase;
      document.querySelectorAll('[data-tile-mode], [data-map-base]').forEach(b => {
        b.setAttribute('aria-pressed', String(b === btn));
      });
      if (mode === 'sat') {
        map.removeLayer(topo);
        sat.addTo(map);
      } else {
        map.removeLayer(sat);
        topo.addTo(map);
      }
    });
  });

  document.getElementById('btn-map-fit-promontorio')?.addEventListener('click', () => {
    map.setView([44.3245, 9.1815], 13);
  });
  document.getElementById('btn-map-focus-bacio')?.addEventListener('click', () => {
    map.setView([44.3242, 9.1568], 15);
  });
  document.getElementById('btn-map-focus-niasca')?.addEventListener('click', () => {
    map.setView([44.3088, 9.2125], 16);
  });

  return map;
}

function highlightSelectedGeoJsonOnMap(fc, detail, focusOnMap = false) {
  if (!state.leafletMap || !state.layers.selectedTrack || !fc || !Array.isArray(fc.features)) return;
  const grp = state.layers.selectedTrack;
  grp.clearLayers();

  let bounds = null;
  for (const feat of fc.features) {
    if (!feat.geometry) continue;
    const isClosed = (feat.properties && feat.properties.status === 'alert') || detail?.status === 'alert';
    const gType = feat.geometry.type;

    if (gType === 'LineString' || gType === 'MultiLineString') {
      const multi = gType === 'LineString' ? [feat.geometry.coordinates] : (feat.geometry.coordinates || []);
      for (const seg of multi) {
        const latlngs = seg.map(([lon, lat]) => [lat, lon]);
        if (!latlngs.length) continue;
        window.L.polyline(latlngs, {
          color: '#ffffff',
          weight: 7,
          opacity: 0.88,
        }).addTo(grp);
        const line = window.L.polyline(latlngs, {
          color: isClosed ? '#d97706' : '#1d4ed8',
          weight: 4.5,
          dashArray: isClosed ? '8, 6' : null,
          opacity: 1,
        }).addTo(grp);
        bounds = bounds ? bounds.extend(line.getBounds()) : line.getBounds();
      }
    } else if (gType === 'Point') {
      const [lon, lat] = feat.geometry.coordinates;
      const pt = window.L.circleMarker([lat, lon], {
        radius: 8,
        color: '#ffffff',
        weight: 2.5,
        fillColor: isClosed ? '#d97706' : '#1d4ed8',
        fillOpacity: 0.96,
      }).addTo(grp);
      pt.bindPopup(el('div', { style: 'font-size:13px;max-width:240px;' }, [
        el('strong', { textContent: detail?.name || feat.properties?.name || 'Itinerario selezionato' }),
        feat.properties?.start_point
          ? el('div', { style: 'color:#625f5b;margin-top:2px;', textContent: `Partenza: ${feat.properties.start_point}` })
          : null,
      ]));
      if (!bounds) {
        bounds = window.L.latLngBounds([[lat, lon], [lat, lon]]);
      }
    }
  }

  if (focusOnMap && bounds && bounds.isValid()) {
    state.leafletMap.invalidateSize();
    state.leafletMap.fitBounds(bounds.pad(0.24), { maxZoom: 15 });
  }
}

function renderHeroStats(data) {
  const st = data.stats || {};
  const totEl = document.getElementById('stat-total-trails');
  if (totEl) totEl.textContent = fmtInt(st.total_catalog_trails ?? 560);

  const gpsEl = document.getElementById('stat-gps-segs');
  if (gpsEl) gpsEl.textContent = fmtInt(st.gps_segments_total ?? 837);

  const gpsSub = document.getElementById('stat-gps-sub');
  if (gpsSub) {
    gpsSub.textContent = `${fmtInt(st.gps_segments_open ?? 828)} aperti · ${fmtInt(st.gps_segments_alert ?? 9)} interdetti (${Number(st.gps_network_km ?? 445.2).toLocaleString('it-IT')} km)`;
  }

  const bd = st.by_difficulty || {};
  const diffSplit = document.getElementById('stat-diff-split');
  if (diffSplit) {
    diffSplit.textContent = `${bd.Bassa ?? 134} / ${bd.Media ?? 125} / ${bd.Alta ?? 22}`;
  }

  const poisEl = document.getElementById('stat-pois');
  if (poisEl) poisEl.textContent = fmtInt(st.pois_count ?? 763);

  // Update hub chip counts
  const allChip = document.querySelector('[data-hub="all"]');
  if (allChip) allChip.textContent = `Tutti i nodi (${st.total_catalog_trails ?? 560})`;
  for (const h of (data.available_hubs || [])) {
    const chip = document.querySelector(`[data-hub="${h.id}"]`);
    if (chip) chip.textContent = `${h.id} (${h.trails_count})`;
  }
}

function renderSelectedTrailPanel(detail, fc) {
  state.selectedTrailDetail = detail;
  state.selectedFeatureCollection = fc;
  if (!detail) return;

  state.selectedTrailId = detail.id;
  const isAlert = detail.status === 'alert';

  const badge = document.getElementById('sel-status-badge');
  if (badge) {
    badge.textContent = isAlert ? 'TRATTO CON ORDINANZA' : 'SENTIERO APERTO';
    badge.style.background = isAlert ? '#b45309' : '#15803d';
  }

  let vertexCount = 0;
  for (const f of (fc?.features || [])) {
    if (f.geometry?.type === 'LineString') vertexCount += (f.geometry.coordinates || []).length;
    else if (f.geometry?.type === 'MultiLineString') {
      for (const s of (f.geometry.coordinates || [])) vertexCount += s.length;
    }
  }

  const metaLine = document.getElementById('sel-meta-line');
  if (metaLine) {
    metaLine.textContent = [
      detail.start_point ? `Da ${detail.start_point}` : null,
      fmtKm(detail.distance_km),
      detail.duration ? `Durata ${detail.duration}` : null,
      `Difficoltà ${detail.difficulty}`,
      `${detail.lat?.toFixed(4)}°N, ${detail.lon?.toFixed(4)}°E`,
      vertexCount > 0 ? `${fmtInt(vertexCount)} punti GPS` : null,
    ].filter(Boolean).join(' · ');
  }

  const titleEl = document.getElementById('sel-trail-title');
  if (titleEl) titleEl.textContent = detail.name;

  const descEl = document.getElementById('sel-trail-desc');
  if (descEl) {
    descEl.textContent = detail.cai_label
      ? `${detail.cai_label}. Esportazione pronta in formato standard RFC 7946 .geojson per navigatori outdoor e GIS.`
      : 'Tracciato georeferenziato pronto per esportazione .geojson.';
  }

  const srcLink = document.getElementById('sel-source-link');
  if (srcLink) srcLink.href = detail.url || 'https://www.parcodiportofino.it';

  const alertBox = document.getElementById('selected-alert-box');
  if (alertBox) {
    if (isAlert && detail.status_alert) {
      alertBox.hidden = false;
      const alts = detail.alternatives || [];
      const children = [
        el('strong', { textContent: 'Ordinanza di chiusura attiva su questo itinerario: ' }),
        document.createTextNode(`${detail.status_alert} `),
      ];
      if (alts.length) {
        children.push(el('div', { style: 'margin-top:6px;' }, [
          el('strong', { textContent: 'Ricalcolo immediato su 2 itinerari aperti consigliati: ' }),
          ...alts.flatMap((alt, idx) => {
            const btn = el('button', {
              type: 'button',
              className: 'row-btn',
              textContent: `${alt.name} (${fmtKm(alt.distance_km)}, da ${alt.start_point})`,
            });
            btn.addEventListener('click', () => selectTrailById(alt.id, false));
            return idx === 0 ? [btn] : [document.createTextNode(' oppure '), btn];
          }),
        ]));
      }
      alertBox.replaceChildren(...children);
    } else {
      alertBox.hidden = true;
    }
  }
}

function downloadSelectedGeoJson() {
  const fc = state.selectedFeatureCollection;
  if (!fc) return;
  const tid = state.selectedTrailId || 'traccia';
  const name = state.selectedTrailDetail?.name || fc.name || 'sentiero';
  const jsonStr = JSON.stringify(fc, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/geo+json;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = `portofino-team03-${tid}-${slugify(name)}.geojson`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
}

async function selectTrailById(trailId, jumpToMap = false) {
  state.selectedTrailId = trailId;
  const filters = readFiltersFromForm();
  const params = new URLSearchParams({
    ...filters,
    trail_id: String(trailId),
    limit: String(state.limit),
  });
  const res = await fetch(`../api/team/03?${params}`);
  if (!res.ok) return;
  const data = await res.json();
  renderSelectedTrailPanel(data.selected_trail, data.selected_geojson);
  highlightSelectedGeoJsonOnMap(data.selected_geojson, data.selected_trail, true);
  if (jumpToMap) {
    document.getElementById('mappa-sentieri')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else {
    document.getElementById('selected-trail-bar')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

function renderFilteredTrailsTable(data) {
  const st = data.stats || {};
  const totNode = document.getElementById('flt-count-total');
  const openNode = document.getElementById('flt-count-open');
  const alertNode = document.getElementById('flt-count-alert');
  if (totNode) totNode.textContent = fmtInt(st.filtered_total ?? 0);
  if (openNode) openNode.textContent = fmtInt(st.filtered_open ?? 0);
  if (alertNode) alertNode.textContent = fmtInt(st.filtered_alert ?? 0);

  const tbody = document.getElementById('trails-tbody');
  const rows = data.trails || [];
  if (!rows.length) {
    tbody.replaceChildren(el('tr', {}, [
      el('th', { scope: 'row', textContent: 'Nessun sentiero trovato' }),
      el('td', { colspan: '6', textContent: 'Modifica valico, distanza massima o parole chiave per visualizzare altri itinerari.' }),
    ]));
    return;
  }

  tbody.replaceChildren(...rows.map(r => {
    const isAlert = r.status === 'alert';
    const titleBtn = el('button', {
      type: 'button',
      className: 'row-btn',
      textContent: r.name,
    });
    titleBtn.addEventListener('click', () => selectTrailById(r.id, false));

    const statusChildren = [
      el('span', {
        className: `tag-inline ${isAlert ? 'tag-warn' : 'tag-terra'}`,
        'data-status': isAlert ? 'alert' : 'open',
        textContent: isAlert ? 'Con ordinanza' : 'Aperto',
      }),
    ];

    if (isAlert && r.alternatives && r.alternatives.length) {
      const altLine = el('div', { className: 't-small muted', style: 'margin-top:4px;' }, [
        el('strong', { className: 'ink', textContent: 'Devia su: ' }),
      ]);
      r.alternatives.forEach((alt, idx) => {
        if (idx > 0) altLine.appendChild(document.createTextNode(' · '));
        const b = el('button', {
          type: 'button',
          className: 'row-btn',
          style: 'font-size:var(--t-small);',
          textContent: alt.name,
        });
        b.addEventListener('click', () => selectTrailById(alt.id, false));
        altLine.appendChild(b);
      });
      statusChildren.push(altLine);
    }

    const geoBtn = el('button', {
      type: 'button',
      className: 'chip-btn',
      textContent: 'Scarica .geojson',
    });
    geoBtn.addEventListener('click', async () => {
      await selectTrailById(r.id, false);
      downloadSelectedGeoJson();
    });

    return el('tr', {}, [
      el('th', { scope: 'row' }, [
        titleBtn,
        r.ref_code
          ? el('div', { className: 't-small muted', textContent: `Segnavia CAI/FIE ${r.ref_code}` })
          : null,
      ]),
      el('td', { 'data-label': 'Partenza', textContent: r.start_point || 'Promontorio' }),
      el('td', { 'data-label': 'Distanza', className: 'num tabular', textContent: fmtKm(r.distance_km) }),
      el('td', { 'data-label': 'Durata', className: 'num tabular', textContent: r.duration || 'n.d.' }),
      el('td', { 'data-label': 'Difficoltà', textContent: r.difficulty }),
      el('td', { 'data-label': 'Stato' }, statusChildren),
      el('td', { 'data-label': 'Traccia GPS' }, [geoBtn]),
    ]);
  }));
}

function renderOrdinancesAndReroutes(ordinances = [], closedWithAlts = []) {
  const ordList = document.getElementById('ordinances-summary-list');
  if (ordList) {
    ordList.replaceChildren(...ordinances.map(o =>
      el('li', {}, [
        el('span', { className: 'rows__name', textContent: o.sector }),
        el('span', { className: 'rows__value' }, [
          el('span', {
            className: 'tag-inline tag-warn tabular',
            'data-status': 'alert',
            textContent: `${o.affected_count} itinerari coinvolti`,
          }),
        ]),
        el('p', { className: 't-small muted', textContent: `${o.authority} — ${o.alert_text}` }),
      ])
    ));
  }

  const buildAltNode = alt => {
    if (!alt) return el('span', { className: 'muted', textContent: 'Nessuna alternativa' });
    const btn = el('button', {
      type: 'button',
      className: 'row-btn',
      textContent: alt.name,
    });
    btn.addEventListener('click', () => selectTrailById(alt.id, true));

    return el('div', { className: 'stack-2' }, [
      el('div', {}, [
        el('span', { className: 'tag-inline tag-terra', 'data-status': 'open', textContent: 'Aperto' }),
        ' ',
        btn,
      ]),
      el('div', {
        className: 't-small ink tabular',
        textContent: [
          `Da ${alt.start_point}`,
          fmtKm(alt.distance_km),
          alt.duration || null,
          `Diff. ${alt.difficulty}`,
        ].filter(Boolean).join(' · '),
      }),
      el('div', { className: 't-small muted', textContent: alt.rationale || '' }),
    ]);
  };

  const tbody = document.getElementById('reroute-tbody');
  if (!tbody) return;

  tbody.replaceChildren(...closedWithAlts.map(item => {
    const alts = item.alternatives || [];
    const closedBtn = el('button', {
      type: 'button',
      className: 'row-btn',
      textContent: item.name,
    });
    closedBtn.addEventListener('click', () => selectTrailById(item.id, true));

    return el('tr', {}, [
      el('th', { scope: 'row' }, [
        el('div', { className: 'stack-2' }, [
          el('div', {}, [
            el('span', { className: 'tag-inline tag-warn', 'data-status': 'alert', textContent: 'Chiuso' }),
            ' ',
            closedBtn,
          ]),
          el('p', { className: 't-small muted', style: 'font-weight:400;', textContent: item.status_alert }),
        ]),
      ]),
      el('td', {
        'data-label': 'Partenza e sviluppo',
        className: 'tabular',
        textContent: [
          item.start_point,
          fmtKm(item.distance_km),
          item.duration || null,
          `Diff. ${item.difficulty}`,
        ].filter(Boolean).join(' · '),
      }),
      el('td', { 'data-label': 'Alternativa aperta 1' }, [buildAltNode(alts[0])]),
      el('td', { 'data-label': 'Alternativa aperta 2' }, [buildAltNode(alts[1])]),
    ]);
  }));
}

function renderParcoActsTable(acts = []) {
  const tbody = document.getElementById('parco-acts-tbody');
  if (!tbody) return;

  if (!acts.length) {
    tbody.replaceChildren(el('tr', {}, [
      el('th', { scope: 'row', textContent: 'Nessun provvedimento trovato' }),
      el('td', { colspan: '4', textContent: 'Nessun atto corrispondente nella ricerca corrente.' }),
    ]));
    return;
  }

  tbody.replaceChildren(...acts.map(act => {
    const openModalBtn = el('button', {
      type: 'button',
      className: 'row-btn',
      textContent: act.title,
    });
    openModalBtn.addEventListener('click', () => openActDialog(act));

    const refParts = [
      act.act_ref,
      act.cigs ? `CIG ${act.cigs}` : null,
      act.cups ? `CUP ${act.cups}` : null,
      act.max_euro > 0 ? `€ ${Number(act.max_euro).toLocaleString('it-IT', { minimumFractionDigits: 2 })}` : null,
    ].filter(Boolean).join(' · ');

    return el('tr', {}, [
      el('th', { scope: 'row' }, [
        openModalBtn,
        el('div', { className: 't-small muted', style: 'font-weight:400;margin-top:2px;', textContent: act.category_label }),
      ]),
      el('td', { 'data-label': 'Ambito comunale', textContent: act.municipality || 'Promontorio' }),
      el('td', { 'data-label': 'Estremi / CIG', className: 't-small tabular', textContent: refParts || 'Atto ufficiale' }),
      el('td', { 'data-label': 'Anno', className: 'num tabular', textContent: String(act.year || '–') }),
      el('td', { 'data-label': 'Fonte' }, [
        el('a', {
          href: act.url,
          target: '_blank',
          rel: 'noopener noreferrer',
          className: 'link',
          textContent: 'Apri atto Parco',
        }),
      ]),
    ]);
  }));
}

async function loadAllData(focusHubOnMap = false) {
  const filters = readFiltersFromForm();
  const params = new URLSearchParams({
    ...filters,
    limit: String(state.limit),
  });
  if (state.selectedTrailId) {
    params.set('trail_id', String(state.selectedTrailId));
  }

  const [data, mb] = await Promise.all([
    fetch(`../api/team/03?${params}`).then(r => {
      if (!r.ok) throw new Error(`API /api/team/03 HTTP ${r.status}`);
      return r.json();
    }),
    fetchMapBundleOnce(),
  ]);

  state.apiData = data;
  initLeafletMap(mb);

  renderHeroStats(data);
  renderSelectedTrailPanel(data.selected_trail, data.selected_geojson);
  renderFilteredTrailsTable(data);
  renderOrdinancesAndReroutes(data.active_ordinances || [], data.closed_with_alternatives || []);
  renderParcoActsTable(data.parco_acts || []);
  highlightSelectedGeoJsonOnMap(data.selected_geojson, data.selected_trail, false);

  if (focusHubOnMap && data.hub_focus && state.leafletMap) {
    state.leafletMap.setView([data.hub_focus.lat, data.hub_focus.lon], data.hub_focus.zoom || 13);
  }
}

function bindEvents() {
  const form = document.getElementById('trail-filter-form');
  form?.addEventListener('submit', e => {
    e.preventDefault();
    state.selectedTrailId = null;
    syncHubChips(document.getElementById('flt-hub').value);
    loadAllData(true);
  });

  ['flt-hub', 'flt-difficulty', 'flt-max-km', 'flt-status'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', () => {
      state.selectedTrailId = null;
      if (id === 'flt-hub') syncHubChips(document.getElementById('flt-hub').value);
      loadAllData(id === 'flt-hub');
    });
  });

  document.getElementById('btn-reset-filters')?.addEventListener('click', () => {
    document.getElementById('flt-hub').value = 'all';
    const diffEl = document.getElementById('flt-difficulty');
    if (diffEl) diffEl.value = 'all';
    const kmEl = document.getElementById('flt-max-km');
    if (kmEl) kmEl.value = '0';
    document.getElementById('flt-status').value = 'all';
    document.getElementById('flt-q').value = '';
    state.selectedTrailId = null;
    syncHubChips('all');
    loadAllData(true);
  });

  document.querySelectorAll('[data-hub]').forEach(btn => {
    btn.addEventListener('click', () => {
      const hubVal = btn.dataset.hub || 'all';
      document.getElementById('flt-hub').value = hubVal;
      state.selectedTrailId = null;
      syncHubChips(hubVal);
      loadAllData(true);
    });
  });

  document.getElementById('btn-download-geojson')?.addEventListener('click', downloadSelectedGeoJson);
  document.getElementById('btn-focus-selected-map')?.addEventListener('click', () => {
    if (state.selectedFeatureCollection) {
      document.getElementById('mappa-sentieri')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(() => {
        highlightSelectedGeoJsonOnMap(state.selectedFeatureCollection, state.selectedTrailDetail, true);
      }, 150);
    }
  });
}

(async function boot() {
  initDialogs();
  bindEvents();
  await loadAllData(false);
})();
