/**
 * Sito Campione Tier 3 — Logica Client-Side Zero-Bloat (`mediosito` + `PACK` + `ScooterLab` + `v.i.n.o.`)
 * Zero dipendenze esterne, zero innerHTML ([SECAI-G18]), < 16ms in-memory filtering.
 */

const state = {
  catalog: null,
  diagTree: null,
  verifiedKb: null,
  tickets: null,
  selectedDept: 'ALL',
  searchQuery: '',
  packAnswers: {},
  kbSearch: '',
};

export function computeOpenStatus(schedule, now = new Date()) {
  const parts = new Intl.DateTimeFormat('it-IT', {
    timeZone: 'Europe/Rome',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const key = String(map.weekday || '').slice(0, 3).toLowerCase();
  const dayIdx = { dom: 0, lun: 1, mar: 2, mer: 3, gio: 4, ven: 5, sab: 6 }[key] ?? 1;
  const curHm = `${map.hour}:${map.minute}`;
  const slots = schedule[String(dayIdx)] || [];

  for (const [open, close] of slots) {
    if (curHm >= open && curHm < close) {
      return { open: true, dayIdx, label: `Aperto ora · fino alle ${close}` };
    }
    if (curHm < open) {
      return { open: false, dayIdx, label: `Chiuso ora · apre oggi alle ${open}` };
    }
  }
  return { open: false, dayIdx, label: 'Chiuso ora · vedi orari completi' };
}

function renderOpenStatus() {
  if (!state.catalog?.schedule) return;
  const status = computeOpenStatus(state.catalog.schedule);
  const pill = document.getElementById('open-status-pill');
  if (pill) {
    pill.dataset.open = String(status.open);
    pill.textContent = status.label;
  }
  document.querySelectorAll('#hours-tbody tr[data-day]').forEach((row) => {
    if (Number(row.dataset.day) === status.dayIdx) {
      row.setAttribute('aria-current', 'date');
    } else {
      row.removeAttribute('aria-current');
    }
  });
}

function renderPackQuestions() {
  const host = document.getElementById('pack-questions');
  if (!host || !state.diagTree) return;
  host.replaceChildren();

  for (const q of state.diagTree.questions) {
    if (!state.packAnswers[q.id] && q.options[0]) {
      state.packAnswers[q.id] = q.options[0].value;
    }
    const wrapper = document.createElement('div');
    wrapper.className = 'field';

    const label = document.createElement('label');
    const selectId = `pack-q-${q.id}`;
    label.htmlFor = selectId;
    label.textContent = q.label;

    const select = document.createElement('select');
    select.id = selectId;
    select.name = q.id;
    select.className = 'select';

    for (const opt of q.options) {
      const o = document.createElement('option');
      o.value = opt.value;
      o.textContent = opt.label;
      if (state.packAnswers[q.id] === opt.value) o.selected = true;
      select.appendChild(o);
    }

    select.addEventListener('change', () => {
      state.packAnswers[q.id] = select.value;
      renderPackOutcome();
    });

    wrapper.append(label, select);
    host.appendChild(wrapper);
  }
}

function findBestOutcome() {
  const outcomes = state.diagTree?.outcomes || [];
  let best = outcomes[0] || null;
  let bestScore = -1;

  for (const out of outcomes) {
    const entries = Object.entries(out.match || {});
    let matches = 0;
    let mismatch = false;
    for (const [k, v] of entries) {
      if (state.packAnswers[k] === v) matches += 1;
      else mismatch = true;
    }
    if (!mismatch && matches > bestScore) {
      bestScore = matches;
      best = out;
    }
  }
  return best;
}

function renderPackOutcome() {
  const out = findBestOutcome();
  if (!out || !state.verifiedKb) return;

  document.getElementById('pack-out-title').textContent = out.title;
  document.getElementById('pack-out-price').textContent = out.priceBand;
  document.getElementById('pack-out-text').textContent = out.recommendation;

  const citeList = document.getElementById('pack-out-citations');
  citeList.replaceChildren();

  const kbFilter = state.kbSearch.trim().toLowerCase();
  const sourcePool = kbFilter
    ? state.verifiedKb.sources.filter((s) =>
        `${s.id} ${s.title} ${s.reference} ${s.summary}`.toLowerCase().includes(kbFilter),
      )
    : state.verifiedKb.sources.filter((s) => out.citations.includes(s.id));

  const displaySources = sourcePool.length ? sourcePool : state.verifiedKb.sources.slice(0, 2);

  for (const src of displaySources) {
    const li = document.createElement('li');
    const code = document.createElement('span');
    code.className = 'cite-code';
    code.textContent = `[${src.id}] `;
    const strong = document.createElement('strong');
    strong.textContent = `${src.title} (${src.reference}): `;
    const span = document.createElement('span');
    span.textContent = src.summary;
    li.append(code, strong, span);
    citeList.appendChild(li);
  }

  const applyBtn = document.getElementById('pack-apply-btn');
  applyBtn.onclick = () => {
    const det = document.getElementById('q-dettaglio');
    if (det) {
      det.value = `${out.whatsappIntent} (${out.priceBand})`;
      document.getElementById('preventivo')?.scrollIntoView({ behavior: 'smooth' });
      det.focus();
    }
  };
}

function renderDepartments() {
  const bar = document.getElementById('dept-bar');
  if (!bar || !state.catalog) return;
  bar.replaceChildren();

  for (const dept of state.catalog.departments) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dept-btn';
    const active = state.selectedDept === dept.id;
    btn.setAttribute('aria-pressed', String(active));
    btn.textContent = dept.label;
    btn.addEventListener('click', () => {
      state.selectedDept = dept.id;
      renderDepartments();
      renderCatalogItems();
      btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    bar.appendChild(btn);
  }
}

function renderCatalogItems() {
  const grid = document.getElementById('catalog-grid');
  const countEl = document.getElementById('catalog-count');
  if (!grid || !state.catalog) return;

  const q = state.searchQuery.trim().toLowerCase();
  const filtered = state.catalog.items.filter((item) => {
    const deptOk = state.selectedDept === 'ALL' || item.dept === state.selectedDept;
    if (!deptOk) return false;
    if (!q) return true;
    const hay = `${item.title} ${item.summary} ${item.priceBand} ${(item.tags || []).join(' ')}`.toLowerCase();
    return hay.includes(q);
  });

  countEl.textContent = `${filtered.length} soluzioni disponibili mostrate su ${state.catalog.items.length}`;
  grid.replaceChildren();

  for (const item of filtered) {
    const card = document.createElement('article');
    card.className = 'cat-item';

    const top = document.createElement('div');
    const meta = document.createElement('div');
    meta.className = 'cat-meta';
    const avail = document.createElement('span');
    avail.textContent = item.availability;
    const price = document.createElement('strong');
    price.textContent = item.priceBand;
    meta.append(avail, price);

    const h3 = document.createElement('h3');
    h3.textContent = item.title;

    const p = document.createElement('p');
    p.textContent = item.summary;

    top.append(meta, h3, p);

    if (item.vinoScore) {
      const vino = document.createElement('div');
      vino.className = 'vino-line';
      vino.textContent = `Valutazione v.i.n.o.: ${item.vinoScore}`;
      top.appendChild(vino);
    }

    const action = document.createElement('button');
    action.type = 'button';
    action.className = 'btn';
    action.textContent = 'Chiedi disponibilità / preventivo';
    action.addEventListener('click', () => {
      const det = document.getElementById('q-dettaglio');
      if (det) {
        det.value = `${item.title} (${item.priceBand})`;
        document.getElementById('preventivo')?.scrollIntoView({ behavior: 'smooth' });
        det.focus();
      }
    });

    card.append(top, action);
    grid.appendChild(card);
  }
}

function renderTicketLookup(codeRaw) {
  const out = document.getElementById('ticket-result');
  if (!out || !state.tickets) return;
  out.replaceChildren();

  const code = String(codeRaw || '').trim().toUpperCase();
  const record = state.tickets.tickets?.[code];

  if (!record) {
    const msg = document.createElement('p');
    msg.textContent = `Codice "${code}" non trovato. Prova con uno dei codici dimostrativi: TL-4821, TL-5104 o TL-5290.`;
    out.appendChild(msg);
    return;
  }

  const title = document.createElement('strong');
  title.textContent = `${code} · ${record.zone} — ${record.stage}`;
  const detail = document.createElement('p');
  detail.textContent = `${record.workType}. Prossimo passo: ${record.nextStep}.`;
  out.append(title, detail);
}

function setupQuoteForm() {
  const form = document.getElementById('quote-form');
  const reparto = document.getElementById('q-reparto');
  const detLabel = document.getElementById('q-dettaglio-label');
  const feedback = document.getElementById('quote-feedback');
  if (!form) return;

  reparto?.addEventListener('change', () => {
    const val = reparto.value;
    if (val.includes('Climatizzatori')) {
      detLabel.textContent = 'Numero stanze da climatizzare e piano *';
    } else if (val.includes('Manutenzione')) {
      detLabel.textContent = 'Marca caldaia e ultimo controllo eseguito *';
    } else {
      detLabel.textContent = 'Modello attuale o esigenza specifica *';
    }
  });

  form.querySelectorAll('input, select').forEach((ctrl) => {
    ctrl.addEventListener('input', () => {
      ctrl.removeAttribute('aria-invalid');
    });
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const hp = document.getElementById('quote-hp');
    if (hp && hp.value) return;

    if (!form.checkValidity()) {
      const firstInvalid = form.querySelector(':invalid');
      if (firstInvalid) {
        firstInvalid.setAttribute('aria-invalid', 'true');
        firstInvalid.focus();
      }
      feedback.textContent = 'Controlla i campi evidenziati per preparare la richiesta.';
      return;
    }

    const fd = new FormData(form);
    const lines = [
      '[SITO:termoclima-levante] Richiesta dal sito:',
      `- Intervento: ${fd.get('reparto')}`,
      `- Dettaglio: ${fd.get('dettaglio')}`,
      `- Zona: ${fd.get('zona')}`,
      `- Contatto: ${fd.get('nome')} (${fd.get('telefono')})`,
    ];
    const encoded = encodeURIComponent(lines.join('\n'));
    const demoWaUrl = `https://wa.me/39010000000?text=${encoded}`;

    feedback.textContent = `Messaggio strutturato pronto (${lines[1]} · ${lines[3]}). Nel sito reale del cliente questo pulsante apre direttamente https://wa.me/... con il testo già compilato: ${decodeURIComponent(encoded).replace(/\n/g, ' | ')} (${demoWaUrl.slice(0, 38)}…)`;
  });
}

async function init() {
  const [catRes, treeRes, kbRes, tckRes] = await Promise.all([
    fetch('./data/catalog.json'),
    fetch('./data/diagnostic-tree.json'),
    fetch('./data/verified-kb.json'),
    fetch('./data/tickets.public.json'),
  ]);

  state.catalog = await catRes.json();
  state.diagTree = await treeRes.json();
  state.verifiedKb = await kbRes.json();
  state.tickets = await tckRes.json();

  renderOpenStatus();
  renderPackQuestions();
  renderPackOutcome();
  renderDepartments();
  renderCatalogItems();
  renderTicketLookup('TL-4821');
  setupQuoteForm();

  document.getElementById('kb-query')?.addEventListener('input', (e) => {
    state.kbSearch = e.target.value;
    renderPackOutcome();
  });

  document.getElementById('cat-search')?.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    renderCatalogItems();
  });

  document.getElementById('ticket-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = document.getElementById('ticket-code')?.value;
    renderTicketLookup(val);
  });
}

init();
