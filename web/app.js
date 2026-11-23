import {
  BYOK_PROVIDERS,
  checkProxyHealth,
  exportPortableStateJson,
  extractKn5Url,
  importPortableStateJson,
  loadByokConfig,
  prewarmGateway,
  runDeterministicFallback,
  runServiceAI,
  saveByokConfig,
} from './ai-client.js';

const state = {
  dataset: null,
  proxyHealth: { reachable: false, proxyReady: false, providers: [] },
  filter: 'all',
  activeTab: 'leslie',
  drawerMode: 'playground',
  runToken: 0,
  selectedLeslieId: null,
  selectedKn5Id: null,
  customKn5Item: null,
  kn5UrlInput: '',
  resuscipackQuery: '',
};

const SAFE_MD_ELEMENTS = [
  'p', 'h3', 'strong', 'em', 'code', 'pre', 'ul', 'ol', 'li', 'blockquote', 'br', 'details', 'summary',
];

// I blocchi di codice grezzi (YAML, JSON…) restano dietro un clic esplicito.
const SOURCE_SUMMARY_LABEL = 'Vedi sorgente';

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inlineMarkdownToHtml(line) {
  let out = escapeHtml(line);
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  return out;
}

function markdownToHtml(md) {
  const lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
  const html = [];
  let inCode = false;
  let codeLines = [];
  let listType = null;

  const closeList = () => {
    if (listType) {
      html.push(`</${listType}>`);
      listType = null;
    }
  };

  for (const rawLine of lines) {
    if (rawLine.trim().startsWith('```')) {
      closeList();
      if (inCode) {
        html.push(
          `<details><summary>${SOURCE_SUMMARY_LABEL}</summary><pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre></details>`,
        );
        codeLines = [];
        inCode = false;
      } else {
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      codeLines.push(rawLine);
      continue;
    }

    const line = rawLine.trim();
    if (!line) {
      closeList();
      continue;
    }

    if (line.startsWith('### ') || line.startsWith('## ')) {
      closeList();
      const title = line.replace(/^#{2,3}\s+/, '');
      html.push(`<h3>${inlineMarkdownToHtml(title)}</h3>`);
      continue;
    }

    if (line.startsWith('> ')) {
      closeList();
      html.push(`<blockquote>${inlineMarkdownToHtml(line.slice(2))}</blockquote>`);
      continue;
    }

    const ulMatch = line.match(/^[-*]\s+(.*)$/);
    if (ulMatch) {
      if (listType !== 'ul') {
        closeList();
        listType = 'ul';
        html.push('<ul>');
      }
      html.push(`<li>${inlineMarkdownToHtml(ulMatch[1])}</li>`);
      continue;
    }

    const olMatch = line.match(/^\d+\.\s+(.*)$/);
    if (olMatch) {
      if (listType !== 'ol') {
        closeList();
        listType = 'ol';
        html.push('<ol>');
      }
      html.push(`<li>${inlineMarkdownToHtml(olMatch[1])}</li>`);
      continue;
    }

    closeList();
    html.push(`<p>${inlineMarkdownToHtml(line)}</p>`);
  }

  if (inCode && codeLines.length) {
    html.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
  }
  closeList();
  return html.join('');
}

function appendInlineNodes(parent, text) {
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  for (const match of text.matchAll(tokenRegex)) {
    if (match.index > lastIndex) {
      parent.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
    }
    const token = match[0];
    if (token.startsWith('**')) {
      const el = document.createElement('strong');
      el.textContent = token.slice(2, -2);
      parent.appendChild(el);
    } else if (token.startsWith('`')) {
      const el = document.createElement('code');
      el.textContent = token.slice(1, -1);
      parent.appendChild(el);
    } else if (token.startsWith('*')) {
      const el = document.createElement('em');
      el.textContent = token.slice(1, -1);
      parent.appendChild(el);
    }
    lastIndex = match.index + token.length;
  }
  if (lastIndex < text.length) {
    parent.appendChild(document.createTextNode(text.slice(lastIndex)));
  }
}

export function safeRenderMarkdown(container, md) {
  if (typeof container.setHTML === 'function' && typeof Document.parseHTML === 'function') {
    const html = markdownToHtml(md);
    container.setHTML(html, { sanitizer: { elements: SAFE_MD_ELEMENTS, attributes: [] } });
    return;
  }

  // Fallback without native Sanitizer API: construct DOM nodes directly (zero innerHTML)
  container.replaceChildren();
  const lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
  let inCode = false;
  let codeLines = [];
  let currentList = null;

  const flushList = () => {
    currentList = null;
  };

  for (const rawLine of lines) {
    if (rawLine.trim().startsWith('```')) {
      flushList();
      if (inCode) {
        const details = document.createElement('details');
        const summary = document.createElement('summary');
        summary.textContent = SOURCE_SUMMARY_LABEL;
        const pre = document.createElement('pre');
        const code = document.createElement('code');
        code.textContent = codeLines.join('\n');
        pre.appendChild(code);
        details.append(summary, pre);
        container.appendChild(details);
        codeLines = [];
        inCode = false;
      } else {
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      codeLines.push(rawLine);
      continue;
    }

    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }

    if (line.startsWith('### ') || line.startsWith('## ')) {
      flushList();
      const h = document.createElement('h3');
      appendInlineNodes(h, line.replace(/^#{2,3}\s+/, ''));
      container.appendChild(h);
      continue;
    }

    if (line.startsWith('> ')) {
      flushList();
      const bq = document.createElement('blockquote');
      appendInlineNodes(bq, line.slice(2));
      container.appendChild(bq);
      continue;
    }

    const ulMatch = line.match(/^[-*]\s+(.*)$/);
    if (ulMatch) {
      if (!currentList || currentList.tagName !== 'UL') {
        currentList = document.createElement('ul');
        container.appendChild(currentList);
      }
      const li = document.createElement('li');
      appendInlineNodes(li, ulMatch[1]);
      currentList.appendChild(li);
      continue;
    }

    const olMatch = line.match(/^\d+\.\s+(.*)$/);
    if (olMatch) {
      if (!currentList || currentList.tagName !== 'OL') {
        currentList = document.createElement('ol');
        container.appendChild(currentList);
      }
      const li = document.createElement('li');
      appendInlineNodes(li, olMatch[1]);
      currentList.appendChild(li);
      continue;
    }

    flushList();
    const p = document.createElement('p');
    appendInlineNodes(p, line);
    container.appendChild(p);
  }
}

function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function updateEngineBadge() {
  const pill = document.getElementById('engine-status');
  const text = document.getElementById('engine-status-text');
  if (!pill || !text) return;
  const byok = loadByokConfig();

  pill.classList.remove('is-live', 'is-byok');

  if (byok) {
    pill.classList.add('is-byok');
    text.textContent = `BYOK: ${byok.provider} (${byok.model})`;
    return;
  }

  if (state.proxyHealth.proxyReady) {
    pill.classList.add('is-live');
    const count = state.proxyHealth.providers?.length || 1;
    text.textContent = `Proxy free-tier · ${count} provider · ${state.proxyHealth.dailyRemaining ?? '—'} richieste rimaste oggi`;
    return;
  }

  text.textContent = 'Solo locale deterministico (€0)';
}

// Testi umani per il pannello di ogni progetto (il gergo tecnico resta nel dataset / nei dettagli).
const PROJECT_PANELS = {
  leslie: {
    mode: 'playground',
    title: 'Leslie — trova clienti B2B',
    intro: "Scegli un'azienda d'esempio: Leslie la valuta e prepara il primo messaggio.",
    prompt: 'Questo contatto vale la pena? Dimmi perché in 3 punti e scrivi un primo messaggio breve.',
  },
  kn5: {
    mode: 'playground',
    title: 'kn5 — da video ad appunti',
    intro: "Scegli un video d'esempio o incolla un link: kn5 ne ricava appunti ordinati.",
    prompt: 'Fammi una scheda con riassunto in 4 punti, concetti chiave e 3 azioni pratiche.',
  },
  resuscipack: {
    mode: 'playground',
    title: 'resuscipack — chiedi alla biblioteca',
    intro: 'Cerca un argomento: la risposta cita solo fonti aperte e verificabili.',
    prompt: "Spiegami i concetti collegati e suggerisci un collegamento con un'altra disciplina, citando le fonti.",
  },
  scooterlab: {
    mode: 'playground',
    title: "ScooterLab — com'è andato il giro",
    intro: 'Un giro reale sulla costa ligure, registrato dal sensore montato sullo scooter.',
    prompt: "Com'è andato il giro? Dimmi i 2 momenti più critici e 3 consigli di guida.",
  },
  basilico: {
    mode: 'quick',
    serviceId: 'basilico',
    title: 'C.I.B.O. — lista della spesa',
    intro: 'Scrivi cosa vuoi cucinare e per quante persone: ricevi la lista pronta.',
    prompt: 'Spesa settimanale per 2 persone con cena di pesto, verdure di stagione e colazioni.',
  },
  mediometeo: {
    mode: 'quick',
    serviceId: 'mediometeo',
    title: 'MedioMeteo — previsioni per una zona',
    intro: 'Scrivi un comune o una zona della provincia di Genova.',
    prompt: 'Rapallo e Golfo del Tigullio — previsione sintetica terra e mare per oggi.',
  },
};

// Vecchi deep-link ?task= → pannello progetto equivalente
const TASK_TO_PROJECT = {
  spesa: 'basilico',
  meteo: 'mediometeo',
  libro: 'resuscipack',
  video: 'kn5',
  lead: 'leslie',
};

function buildFallbackThumbDataUri(project) {
  const accent = project.accessType === 'live' ? '#1b7a46' : '#c44922';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630">
    <rect width="1200" height="630" fill="#1c364d"/>
    <rect x="0" y="612" width="1200" height="18" fill="${accent}"/>
    <text x="600" y="300" text-anchor="middle" fill="#ffffff" font-family="system-ui,sans-serif" font-size="64" font-weight="700">${escapeHtml(project.title)}</text>
    <text x="600" y="370" text-anchor="middle" fill="#b8c7d9" font-family="system-ui,sans-serif" font-size="30">${escapeHtml(project.category)}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function externalLink(href, text, className = 'btn btn-sm') {
  const a = document.createElement('a');
  a.className = className;
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.textContent = text;
  return a;
}

function renderProjects() {
  const grid = document.getElementById('projects-grid');
  grid.replaceChildren();

  const items = state.dataset.projects.filter((p) =>
    state.filter === 'all' ? true : p.accessType === state.filter,
  );

  items.forEach((p, index) => {
    const card = document.createElement('article');
    card.className = 'project-card';

    const img = document.createElement('img');
    img.className = 'project-thumb';
    img.alt = '';
    img.width = 1200;
    img.height = 630;
    img.loading = index < 3 ? 'eager' : 'lazy';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => {
      if (!img.dataset.fallbackApplied) {
        img.dataset.fallbackApplied = '1';
        img.src = buildFallbackThumbDataUri(p);
      }
    });
    img.src = p.previewUrl || buildFallbackThumbDataUri(p);
    card.appendChild(img);

    const body = document.createElement('div');
    body.className = 'project-body';

    const badge = document.createElement('span');
    badge.className = `badge ${p.accessType === 'live' ? 'badge-live' : 'badge-playground'}`;
    badge.textContent = p.accessType === 'live' ? 'App online' : 'Provalo qui';
    body.appendChild(badge);

    const title = document.createElement('h3');
    title.textContent = p.title;
    body.appendChild(title);

    const pitch = document.createElement('p');
    pitch.className = 'project-pitch';
    pitch.textContent = p.pitch || p.summary;
    body.appendChild(pitch);

    const actions = document.createElement('div');
    actions.className = 'card-actions';

    if (p.accessType === 'playground') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-primary';
      btn.textContent = 'Provalo qui';
      btn.addEventListener('click', () => openProject(p.id));
      actions.appendChild(btn);
    } else {
      actions.appendChild(externalLink(p.liveUrl, "Apri l'app ↗", 'btn btn-primary'));
      if (PROJECT_PANELS[p.id]) {
        const preview = document.createElement('button');
        preview.type = 'button';
        preview.className = 'btn';
        preview.textContent = 'Anteprima qui';
        preview.addEventListener('click', () => openProject(p.id));
        actions.appendChild(preview);
      }
    }
    body.appendChild(actions);

    // Dettaglio tecnico: solo su richiesta esplicita
    const details = document.createElement('details');
    details.className = 'tech-details';
    const summaryEl = document.createElement('summary');
    summaryEl.textContent = 'Come è fatto';
    const techText = document.createElement('p');
    techText.textContent = p.summary;
    const tags = document.createElement('div');
    tags.className = 'tag-row';
    for (const s of p.stack) {
      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = s;
      tags.appendChild(tag);
    }
    const links = document.createElement('div');
    links.className = 'card-actions';
    links.appendChild(externalLink(p.repoUrl, 'Codice'));
    if (p.accessType === 'playground' && p.liveUrl) links.appendChild(externalLink(p.liveUrl, 'Sito del progetto ↗'));
    details.append(summaryEl, techText, tags, links);
    body.appendChild(details);

    card.appendChild(body);
    grid.appendChild(card);
  });
}

function buildTelemetrySvg(points) {
  const svgNS = 'http://www.w3.org/2000/svg';
  const w = 440;
  const h = 150;
  const pad = 22;
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.setAttribute('class', 'telemetry-chart');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Grafico velocità km/h e angolo di piega della sessione ScooterLab');

  const maxSpeed = 65;
  const maxLean = 35;
  const stepX = (w - pad * 2) / Math.max(1, points.length - 1);

  const speedPts = points
    .map((pt, i) => `${(pad + i * stepX).toFixed(1)},${(h - pad - (pt.speedKmh / maxSpeed) * (h - pad * 2)).toFixed(1)}`)
    .join(' ');
  const leanPts = points
    .map((pt, i) => `${(pad + i * stepX).toFixed(1)},${(h - pad - (pt.leanDeg / maxLean) * (h - pad * 2)).toFixed(1)}`)
    .join(' ');

  const speedLine = document.createElementNS(svgNS, 'polyline');
  speedLine.setAttribute('fill', 'none');
  speedLine.setAttribute('stroke', '#1c364d');
  speedLine.setAttribute('stroke-width', '2.5');
  speedLine.setAttribute('points', speedPts);
  svg.appendChild(speedLine);

  const leanLine = document.createElementNS(svgNS, 'polyline');
  leanLine.setAttribute('fill', 'none');
  leanLine.setAttribute('stroke', '#c44922');
  leanLine.setAttribute('stroke-width', '2');
  leanLine.setAttribute('stroke-dasharray', '4 3');
  leanLine.setAttribute('points', leanPts);
  svg.appendChild(leanLine);

  points.forEach((pt, i) => {
    const cx = pad + i * stepX;
    const cy = h - pad - (pt.speedKmh / maxSpeed) * (h - pad * 2);
    const dot = document.createElementNS(svgNS, 'circle');
    dot.setAttribute('cx', cx.toFixed(1));
    dot.setAttribute('cy', cy.toFixed(1));
    dot.setAttribute('r', '3.5');
    dot.setAttribute('fill', '#1c364d');
    svg.appendChild(dot);
  });

  return svg;
}

function getActiveContextAndMeta() {
  const pg = state.dataset.playgrounds;
  if (state.activeTab === 'leslie') {
    const item = pg.leslie.items.find((x) => x.id === state.selectedLeslieId) || pg.leslie.items[0];
    const context = [
      `Azienda: ${item.name}`,
      `Settore: ${item.sector} · Località: ${item.location}`,
      `Segnali: ${item.signals.join('; ')}`,
      `Note: ${item.notes}`,
    ].join('\n');
    return { context, meta: { item } };
  }

  if (state.activeTab === 'kn5') {
    const isCustom = state.selectedKn5Id === '__custom_url__' && state.customKn5Item;
    const item = isCustom
      ? state.customKn5Item
      : pg.kn5.items.find((x) => x.id === state.selectedKn5Id) || pg.kn5.items[0];
    const customBox = document.getElementById('kn5-transcript');
    const transcript = customBox ? customBox.value : item.transcript;
    const urlLine = item.url ? `URL: ${item.url}\n` : '';
    const context = `Titolo: ${item.title}\nFonte: ${item.source}\n${urlLine}Trascrizione:\n${transcript}`;
    return {
      context,
      meta: {
        item: { ...item, transcript },
        presetId: isCustom ? `url:${item.url}` : item.id,
        urlAlreadyExtracted: isCustom,
      },
    };
  }

  if (state.activeTab === 'resuscipack') {
    const activeItems = filterResuscipackItems();
    const items = activeItems.length ? activeItems : pg.resuscipack.items;
    const context = items
      .map((s) => `[${s.id}] ${s.title} (${s.discipline}, ${s.license}): ${s.excerpt}`)
      .join('\n');
    return { context, meta: { items } };
  }

  const s = pg.scooterlab.session;
  const context = [
    `Sessione: ${s.sessionId} · Veicolo: ${s.vehicle}`,
    `Hardware: ${s.hardware}`,
    `Tratta: ${s.route} (${s.distanceKm} km, ${s.durationMin} min, media ${s.avgSpeedKmh} km/h, max ${s.maxSpeedKmh} km/h, piega max ${s.maxLeanDeg}°, frenata max ${s.maxBrakeG} g)`,
    'Punti chiave:',
    ...s.points.map(
      (pt) => `- ${pt.t} ${pt.zone}: ${pt.speedKmh} km/h, piega ${pt.leanDeg}°, accel ${pt.accelG} g (${pt.note})`,
    ),
  ].join('\n');
  return { context, meta: { session: s } };
}

function filterResuscipackItems() {
  const q = state.resuscipackQuery.trim().toLowerCase();
  return state.dataset.playgrounds.resuscipack.items.filter(
    (s) =>
      !q ||
      s.title.toLowerCase().includes(q) ||
      s.discipline.toLowerCase().includes(q) ||
      s.excerpt.toLowerCase().includes(q) ||
      s.id.toLowerCase().includes(q),
  );
}

function makeDetails(summaryText, ...children) {
  const details = document.createElement('details');
  details.className = 'tech-details';
  const summary = document.createElement('summary');
  summary.textContent = summaryText;
  details.append(summary, ...children);
  return details;
}

function renderPlaygroundLeft() {
  const left = document.getElementById('playground-left');
  left.replaceChildren();
  if (state.drawerMode !== 'playground') return;
  const pg = state.dataset.playgrounds[state.activeTab];

  if (state.activeTab === 'leslie') {
    const list = document.createElement('div');
    list.className = 'preset-list';
    for (const lead of pg.items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `preset-item ${lead.id === state.selectedLeslieId ? 'is-selected' : ''}`;
      btn.setAttribute('aria-pressed', String(lead.id === state.selectedLeslieId));
      const strong = document.createElement('strong');
      strong.textContent = lead.name.replace(/\s*\(Demo\)\s*$/i, '');
      const span = document.createElement('span');
      span.textContent = `${lead.sector} · ${lead.location}`;
      btn.append(strong, span);
      btn.addEventListener('click', () => {
        state.selectedLeslieId = lead.id;
        renderPlaygroundLeft();
      });
      list.appendChild(btn);
    }
    left.appendChild(list);
  } else if (state.activeTab === 'kn5') {
    const urlField = document.createElement('div');
    urlField.className = 'field';
    const urlLabel = document.createElement('label');
    urlLabel.setAttribute('for', 'kn5-url-input');
    urlLabel.textContent = 'Incolla un link pubblico (YouTube o articolo)';

    const urlRow = document.createElement('div');
    urlRow.className = 'inline-row';
    const urlInput = document.createElement('input');
    urlInput.id = 'kn5-url-input';
    urlInput.className = 'input';
    urlInput.type = 'url';
    urlInput.placeholder = 'https://…';
    urlInput.value = state.kn5UrlInput;
    urlInput.addEventListener('input', (e) => {
      state.kn5UrlInput = e.target.value;
    });

    const urlBtn = document.createElement('button');
    urlBtn.id = 'kn5-url-btn';
    urlBtn.type = 'button';
    urlBtn.className = 'btn btn-sm';
    urlBtn.textContent = 'Usa questo link';
    urlBtn.addEventListener('click', () => handleKn5UrlExtract(urlInput.value));
    urlInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleKn5UrlExtract(urlInput.value);
      }
    });

    urlRow.append(urlInput, urlBtn);
    urlField.append(urlLabel, urlRow);

    const list = document.createElement('div');
    list.className = 'preset-list';
    const addItem = (id, titleText, subText) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `preset-item ${state.selectedKn5Id === id ? 'is-selected' : ''}`;
      btn.setAttribute('aria-pressed', String(state.selectedKn5Id === id));
      const strong = document.createElement('strong');
      strong.textContent = titleText;
      const span = document.createElement('span');
      span.textContent = subText;
      btn.append(strong, span);
      btn.addEventListener('click', () => {
        state.selectedKn5Id = id;
        renderPlaygroundLeft();
      });
      list.appendChild(btn);
    };
    if (state.customKn5Item) {
      addItem('__custom_url__', `🔗 ${state.customKn5Item.title}`, 'Dal tuo link');
    }
    for (const item of pg.items) {
      addItem(item.id, item.title, item.author || item.source);
    }
    left.append(list, urlField);

    const active =
      state.selectedKn5Id === '__custom_url__' && state.customKn5Item
        ? state.customKn5Item
        : pg.items.find((x) => x.id === state.selectedKn5Id) || pg.items[0];
    const ta = document.createElement('textarea');
    ta.id = 'kn5-transcript';
    ta.className = 'textarea';
    ta.rows = 5;
    ta.value = active.transcript;
    ta.setAttribute('aria-label', 'Testo del video (modificabile)');
    left.appendChild(makeDetails('Vedi o modifica il testo del video', ta));
  } else if (state.activeTab === 'resuscipack') {
    const field = document.createElement('div');
    field.className = 'field';
    const label = document.createElement('label');
    label.setAttribute('for', 'resuscipack-search');
    label.textContent = 'Cerca tra le fonti (es. git, crittografia, sicurezza)';
    const input = document.createElement('input');
    input.id = 'resuscipack-search';
    input.className = 'input';
    input.type = 'search';
    input.value = state.resuscipackQuery;
    const sourcesBox = document.createElement('div');
    sourcesBox.className = 'preset-list';
    input.addEventListener('input', (e) => {
      state.resuscipackQuery = e.target.value;
      renderResuscipackSources(sourcesBox);
    });
    field.append(label, input);
    left.append(field, sourcesBox);
    renderResuscipackSources(sourcesBox);

    if (pg.bookViewUrl) {
      const bookLine = document.createElement('p');
      bookLine.className = 'drawer-note';
      bookLine.append('Vuoi leggerlo per intero? ');
      bookLine.appendChild(externalLink(pg.bookViewUrl, 'Apri il libro ↗', ''));
      left.appendChild(bookLine);
    }
  } else if (state.activeTab === 'scooterlab') {
    const s = pg.session;
    const summary = document.createElement('p');
    summary.className = 'drawer-summary';
    summary.textContent = `Giro di ${String(s.distanceKm).replace('.', ',')} km in ${s.durationMin} minuti, punta massima ${Math.round(s.maxSpeedKmh)} km/h e piega fino a ${Math.round(s.maxLeanDeg)}°.`;
    left.appendChild(summary);

    const kpis = document.createElement('div');
    kpis.className = 'kpi-row';
    [
      ['Distanza', `${s.distanceKm} km`],
      ['Vel. max', `${s.maxSpeedKmh} km/h`],
      ['Piega max', `${s.maxLeanDeg}°`],
      ['Frenata max', `${s.maxBrakeG} g`],
    ].forEach(([k, v]) => {
      const box = document.createElement('div');
      box.className = 'kpi';
      const sm = document.createElement('small');
      sm.textContent = k;
      const st = document.createElement('strong');
      st.textContent = v;
      box.append(sm, st);
      kpis.appendChild(box);
    });
    const legend = document.createElement('p');
    legend.className = 'drawer-note';
    legend.textContent = `Linea continua: velocità · Tratteggiata: piega · ${s.route}`;
    left.appendChild(makeDetails('Dati e grafico del giro', kpis, buildTelemetrySvg(s.points), legend));
  }
}

