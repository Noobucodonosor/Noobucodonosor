// Squadra 06 — Transetto Ecologico Costa–Monte & Atlante Biodiversità
// Safe DOM construction (document.createElement / textContent only, zero raw HTML injection).

const fmtInt = new Intl.NumberFormat('it-IT');
const fmtDec = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
const fmtEuro = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined) continue;
    if (k === 'className') node.className = v;
    else if (k === 'textContent') node.textContent = v;
    else if (k === 'style' && typeof v === 'string') node.setAttribute('style', v);
    else node.setAttribute(k, String(v));
  }
  for (const ch of children) {
    if (typeof ch === 'string') node.appendChild(document.createTextNode(ch));
    else if (ch) node.appendChild(ch);
  }
  return node;
}

const state = {
  zone: 'all',
  group: 'all',
  habitat: 'all',
  q: '',
  mapZone: 'all',
  activeTransectId: 'cala-oro-batterie',
  selectedSpecies: new Map(),
  apiData: null,
  mapBundle: null,
};

let mapInstance = null;
let layerZones = null;
let layerHotspots = null;
let layerTrails = null;
let layerPois = null;
let groupsPopulated = false;

function openDialog(kicker, title, bodyNodes) {
  const dlg = document.getElementById('detail-dialog');
  document.getElementById('dialog-kicker').textContent = kicker;
  document.getElementById('dialog-title').textContent = title;
  const body = document.getElementById('dialog-body');
  body.replaceChildren(...bodyNodes);
  if (typeof dlg.showModal === 'function') dlg.showModal();
}

function zoneTagClass(zone) {
  if (zone === 'A') return 'tag-inline tag-warn';
  if (zone === 'B' || zone === 'C') return 'tag-inline tag-mare';
  return 'tag-inline tag-terra';
}

function thermalColor(count, zone) {
  if (zone === 'A') return '#e11d48';
  if (count >= 350) return '#b91c1c';
  if (count >= 50) return '#d97706';
  if (zone === 'C') return '#0284c7';
  return '#5c6b54';
}

