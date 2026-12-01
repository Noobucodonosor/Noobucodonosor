import test from 'node:test';
import assert from 'node:assert/strict';

import {
  detectSectorId,
  normalizePhoneE164,
  evaluateProspectDiagnosis,
  triageEsercentiForEleanor,
  buildDraftSiteJson,
  renderEleanorXrayHtml,
} from '../scripts/eleanor-xray-pack.mjs';

test('detectSectorId maps numbered macro_settore and Italian category keywords accurately', () => {
  assert.equal(detectSectorId('7. Ciclofficine, Ricambi Moto/Auto, Nautica, Pesca & Sport'), 7);
  assert.equal(detectSectorId('', 'Termoidraulica e Caldaie'), 1);
  assert.equal(detectSectorId('', 'Pasticceria e Panificio Artigianale'), 6);
  assert.equal(detectSectorId('', 'Farmacia Comunale'), 8);
});

test('normalizePhoneE164 normalizes Ligurian landlines and mobiles without inventing confirmed status', () => {
  assert.deepEqual(normalizePhoneE164(['+39 010 9113124']), {
    e164: '+390109113124',
    confirmed: false,
  });
  assert.deepEqual(normalizePhoneE164(['0185 552211']), {
    e164: '+390185552211',
    confirmed: false,
  });
  const fallback = normalizePhoneE164([]);
  assert.equal(fallback.placeholder, true);
  assert.equal(fallback.confirmed, false);
});

test('evaluateProspectDiagnosis scores broken mobile HTTP sites and maps vertical repo modules', () => {
  const diagnosis = evaluateProspectDiagnosis({
    esercente: {
      nome: 'IdroTermica Ligure',
      comune: 'Rapallo',
      macro_settore: '1. Ferramenta, Vernici, Elettricità & Riparazioni Casa',
      categoria: 'Installazione Impianti e Caldaie',
      cosa_trovi: 'caldaie pompe di calore climatizzatori assistenza',
    },
    xray: {
      url: 'http://idrotermica-esempio.it',
      status: 'OK',
      qualityScore: 34,
      mergedBusiness: { phones: ['0185 234567'], emails: [], openingHours: [] },
      desktop: {
        finalUrl: 'http://idrotermica-esempio.it',
        architecture: { h1s: [], aboveTheFoldCtas: [] },
        mechanisms: {
          clickToCall: false,
          directWhatsapp: false,
          uxHealth: { cookieBannerObstructsViewport: true },
        },
        business: { jsonLdCount: 0 },
      },
      mobile: {
        mechanisms: { uxHealth: { horizontalOverflowPx: 142 } },
      },
    },
  });

  assert.equal(diagnosis.sectorId, 1);
  assert.equal(diagnosis.recommendedTier, 3);
  assert.ok(diagnosis.painScore >= 8.5);
  assert.ok(diagnosis.findings.some((f) => f.code === 'NO_HTTPS'));
  assert.ok(diagnosis.findings.some((f) => f.code === 'MOBILE_OVERFLOW'));
  assert.ok(diagnosis.recommendedModules.some((m) => m.includes('PACK')));
});

test('buildDraftSiteJson enforces Zero-Inventions SSOT contract and escapes XSS in HTML output', () => {
  const esercente = {
    nome: 'Forno <script>alert(1)</script> San Giorgio',
    comune: 'Genova',
    macro_settore: '6. Botteghe Alimentari',
    categoria: 'Panificio e Focacceria',
    telefono: '+39 010 5551234',
    cosa_trovi: 'focaccia pane farinata',
  };
  const diagnosis = evaluateProspectDiagnosis({ esercente });
  const draft = buildDraftSiteJson({ esercente, diagnosis, today: '2026-12-01' });

  assert.equal(draft.schemaVersion, '1.0.0');
  assert.equal(draft.brand.contact.phone_e164, '+390105551234');
  assert.equal(draft.brand.contact.phone_status, 'unconfirmed');
  assert.equal(draft.governance.releaseStatus, 'draft');
  assert.ok(draft.governance.pendingClientConfirmations.length >= 3);
  assert.equal(draft.content.hero.heroImage.status, 'stand-in');

  const html = renderEleanorXrayHtml(diagnosis);
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(html.includes('C.I.B.O.'));
});

test('triageEsercentiForEleanor prioritizes independent HTTP/no-site leads with phone contact', () => {
  const sample = [
    { nome: 'Catena GDO', indipendente: false, comune: 'Genova', telefono: '010111111', url: '' },
    { nome: 'Officina Alfa', indipendente: true, comune: 'Genova', macro_settore: '7', telefono: '010222222', url: 'http://alfa.example' },
    { nome: 'Boutique Beta', indipendente: true, comune: 'Genova', macro_settore: '3', telefono: '010333333', url: 'https://beta.example' },
    { nome: 'Senza Contatti', indipendente: true, comune: 'Genova', macro_settore: '3', telefono: '', url: '' },
  ];

  const ranked = triageEsercentiForEleanor(sample, { limit: 10 });
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].nome, 'Officina Alfa');
  assert.ok(ranked[0].triageScore > ranked[1].triageScore);
});