function renderResuscipackSources(container) {
  container.replaceChildren();
  const items = filterResuscipackItems();
  if (!items.length) {
    const empty = document.createElement('p');
    empty.className = 'drawer-note';
    empty.textContent = 'Nessuna fonte trovata: prova un’altra parola.';
    container.appendChild(empty);
    return;
  }
  for (const s of items) {
    const card = document.createElement('div');
    card.className = 'preset-item is-static';
    const strong = document.createElement('strong');
    strong.textContent = s.title;
    const span = document.createElement('span');
    span.textContent = s.discipline;
    card.append(strong, span);
    container.appendChild(card);
  }
}

function renderMeta(el, label) {
  el.replaceChildren();
  if (!label) return;
  const p = document.createElement('p');
  p.textContent = label;
  el.appendChild(makeDetails('Come è stata generata', p));
}

function resetRunButton() {
  const runBtn = document.getElementById('pg-run-btn');
  runBtn.disabled = false;
  runBtn.textContent = 'Analizza';
}

function enableLightDismiss(dialog) {
  // Fallback per browser senza <dialog closedby="any"> (es. Safari)
  if ('closedBy' in HTMLDialogElement.prototype) return;
  const outside = (e) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let pressedOutside = false;
  dialog.addEventListener('pointerdown', (e) => {
    pressedOutside = outside(e);
  });
  dialog.addEventListener('pointerup', (e) => {
    if (pressedOutside && outside(e)) dialog.close();
  });
}