function renderZonation(zb, topSites) {
  if (!zb) return;
  document.getElementById('kpi-obs').textContent = fmtInt.format(zb.total_observations || 9411);
  document.getElementById('kpi-cells').textContent = fmtInt.format(zb.total_cells || 65);

  const zbRow = (zb.by_zone || []).find(z => z.zone === 'B');
  if (zbRow) {
    document.getElementById('kpi-zone-b').textContent = `${fmtDec.format(zbRow.share_pct)}%`;
  }

  document.getElementById('verdict-headline').textContent =
    `Concentrazione verificata: ${fmtInt.format(zbRow ? zbRow.observations_count : 6396)} osservazioni su ${fmtInt.format(zb.total_observations)} (${fmtDec.format(zbRow ? zbRow.share_pct : 67.96)}%) ricadono dentro il poligono di Zona B.`;
  document.getElementById('verdict-body').textContent = zb.scientific_note || '';
  document.getElementById('zone-total-caption').textContent =
    `Totale verificato: ${fmtInt.format(zb.total_observations)} osservazioni su ${fmtInt.format(zb.total_cells)} celle georeferenziate`;

  const tbody = document.getElementById('zone-comparison-tbody');
  const rows = (zb.by_zone || []).map(z => {
    const meterSpan = el('span', { style: `width:${Math.max(2, Math.min(100, z.share_pct))}%;background:${z.color || '#5c6b54'};` });
    const meter = el('div', { className: 'bar-meter', 'aria-hidden': 'true' }, [meterSpan]);

    return el('tr', {}, [
      el('th', { scope: 'row' }, [
        el('div', { className: 'stack-1' }, [
          el('span', { className: zoneTagClass(z.zone), textContent: z.title }),
          el('span', { className: 't-small muted', style: 'display:block;font-weight:400;', textContent: z.subtitle }),
        ]),
      ]),
      el('td', { 'data-label': 'Celle', className: 'num tabular', textContent: fmtInt.format(z.cells_count) }),
      el('td', { 'data-label': 'Osservazioni', className: 'num tabular' }, [
        el('strong', { textContent: fmtInt.format(z.observations_count) }),
      ]),
      el('td', { 'data-label': 'Media / cella', className: 'num tabular', textContent: fmtDec.format(z.mean_per_cell) }),
      el('td', { 'data-label': 'Quota %', className: 'num tabular', textContent: `${fmtDec.format(z.share_pct)}%` }),
      el('td', { 'data-label': 'Disciplina ecologica' }, [
        el('p', { className: 't-small', textContent: z.protection_regime }),
        meter,
      ]),
    ]);
  });
  tbody.replaceChildren(...rows);

  const topTbody = document.getElementById('top-hotspots-tbody');
  const siteRows = (topSites || []).slice(0, 12).map(site => {
    const focusBtn = el('button', {
      type: 'button',
      className: 'row-btn',
      textContent: site.label,
    });
    focusBtn.addEventListener('click', () => {
      focusMapOn(site.lat, site.lon, 15, site);
    });

    const subInfo = site.nearest_site
      ? `Sito: ${site.nearest_site.name} (${site.nearest_site.borgo}, a ${site.nearest_site.distance_m} m)`
      : '';

    const anchorText = site.coastal_anchor
      ? `${site.coastal_anchor.name}${site.coastal_anchor.elev_m ? ` (${Math.round(site.coastal_anchor.elev_m)} m s.l.m.)` : ''} · dist. ${fmtDec.format(site.coastal_anchor.distance_km)} km`
      : 'Fronte costiero Promontorio';

    return el('tr', {}, [
      el('th', { scope: 'row' }, [
        focusBtn,
        subInfo ? el('div', { className: 't-small muted', style: 'font-weight:400;', textContent: subInfo }) : null,
      ]),
      el('td', { 'data-label': 'Zonazione' }, [
        el('span', { className: zoneTagClass(site.zone), textContent: site.zone === 'OUTSIDE' ? 'Bordo / Canale' : `Zona ${site.zone}` }),
      ]),
      el('td', { 'data-label': 'Rilievi', className: 'num tabular' }, [
        el('strong', { textContent: fmtInt.format(site.count) }),
      ]),
      el('td', { 'data-label': 'Coordinate WGS84', className: 'mono tabular t-small', textContent: `${site.lat.toFixed(4)}°N, ${site.lon.toFixed(4)}°E` }),
      el('td', { 'data-label': 'Connessione Costa–Monte', className: 't-small', textContent: anchorText }),
    ]);
  });
  topTbody.replaceChildren(...siteRows);
}

function renderTransects(transects) {
  if (!Array.isArray(transects) || !transects.length) return;
  const bar = document.getElementById('transect-buttons');
  const select = document.getElementById('sheet-transect-select');

  if (!bar.childElementCount) {
    for (const tr of transects) {
      const btn = el('button', {
        type: 'button',
        className: 'chip-btn',
        'data-transect-id': tr.id,
        'aria-pressed': String(tr.id === state.activeTransectId),
        textContent: tr.name.split('·')[1]?.trim() || tr.name,
      });
      btn.addEventListener('click', () => {
        setActiveTransect(tr.id, true);
      });
      bar.appendChild(btn);

      select.appendChild(el('option', { value: tr.id, textContent: tr.name }));
    }
    select.value = state.activeTransectId;
  }

  updateActiveTransectDisplay(transects);
}

function setActiveTransect(transectId, panMap = false) {
  state.activeTransectId = transectId;
  const transects = state.apiData?.costa_monte?.transects || [];
  for (const btn of document.querySelectorAll('[data-transect-id]')) {
    btn.setAttribute('aria-pressed', String(btn.getAttribute('data-transect-id') === transectId));
  }
  const sel = document.getElementById('sheet-transect-select');
  if (sel && sel.value !== transectId) sel.value = transectId;

  updateActiveTransectDisplay(transects);
  renderFieldSheet();

  const found = transects.find(t => t.id === transectId);
  if (panMap && found && mapInstance) {
    mapInstance.setView([found.lat, found.lon], 14, { animate: true });
  }
}

