// Squadra 01 — Bussola Nautica & Geofencing D.M. 26/04/1999
// Frontend zero-mockup collegato a /api/team/01 e ../data/map_bundle.json.

const state = {
  lat: 44.3118,
  lon: 9.1752,
  lengthM: 9.0,
  propulsion: 'motore_eco',
  preset: 'rada-san-fruttuoso',
  q: '',
  map: null,
  mapData: null,
  vesselMarker: null,
  rangeCircle: null,
  layers: {},
  baseTiles: {},
  latestPayload: null,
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
const fmtDec = (n, digits = 2) =>
  Number(n || 0).toLocaleString('it-IT', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

function stateTagClass(verdictState) {
  if (verdictState === 'allowed') return 'tag-inline tag-terra';
  if (verdictState === 'caution') return 'tag-inline tag-warn';
  return 'tag-inline';
}

function stateInlineStyle(verdictState) {
  if (verdictState === 'forbidden') {
    return 'border-color: color-mix(in oklab, #b91c1c 55%, transparent); color: #7f1d1d; background: color-mix(in oklab, #dc2626 12%, var(--bg));';
  }
  return null;
}

function markerColorsForState(verdictState) {
  if (verdictState === 'forbidden') return { stroke: '#991b1b', fill: '#ef4444' };
  if (verdictState === 'caution') return { stroke: '#92400e', fill: '#f59e0b' };
  return { stroke: '#166534', fill: '#22c55e' };
}

function initDialog() {
  const dialog = document.getElementById('detail-dialog');
  const closeBtn = document.getElementById('btn-dialog-close');
  if (!dialog) return;

  closeBtn?.addEventListener('click', () => dialog.close());

  if (!('closedBy' in HTMLDialogElement.prototype)) {
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) dialog.close();
    });
  }
}

function openActDialog(act) {
  const dialog = document.getElementById('detail-dialog');
  if (!dialog) return;

  document.getElementById('dialog-title').textContent = act.title || 'Atto ufficiale AMP';

  const badges = [
    el('span', { className: 'tag-inline tag-mare', textContent: act.ente_label || 'Consorzio AMP' }),
    ' ',
    el('span', { className: 'tag-inline', textContent: act.category_label || act.doc_kind || 'Documento' }),
  ];
  if (act.ocr_used) {
    badges.push(
      ' ',
      el('span', {
        className: 'tag-inline tag-warn',
        textContent: `Scansione sbloccata OCR (${act.page_count || 1} pag.)`,
      })
    );
  }

  const metaBits = [];
  if (act.year) metaBits.push(`Anno ${act.year}`);
  if (act.act_ref) metaBits.push(act.act_ref);
  if (act.max_euro > 0) metaBits.push(`Importo max rilevato € ${fmtDec(act.max_euro, 2)}`);
  if (act.cigs) metaBits.push(`CIG ${act.cigs}`);

  const body = document.getElementById('dialog-body');
  body.replaceChildren(
    el('p', {}, badges),
    metaBits.length ? el('p', { className: 't-small muted tabular', textContent: metaBits.join(' · ') }) : null,
    el('div', {
      className: 'dialog-excerpt',
      textContent: act.excerpt || 'Testo indicizzato nel database pubblico Portofino Mare e Terra.',
    }),
    act.url
      ? el('div', { className: 'btn-row' }, [
          el('a', {
            href: act.url,
            target: '_blank',
            rel: 'noopener noreferrer',
            className: 'btn btn--primary',
            textContent: 'Apri documento originale AMP',
          }),
        ])
      : null
  );

  dialog.showModal();
}

