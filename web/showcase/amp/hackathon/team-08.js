// Squadra 08 — Bussola Ospiti IT/EN & Vademecum Anti-Sanzione
// Safe DOM rendering (createElement / textContent only), instant IT/EN switch, Leaflet AMP map, and Hotel/B&B Guest Brief.

const UI_STRINGS = {
  it: {
    page_title: 'Squadra 08 · Bussola Ospiti IT/EN e Vademecum Anti-Sanzione · Portofino Mare e Terra',
    skip_link: 'Salta al contenuto',
    nav_hub: 'Padiglione Hackathon',
    nav_planner: 'Configuratore',
    nav_cove: 'Cala e Mappa',
    nav_rules: "6 Regole d'Oro",
    nav_concierge: 'Scheda Hotel / B&B',
    nav_cta: 'Pianifica visita',
    crumb_portal: 'Portale Civico',
    crumb_hack: 'Padiglione Hackathon',
    crumb_team: 'Squadra 08 · Flussi e Vademecum IT/EN',
    hero_kicker_strong: 'Squadra 08 · Decongestione Flussi IT/EN',
    hero_kicker_rest: 'Visitatori giornalieri, Hotel, B&B e Info-Point',
    hero_title: 'Itinerari aperti fuori dalla calca e sei regole anti-sanzione',
    hero_lead:
      'Scegli dove arrivi, quante ore hai e come vuoi muoverti: il consigliere seleziona solo sentieri realmente aperti, evita i tratti interdetti da ordinanza e prepara la scheda bilingue pronta per ospiti e strutture ricettive.',
    hero_btn_plan: 'Configura percorso',
    hero_btn_print: 'Scheda per Hotel e B&B',
    stat_open_label: 'Sentieri Promontorio aperti',
    stat_closed_label: 'Tratti chiusi esclusi automaticamente',
    stat_marine_label: 'Punti e boe AMP georeferenziati',
    stat_rules_label: "Regole d'oro ancorate agli atti",
    sec1_title: "Configura punto d'arrivo, ore e stile di visita",
    sec1_muted: 'zero sentieri chiusi',
    sec1_lead:
      'Ogni combinazione interroga il database in tempo reale escludendo i percorsi colpiti da ordinanze di chiusura (Passo del Bacio / Batterie e Passeggiata dei Baci a Niasca) e privilegiando le direttrici di decongestione.',
    preset_1: 'Treno Camogli · 4h Famiglia (Gaixella)',
    preset_2: 'Treno S. Margherita · 4h Nozarego e Mulini',
    preset_3: 'Bus Paraggi/Portofino · 2h Mare e Cala',
    preset_4: 'Battello S. Fruttuoso · 4h Escursionista',
    preset_5: 'Camogli · 7h Anello Escursionistico',
    lbl_arrival: "Punto d'arrivo",
    lbl_hours: 'Tempo a disposizione',
    lbl_profile: 'Stile visita',
    lbl_lang: 'Lingua consigliere / Language',
    steps_heading: 'Scansione consigliata della visita',
    trails_table_heading: 'Sentieri aperti selezionati per il tuo profilo',
    trails_caption: 'Sentieri del Promontorio realmente aperti compatibili con punto di arrivo, ore e difficoltà',
    th_trail_name: 'Sentiero aperto verificato',
    th_trail_start: 'Partenza',
    th_trail_dur: 'Durata',
    th_trail_km: 'Distanza',
    th_trail_diff: 'Difficoltà',
    th_trail_role: 'Ruolo flussi e fonte',
    closures_heading: 'Tratti chiusi evitati dal consigliere (ordinanze vigenti)',
    sec2_title: 'Regole della cala associata e mappa marina',
    sec2_muted: 'D.M. 26/04/1999',
    sec2_lead:
      "Ogni versante d'arrivo si affaccia su una specifica zona dell'Area Marina Protetta: controlla cosa è consentito in acqua prima di fare il bagno, noleggiare un kayak o immergerti.",
    leg_za: "Zona A (Cala dell'Oro · Divieto totale)",
    leg_zb: 'Zona B (Riserva Generale · No ancoraggio)',
    leg_zc: 'Zona C (Riserva Parziale · Tutela Posidonia)',
    leg_ban: 'Fascia 150 m Divieto Sub (Punta Cannette – Scogli Grossi)',
    marine_pts_heading: 'Boe di perimetrazione, siti sub e avvistamenti certificati nel settore',
    marine_pts_caption: 'Punti marini ufficiali vicini alla cala selezionata',
    th_mp_name: 'Punto marino / Specie',
    th_mp_kind: 'Tipologia',
    th_mp_zone: 'Zona',
    th_mp_borgo: 'Settore',
    th_mp_dist: 'Distanza cala',
    th_mp_notes: 'Dettaglio e fonte',
    sec3_title: "Vademecum 6 Regole d'Oro anti-sanzione",
    sec3_muted: 'ancorato agli atti ufficiali',
    sec3_lead:
      "Le sei infrazioni più frequenti commesse per disinformazione da turisti giornalieri e diportisti occasionali, collegate ai decreti, alle delibere e al tariffario sanzioni dell'archivio pubblico.",
    rules_caption: "Vademecum bilingue delle 6 regole d'oro con sanzioni e atti ufficiali",
    th_rule_title: "Regola d'Oro e comportamento richiesto",
    th_rule_scope: 'Ambito',
    th_rule_penalty: 'Regime sanzionatorio verificato',
    th_rule_act: 'Atto ufficiale in archivio',
    sec4_title: 'Scheda ospite pronta per Hotel, B&B e Info-Point',
    sec4_muted: 'stampa o invia',
    sec4_lead:
      'Riepilogo compatto nella lingua selezionata (IT o EN) da consegnare al check-in, inviare al cliente o esporre in reception con link diretto preconfigurato.',
    btn_copy_brief: 'Copia testo per ospite',
    btn_copy_link: 'Copia link configurato',
    btn_print: 'Stampa scheda A4',
    lbl_brief_box: 'Testo pronto da incollare in email, messaggio ospite o bacheca struttura',
    pager_back: 'Torna al Padiglione Hackathon (8 Squadre)',
    pager_home: 'Apri Portale Civico Principale',
    footer_cta_h2: 'Distribuisci i flussi sui sentieri aperti e proteggi Mare e Monte.',
    footer_cta_btn: "Esplora tutte le 8 applicazioni dell'Hackathon",
    footer_lede: 'Squadra 08 · Decongestione Flussi e Vademecum Bilingue IT/EN su dati pubblici reali.',
    footer_col1: 'Navigazione Rapida',
    footer_col2: 'Dati e Verifica',
    footer_legal:
      '© 2026 Portofino Mare e Terra · Squadra 08 · Fonti: D.M. 26/04/1999, REO D.M. 01/07/2008, Ente Parco di Portofino',
    verdict_prefix: 'Direttrice attiva:',
    trails_shown_fmt: (n, tot) => `${n} proposte selezionate su ${tot} sentieri aperti del Promontorio`,
    tag_decongestion: 'Decongestione prioritaria',
    tag_open: 'Aperto verificato',
    tag_avoided_hub: 'Evitato sul tuo versante',
    tag_avoided_other: 'Chiusura attiva altrove',
    link_source: 'Scheda ufficiale',
    link_act: 'Apri atto ufficiale',
    cove_rule_labels: {
      swimming_snorkeling: 'Balneazione e snorkeling',
      navigation: 'Navigazione e kayak/SUP',
      mooring_anchoring: 'Ormeggio e ancoraggio',
      scuba_diving: 'Immersioni subacquee',
      fishing_collection: 'Pesca e tutela organismi',
    },
    brief_title: 'SCHEDA OSPITE VERIFICATA · PORTOFINO MARE E TERRA (IT)',
    brief_rows: {
      arrival: "Punto d'arrivo e mobilità",
      lead_trail: 'Sentiero aperto consigliato',
      avoided: 'Colli di bottiglia e chiusure evitate',
      cove: 'Cala e disciplina marina AMP',
      emergency: 'Numeri utili in mare e sul Monte',
      emergency_val: 'Guardia Costiera Emergenza Mare: 1530 · Numero Unico Emergenze / Soccorso Alpino: 112 · Consorzio AMP: +39 0185 289649',
    },
    copied_brief: 'Testo della scheda ospite copiato negli appunti.',
    copied_link: 'Link preconfigurato copiato negli appunti.',
    map_hub_popup: 'Punto di arrivo selezionato',
    map_cove_popup: 'Cala marina associata',
    arrival_opts: {
      camogli_fs: 'Stazione FS Camogli – San Rocco',
      smargherita_fs: 'Stazione FS Santa Margherita Ligure – Nozarego',
      portofino_bus: 'Bus Linea 782 Paraggi – Portofino',
      san_fruttuoso_boat: 'Battello San Fruttuoso di Capodimonte',
    },
    hours_opts: {
      '2': '2 ore (Visita breve)',
      '4': '4 ore (Mezza giornata)',
      '7': '7 ore (Giornata intera)',
    },
    profile_opts: {
      famiglia: 'Famiglia e Relax (Difficoltà Bassa)',
      escursionista: 'Escursionista (Difficoltà Media/Alta)',
      mare_snorkeling: 'Mare, Cala e Snorkeling',
    },
  },
  en: {
    page_title: 'Team 08 · Bilingual Visitor Flow Advisor & Anti-Fine Guide · Portofino Sea & Land',
    skip_link: 'Skip to main content',
    nav_hub: 'Hackathon Pavilion',
    nav_planner: 'Route Planner',
    nav_cove: 'Cove & MPA Map',
    nav_rules: '6 Golden Rules',
    nav_concierge: 'Hotel / B&B Sheet',
    nav_cta: 'Plan your visit',
    crumb_portal: 'Civic Portal',
    crumb_hack: 'Hackathon Pavilion',
    crumb_team: 'Team 08 · Visitor Flows & IT/EN Guide',
    hero_kicker_strong: 'Team 08 · Bilingual Flow Decongestion',
    hero_kicker_rest: 'Day Visitors, Hotels, B&Bs & Tourist Info-Points',
    hero_title: 'Verified open routes away from crowds and six anti-fine rules',
    hero_lead:
      'Pick your arrival point, available time and visit style: the advisor selects genuinely open trails only, routes around municipal closures and generates a print-ready guest sheet for hotels and B&Bs.',
    hero_btn_plan: 'Configure itinerary',
    hero_btn_print: 'Hotel & B&B Guest Sheet',
    stat_open_label: 'Open Promontory trails',
    stat_closed_label: 'Closed trail sections excluded',
    stat_marine_label: 'Georeferenced MPA buoys & sites',
    stat_rules_label: 'Golden rules backed by public acts',
    sec1_title: 'Configure arrival hub, duration and visit style',
    sec1_muted: 'zero closed trails',
    sec1_lead:
      'Every selection queries the live SQLite database, automatically excluding closed cliff or road sections (Passo del Bacio / Batterie and Passeggiata dei Baci at Niasca) while prioritising quiet decongestion routes.',
    preset_1: 'Camogli Train · 4h Family (Gaixella)',
    preset_2: 'S. Margherita Train · 4h Nozarego & Mills',
    preset_3: 'Paraggi/Portofino Bus · 2h Sea & Cove',
    preset_4: 'S. Fruttuoso Ferry · 4h Hiker',
    preset_5: 'Camogli · 7h Full Hiking Loop',
    lbl_arrival: 'Arrival hub',
    lbl_hours: 'Available time',
    lbl_profile: 'Visit style',
    lbl_lang: 'Advisor language / Lingua',
    steps_heading: 'Recommended visit step-by-step',
    trails_table_heading: 'Verified open trails matching your profile',
    trails_caption: 'Genuinely open Portofino Promontory trails matching arrival hub, hours and difficulty',
    th_trail_name: 'Verified open trail',
    th_trail_start: 'Start point',
    th_trail_dur: 'Duration',
    th_trail_km: 'Distance',
    th_trail_diff: 'Difficulty',
    th_trail_role: 'Flow role & official source',
    closures_heading: 'Closed trail sections bypassed by this itinerary (active ordinances)',
    sec2_title: 'Associated cove rules and Marine Protected Area map',
    sec2_muted: 'Ministerial Decree 26/04/1999',
    sec2_lead:
      'Each arrival slope faces a specific Portofino MPA zone: check what is permitted in the water before swimming, renting a kayak/SUP or scuba diving.',
    leg_za: "Zone A (Cala dell'Oro · Total No-Entry Reserve)",
    leg_zb: 'Zone B (General Reserve · No Free Anchoring)',
    leg_zc: 'Zone C (Partial Reserve · Posidonia Protection)',
    leg_ban: '150 m Scuba Ban Strip (Punta Cannette – Scogli Grossi)',
    marine_pts_heading: 'Boundary buoys, regulated dive sites and certified sightings nearby',
    marine_pts_caption: 'Official marine points near the selected cove',
    th_mp_name: 'Marine point / Species',
    th_mp_kind: 'Category',
    th_mp_zone: 'Zone',
    th_mp_borgo: 'Sector',
    th_mp_dist: 'From cove',
    th_mp_notes: 'Details & source',
    sec3_title: '6 Golden Rules Anti-Fine Visitor Guide',
    sec3_muted: 'anchored to official acts',
    sec3_lead:
      'The six most common unintentional infractions committed by day-trippers and casual boaters, linked directly to official decrees, Park resolutions and the MPA fine schedule.',
    rules_caption: 'Bilingual 6 Golden Rules with verified penalties and official archive acts',
    th_rule_title: 'Golden Rule & required conduct',
    th_rule_scope: 'Scope',
    th_rule_penalty: 'Verified fine & penalty regime',
    th_rule_act: 'Official archive act',
    sec4_title: 'Guest Brief ready for Hotels, B&Bs and Info-Points',
    sec4_muted: 'print or share',
    sec4_lead:
      'Compact summary in the active language (IT or EN) ready to hand out at check-in, message to guests or display at the front desk with a pre-configured link.',
    btn_copy_brief: 'Copy guest text',
    btn_copy_link: 'Copy configured link',
    btn_print: 'Print A4 Guest Sheet',
    lbl_brief_box: 'Plain text ready to paste into guest emails, messages or reception boards',
    pager_back: 'Back to Hackathon Pavilion (All 8 Teams)',
    pager_home: 'Open Main Civic Portal',
    footer_cta_h2: 'Spread visitor flows across open trails and protect Sea and Mountain.',
    footer_cta_btn: 'Explore all 8 Hackathon applications',
    footer_lede: 'Team 08 · Bilingual Flow Decongestion & Anti-Fine Guide powered by live public data.',
    footer_col1: 'Quick Navigation',
    footer_col2: 'Live Data & Audit',
    footer_legal:
      '© 2026 Portofino Mare e Terra · Team 08 · Sources: Ministerial Decree 26/04/1999, REO D.M. 01/07/2008, Portofino Park Authority',
    verdict_prefix: 'Active decongestion corridor:',
    trails_shown_fmt: (n, tot) => `${n} routes selected out of ${tot} open Promontory trails`,
    tag_decongestion: 'Priority decongestion',
    tag_open: 'Verified open',
    tag_avoided_hub: 'Bypassed on your slope',
    tag_avoided_other: 'Active closure elsewhere',
    link_source: 'Official trail sheet',
    link_act: 'Open official act',
    cove_rule_labels: {
      swimming_snorkeling: 'Swimming & snorkeling',
      navigation: 'Navigation & kayak/SUP',
      mooring_anchoring: 'Mooring & anchoring',
      scuba_diving: 'Scuba diving',
      fishing_collection: 'Fishing & wildlife protection',
    },
    brief_title: 'VERIFIED GUEST BRIEF · PORTOFINO SEA & LAND (EN)',
    brief_rows: {
      arrival: 'Arrival hub & transit advice',
      lead_trail: 'Recommended open trail',
      avoided: 'Bottlenecks & closures bypassed',
      cove: 'Cove & MPA marine rules',
      emergency: 'Sea & Mountain emergency contacts',
      emergency_val: 'Coast Guard Sea Emergency: 1530 · European Emergency / Mountain Rescue: 112 · MPA Office: +39 0185 289649',
    },
    copied_brief: 'Guest brief copied to clipboard.',
    copied_link: 'Configured URL copied to clipboard.',
    map_hub_popup: 'Selected arrival hub',
    map_cove_popup: 'Associated marine cove',
    arrival_opts: {
      camogli_fs: 'Camogli Train Station – San Rocco',
      smargherita_fs: 'Santa Margherita Ligure Station – Nozarego',
      portofino_bus: 'Bus Line 782 Paraggi – Portofino Village',
      san_fruttuoso_boat: 'Public Ferry – San Fruttuoso Bay',
    },
    hours_opts: {
      '2': '2 hours (Short stop)',
      '4': '4 hours (Half day)',
      '7': '7 hours (Full day)',
    },
    profile_opts: {
      famiglia: 'Family & Easy Scenic (Low Difficulty)',
      escursionista: 'Hiker (Medium/High Difficulty)',
      mare_snorkeling: 'Sea, Cove & Snorkeling',
    },
  },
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

const state = {
  arrival: 'camogli_fs',
  hours: '4',
  profile: 'famiglia',
  lang: 'it',
};

let mapInstance = null;
let mapLayerGroup = null;
let latestPayload = null;

function readInitialUrlState() {
  const params = new URLSearchParams(window.location.search);
  const arr = params.get('arrival');
  const hrs = params.get('hours');
  const prof = params.get('profile');
  const lg = params.get('lang');
  if (arr && ['camogli_fs', 'smargherita_fs', 'portofino_bus', 'san_fruttuoso_boat'].includes(arr)) {
    state.arrival = arr;
  }
  if (hrs && ['2', '4', '7'].includes(hrs)) {
    state.hours = hrs;
  }
  if (prof && ['famiglia', 'escursionista', 'mare_snorkeling'].includes(prof)) {
    state.profile = prof;
  }
  if (lg && ['it', 'en'].includes(lg)) {
    state.lang = lg;
  }
}

function syncUrlState() {
  const params = new URLSearchParams({
    arrival: state.arrival,
    hours: state.hours,
    profile: state.profile,
    lang: state.lang,
  });
  const nextUrl = `${window.location.pathname}?${params.toString()}${window.location.hash || ''}`;
  window.history.replaceState(null, '', nextUrl);
}

function applyStaticTranslations() {
  const dict = UI_STRINGS[state.lang] || UI_STRINGS.it;
  document.documentElement.lang = state.lang;
  document.title = dict.page_title;

  for (const node of document.querySelectorAll('[data-i18n]')) {
    const key = node.getAttribute('data-i18n');
    if (key && typeof dict[key] === 'string') {
      node.textContent = dict[key];
    }
  }

  // Translate select option labels in place while keeping values intact
  const selArrival = document.getElementById('sel-arrival');
  for (const opt of selArrival.options) {
    if (dict.arrival_opts[opt.value]) opt.textContent = dict.arrival_opts[opt.value];
  }
  selArrival.value = state.arrival;

  const selHours = document.getElementById('sel-hours');
  for (const opt of selHours.options) {
    if (dict.hours_opts[opt.value]) opt.textContent = dict.hours_opts[opt.value];
  }
  selHours.value = state.hours;

  const selProfile = document.getElementById('sel-profile');
  for (const opt of selProfile.options) {
    if (dict.profile_opts[opt.value]) opt.textContent = dict.profile_opts[opt.value];
  }
  selProfile.value = state.profile;

  const selLang = document.getElementById('sel-lang');
  selLang.value = state.lang;

  for (const btn of document.querySelectorAll('[data-lang-btn]')) {
    const active = btn.getAttribute('data-lang-btn') === state.lang;
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  }

  const currentCombo = `${state.arrival}|${state.hours}|${state.profile}`;
  for (const chip of document.querySelectorAll('[data-preset]')) {
    chip.setAttribute('aria-pressed', chip.getAttribute('data-preset') === currentCombo ? 'true' : 'false');
  }
}

function renderMap(mapCtx, itinerary, cove) {
  const container = document.getElementById('team08-map');
  if (!container || typeof window.L === 'undefined') return;
  const L = window.L;
  const dict = UI_STRINGS[state.lang] || UI_STRINGS.it;

  if (!mapInstance) {
    mapInstance = L.map(container, { scrollWheelZoom: false }).setView([44.321, 9.181], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; OpenStreetMap contributors · D.M. 26/04/1999',
    }).addTo(mapInstance);
    mapLayerGroup = L.layerGroup().addTo(mapInstance);
  }

  mapLayerGroup.clearLayers();

  for (const z of mapCtx.zones || []) {
    if (!Array.isArray(z.coords) || z.coords.length < 3) continue;
    const latlngs = z.coords.map(c => [c[1], c[0]]);
    const isBan = z.zone === 'BAN_SUB';
    const poly = L.polygon(latlngs, {
      color: isBan ? '#9333ea' : z.color || '#0284c7',
      weight: isBan ? 2 : 2,
      dashArray: isBan ? '5,5' : null,
      fillOpacity: z.zone === 'A' ? 0.34 : 0.18,
    });
    poly.bindPopup(`${z.code} — ${z.name}`);
    poly.addTo(mapLayerGroup);
  }

  const hubLatLng = [mapCtx.hub_lat, mapCtx.hub_lon];
  const coveLatLng = [mapCtx.cove_lat, mapCtx.cove_lon];

  const hubMarker = L.circleMarker(hubLatLng, {
    radius: 8,
    color: '#1e1d1b',
    weight: 2,
    fillColor: '#5c6b54',
    fillOpacity: 0.95,
  }).bindPopup(`${dict.map_hub_popup}: ${itinerary.arrival_label}`);
  hubMarker.addTo(mapLayerGroup);

  const coveMarker = L.circleMarker(coveLatLng, {
    radius: 8,
    color: '#0c4a6e',
    weight: 2,
    fillColor: '#0284c7',
    fillOpacity: 0.95,
  }).bindPopup(`${dict.map_cove_popup}: ${cove.cove_name} (${cove.zone_code})`);
  coveMarker.addTo(mapLayerGroup);

  L.polyline([hubLatLng, coveLatLng], {
    color: '#5c6b54',
    weight: 2.5,
    dashArray: '6,6',
  }).addTo(mapLayerGroup);

  for (const mp of (cove.marine_points || []).slice(0, 6)) {
    const m = L.circleMarker([mp.lat, mp.lon], {
      radius: 5,
      color: mp.zone === 'A' ? '#dc2626' : '#0369a1',
      weight: 1.5,
      fillColor: mp.zone === 'A' ? '#dc2626' : '#38bdf8',
      fillOpacity: 0.85,
    }).bindPopup(`${mp.name} · ${mp.kind_label} (Zona ${mp.zone})`);
    m.addTo(mapLayerGroup);
  }

  const bounds = L.latLngBounds([hubLatLng, coveLatLng]);
  mapInstance.fitBounds(bounds.pad(0.45), { maxZoom: 14 });
}