function updateActiveTransectDisplay(transects) {
  const tr = transects.find(t => t.id === state.activeTransectId) || transects[0];
  if (!tr) return;
  document.getElementById('tr-meta').textContent =
    `Dislivello ecologico: +${tr.land_elevation_m} m s.l.m. → ${tr.sea_depth_m} m batimetria · Zona ${tr.zone}`;
  document.getElementById('tr-title').textContent = tr.name;
  document.getElementById('tr-land').textContent = `Versante Parco (Terra): ${tr.land_community}`;
  document.getElementById('tr-geology').textContent = `Litologia: ${tr.geology}`;
  document.getElementById('tr-sea').textContent = `Fondale AMP (Mare): ${tr.sea_community}`;
  document.getElementById('tr-trail').textContent = `Corridoio escursionistico: ${tr.trail_hint}`;
}

function initMapIfNeeded() {
  if (mapInstance || typeof window.L === 'undefined') return;
  const L = window.L;
  mapInstance = L.map('eco-map', {
    scrollWheelZoom: false,
    center: [44.316, 9.178],
    zoom: 13,
  });

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: '&copy; OpenStreetMap · D.M. 26/04/1999 AMP & Parco Portofino',
  }).addTo(mapInstance);

  layerZones = L.layerGroup().addTo(mapInstance);
  layerTrails = L.layerGroup().addTo(mapInstance);
  layerPois = L.layerGroup().addTo(mapInstance);
  layerHotspots = L.layerGroup().addTo(mapInstance);
}