function openProject(projectId) {
  const panel = PROJECT_PANELS[projectId];
  if (!panel) return;
  if (panel.mode === 'playground' && !state.dataset.playgrounds[projectId]) return;

  // Invalida eventuali richieste in volo del progetto precedente
  state.runToken += 1;
  state.activeTab = projectId;
  state.drawerMode = panel.mode;
  resetRunButton();

  setText('pg-active-title', panel.title);
  setText('pg-intro', panel.intro);
  document.getElementById('pg-prompt').value = panel.prompt;
  document.getElementById('pg-notice').replaceChildren();
  renderPlaygroundLeft();

  const output = document.getElementById('pg-output');
  const badge = document.getElementById('pg-mode-badge');
  const metaEl = document.getElementById('pg-meta');

  if (panel.mode === 'playground') {
    const pg = state.dataset.playgrounds[projectId];
    const { meta } = getActiveContextAndMeta();
    const snapshot = runDeterministicFallback(projectId, pg.defaultAction, state.dataset, meta);
    safeRenderMarkdown(output, snapshot);
    output.hidden = false;
    badge.hidden = false;
    badge.textContent = 'Esempio pronto';
    renderMeta(metaEl, 'Esempio prescaricato: nessuna chiamata AI, costo €0. Premi "Analizza" per una risposta nuova.');
  } else {
    output.replaceChildren();
    output.hidden = true;
    badge.hidden = true;
    renderMeta(metaEl, '');
  }

  const drawer = document.getElementById('pg-drawer');
  if (!drawer.open) drawer.showModal();
  drawer.querySelector('.drawer-body')?.scrollTo?.(0, 0);
}