function renderPayload(data) {
  latestPayload = data;
  const dict = UI_STRINGS[state.lang] || UI_STRINGS.it;
  const counts = data.verified_counts || {};

  document.getElementById('stat-open-trails').textContent = String(counts.open_promontorio_trails ?? 552);
  document.getElementById('stat-closed-trails').textContent = String(counts.active_closure_trails_excluded ?? 8);
  document.getElementById('stat-marine-sites').textContent = String(counts.regulated_marine_sites ?? 65);
  document.getElementById('stat-golden-rules').textContent = `${counts.golden_rules_count ?? 6} IT/EN`;

  const itin = data.itinerary || {};
  document.getElementById('verdict-headline').textContent = `${dict.verdict_prefix} ${itin.hub_name || ''}`;
  document.getElementById('verdict-body').textContent = itin.bottleneck_avoided || '';

  // Step-by-step rows
  const stepsList = document.getElementById('itinerary-steps');
  stepsList.replaceChildren(
    ...(itin.steps || []).map(st =>
      el('li', {}, [
        el('span', { className: 'rows__name', textContent: st.phase }),
        el('span', { className: 'rows__value tag-inline tag-terra', textContent: `${itin.hours}h · ${itin.profile_label}` }),
        el('p', { className: 't-small', textContent: st.detail }),
      ])
    )
  );

  // Recommended open trails table
  const trails = data.recommended_trails || [];
  document.getElementById('trails-count-note').textContent = dict.trails_shown_fmt(
    trails.length,
    counts.open_promontorio_trails ?? 552
  );

  const trailsTbody = document.getElementById('trails-tbody');
  trailsTbody.replaceChildren(
    ...trails.map(t => {
      const badgeClass = t.is_decongestion ? 'tag-inline tag-terra' : 'tag-inline';
      const badgeLabel = t.is_decongestion ? dict.tag_decongestion : dict.tag_open;
      return el('tr', {}, [
        el('th', { scope: 'row' }, [
          el('span', { textContent: t.name }),
          t.ref_code ? el('span', { className: 't-small muted tabular', textContent: ` (CAI ${t.ref_code})` }) : null,
        ]),
        el('td', { 'data-label': dict.th_trail_start, textContent: t.start_point || '–' }),
        el('td', { 'data-label': dict.th_trail_dur, className: 'num tabular', textContent: t.duration_label || '–' }),
        el(
          'td',
          { 'data-label': dict.th_trail_km, className: 'num tabular' },
          [t.distance_km ? `${t.distance_km} km` : '–']
        ),
        el('td', { 'data-label': dict.th_trail_diff }, [
          el('span', { className: 'tag-inline', textContent: t.difficulty_label }),
        ]),
        el('td', { 'data-label': dict.th_trail_role }, [
          el('span', { className: badgeClass, textContent: badgeLabel }),
          el('div', { className: 't-small muted', textContent: t.why_recommended }),
          t.url
            ? el('a', {
                href: t.url,
                target: '_blank',
                rel: 'noopener noreferrer',
                className: 'row-btn t-small',
                textContent: dict.link_source,
              })
            : null,
        ]),
      ]);
    })
  );

  // Closed trails avoided (top 4 to keep screen clean and informative)
  const closures = (data.closed_trails_avoided || []).slice(0, 4);
  const closuresList = document.getElementById('closures-list');
  closuresList.replaceChildren(
    ...closures.map(c =>
      el('li', {}, [
        el('span', { className: 'rows__name', textContent: c.name }),
        el('span', {
          className: c.directly_impacts_hub ? 'rows__value tag-inline tag-warn' : 'rows__value tag-inline',
          textContent: c.directly_impacts_hub ? dict.tag_avoided_hub : dict.tag_avoided_other,
        }),
        el('p', { className: 't-small', textContent: c.status_alert }),
      ])
    )
  );

  // Cove & Marine rules
  const cove = data.cove_guide || {};
  document.getElementById('cove-zone-badge').textContent = cove.zone_code || 'ZONA C';
  document.getElementById('cove-coords').textContent = `${Number(cove.cove_lat || 0).toFixed(4)}° N, ${Number(
    cove.cove_lon || 0
  ).toFixed(4)}° E`;
  document.getElementById('cove-title').textContent = cove.cove_name || '';
  document.getElementById('cove-advice').textContent = cove.cove_advice || '';

  const coveRulesList = document.getElementById('cove-rules-list');
  const ruleEntries = Object.entries(cove.rules || {});
  coveRulesList.replaceChildren(
    ...ruleEntries.map(([k, val]) =>
      el('li', {}, [
        el('span', { className: 'rows__name', textContent: dict.cove_rule_labels[k] || k }),
        el('span', { className: 'rows__value tag-inline tag-mare', textContent: cove.zone_code || 'AMP' }),
        el('p', { className: 't-small', textContent: val || '' }),
      ])
    )
  );

  // Marine points table
  const marineTbody = document.getElementById('marine-tbody');
  marineTbody.replaceChildren(
    ...(cove.marine_points || []).map(mp =>
      el('tr', {}, [
        el('th', { scope: 'row', textContent: mp.name }),
        el('td', { 'data-label': dict.th_mp_kind }, [
          el('span', {
            className: mp.zone === 'A' ? 'tag-inline tag-warn' : 'tag-inline tag-mare',
            textContent: mp.kind_label,
          }),
        ]),
        el('td', { 'data-label': dict.th_mp_zone, textContent: `Zona ${mp.zone}` }),
        el('td', { 'data-label': dict.th_mp_borgo, textContent: mp.borgo }),
        el('td', { 'data-label': dict.th_mp_dist, className: 'num tabular', textContent: `${mp.distance_from_cove_km} km` }),
        el('td', { 'data-label': dict.th_mp_notes }, [
          el('span', { textContent: mp.notes ? `${mp.notes} ` : '' }),
          mp.url
            ? el('a', {
                href: mp.url,
                target: '_blank',
                rel: 'noopener noreferrer',
                className: 'row-btn t-small',
                textContent: dict.link_source,
              })
            : null,
        ]),
      ])
    )
  );

  // 6 Golden Rules table
  const rulesTbody = document.getElementById('rules-tbody');
  rulesTbody.replaceChildren(
    ...(data.golden_rules || []).map(r => {
      const act = r.act || {};
      const secAct = r.secondary_act;
      const sevClass = r.severity === 'forbidden' ? 'tag-inline tag-warn' : 'tag-inline tag-mare';
      return el('tr', {}, [
        el('th', { scope: 'row', className: 'num tabular', textContent: `0${r.number}` }),
        el('td', { 'data-label': dict.th_rule_title }, [
          el('strong', { textContent: r.title }),
          el('div', { className: 't-small', textContent: r.summary }),
        ]),
        el('td', { 'data-label': dict.th_rule_scope }, [
          el('span', { className: sevClass, textContent: r.code }),
          el('div', { className: 't-small muted', textContent: r.legal_ref }),
        ]),
        el('td', { 'data-label': dict.th_rule_penalty, textContent: r.penalty_note }),
        el('td', { 'data-label': dict.th_rule_act }, [
          act.url
            ? el('a', {
                href: act.url,
                target: '_blank',
                rel: 'noopener noreferrer',
                className: 'row-btn',
                textContent: `${act.act_ref || 'Atto'} · ${act.title || ''}`.slice(0, 78),
              })
            : el('span', { textContent: act.title || '' }),
          secAct && secAct.url
            ? el('div', { style: 'margin-top:4px;' }, [
                el('a', {
                  href: secAct.url,
                  target: '_blank',
                  rel: 'noopener noreferrer',
                  className: 'row-btn t-small muted',
                  textContent: `+ ${secAct.act_ref || 'Atto'}: ${(secAct.title || '').slice(0, 62)}`,
                }),
              ])
            : null,
        ]),
      ]);
    })
  );

  // Hotel / B&B Guest Sheet
  const leadTrail = trails[0];
  document.getElementById('brief-header-title').textContent = dict.brief_title;
  document.getElementById('brief-header-meta').textContent = `${itin.arrival_label || ''} · ${itin.hours || 4}h · ${
    itin.profile_label || ''
  }`;

  const briefRows = document.getElementById('brief-summary-rows');
  briefRows.replaceChildren(
    el('li', {}, [
      el('span', { className: 'rows__name', textContent: dict.brief_rows.arrival }),
      el('span', { className: 'rows__value tag-inline tag-terra', textContent: `${itin.hours}h` }),
      el('p', { className: 't-small', textContent: `${itin.arrival_label} — ${itin.transit_tip}` }),
    ]),
    el('li', {}, [
      el('span', { className: 'rows__name', textContent: dict.brief_rows.lead_trail }),
      el('span', {
        className: 'rows__value tag-inline',
        textContent: leadTrail ? `${leadTrail.duration_label} · ${leadTrail.distance_km || '–'} km` : dict.tag_open,
      }),
      el('p', {
        className: 't-small',
        textContent: leadTrail ? `${leadTrail.name} (${leadTrail.difficulty_label}) — ${leadTrail.why_recommended}` : '',
      }),
    ]),
    el('li', {}, [
      el('span', { className: 'rows__name', textContent: dict.brief_rows.avoided }),
      el('span', { className: 'rows__value tag-inline tag-warn', textContent: '0 chiusure' }),
      el('p', { className: 't-small', textContent: itin.bottleneck_avoided || '' }),
    ]),
    el('li', {}, [
      el('span', { className: 'rows__name', textContent: dict.brief_rows.cove }),
      el('span', { className: 'rows__value tag-inline tag-mare', textContent: cove.zone_code || 'AMP' }),
      el('p', { className: 't-small', textContent: `${cove.cove_name} — ${cove.cove_advice}` }),
    ]),
    el('li', {}, [
      el('span', { className: 'rows__name', textContent: dict.brief_rows.emergency }),
      el('span', { className: 'rows__value tabular', textContent: '1530 / 112' }),
      el('p', { className: 't-small', textContent: dict.brief_rows.emergency_val }),
    ])
  );

  const briefBox = document.getElementById('brief-textarea');
  briefBox.value = `${itin.concierge_brief_text || ''}\n${window.location.href}`;

  if (data.map_context) {
    renderMap(data.map_context, itin, cove);
  }
}