function renderMapLayers() {
  initMapIfNeeded();
  if (!mapInstance || !state.apiData) return;
  const L = window.L;

  layerZones.clearLayers();
  layerTrails.clearLayers();
  layerPois.clearLayers();
  layerHotspots.clearLayers();

  const mb = state.mapBundle;
  if (mb && Array.isArray(mb.zones)) {
    for (const z of mb.zones) {
      const latlngs = (z.coords || []).map(pt => [pt[1], pt[0]]);
      const isBan = z.zone === 'BAN_SUB';
      const poly = L.polygon(latlngs, {
        color: isBan ? '#9333ea' : (z.color || '#0284c7'),
        weight: isBan ? 2.5 : 2,
        dashArray: isBan ? '6 4' : null,
        fillOpacity: z.zone === 'A' ? 0.28 : 0.14,
      });
      const pop = el('div', { className: 'stack-1' }, [
        el('strong', { textContent: z.name || z.code }),
        el('p', { className: 't-small', textContent: z.subtitle || '' }),
      ]);
      poly.bindPopup(pop);
      layerZones.addLayer(poly);
    }
  }

  if (mb && Array.isArray(mb.trails)) {
    for (const tr of mb.trails) {
      if (!Array.isArray(tr.lines)) continue;
      const hasAlert = Boolean(tr.alert);
      const latlngs = tr.lines.map(seg => seg.map(pt => [pt[1], pt[0]]));
      const line = L.polyline(latlngs, {
        color: hasAlert ? '#b45309' : '#4d6b3c',
        weight: hasAlert ? 2.6 : 1.6,
        opacity: hasAlert ? 0.88 : 0.62,
        dashArray: hasAlert ? '4 4' : null,
      });
      if (tr.name) {
        const pop = el('div', { className: 'stack-1' }, [
          el('strong', { textContent: tr.name }),
          el('p', { className: 't-small', textContent: `${tr.km ? `${tr.km} km` : ''}${tr.diff ? ` · Difficoltà: ${tr.diff}` : ''}` }),
          hasAlert ? el('p', { className: 't-small', textContent: tr.alert }) : null,
        ]);
        line.bindPopup(pop);
      }
      layerTrails.addLayer(line);
    }
  }

  const landmarks = state.apiData.costa_monte?.natural_landmarks || [];
  for (const p of landmarks) {
    const marker = L.circleMarker([p.lat, p.lon], {
      radius: p.cat === 'peak' ? 5.5 : 4.5,
      color: '#2f3b29',
      fillColor: p.cat === 'peak' ? '#5c6b54' : '#a6b89c',
      fillOpacity: 0.9,
      weight: 1.5,
    });
    const pop = el('div', { className: 'stack-1' }, [
      el('strong', { textContent: p.name }),
      el('p', {
        className: 't-small',
        textContent: `Punto Monte (${p.cat})${p.elev_m ? ` · Quota ${Math.round(p.elev_m)} m s.l.m.` : ''}`,
      }),
    ]);
    marker.bindPopup(pop);
    layerPois.addLayer(marker);
  }

  const cells = state.apiData.hotspots || [];
  for (const c of cells) {
    if (state.mapZone !== 'all' && c.zone !== state.mapZone) continue;
    const radius = Math.max(6, Math.min(20, 5 + Math.sqrt(c.count || 1) * 0.72));
    const col = thermalColor(c.count, c.zone);
    const circle = L.circleMarker([c.lat, c.lon], {
      radius,
      color: '#1e1d1b',
      weight: 1.2,
      fillColor: col,
      fillOpacity: 0.78,
    });

    const popNodes = [
      el('strong', { textContent: `${c.label} (${fmtInt.format(c.count)} rilievi)` }),
      el('p', {
        className: 't-small',
        textContent: `${c.zone === 'OUTSIDE' ? 'Margine poligono / Canale' : `Zona ${c.zone}`} · ${c.lat.toFixed(4)}°N, ${c.lon.toFixed(4)}°E`,
      }),
    ];
    if (c.nearest_site) {
      popNodes.push(
        el('p', {
          className: 't-small',
          textContent: `Stazione: ${c.nearest_site.name} (${c.nearest_site.borgo})`,
        })
      );
    }
    if (c.coastal_anchor) {
      popNodes.push(
        el('p', {
          className: 't-small',
          textContent: `Riferimento a terra: ${c.coastal_anchor.name} (${fmtDec.format(c.coastal_anchor.distance_km)} km)`,
        })
      );
    }
    circle.bindPopup(el('div', { className: 'stack-1' }, popNodes));
    layerHotspots.addLayer(circle);
  }
}

function focusMapOn(lat, lon, zoom, site) {
  const mapEl = document.getElementById('mappa');
  if (mapEl) mapEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
  initMapIfNeeded();
  if (!mapInstance) return;
  mapInstance.setView([lat, lon], zoom || 15, { animate: true });
  if (site) {
    window.L.popup()
      .setLatLng([lat, lon])
      .setContent(
        el('div', { className: 'stack-1' }, [
          el('strong', { textContent: `${site.label} · ${fmtInt.format(site.count)} osservazioni` }),
          el('p', {
            className: 't-small',
            textContent: `${site.zone_code} · Connessione terra: ${site.coastal_anchor ? site.coastal_anchor.name : 'Promontorio'}`,
          }),
        ])
      )
      .openOn(mapInstance);
  }
}

function populateGroupsSelect(groups) {
  if (groupsPopulated || !Array.isArray(groups)) return;
  const sel = document.getElementById('filter-group');
  for (const g of groups) {
    sel.appendChild(
      el('option', {
        value: g.group_label,
        textContent: `${g.group_label} (${g.species_count} specie${g.sightings_sum ? ` · ${g.sightings_sum} ril.` : ''})`,
      })
    );
  }
  groupsPopulated = true;
}