async function initMap() {
  if (!window.L) return;
  const mapEl = document.getElementById('nautical-map');
  if (!mapEl) return;

  const map = window.L.map('nautical-map', {
    center: [44.3155, 9.1815],
    zoom: 13,
    scrollWheelZoom: false,
  });
  state.map = map;

  const seaTopo = window.L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    {
      maxZoom: 19,
      attribution: 'Tiles &copy; Esri · Zonazione D.M. 26/04/1999',
    }
  );
  const sat = window.L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    {
      maxZoom: 18,
      attribution: 'Tiles &copy; Esri, Maxar',
    }
  );
  seaTopo.addTo(map);
  state.baseTiles = { sea: seaTopo, sat };

  const zonesGroup = window.L.layerGroup().addTo(map);
  const mooringsGroup = window.L.layerGroup().addTo(map);
  const buoysGroup = window.L.layerGroup().addTo(map);
  state.layers = { zonesGroup, mooringsGroup, buoysGroup };

  try {
    const res = await fetch('../data/map_bundle.json');
    if (res.ok) {
      const mb = await res.json();
      state.mapData = mb;

      for (const z of mb.zones || []) {
        const latlngs = (z.coords || []).map(([lon, lat]) => [lat, lon]);
        const isBan = z.zone === 'BAN_SUB';
        const poly = window.L.polygon(latlngs, {
          color: z.color || '#0284c7',
          weight: isBan ? 2.2 : 2.4,
          dashArray: isBan ? '6, 5' : null,
          fillColor: z.color || '#0284c7',
          fillOpacity: z.zone === 'A' ? 0.36 : isBan ? 0.28 : 0.17,
        });
        poly.on('click', ev => {
          window.L.DomEvent.stopPropagation(ev);
          selectMapCoordinates(ev.latlng.lat, ev.latlng.lng);
        });
        poly.addTo(zonesGroup);
      }

      for (const d of mb.dive_sites || []) {
        if (d.kind !== 'boa_delimitazione' && d.kind !== 'sito_immersione') continue;
        const isPerimeter = d.kind === 'boa_delimitazione';
        const marker = window.L.circleMarker([d.lat, d.lon], {
          radius: isPerimeter ? 6.5 : 5,
          color: '#1e1d1b',
          weight: 1.3,
          fillColor: isPerimeter ? '#eab308' : '#0284c7',
          fillOpacity: 0.92,
        });
        const askBtn = el('button', {
          type: 'button',
          className: 'row-btn',
          style: 'margin-top:6px;font-size:12px;',
          textContent: 'Verifica norme su queste coordinate',
        });
        askBtn.addEventListener('click', () => {
          map.closePopup();
          selectMapCoordinates(d.lat, d.lon);
        });
        marker.bindPopup(
          el('div', { style: 'font-size:13px;max-width:250px;line-height:1.4;' }, [
            el('strong', { textContent: d.name }),
            el('div', {
              style: 'color:#625f5b;',
              textContent: `${isPerimeter ? 'Boa luminosa di confine' : 'Gavitello sito sub'} · Zona ${d.zone} (${d.borgo})`,
            }),
            d.notes ? el('div', { style: 'margin-top:4px;', textContent: d.notes }) : null,
            askBtn,
          ])
        );
        marker.addTo(buoysGroup);
      }
    }
  } catch (_err) {
    // La mappa funziona comunque anche se il bundle statico ritarda
  }

  map.on('click', ev => {
    selectMapCoordinates(ev.latlng.lat, ev.latlng.lng);
  });

  document.querySelectorAll('[data-map-base]').forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.mapBase;
      document.querySelectorAll('[data-map-base]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      if (mode === 'sat') {
        map.removeLayer(seaTopo);
        sat.addTo(map);
      } else {
        map.removeLayer(sat);
        seaTopo.addTo(map);
      }
    });
  });

  document.getElementById('btn-map-reset')?.addEventListener('click', () => {
    map.setView([44.3155, 9.1815], 13);
  });

  const bindToggle = (id, group) => {
    document.getElementById(id)?.addEventListener('change', e => {
      if (e.currentTarget.checked) group.addTo(map);
      else map.removeLayer(group);
    });
  };
  bindToggle('chk-zones', zonesGroup);
  bindToggle('chk-moorings', mooringsGroup);
  bindToggle('chk-buoys', buoysGroup);
}

