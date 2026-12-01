// Padiglione Hackathon Portofino Mare e Terra — Hub Controller
// Renders the 8 live team manifests, Jury Podium & Rubric Table, and 25-Question Benchmark.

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

const LENS_MAP = {
  all: null,
  duel_mare: new Set(['01', '02', '06', '08']),
  duel_terra: new Set(['03', '04', '05', '07']),
  inchiesta: new Set(['04', '05', '07']),
};

let allTeams = [];
let juryByTeam = new Map();
let benchmarkItems = [];
let activeLens = 'all';

function renderTeams() {
  const wrap = document.getElementById('teams-container');
  const allow = LENS_MAP[activeLens];
  const filtered = allow ? allTeams.filter(t => allow.has(t.team_id)) : allTeams;

  if (!filtered.length) {
    wrap.replaceChildren(el('p', { className: 'muted', textContent: 'Nessuna squadra ancora registrata.' }));
    return;
  }

  const list = el('ul', { className: 'rows' });
  for (const t of filtered) {
    const j = juryByTeam.get(t.team_id);
    const scoreBadge = j
      ? el('span', { className: 'tag-inline tag-terra tabular', textContent: `#${j.rank} Giuria · ${j.total_score}/100 pt` })
      : el('span', { className: 'tag-inline tabular', textContent: `Squadra ${t.team_id}` });

    const metricsText = (t.verified_metrics || [])
      .map(m => `${m.label}: ${m.value}`)
      .join(' · ');

    const featuresText = (t.key_features || []).join(' · ');

    const rowContent = el('div', { className: 'stack-2', style: 'grid-column: 1 / -1; margin-top: 6px;' }, [
      el('p', { textContent: t.tagline || '' }),
      metricsText ? el('p', { className: 't-small ink tabular', textContent: metricsText }) : null,
      featuresText ? el('p', { className: 't-small muted', textContent: `Funzioni chiave: ${featuresText}` }) : null,
      el('div', { className: 'btn-row', style: 'margin-top: 8px;' }, [
        el('a', { href: t.url || `hackathon/team-${t.team_id}.html`, className: 'btn btn--primary btn--sm', textContent: `Apri App Squadra ${t.team_id}` }),
        el('a', { href: t.api_endpoint || `api/team/${t.team_id}`, target: '_blank', rel: 'noopener noreferrer', className: 'btn btn--secondary btn--sm', textContent: 'Ispeziona JSON API' }),
      ]),
    ]);

    list.appendChild(el('li', {}, [
      el('span', { className: 'rows__name' }, [
        `Squadra ${t.team_id} · ${t.app_title}`,
        el('span', { className: 't-small muted', style: 'display:block;font-weight:400;', textContent: `${t.team_name} · Destinatari: ${t.target_users}` }),
      ]),
      el('span', { className: 'rows__value' }, [scoreBadge]),
      rowContent,
    ]));
  }
  wrap.replaceChildren(list);
}

function renderJury(jury) {
  const podium = document.getElementById('podium-strip');
  const tbody = document.getElementById('jury-tbody');
  if (!jury || !Array.isArray(jury.rankings)) {
    tbody.replaceChildren(el('tr', {}, [
      el('th', { scope: 'row', textContent: 'Valutazione giuria in corso...' }),
      el('td', { colspan: '8', textContent: 'Ricarica tra qualche istante per il verdetto completo.' }),
    ]));
    return;
  }

  const byId = new Map(jury.rankings.map(r => [r.team_id, r]));
  juryByTeam = byId;

  const podiumCards = (jury.podium || jury.rankings.slice(0, 3)).map(p => {
    const r = byId.get(p.team_id) || p;
    return el('div', {}, [
      el('dt', { className: 't-small muted', textContent: `${p.award || 'Podio'} · Squadra ${p.team_id}` }),
      el('dd', { className: 't-stat tabular', textContent: `${r.total_score || '–'}/100` }),
    ]);
  });
  if (jury.benchmark_summary) {
    podiumCards.push(el('div', {}, [
      el('dt', { className: 't-small muted', textContent: 'Precisione Benchmark 25 Quesiti' }),
      el('dd', { className: 't-stat tabular', textContent: `${jury.benchmark_summary.passed_questions}/${jury.benchmark_summary.total_questions}` }),
    ]));
  }
  podium.replaceChildren(...podiumCards);

  tbody.replaceChildren(...jury.rankings.map(r => {
    const s = r.scores || {};
    return el('tr', {}, [
      el('th', { scope: 'row', className: 'num', textContent: `#${r.rank}` }),
      el('td', { 'data-label': 'Squadra' }, [
        el('a', { href: `hackathon/team-${r.team_id}.html`, className: 'row-btn', textContent: `Sq. ${r.team_id} · ${r.app_title}` }),
        el('div', { className: 't-small muted', textContent: r.team_name || '' }),
      ]),
      el('td', { 'data-label': 'Dati Reali', className: 'num', textContent: String(s.real_data ?? '–') }),
      el('td', { 'data-label': 'Dominio', className: 'num', textContent: String(s.domain_accuracy ?? '–') }),
      el('td', { 'data-label': 'Anti-Slop', className: 'num', textContent: String(s.anti_slop_ui ?? '–') }),
      el('td', { 'data-label': 'Campo', className: 'num', textContent: String(s.field_utility ?? '–') }),
      el('td', { 'data-label': 'Igiene', className: 'num', textContent: String(s.hygiene ?? '–') }),
      el('td', { 'data-label': 'Totale', className: 'num' }, [el('strong', { textContent: `${r.total_score}/100` })]),
      el('td', { textContent: r.verdict || '' }),
    ]);
  }));
}