function renderSpecies(spPayload, habitatProfile) {
  if (!spPayload) return;
  populateGroupsSelect(spPayload.available_groups);

  document.getElementById('kpi-species').textContent = fmtInt.format(spPayload.total_catalog || 808);
  document.getElementById('species-matched-count').textContent = fmtInt.format(spPayload.matched_count || 0);
  document.getElementById('species-total-count').textContent = fmtInt.format(spPayload.total_catalog || 808);
  document.getElementById('species-shown-count').textContent = fmtInt.format(spPayload.shown_count || 0);

  if (habitatProfile) {
    document.getElementById('habitat-banner-title').textContent =
      `${habitatProfile.label} · Fascia batimetrica: ${habitatProfile.depth_band}`;
    document.getElementById('habitat-banner-desc').textContent = habitatProfile.coastal_link || '';
  }

  // Seed default field sheet checklist with top 8 species if empty
  if (state.selectedSpecies.size === 0 && Array.isArray(spPayload.items)) {
    for (const item of spPayload.items.slice(0, 8)) {
      state.selectedSpecies.set(item.id, item);
    }
  }

  const list = document.getElementById('species-list');
  if (!spPayload.items || !spPayload.items.length) {
    list.replaceChildren(
      el('li', {}, [
        el('span', { className: 'rows__name', textContent: 'Nessuna specie trovata con i filtri attuali' }),
        el('p', { className: 't-small muted', textContent: 'Prova ad allargare il gruppo tassonomico o l’habitat guida.' }),
      ])
    );
    return;
  }

  const itemsNodes = spPayload.items.map(sp => {
    const isSelected = state.selectedSpecies.has(sp.id);
    const titleBtn = el('button', {
      type: 'button',
      className: 'row-btn',
      textContent: sp.common_name,
    });
    titleBtn.addEventListener('click', () => showSpeciesModal(sp));

    const toggleSheetBtn = el('button', {
      type: 'button',
      className: 'chip-btn no-print',
      'aria-pressed': String(isSelected),
      textContent: isSelected ? 'In scheda didattica' : 'Aggiungi a scheda',
    });
    toggleSheetBtn.addEventListener('click', () => {
      if (state.selectedSpecies.has(sp.id)) {
        state.selectedSpecies.delete(sp.id);
        toggleSheetBtn.setAttribute('aria-pressed', 'false');
        toggleSheetBtn.textContent = 'Aggiungi a scheda';
      } else {
        state.selectedSpecies.set(sp.id, sp);
        toggleSheetBtn.setAttribute('aria-pressed', 'true');
        toggleSheetBtn.textContent = 'In scheda didattica';
      }
      renderFieldSheet();
    });

    const locBadges = (sp.verified_locations || []).map(loc =>
      `Avvistamento certificato: ${loc.borgo} (Zona ${loc.zone})`
    ).join(' · ');

    const badgeText = sp.sightings_count > 0
      ? `${sp.sightings_count} rilievi`
      : sp.group_code;

    return el('li', {}, [
      el('span', { className: 'rows__name' }, [
        titleBtn,
        el('span', {
          className: 't-small muted',
          style: 'display:block;font-weight:400;font-style:italic;',
          textContent: `${sp.scientific_name} · ${sp.group_label}`,
        }),
      ]),
      el('span', {
        className: sp.sightings_count > 0 ? 'rows__value tag-inline tag-mare tabular' : 'rows__value tag-inline tabular',
        textContent: badgeText,
      }),
      el('div', { className: 'stack-2', style: 'grid-column: 1 / -1; margin-top: 6px;' }, [
        sp.description ? el('p', { className: 't-small', textContent: sp.description.slice(0, 210) + (sp.description.length > 210 ? '…' : '') }) : null,
        locBadges ? el('p', { className: 't-small ink', textContent: locBadges }) : null,
        el('div', { className: 'btn-row no-print' }, [toggleSheetBtn]),
      ]),
    ]);
  });

  list.replaceChildren(...itemsNodes);
}