function updateMooringMarkers(mooringFields) {
  if (!state.map || !state.layers.mooringsGroup) return;
  const grp = state.layers.mooringsGroup;
  grp.clearLayers();

  for (const mf of mooringFields || []) {
    const ok = Boolean(mf.eligible_for_vessel);
    const marker = window.L.circleMarker([mf.lat, mf.lon], {
      radius: 7.5,
      color: '#1e1d1b',
      weight: 1.5,
      fillColor: ok ? '#15803d' : '#dc2626',
      fillOpacity: 0.9,
    });
    const jumpBtn = el('button', {
      type: 'button',
      className: 'row-btn',
      style: 'margin-top:6px;font-size:12px;',
      textContent: 'Sposta punto nave sul campo boe',
    });
    jumpBtn.addEventListener('click', () => {
      state.map.closePopup();
      selectMapCoordinates(mf.lat, mf.lon, 15);
    });
    marker.bindPopup(
      el('div', { style: 'font-size:13px;max-width:260px;line-height:1.4;' }, [
        el('strong', { textContent: mf.name }),
        el('div', {
          style: `font-weight:600;margin-top:2px;color:${ok ? '#15803d' : '#b91c1c'};`,
          textContent: mf.eligibility_label,
        }),
        el('div', {
          style: 'color:#625f5b;margin-top:3px;',
          textContent: `Zona ${mf.zone} · ${mf.buoys_count} gavitelli · Dist. ${fmtDec(mf.distance_nm)} NM (${mf.distance_m} m)`,
        }),
        el('div', { style: 'margin-top:4px;', textContent: mf.vessel_rule }),
        jumpBtn,
      ])
    );
    marker.addTo(grp);
  }
}

function updateVesselPinOnMap(data, zoomLevel = null) {
  if (!state.map || !window.L) return;
  const { lat, lon, length_m } = data.query;
  const overall = data.overall_verdict || {};
  const colors = markerColorsForState(overall.state);

  if (state.vesselMarker) state.map.removeLayer(state.vesselMarker);
  if (state.rangeCircle) state.map.removeLayer(state.rangeCircle);

  state.rangeCircle = window.L.circle([lat, lon], {
    radius: 150,
    color: colors.stroke,
    weight: 1.2,
    dashArray: '4, 4',
    fillColor: colors.fill,
    fillOpacity: 0.08,
    interactive: false,
  }).addTo(state.map);

  state.vesselMarker = window.L.circleMarker([lat, lon], {
    radius: 9.5,
    color: '#ffffff',
    weight: 2.5,
    fillColor: colors.fill,
    fillOpacity: 1,
  }).addTo(state.map);

  state.vesselMarker
    .bindPopup(
      el('div', { style: 'font-size:13px;max-width:270px;line-height:1.4;' }, [
        el('strong', { textContent: overall.badge || data.classification?.code || 'Punto nave' }),
        el('div', {
          style: 'color:#625f5b;margin-top:2px;',
          textContent: `${lat.toFixed(4)}° N, ${lon.toFixed(4)}° E · Scafo ${fmtDec(length_m, 1)} m`,
        }),
        el('div', { style: 'margin-top:5px;font-weight:500;', textContent: overall.headline || '' }),
      ])
    )
    .openPopup();

  if (zoomLevel) {
    state.map.setView([lat, lon], zoomLevel);
  } else if (!state.map.getBounds().contains([lat, lon])) {
    state.map.panTo([lat, lon]);
  }
}

function syncControlsFromState() {
  document.getElementById('inp-lat').value = state.lat.toFixed(4);
  document.getElementById('inp-lon').value = state.lon.toFixed(4);
  document.getElementById('inp-length').value = String(state.lengthM);
  document.getElementById('sel-propulsion').value = state.propulsion;

  document.querySelectorAll('[data-preset]').forEach(btn => {
    btn.setAttribute('aria-pressed', String(btn.dataset.preset === state.preset));
  });

  document.querySelectorAll('[data-len]').forEach(btn => {
    const sameLen = Math.abs( parseFloat(btn.dataset.len) - state.lengthM ) < 0.05;
    const reqProp = btn.dataset.prop;
    const sameProp = !reqProp || reqProp === state.propulsion;
    btn.setAttribute('aria-pressed', String(sameLen && sameProp));
  });
}