const FALLBACK_NOTICE = "L'AI online è occupata: questa è la risposta preparata in locale.";

function renderNotice(container, result) {
  container.replaceChildren();
  const isFallback = result.mode === 'local-fallback';
  if (!result.notice && !isFallback) return;
  const bar = document.createElement('div');
  bar.className = 'notice-bar';
  const span = document.createElement('span');
  span.textContent = isFallback && result.suggestByok ? FALLBACK_NOTICE : result.notice;
  bar.appendChild(span);

  if (result.suggestByok) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'link-btn';
    btn.textContent = 'Usa la tua chiave AI';
    btn.addEventListener('click', openByokDialog);
    bar.appendChild(btn);
  }
  container.appendChild(bar);
}

function engineLabel(result) {
  const cacheLabel = result.cached ? ' · dalla cache, €0' : '';
  return `Motore: ${result.providerLabel || result.provider} (${result.model || 'locale'})${cacheLabel}`;
}

function resultBadge(result) {
  if (result.mode === 'local-fallback') return 'Risposta rapida';
  if (result.cached) return 'Risposta pronta';
  return 'AI';
}

async function handleKn5UrlExtract(rawUrl, autoRun = true) {
  const cleanUrl = String(rawUrl || '').trim();
  if (!cleanUrl) return false;

  state.kn5UrlInput = cleanUrl;
  const token = state.runToken;
  const urlBtn = document.getElementById('kn5-url-btn');
  const noticeEl = document.getElementById('pg-notice');
  const badge = document.getElementById('pg-mode-badge');

  if (urlBtn) {
    urlBtn.disabled = true;
    urlBtn.textContent = 'Lettura…';
  }
  badge.hidden = false;
  badge.textContent = 'Lettura link…';

  const res = await extractKn5Url(cleanUrl);
  if (token !== state.runToken) return false;
  if (urlBtn) {
    urlBtn.disabled = false;
    urlBtn.textContent = 'Usa questo link';
  }

  if (!res.ok) {
    badge.textContent = 'Link non letto';
    renderNotice(noticeEl, { notice: res.message, suggestByok: false });
    return false;
  }

  const ex = res.extracted;
  state.customKn5Item = {
    id: '__custom_url__',
    title: ex.title,
    source: ex.source,
    author: ex.author || ex.source,
    url: ex.url,
    transcript: ex.content,
    warning: ex.warning || null,
  };
  state.selectedKn5Id = '__custom_url__';
  renderPlaygroundLeft();

  const promptEl = document.getElementById('pg-prompt');
  if (!promptEl.value.trim() || /^https?:\/\/\S+$/i.test(promptEl.value.trim())) {
    promptEl.value = PROJECT_PANELS.kn5.prompt;
  }

  if (autoRun) {
    await runPlayground(ex.warning);
  }
  return true;
}