async function fetchAndRender() {
  applyStaticTranslations();
  syncUrlState();

  const qs = new URLSearchParams({
    arrival: state.arrival,
    hours: state.hours,
    profile: state.profile,
    lang: state.lang,
  });

  try {
    const resp = await fetch(`../api/team/08?${qs.toString()}`);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const payload = await resp.json();
    renderPayload(payload);
  } catch (err) {
    const fb = document.getElementById('verdict-body');
    if (fb) fb.textContent = `Errore caricamento API /api/team/08: ${err.message}`;
  }
}

function wireEvents() {
  const form = document.getElementById('config-form');
  form.addEventListener('change', ev => {
    const target = ev.target;
    if (target.id === 'sel-arrival') state.arrival = target.value;
    else if (target.id === 'sel-hours') state.hours = target.value;
    else if (target.id === 'sel-profile') state.profile = target.value;
    else if (target.id === 'sel-lang') state.lang = target.value;
    fetchAndRender();
  });

  for (const btn of document.querySelectorAll('[data-lang-btn]')) {
    btn.addEventListener('click', () => {
      const nextLang = btn.getAttribute('data-lang-btn');
      if (nextLang && nextLang !== state.lang) {
        state.lang = nextLang;
        fetchAndRender();
      }
    });
  }

  for (const chip of document.querySelectorAll('[data-preset]')) {
    chip.addEventListener('click', () => {
      const parts = (chip.getAttribute('data-preset') || '').split('|');
      if (parts.length === 3) {
        state.arrival = parts[0];
        state.hours = parts[1];
        state.profile = parts[2];
        fetchAndRender();
      }
    });
  }

  const statusNode = document.getElementById('share-feedback');

  document.getElementById('btn-copy-brief').addEventListener('click', async () => {
    const dict = UI_STRINGS[state.lang] || UI_STRINGS.it;
    const text = document.getElementById('brief-textarea').value;
    try {
      await navigator.clipboard.writeText(text);
      statusNode.textContent = dict.copied_brief;
    } catch {
      document.getElementById('brief-textarea').select();
      statusNode.textContent = dict.copied_brief;
    }
  });

  document.getElementById('btn-copy-link').addEventListener('click', async () => {
    const dict = UI_STRINGS[state.lang] || UI_STRINGS.it;
    try {
      await navigator.clipboard.writeText(window.location.href);
      statusNode.textContent = dict.copied_link;
    } catch {
      statusNode.textContent = window.location.href;
    }
  });

  document.getElementById('btn-print-brief').addEventListener('click', () => {
    window.print();
  });
}

readInitialUrlState();
wireEvents();
fetchAndRender();