function renderPresetsIfNeeded(presets) {
  const bar = document.getElementById('preset-bar');
  if (!bar || !Array.isArray(presets) || !presets.length || bar.dataset.hydrated === '1') return;
  bar.dataset.hydrated = '1';

  bar.replaceChildren(
    ...presets.map(p => {
      const btn = el('button', {
        type: 'button',
        className: 'chip-btn',
        'data-preset': p.id,
        'aria-pressed': String(p.id === state.preset),
        title: `${p.sector} — ${p.note}`,
        textContent: `${p.name} · ${p.expected_zone}`,
      });
      btn.addEventListener('click', () => {
        state.preset = p.id;
        state.lat = p.lat;
        state.lon = p.lon;
        syncControlsFromState();
        runCheck({ zoom: p.zoom || 15 });
      });
      return btn;
    })
  );
}

function renderPayload(data, opts = {}) {
  state.latestPayload = data;

  const dm = data.dataset_metrics || {};
  if (dm.zones_polygons) document.getElementById('stat-polygons').textContent = fmtInt(dm.zones_polygons);
  if (dm.perimeter_buoys !== undefined && dm.dive_mooring_buoys !== undefined) {
    document.getElementById('stat-buoys').textContent = fmtInt(dm.perimeter_buoys + dm.dive_mooring_buoys);
  }
  if (dm.amp_acts_indexed) document.getElementById('stat-acts').textContent = fmtInt(dm.amp_acts_indexed);
  if (dm.ocr_unlocked_pdfs) document.getElementById('stat-ocr').textContent = fmtInt(dm.ocr_unlocked_pdfs);

  renderPresetsIfNeeded(data.presets);

  // Header Zona & coordinate
  const cls = data.classification || {};
  const q = data.query || {};
  const zoneBadge = document.getElementById('res-zone-badge');
  zoneBadge.textContent = cls.code || 'ACQUE ESTERNE';
  zoneBadge.style.background = cls.color || '#5c6b54';

  document.getElementById('res-coords').textContent = `${Number(q.lat).toFixed(4)}° N, ${Number(q.lon).toFixed(4)}° E`;
  document.getElementById('res-reo-ref').textContent = q.reo_reference || 'REO D.M. 01/07/2008';
  document.getElementById('h-verdetto').textContent = cls.name || 'Acque esterne al perimetro AMP';
  document.getElementById('res-zone-sub').textContent =
    cls.subtitle || 'Verifica rispetto alle Ordinanze della Guardia Costiera e al Codice della Navigazione.';

  const normLink = document.getElementById('link-amp-norm');
  if (normLink && cls.url) normLink.href = cls.url;

  // Banner verdetto generale (.verdict-banner allowed / caution / forbidden)
  const ov = data.overall_verdict || {};
  const banner = document.getElementById('overall-banner');
  banner.setAttribute('data-state', ov.state || 'caution');
  document.getElementById('overall-badge').textContent = ov.badge || cls.code || '';
  document.getElementById('overall-headline').textContent = ov.headline || '';
  document.getElementById('overall-detail').textContent = ov.detail || '';

  // KPI scafo + tariffe 2026 + boa più vicina
  const vessel = data.vessel || {};
  document.getElementById('kpi-vessel-label').textContent = `${fmtDec(q.length_m, 1)} m LFT`;
  document.getElementById('kpi-vessel-note').textContent = vessel.label || 'Categoria unità';

  const tar = data.tariff_2026 || {};
  if (tar.applicable) {
    document.getElementById('kpi-tariff-daily').textContent = `€ ${fmtInt(tar.daily_euro)} / gg`;
    document.getElementById('kpi-tariff-note').textContent = `Tariffa 2026 (${tar.band})`;
    document.getElementById('kpi-tariff-season').textContent = `€ ${fmtInt(tar.season_euro)}`;
  } else if (tar.daily_euro === 0) {
    document.getElementById('kpi-tariff-daily').textContent = '€ 0 (fuori AMP)';
    document.getElementById('kpi-tariff-note').textContent = 'Nessun gavitello Consorzio';
    document.getElementById('kpi-tariff-season').textContent = 'Non dovuto';
  } else {
    document.getElementById('kpi-tariff-daily').textContent = 'Vietato';
    document.getElementById('kpi-tariff-note').textContent = cls.zone === 'A' ? 'Riserva Integrale Zona A' : 'Oltre limite 24,0 m LFT';
    document.getElementById('kpi-tariff-season').textContent = 'Non ammesso';
  }

  const nb = data.nearest_perimeter_buoy;
  if (nb) {
    document.getElementById('kpi-buoy-dist').textContent = `${fmtDec(nb.distance_nm)} NM`;
    document.getElementById('kpi-buoy-name').textContent = `${nb.name} (${nb.distance_m} m · ${nb.bearing_cardinal})`;
  }

  // 5 voci verdetto in .rows
  const verdictsList = document.getElementById('verdicts-list');
  verdictsList.replaceChildren(
    ...(data.verdicts || []).map(v => {
      const badgeAttrs = {
        className: stateTagClass(v.state),
        textContent: v.status_label,
      };
      const inlineSt = stateInlineStyle(v.state);
      if (inlineSt) badgeAttrs.style = inlineSt;

      return el('li', {}, [
        el('span', { className: 'rows__name', textContent: v.topic }),
        el('span', { className: 'rows__value' }, [el('span', badgeAttrs)]),
        el('p', { className: 't-small', textContent: v.rule }),
      ]);
    })
  );

  // Tabella 5 campi boe
  const mFields = data.mooring_fields || [];
  const okCount = mFields.filter(m => m.eligible_for_vessel).length;
  document.getElementById('mooring-summary').textContent = `${okCount} su ${mFields.length} campi compatibili con scafo da ${fmtDec(q.length_m, 1)} m`;

  document.getElementById('moorings-tbody').replaceChildren(
    ...mFields.map(mf => {
      const jumpBtn = el('button', {
        type: 'button',
        className: 'row-btn',
        textContent: mf.name,
      });
      jumpBtn.addEventListener('click', () => {
        document.getElementById('bussola')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        selectMapCoordinates(mf.lat, mf.lon, 15);
      });

      const ok = Boolean(mf.eligible_for_vessel);
      const statusBadge = el('span', {
        className: ok ? 'tag-inline tag-terra' : 'tag-inline',
        style: ok ? null : stateInlineStyle('forbidden'),
        textContent: mf.eligibility_label,
      });

      return el('tr', {}, [
        el('th', { scope: 'row' }, [jumpBtn]),
        el('td', { 'data-label': 'Zona' }, [el('span', { className: 'tag-inline tag-mare', textContent: `Zona ${mf.zone}` })]),
        el('td', { 'data-label': 'Gavitelli', className: 'num', textContent: fmtInt(mf.buoys_count) }),
        el('td', { 'data-label': 'LFT max', className: 'num', textContent: `<= ${fmtDec(mf.max_length_m, 1)} m` }),
        el('td', {
          'data-label': 'Distanza e Ril.',
          className: 'num',
          textContent: `${fmtDec(mf.distance_nm)} NM (${fmtInt(mf.distance_m)} m · ${mf.bearing_deg}° ${mf.bearing_cardinal})`,
        }),
        el('td', { 'data-label': 'Compatibilità' }, [statusBadge]),
        el('td', { 'data-label': 'Prescrizione', textContent: mf.vessel_rule }),
      ]);
    })
  );

  // Tabella 10 gavitelli / boe più vicini
  const sites = data.nearby_sites || [];
  document.getElementById('sites-tbody').replaceChildren(
    ...sites.map(s => {
      const btn = el('button', { type: 'button', className: 'row-btn', textContent: s.name });
      btn.addEventListener('click', () => {
        document.getElementById('bussola')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        if (state.map) {
          state.map.setView([s.lat, s.lon], 16);
        }
        selectMapCoordinates(s.lat, s.lon, 16);
      });

      const isPerim = s.kind === 'boa_delimitazione';
      return el('tr', {}, [
        el('th', { scope: 'row' }, [btn]),
        el('td', { 'data-label': 'Tipologia' }, [
          el('span', {
            className: isPerim ? 'tag-inline tag-warn' : 'tag-inline tag-mare',
            textContent: `${isPerim ? 'Boa confine' : 'Gavitello sub'} · Zona ${s.zone}`,
          }),
        ]),
        el('td', { 'data-label': 'Settore', textContent: s.borgo || 'Promontorio' }),
        el('td', { 'data-label': 'Miglia (NM)', className: 'num' }, [
          el('strong', { textContent: `${fmtDec(s.distance_nm)} NM` }),
        ]),
        el('td', {
          'data-label': 'Metri e Bussola',
          className: 'num',
          textContent: `${fmtInt(s.distance_m)} m · ${s.bearing_deg}° ${s.bearing_cardinal}`,
        }),
        el('td', { 'data-label': 'Note', textContent: s.notes || `${s.lat.toFixed(4)}° N, ${s.lon.toFixed(4)}° E` }),
      ]);
    })
  );

  // Tabella atti ufficiali REO / campi boe
  const acts = data.official_acts || [];
  document.getElementById('acts-count').textContent = fmtInt(acts.length);
  const resetActsBtn = document.getElementById('btn-acts-reset');
  if (resetActsBtn) resetActsBtn.hidden = !state.q;

  const actsTbody = document.getElementById('acts-tbody');
  if (!acts.length) {
    actsTbody.replaceChildren(
      el('tr', {}, [
        el('th', { scope: 'row', textContent: 'Nessun atto trovato con questo filtro.' }),
        el('td', { colspan: '4', textContent: 'Prova con termini come "ormeggi", "San Fruttuoso", "tariffe" o azzera il filtro.' }),
      ])
    );
  } else {
    actsTbody.replaceChildren(
      ...acts.map(a => {
        const titleBtn = el('button', { type: 'button', className: 'row-btn', textContent: a.title });
        titleBtn.addEventListener('click', () => openActDialog(a));

        const subMeta = [];
        if (a.ocr_used) subMeta.push(`OCR ${a.page_count || 1} pag.`);
        else if (a.page_count > 1) subMeta.push(`${a.page_count} pag.`);

        const refParts = [];
        if (a.act_ref) refParts.push(a.act_ref);
        if (a.max_euro > 0) refParts.push(`€ ${fmtDec(a.max_euro, 2)}`);
        if (a.cigs) refParts.push(`CIG ${a.cigs}`);

        return el('tr', {}, [
          el('th', { scope: 'row' }, [
            titleBtn,
            subMeta.length
              ? el('div', { className: 't-small muted tabular', style: 'margin-top:2px;', textContent: subMeta.join(' · ') })
              : null,
          ]),
          el('td', { 'data-label': 'Categoria' }, [
            el('span', {
              className: a.ocr_used ? 'tag-inline tag-warn' : 'tag-inline tag-mare',
              textContent: a.category_label || a.doc_kind,
            }),
          ]),
          el('td', { 'data-label': 'Anno', className: 'num', textContent: a.year ? String(a.year) : 'n.d.' }),
          el('td', { 'data-label': 'Estremi', className: 'num', textContent: refParts.join(' · ') || 'Atto istituzionale' }),
          el('td', { 'data-label': 'Estratto', textContent: a.excerpt || '' }),
        ]);
      })
    );
  }

  updateMooringMarkers(mFields);
  updateVesselPinOnMap(data, opts.zoom || null);
}