async function buildQuickTaskContext(serviceId, prompt) {
  let context = '';
  let urlAlreadyExtracted = false;
  let finalPrompt = prompt;
  if (serviceId === 'kn5') {
    const urlMatch = prompt.match(/https?:\/\/[^\s<>"')]+/i);
    if (urlMatch) {
      const exRes = await extractKn5Url(urlMatch[0]);
      if (exRes.ok && exRes.extracted) {
        const ex = exRes.extracted;
        context = `Titolo: ${ex.title}\nFonte: ${ex.source}\nURL: ${ex.url}\n${ex.content}`;
        urlAlreadyExtracted = true;
        finalPrompt = prompt.replace(urlMatch[0], '').trim() || 'Genera una scheda testuale sintetica.';
      }
    }
  }
  return { context, finalPrompt, meta: { urlAlreadyExtracted } };
}

async function runPlayground(extraNotice = null) {
  const runBtn = document.getElementById('pg-run-btn');
  const output = document.getElementById('pg-output');
  const metaEl = document.getElementById('pg-meta');
  const noticeEl = document.getElementById('pg-notice');
  const badge = document.getElementById('pg-mode-badge');
  let prompt = document.getElementById('pg-prompt').value.trim();

  if (!prompt) return;

  const token = ++state.runToken;
  const isQuick = state.drawerMode === 'quick';

  // Se l'utente ha incollato un URL direttamente nel box richiesta di kn5, estrailo prima
  if (!isQuick && state.activeTab === 'kn5') {
    const urlMatch = prompt.match(/https?:\/\/[^\s<>"')]+/i);
    if (urlMatch && (!state.customKn5Item || state.customKn5Item.url !== urlMatch[0])) {
      const ok = await handleKn5UrlExtract(urlMatch[0], false);
      if (!ok || token !== state.runToken) return;
      const stripped = prompt.replace(urlMatch[0], '').trim();
      prompt = stripped || PROJECT_PANELS.kn5.prompt;
      document.getElementById('pg-prompt').value = prompt;
    }
  }

  runBtn.disabled = true;
  runBtn.textContent = 'Sto pensando…';
  badge.hidden = false;
  badge.textContent = 'In corso';
  noticeEl.replaceChildren();

  let request;
  if (isQuick) {
    const serviceId = PROJECT_PANELS[state.activeTab].serviceId;
    const { context, finalPrompt, meta } = await buildQuickTaskContext(serviceId, prompt);
    request = { serviceId, prompt: finalPrompt, context, dataset: state.dataset, meta };
  } else {
    const { context, meta } = getActiveContextAndMeta();
    request = { serviceId: state.activeTab, prompt, context, dataset: state.dataset, meta };
  }

  const result = await runServiceAI(request);

  // Il pannello è stato chiuso o è cambiato progetto: scarta la risposta tardiva
  if (token !== state.runToken) return;

  if (extraNotice && !result.notice) {
    result.notice = extraNotice;
  }

  safeRenderMarkdown(output, result.text);
  output.hidden = false;
  renderMeta(metaEl, engineLabel(result));
  badge.textContent = resultBadge(result);
  renderNotice(noticeEl, result);
  resetRunButton();
}

async function runAssistant(question) {
  const output = document.getElementById('assistant-output');
  const metaEl = document.getElementById('assistant-meta');
  const submitBtn = document.getElementById('assistant-submit');
  const q = question.trim();
  if (!q) return;

  submitBtn.disabled = true;
  submitBtn.textContent = '…';

  const context = [
    `Profilo: ${state.dataset.profile.tagline}. ${state.dataset.profile.bio}`,
    'Progetti:',
    ...state.dataset.projects.map(
      (p) => `- ${p.title} (${p.category}, ${p.badge}): ${p.summary}`,
    ),
  ].join('\n');

  const result = await runServiceAI({
    serviceId: 'assistant',
    prompt: q,
    context,
    dataset: state.dataset,
  });

  safeRenderMarkdown(output, result.text);
  output.hidden = false;
  renderMeta(metaEl, `Motore: ${result.providerLabel || result.provider}${result.cached ? ' · dalla cache, €0' : ''}`);

  submitBtn.disabled = false;
  submitBtn.textContent = 'Chiedi';
}

function setupByokDialog() {
  const dialog = document.getElementById('byok-dialog');
  const openBtn = document.getElementById('open-byok-btn');
  const providerSel = document.getElementById('byok-provider');
  const modelInput = document.getElementById('byok-model');
  const keyInput = document.getElementById('byok-key');
  const link = document.getElementById('byok-provider-link');
  const form = document.getElementById('byok-form');
  const clearBtn = document.getElementById('byok-clear-btn');
  const ramOnlyChk = document.getElementById('byok-ram-only');

  enableLightDismiss(dialog);

  dialog.addEventListener('close', () => {
    dialog.returnValue = '';
  });

  const syncProviderFields = () => {
    const p = BYOK_PROVIDERS[providerSel.value];
    if (!p) return;
    modelInput.value = p.defaultModel;
    keyInput.placeholder = p.placeholder;
    link.href = p.keyUrl;
    link.textContent = `Ottieni una chiave su ${p.label}`;
  };

  providerSel.addEventListener('change', syncProviderFields);

  openBtn?.addEventListener('click', openByokDialog);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    saveByokConfig({
      provider: providerSel.value,
      model: modelInput.value,
      apiKey: keyInput.value,
      ramOnly: Boolean(ramOnlyChk?.checked),
    });
    updateEngineBadge();
    dialog.close();
  });

  clearBtn.addEventListener('click', () => {
    saveByokConfig(null);
    keyInput.value = '';
    if (ramOnlyChk) ramOnlyChk.checked = false;
    updateEngineBadge();
    dialog.close();
  });

  const exportBtn = document.getElementById('byok-export-btn');
  exportBtn?.addEventListener('click', () => {
    const json = exportPortableStateJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'noobucodonosor-state.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  const importBtn = document.getElementById('byok-import-btn');
  importBtn?.addEventListener('click', () => {
    const raw = globalThis.prompt?.('Incolla il JSON esportato da Noobucodonosor:');
    if (!raw) return;
    try {
      importPortableStateJson(raw);
      updateEngineBadge();
      openByokDialog();
    } catch {
      globalThis.alert?.('JSON non valido.');
    }
  });

  syncProviderFields();
}

function openByokDialog() {
  const dialog = document.getElementById('byok-dialog');
  const existing = loadByokConfig();
  if (existing) {
    document.getElementById('byok-provider').value = existing.provider;
    document.getElementById('byok-model').value = existing.model;
    document.getElementById('byok-key').value = existing.apiKey;
    const ramOnlyChk = document.getElementById('byok-ram-only');
    if (ramOnlyChk) ramOnlyChk.checked = Boolean(existing.ramOnly);
  }
  dialog.showModal();
}

function setupDrawer() {
  const drawer = document.getElementById('pg-drawer');
  enableLightDismiss(drawer);
  drawer.addEventListener('close', () => {
    drawer.returnValue = '';
    state.runToken += 1; // scarta risposte in volo
    resetRunButton();
    // Chiudendo un deep-link ?app= si torna alla vetrina pulita
    if (globalThis.location?.search && globalThis.location.protocol !== 'file:') {
      globalThis.history?.replaceState({}, '', globalThis.location.pathname);
      document.title = DEFAULT_TITLE;
    }
  });
  document.getElementById('pg-run-btn').addEventListener('click', () => runPlayground());
}

const DEFAULT_TITLE = document.title;

function applyDeepLink() {
  const params = new URLSearchParams(globalThis.location?.search || '');
  const appParam = (params.get('app') || '').trim().toLowerCase();
  const taskParam = (params.get('task') || '').trim().toLowerCase();
  const target = PROJECT_PANELS[appParam] ? appParam : TASK_TO_PROJECT[taskParam];

  if (target) {
    openProject(target);
    const project = state.dataset.projects.find((p) => p.id === target);
    if (project) document.title = `${project.title} — Noobucodonosor`;
    const urlParam = (params.get('url') || '').trim();
    if (target === 'kn5' && urlParam) {
      handleKn5UrlExtract(urlParam, true);
    }
    return;
  }

  if (appParam === 'assistant') {
    document.getElementById('assistente')?.scrollIntoView();
    document.getElementById('assistant-input')?.focus();
  }
}

function renderStats() {
  const projects = state.dataset.projects;
  setText('stat-total', String(projects.length));
  setText('stat-playground', String(projects.filter((p) => p.accessType === 'playground').length));
}

async function init() {
  const res = await fetch('./data/preloaded-services.json');
  state.dataset = await res.json();
  state.selectedLeslieId = state.dataset.playgrounds.leslie.items[0].id;
  state.selectedKn5Id = state.dataset.playgrounds.kn5.items[0].id;

  renderStats();

  // Al massimo 2 domande suggerite, corte
  const presetsBox = document.getElementById('assistant-presets');
  for (const q of state.dataset.assistantPresets.slice(0, 2)) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip';
    chip.textContent = q;
    chip.addEventListener('click', () => {
      document.getElementById('assistant-input').value = q;
      runAssistant(q);
    });
    presetsBox.appendChild(chip);
  }

  document.getElementById('assistant-form').addEventListener('submit', (e) => {
    e.preventDefault();
    runAssistant(document.getElementById('assistant-input').value);
  });
  document.getElementById('assistant-input')?.addEventListener('focus', () => {
    prewarmGateway();
  });

  // Project filters
  document.querySelectorAll('.filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.filter = btn.dataset.filter;
      document.querySelectorAll('.filter-btn').forEach((b) => {
        b.setAttribute('aria-pressed', String(b === btn));
      });
      renderProjects();
    });
  });

  // Riscalda il gateway quando l'utente mostra interesse per una prova
  document.getElementById('projects-grid').addEventListener('pointerover', () => prewarmGateway(), { once: true });

  setupByokDialog();
  setupDrawer();
  renderProjects();
  applyDeepLink();

  state.proxyHealth = await checkProxyHealth();
  updateEngineBadge();
}

init().catch((err) => {
  console.error('Errore inizializzazione vetrina:', err);
});
