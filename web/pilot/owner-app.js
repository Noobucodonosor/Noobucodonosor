const PRESETS = {
  hours: {
    targetPath: 'data/site.json',
    patch: {
      specialOpeningNotice: 'Sabato 6 dicembre aperti anche pomeriggio 14:30–18:00 per urgenze riscaldamento',
      updatedVia: 'WhatsApp Hub (BSUID verificato)',
    },
  },
  promo: {
    targetPath: 'data/catalog.json',
    patch: {
      itemId: 'bollino-manutenzione-annuale',
      priceBand: '€ 115 promo invernale (analisi fumi + bollino incluso)',
      availability: 'Slot disponibili questa settimana',
    },
  },
  attack: {
    targetPath: 'index.html',
    patch: {
      rawHtml: '<script>steal()</script>',
    },
  },
};

const ALLOWED_DATA = new Set(['data/site.json', 'data/catalog.json', 'data/inventory.json']);

function evaluateSimulation(role, presetKey) {
  const item = PRESETS[presetKey] || PRESETS.hours;
  if (role !== 'OWNER') {
    return {
      allowed: false,
      reason: 'BLOCCATO [SECAI-G15 Confused Deputy]: il mittente BSUID non è il titolare associato a questo sito. Instradato al Concierge pubblico (sola lettura).',
      payload: { bsuidRole: role, target: item.targetPath, action: 'DENIED' },
    };
  }
  if (!ALLOWED_DATA.has(item.targetPath)) {
    return {
      allowed: false,
      reason: `BLOCCATO [allowed_paths]: il file "${item.targetPath}" è codice eseguibile/layout. L'agente può modificare solo file JSON validati o immagini sanificate.`,
      payload: { bsuidRole: role, target: item.targetPath, action: 'OPEN_ISSUE_FOR_DEV_REVIEW' },
    };
  }
  return {
    allowed: true,
    reason: `APPROVATO: firma HMAC valida, BSUID Owner verificato, JSON conforme allo schema. Aperta Draft PR automatica su branch bot/wa-termoclima.`,
    payload: {
      branch: 'bot/wa-20261201-termoclima',
      allowedPath: item.targetPath,
      validatedPatch: item.patch,
      devNotificationChannel: 'Telegram Bot (separato da WhatsApp)',
    },
  };
}

function renderSim() {
  const role = document.getElementById('sim-role').value;
  const preset = document.getElementById('sim-preset').value;
  const targetInput = document.getElementById('sim-target');
  targetInput.value = (PRESETS[preset] || PRESETS.hours).targetPath;

  const res = evaluateSimulation(role, preset);
  const verdict = document.getElementById('sim-verdict');
  verdict.replaceChildren();

  const pill = document.createElement('span');
  pill.className = 'open-pill';
  pill.dataset.open = String(res.allowed);
  pill.textContent = res.allowed ? 'Draft PR Pronta' : 'Operazione Bloccata';

  const text = document.createElement('span');
  text.textContent = res.reason;
  verdict.append(pill, text);

  document.getElementById('sim-diff').textContent = JSON.stringify(res.payload, null, 2);
}

document.getElementById('sim-preset')?.addEventListener('change', renderSim);
document.getElementById('sim-role')?.addEventListener('change', renderSim);
document.getElementById('wa-sim-form')?.addEventListener('submit', (e) => {
  e.preventDefault();
  renderSim();
});

renderSim();