function showSpeciesModal(sp) {
  const nodes = [
    el('p', { className: 't-small ink', textContent: `Tassonomia: ${sp.scientific_name} · Gruppo: ${sp.group_label} (${sp.group_code})` }),
    el('p', { className: 't-small muted tabular', textContent: `Rilievi diretti in catalogo: ${sp.sightings_count}` }),
    el('div', { className: 'dialog-excerpt', textContent: sp.description || 'Scheda tassonomica ufficiale AMP Portofino.' }),
  ];

  if (Array.isArray(sp.verified_locations) && sp.verified_locations.length) {
    const locList = el('ul', { className: 'rows' });
    for (const loc of sp.verified_locations) {
      locList.appendChild(
        el('li', {}, [
          el('span', { className: 'rows__name', textContent: `${loc.borgo} · Zona ${loc.zone}` }),
          el('span', { className: 'rows__value mono t-small', textContent: `${loc.lat}°N, ${loc.lon}°E` }),
          loc.notes ? el('p', { className: 't-small muted', textContent: loc.notes }) : null,
        ])
      );
    }
    nodes.push(locList);
  }

  if (sp.url) {
    nodes.push(
      el('div', { className: 'btn-row' }, [
        el('a', {
          href: sp.url,
          target: '_blank',
          rel: 'noopener noreferrer',
          className: 'btn btn--primary btn--sm',
          textContent: 'Apri fonte ufficiale AMP / ASPIM',
        }),
      ])
    );
  }

  openDialog('Scheda biologica AMP Portofino', sp.common_name, nodes);
}

function renderScientificActs(acts) {
  const tbody = document.getElementById('scientific-acts-tbody');
  if (!Array.isArray(acts) || !acts.length) {
    tbody.replaceChildren(
      el('tr', {}, [
        el('th', { scope: 'row', textContent: 'Nessun atto corrispondente' }),
        el('td', { colspan: '4', textContent: 'Modifica i termini di ricerca per interrogare gli 8.309 documenti AMP/Parco.' }),
      ])
    );
    return;
  }

  const rows = acts.map(a => {
    const enteTag = el('span', {
      className: a.ente === 'amp' ? 'tag-inline tag-mare' : 'tag-inline tag-terra',
      textContent: `${a.ente === 'amp' ? 'AMP Mare' : 'Ente Parco'}${a.year ? ` · ${a.year}` : ''}`,
    });

    const titleBtn = el('button', {
      type: 'button',
      className: 'row-btn',
      textContent: a.title,
    });
    titleBtn.addEventListener('click', () => {
      openDialog(
        `${a.ente_label}${a.year ? ` · Anno ${a.year}` : ''}`,
        a.title,
        [
          el('p', { className: 't-small muted', textContent: `${a.category_label || a.doc_kind}${a.ocr_used ? ' · Testo estratto da scansione PDF via OCR' : ''}` }),
          a.cigs ? el('p', { className: 't-small mono', textContent: `CIG: ${a.cigs}` }) : null,
          el('div', { className: 'dialog-excerpt', textContent: a.excerpt || 'Estratto testuale non disponibile.' }),
          a.url
            ? el('div', { className: 'btn-row' }, [
                el('a', {
                  href: a.url,
                  target: '_blank',
                  rel: 'noopener noreferrer',
                  className: 'btn btn--primary btn--sm',
                  textContent: 'Apri documento originale',
                }),
              ])
            : null,
        ].filter(Boolean)
      );
    });

    const amountParts = [];
    if (a.max_euro > 0) amountParts.push(fmtEuro.format(a.max_euro));
    if (a.cigs) amountParts.push(`CIG ${a.cigs}`);

    return el('tr', {}, [
      el('th', { scope: 'row' }, [enteTag]),
      el('td', { 'data-label': 'Documento' }, [
        titleBtn,
        a.excerpt ? el('p', { className: 't-small muted', textContent: a.excerpt.slice(0, 145) + '…' }) : null,
      ]),
      el('td', { 'data-label': 'Tipologia', className: 't-small' }, [
        document.createTextNode(a.act_ref || a.category_label || a.doc_kind),
        a.ocr_used ? el('div', { className: 't-small ink', textContent: 'Scansione OCR verificata' }) : null,
      ]),
      el('td', { 'data-label': 'Importo / CIG', className: 'num tabular t-small', textContent: amountParts.join(' · ') || 'Atto tecnico' }),
      el('td', { 'data-label': 'Fonte' }, [
        a.url
          ? el('a', {
              href: a.url,
              target: '_blank',
              rel: 'noopener noreferrer',
              className: 'row-btn t-small',
              textContent: 'Fonte ufficiale',
            })
          : el('span', { className: 't-small muted', textContent: 'Archivio' }),
      ]),
    ]);
  });

  tbody.replaceChildren(...rows);
}