async function runCheck(opts = {}) {
  const params = new URLSearchParams({
    lat: state.lat.toFixed(5),
    lon: state.lon.toFixed(5),
    length_m: String(state.lengthM),
    propulsion: state.propulsion,
  });
  if (state.preset) params.set('preset', state.preset);
  if (state.q) params.set('q', state.q);

  const res = await fetch(`../api/team/01?${params.toString()}`);
  if (!res.ok) return;
  const data = await res.json();
  renderPayload(data, opts);
}

function selectMapCoordinates(lat, lon, zoom = null) {
  state.preset = '';
  state.lat = Math.max(44.24, Math.min(44.4, Number(lat)));
  state.lon = Math.max(9.08, Math.min(9.28, Number(lon)));
  syncControlsFromState();
  runCheck({ zoom });
}

function wireEvents() {
  // Static initial preset buttons before API hydration
  document.querySelectorAll('[data-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.preset = btn.dataset.preset;
      runCheck({ zoom: 15 }).then(() => {
        if (state.latestPayload?.query) {
          state.lat = state.latestPayload.query.lat;
          state.lon = state.latestPayload.query.lon;
          syncControlsFromState();
        }
      });
    });
  });

  // Quick vessel length chips
  document.querySelectorAll('[data-len]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.lengthM = parseFloat(btn.dataset.len);
      if (btn.dataset.prop) state.propulsion = btn.dataset.prop;
      syncControlsFromState();
      runCheck();
    });
  });

  // Main nautical form
  const form = document.getElementById('nautical-form');
  form?.addEventListener('submit', e => {
    e.preventDefault();
    const rawLat = parseFloat(document.getElementById('inp-lat').value);
    const rawLon = parseFloat(document.getElementById('inp-lon').value);
    const rawLen = parseFloat(document.getElementById('inp-length').value);
    if (!Number.isNaN(rawLat)) state.lat = Math.max(44.24, Math.min(44.4, rawLat));
    if (!Number.isNaN(rawLon)) state.lon = Math.max(9.08, Math.min(9.28, rawLon));
    if (!Number.isNaN(rawLen)) state.lengthM = Math.max(2.0, Math.min(60.0, rawLen));
    state.propulsion = document.getElementById('sel-propulsion').value;
    state.preset = '';
    syncControlsFromState();
    runCheck({ zoom: 15 });
  });

  document.getElementById('sel-propulsion')?.addEventListener('change', e => {
    state.propulsion = e.currentTarget.value;
    syncControlsFromState();
    runCheck();
  });

  document.getElementById('inp-length')?.addEventListener('change', e => {
    const v = parseFloat(e.currentTarget.value);
    if (!Number.isNaN(v)) {
      state.lengthM = Math.max(2.0, Math.min(60.0, v));
      syncControlsFromState();
      runCheck();
    }
  });

  // Optional onboard GPS button
  const gpsBtn = document.getElementById('btn-gps');
  gpsBtn?.addEventListener('click', () => {
    if (!navigator.geolocation) {
      gpsBtn.textContent = 'GPS non supportato dal browser';
      return;
    }
    const prev = gpsBtn.textContent;
    gpsBtn.textContent = 'Rilevamento punto GPS...';
    navigator.geolocation.getCurrentPosition(
      pos => {
        gpsBtn.textContent = prev;
        selectMapCoordinates(pos.coords.latitude, pos.coords.longitude, 15);
      },
      () => {
        gpsBtn.textContent = 'Fuori copertura o permesso negato';
        setTimeout(() => {
          gpsBtn.textContent = prev;
        }, 2800);
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  });

  // FTS5 Acts search form
  document.getElementById('acts-search-form')?.addEventListener('submit', e => {
    e.preventDefault();
    state.q = (document.getElementById('inp-acts-q').value || '').trim();
    runCheck();
  });

  document.getElementById('btn-acts-reset')?.addEventListener('click', () => {
    state.q = '';
    document.getElementById('inp-acts-q').value = '';
    runCheck();
  });
}

async function boot() {
  initDialog();
  wireEvents();
  await initMap();
  syncControlsFromState();
  await runCheck({ zoom: 14 });
}

boot();
