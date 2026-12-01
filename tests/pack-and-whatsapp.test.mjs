import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

import { compileVerifiedPack } from '../scripts/pack-static-compiler.mjs';
import {
  verifyMetaWebhookSignature,
  extractWebhookMessages,
  WamidDeduplicator,
  OwnerBatchDebouncer,
  sniffSafeImageMagicBytes,
  validateSafePatchProposal,
  buildArt50OpeningDisclosure,
  detectHumanHandoverIntent,
} from '../scripts/whatsapp-hub-core.mjs';

test('compileVerifiedPack builds verified KB + diagnostic tree and rejects uncited or leaked sources', () => {
  const compiled = compileVerifiedPack({
    sector: 'termoidraulica',
    sources: [
      {
        id: 'DPR-74-2013',
        title: 'D.P.R. 74/2013 — Esercizio e controllo impianti termici',
        reference: 'Art. 7 e Allegato A',
        summary: 'Definisce la periodicità dei controlli di efficienza energetica e il libretto di impianto.',
      },
    ],
    questions: [{ id: 'need', label: 'Cosa ti serve?', options: ['manutenzione'] }],
    outcomes: [
      {
        id: 'out-bollino',
        match: { need: 'manutenzione' },
        title: 'Controllo fumi e bollino',
        recommendation: 'Verifica periodica obbligatoria con rilascio rapporto di controllo.',
        priceBand: 'Da € 90',
        citations: ['DPR-74-2013'],
      },
    ],
  });

  assert.equal(compiled.verifiedKb.sources.length, 1);
  assert.ok(compiled.verifiedKb.invertedIndex.efficienza.includes('DPR-74-2013'));
  assert.equal(compiled.diagnosticTree.outcomes[0].citations[0], 'DPR-74-2013');

  assert.throws(
    () =>
      compileVerifiedPack({
        sector: 'termoidraulica',
        sources: compiled.verifiedKb.sources,
        questions: [],
        outcomes: [{ id: 'bad', title: 'Senza fonte', recommendation: 'Test', citations: ['INESISTENTE'] }],
      }),
    /Zero-Hallucinations/,
  );
});

test('verifyMetaWebhookSignature enforces raw-byte HMAC-SHA256 in constant time and fails closed', () => {
  const secret = 'meta-app-secret-test';
  const raw = Buffer.from('{"object":"whatsapp_business_account","entry":[]}', 'utf8');
  const validSig = `sha256=${crypto.createHmac('sha256', secret).update(raw).digest('hex')}`;

  const tamperedSig = `${validSig.slice(0, -1)}${validSig.endsWith('0') ? '1' : '0'}`;
  assert.equal(verifyMetaWebhookSignature(raw, validSig, secret), true);
  assert.equal(verifyMetaWebhookSignature(raw, tamperedSig, secret), false);
  assert.equal(verifyMetaWebhookSignature(raw, '', secret), false);
  assert.equal(verifyMetaWebhookSignature(raw, validSig, ''), false);
});

test('extractWebhookMessages indexes by BSUID, sorts by meta_timestamp, and parses [SITO:slug] + ADMIN pairing', () => {
  const payload = {
    entry: [
      {
        changes: [
          {
            value: {
              messages: [
                {
                  id: 'wamid.second',
                  user_id: 'IT.bsuid_owner_99',
                  timestamp: '1764580020',
                  type: 'text',
                  text: { body: 'ADMIN-tokenSicuro123' },
                },
                {
                  id: 'wamid.first',
                  user_id: 'IT.bsuid_visitor_01',
                  from: '393471112233',
                  timestamp: '1764580005',
                  type: 'text',
                  text: { body: '[SITO:termo-levante] Vorrei un preventivo caldaia' },
                },
              ],
            },
          },
        ],
      },
    ],
  };

  const msgs = extractWebhookMessages(payload);
  assert.equal(msgs.length, 2);
  assert.equal(msgs[0].wamid, 'wamid.first');
  assert.equal(msgs[0].bsuid, 'IT.bsuid_visitor_01');
  assert.equal(msgs[0].siteSlugTag, 'termo-levante');
  assert.equal(msgs[1].pairingCode, 'tokenSicuro123');
  assert.equal(msgs[1].e164, null);

  const dedup = new WamidDeduplicator();
  assert.equal(dedup.isDuplicate('wamid.first'), false);
  assert.equal(dedup.isDuplicate('wamid.first'), true);

  const debouncer = new OwnerBatchDebouncer({ windowMs: 180_000, hardCapMs: 600_000 });
  const b1 = debouncer.pushMessage({ bsuid: 'IT.bsuid_owner_99', siteSlug: 'termo-levante', message: msgs[1], nowMs: 1000 });
  const b2 = debouncer.pushMessage({ bsuid: 'IT.bsuid_owner_99', siteSlug: 'termo-levante', message: msgs[0], nowMs: 590_000 });
  assert.equal(b1.capped, false);
  assert.equal(b2.capped, true);
  assert.equal(b2.flushAtMs, 601_000);
});

test('validateSafePatchProposal blocks Confused Deputy, path traversal, code files, and XSS payloads', () => {
  assert.equal(
    validateSafePatchProposal({ senderRole: 'VISITOR', targetPath: 'data/site.json', patchObject: { ok: 1 } }).allowed,
    false,
  );
  assert.equal(
    validateSafePatchProposal({ senderRole: 'OWNER', targetPath: 'index.html', patchObject: { ok: 1 } }).allowed,
    false,
  );
  assert.equal(
    validateSafePatchProposal({ senderRole: 'OWNER', targetPath: '.github/workflows/deploy.yml', patchObject: {} }).allowed,
    false,
  );
  assert.equal(
    validateSafePatchProposal({ senderRole: 'OWNER', targetPath: 'data/../../etc/passwd', patchObject: {} }).allowed,
    false,
  );
  assert.equal(
    validateSafePatchProposal({
      senderRole: 'OWNER',
      targetPath: 'data/site.json',
      patchObject: { notice: '<script>alert(1)</script>' },
    }).allowed,
    false,
  );

  const okJson = validateSafePatchProposal({
    senderRole: 'OWNER',
    targetPath: 'data/catalog.json',
    patchObject: { item: 'Pompa di calore R290', priceFromEuro: 4200 },
  });
  assert.equal(okJson.allowed, true);

  const okImg = validateSafePatchProposal({
    senderRole: 'OWNER',
    targetPath: 'assets/img/caldaia-installata.jpg',
  });
  assert.equal(okImg.allowed, true);

  const jpegHeader = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
  assert.equal(sniffSafeImageMagicBytes(jpegHeader).ok, true);
  assert.equal(sniffSafeImageMagicBytes(Buffer.from('<html>not an image</html>')).ok, false);
});

test('EU AI Act Art. 50 disclosure and UMANO handover detection satisfy compliance rules', () => {
  const disclosure = buildArt50OpeningDisclosure('TermoClima Levante');
  assert.ok(disclosure.includes('Art. 50'));
  assert.ok(disclosure.includes('UMANO'));
  assert.equal(detectHumanHandoverIntent('UMANO'), true);
  assert.equal(detectHumanHandoverIntent('Vorrei parlare con un operatore umano grazie'), true);
  assert.equal(detectHumanHandoverIntent('Quanto costa il controllo fumi?'), false);
});