function renderFieldSheet() {
  if (!state.apiData) return;
  const school = document.getElementById('sheet-school-input').value.trim() || 'Uscita didattica sul campo';
  const dateVal = document.getElementById('sheet-date-input').value || '2026-12-01';
  const transects = state.apiData.costa_monte?.transects || [];
  const activeTr = transects.find(t => t.id === state.activeTransectId) || transects[0];

  document.getElementById('sheet-summary-title').textContent =
    `${school} · Data: ${dateVal}`;
  if (activeTr) {
    document.getElementById('sheet-summary-meta').textContent =
      `${activeTr.name} | Geologia: ${activeTr.geology} | Mare: ${activeTr.sea_community}`;
    document.getElementById('sheet-safety-alert').textContent =
      `Itinerario a terra: ${activeTr.trail_hint}`;
  }

  const checklist = document.getElementById('sheet-checklist');
  const chosen = Array.from(state.selectedSpecies.values());
  if (!chosen.length) {
    checklist.replaceChildren(
      el('li', { textContent: 'Seleziona una o più specie dall’Atlante sopra per includerle nella scheda di osservazione.' })
    );
  } else {
    checklist.replaceChildren(
      ...chosen.map(sp =>
        el('li', {}, [
          el('span', {}, [
            el('span', { className: 'print-box-mark', 'aria-hidden': 'true' }),
            el('strong', { textContent: sp.common_name }),
            el('span', { className: 't-small muted', textContent: ` (${sp.scientific_name})` }),
          ]),
          el('span', { className: 't-small muted tabular', textContent: sp.group_label }),
        ])
      )
    );
  }

  const trailsTbody = document.getElementById('sheet-trails-tbody');
  const trails = (state.apiData.costa_monte?.coastal_trails || []).slice(0, 7);
  trailsTbody.replaceChildren(
    ...trails.map(t =>
      el('tr', {}, [
        el('th', { scope: 'row', textContent: `${t.name}${t.ref_code ? ` (Segnavia ${t.ref_code})` : ''}` }),
        el('td', { 'data-label': 'Lunghezza', className: 'num tabular', textContent: `${fmtDec.format(t.distance_km)} km` }),
        el('td', { 'data-label': 'Durata / Difficoltà', textContent: `${t.duration ? `${t.duration} · ` : ''}${t.difficulty}` }),
        el('td', { 'data-label': 'Stato percorribilità' }, [
          t.status_alert
            ? el('span', { className: 't-small ink', textContent: t.status_alert })
            : el('span', { className: 'tag-inline tag-terra', textContent: 'Percorribile · nessuna ordinanza ostativa' }),
        ]),
      ])
    )
  );
}