function renderBenchmark() {
  const q = (document.getElementById('bench-q').value || '').trim().toLowerCase();
  const cat = document.getElementById('bench-cat').value;

  const filtered = benchmarkItems.filter(item => {
    if (cat !== 'all' && item.category !== cat) return false;
    if (!q) return true;
    const hay = `${item.question} ${item.ground_truth_answer} ${item.verified_metric_or_act} ${item.category}`.toLowerCase();
    return hay.includes(q);
  });

  document.getElementById('bench-shown').textContent = String(filtered.length);
  document.getElementById('bench-passed').textContent = String(filtered.filter(x => x.passed !== false).length);

  const tbody = document.getElementById('bench-tbody');
  if (!filtered.length) {
    tbody.replaceChildren(el('tr', {}, [
      el('th', { scope: 'row', textContent: '0' }),
      el('td', { colspan: '4', textContent: 'Nessun quesito corrispondente al filtro.' }),
    ]));
    return;
  }

  tbody.replaceChildren(...filtered.map(item =>
    el('tr', {}, [
      el('th', { scope: 'row', className: 'num', textContent: String(item.id) }),
      el('td', { 'data-label': 'Quesito' }, [
        el('strong', { textContent: item.question }),
        el('div', { className: 't-small muted', textContent: item.category }),
      ]),
      el('td', { 'data-label': 'Ground Truth', textContent: item.ground_truth_answer }),
      el('td', { 'data-label': 'Fonte / Dato', className: 't-small', textContent: item.verified_metric_or_act }),
      el('td', { 'data-label': 'Esito' }, [
        el('a', {
          href: `hackathon/team-${item.tested_team_id || '01'}.html`,
          className: `tag-inline ${item.passed !== false ? 'tag-terra' : 'tag-warn'}`,
          textContent: `Sq. ${item.tested_team_id || '01'} · ${item.passed !== false ? 'VERIFICATO' : 'RIVEDERE'}`,
        }),
      ]),
    ])
  ));
}

async function boot() {
  document.querySelectorAll('[data-lens]').forEach(btn => {
    btn.addEventListener('click', () => {
      activeLens = btn.dataset.lens;
      document.querySelectorAll('[data-lens]').forEach(x => x.setAttribute('aria-pressed', String(x === btn)));
      renderTeams();
    });
  });

  document.getElementById('bench-filter-form').addEventListener('submit', e => {
    e.preventDefault();
    renderBenchmark();
  });
  document.getElementById('bench-cat').addEventListener('change', renderBenchmark);

  const [ovRes, benchRes] = await Promise.allSettled([
    fetch('./api/hackathon/overview').then(r => r.json()),
    fetch('./hackathon/benchmark_25.json').then(r => r.ok ? r.json() : []),
  ]);

  if (ovRes.status === 'fulfilled' && ovRes.value) {
    allTeams = ovRes.value.teams || [];
    document.getElementById('fact-teams').textContent = `${allTeams.length} su 8 attive`;
    renderJury(ovRes.value.jury);
    renderTeams();
  }

  if (benchRes.status === 'fulfilled' && benchRes.value) {
    const raw = Array.isArray(benchRes.value) ? benchRes.value : (benchRes.value.questions || []);
    benchmarkItems = raw;
    document.getElementById('fact-bench').textContent = `${benchmarkItems.length} quesiti verificati`;
    const cats = [...new Set(benchmarkItems.map(x => x.category).filter(Boolean))];
    const sel = document.getElementById('bench-cat');
    for (const c of cats) {
      sel.appendChild(el('option', { value: c, textContent: c }));
    }
    renderBenchmark();
  }
}

boot();