async function loadTeamData() {
  const params = new URLSearchParams();
  if (state.zone && state.zone !== 'all') params.set('zone', state.zone);
  if (state.group && state.group !== 'all') params.set('group', state.group);
  if (state.habitat && state.habitat !== 'all') params.set('habitat', state.habitat);
  if (state.q) params.set('q', state.q);

  const url = `../api/team/06${params.toString() ? `?${params.toString()}` : ''}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  state.apiData = await res.json();

  renderZonation(state.apiData.zonation_biodiversity, state.apiData.top_density_sites);
  renderTransects(state.apiData.costa_monte?.transects || []);
  renderSpecies(state.apiData.species, state.apiData.habitat_profile);
  renderScientificActs(state.apiData.scientific_acts);
  renderFieldSheet();
  renderMapLayers();
}

async function boot() {
  document.getElementById('dialog-close').addEventListener('click', () => {
    document.getElementById('detail-dialog').close();
  });
  document.getElementById('detail-dialog').addEventListener('click', ev => {
    if (ev.target === ev.currentTarget) ev.currentTarget.close();
  });

  document.getElementById('species-filter-form').addEventListener('submit', ev => {
    ev.preventDefault();
    state.q = document.getElementById('filter-q').value.trim();
    state.habitat = document.getElementById('filter-habitat').value;
    state.group = document.getElementById('filter-group').value;
    state.zone = document.getElementById('filter-zone').value;
    state.mapZone = state.zone;
    syncMapZoneButtons();
    loadTeamData();
  });

  document.getElementById('btn-reset-filters').addEventListener('click', () => {
    document.getElementById('filter-q').value = '';
    document.getElementById('filter-habitat').value = 'all';
    document.getElementById('filter-group').value = 'all';
    document.getElementById('filter-zone').value = 'all';
    state.q = '';
    state.habitat = 'all';
    state.group = 'all';
    state.zone = 'all';
    state.mapZone = 'all';
    syncMapZoneButtons();
    for (const b of document.querySelectorAll('[data-preset-habitat]')) {
      b.setAttribute('aria-pressed', 'false');
    }
    loadTeamData();
  });

  for (const btn of document.querySelectorAll('[data-preset-habitat]')) {
    btn.addEventListener('click', () => {
      const hab = btn.getAttribute('data-preset-habitat') || 'all';
      const q = btn.getAttribute('data-preset-q') || '';
      document.getElementById('filter-habitat').value = hab;
      document.getElementById('filter-q').value = q;
      state.habitat = hab;
      state.q = q;
      for (const b of document.querySelectorAll('[data-preset-habitat]')) {
        b.setAttribute('aria-pressed', String(b === btn));
      }
      loadTeamData();
    });
  }

  for (const btn of document.querySelectorAll('[data-map-zone]')) {
    btn.addEventListener('click', () => {
      state.mapZone = btn.getAttribute('data-map-zone') || 'all';
      syncMapZoneButtons();
      renderMapLayers();
    });
  }

  const togglePairs = [
    ['toggle-zones', () => layerZones],
    ['toggle-hotspots', () => layerHotspots],
    ['toggle-trails', () => layerTrails],
    ['toggle-pois', () => layerPois],
  ];
  for (const [id, getter] of togglePairs) {
    document.getElementById(id).addEventListener('change', ev => {
      const lyr = getter();
      if (!mapInstance || !lyr) return;
      if (ev.target.checked) lyr.addTo(mapInstance);
      else mapInstance.removeLayer(lyr);
    });
  }

  document.getElementById('sheet-school-input').addEventListener('input', renderFieldSheet);
  document.getElementById('sheet-date-input').addEventListener('change', renderFieldSheet);
  document.getElementById('sheet-transect-select').addEventListener('change', ev => {
    setActiveTransect(ev.target.value, false);
  });

  document.getElementById('btn-print-sheet').addEventListener('click', () => window.print());
  document.getElementById('hero-print-btn').addEventListener('click', () => {
    document.getElementById('scheda-campo').scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => window.print(), 250);
  });

  // Load map_bundle.json and API in parallel
  const [bundleRes] = await Promise.allSettled([
    fetch('../data/map_bundle.json').then(r => (r.ok ? r.json() : null)),
    loadTeamData(),
  ]);
  if (bundleRes.status === 'fulfilled' && bundleRes.value) {
    state.mapBundle = bundleRes.value;
    renderMapLayers();
  }
}

function syncMapZoneButtons() {
  for (const b of document.querySelectorAll('[data-map-zone]')) {
    b.setAttribute('aria-pressed', String(b.getAttribute('data-map-zone') === state.mapZone));
  }
}

boot().catch(err => {
  const verdict = document.getElementById('verdict-headline');
  if (verdict) verdict.textContent = `Errore caricamento dati laboratorio: ${err.message}`;
});
