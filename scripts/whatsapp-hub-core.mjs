/**
 * whatsapp-hub-core.mjs — Motore Sicurezza & Routing WhatsApp Multi-Sito (ADR-0005 / TASK-FACTORY-05)
 *
 * Implementa le guardie obbligatorie delle skill `whatsapp` e `secai` (G08, G09, G14, G15, G16, G18):
 *   1. Verifica HMAC `X-Hub-Signature-256` sui byte grezzi in tempo costante (`Fail-Closed`).
 *   2. Estrazione eventi indicizzata su `BSUID` (`messages[].user_id`), `wamid`, `meta_timestamp`,
 *      tag di routing multi-sito `[SITO:<slug>]` e pairing Owner `ADMIN-<codice>`.
 *   3. Deduplicazione atomica `wamid` e debouncing per `(bsuid, siteSlug)` (finestra 3m, cap 10m).
 *   4. Guardrail anti-Confused-Deputy per `WhatsApp-to-PR`: solo `OWNER` autenticato può proporre
 *      patch e solo su `ALLOWED_SITE_PATHS` (`data/*.json`, `assets/img/*`), bloccando traversal e codice.
 *   5. Disclosure obbligatoria EU AI Act Art. 50 + rilevamento handover immediato a operatore `UMANO`.
 */

import crypto from 'node:crypto';
import path from 'node:path';

export const ALLOWED_SITE_DATA_FILES = new Set([
  'data/site.json',
  'data/catalog.json',
  'data/inventory.json',
]);

export const ALLOWED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const MAGIC_SIGNATURES = [
  { mime: 'image/jpeg', check: (buf) => buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff },
  {
    mime: 'image/png',
    check: (buf) =>
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a,
  },
  {
    mime: 'image/webp',
    check: (buf) =>
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP',
  },
];

/**
 * Verifica `X-Hub-Signature-256` sui byte grezzi prima di qualsiasi `JSON.parse` ([SECAI-G16]).
 */
export function verifyMetaWebhookSignature(rawBodyBuffer, signatureHeader, appSecret) {
  if (!Buffer.isBuffer(rawBodyBuffer) || !signatureHeader || !appSecret) {
    return false;
  }
  const sigStr = String(signatureHeader).trim();
  if (!sigStr.startsWith('sha256=')) return false;

  const providedHex = sigStr.slice('sha256='.length);
  if (!/^[0-9a-f]{64}$/i.test(providedHex)) return false;

  const expectedHex = crypto.createHmac('sha256', String(appSecret)).update(rawBodyBuffer).digest('hex');
  const a = Buffer.from(providedHex.toLowerCase(), 'hex');
  const b = Buffer.from(expectedHex.toLowerCase(), 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Estrae in modo normalizzato e ordinato per `metaTimestamp` i messaggi dal payload Cloud API.
 * Usa `BSUID` (`user_id`) come chiave primaria, mantenendo `e164` opzionale.
 */
export function extractWebhookMessages(payload) {
  const entries = Array.isArray(payload?.entry) ? payload.entry : [];
  const extracted = [];

  for (const entry of entries) {
    const changes = Array.isArray(entry?.changes) ? entry.changes : [];
    for (const change of changes) {
      const messages = Array.isArray(change?.value?.messages) ? change.value.messages : [];
      for (const msg of messages) {
        const wamid = String(msg?.id || '').trim();
        const bsuid = String(msg?.user_id || msg?.from || '').trim();
        const e164 = msg?.from && /^\d{7,15}$/.test(String(msg.from)) ? `+${msg.from}` : null;
        if (!wamid || !bsuid || bsuid.length > 140) continue;

        const metaTimestamp = Number(msg?.timestamp || 0);
        const textBody = String(msg?.text?.body || msg?.image?.caption || '').trim();
        const siteMatch = textBody.match(/\[SITO:([a-z0-9-]+)\]/i);
        const pairingMatch = textBody.match(/^ADMIN-([A-Za-z0-9_-]{8,64})$/);

        extracted.push({
          wamid,
          bsuid,
          e164,
          metaTimestamp: Number.isFinite(metaTimestamp) ? metaTimestamp : 0,
          type: String(msg?.type || 'unknown'),
          text: textBody.slice(0, 4096),
          siteSlugTag: siteMatch ? siteMatch[1].toLowerCase() : null,
          pairingCode: pairingMatch ? pairingMatch[1] : null,
          mediaId: msg?.image?.id || msg?.audio?.id || msg?.document?.id || null,
        });
      }
    }
  }

  return extracted.sort((a, b) => a.metaTimestamp - b.metaTimestamp);
}

export class WamidDeduplicator {
  constructor({ maxEntries = 5000 } = {}) {
    this.maxEntries = maxEntries;
    this.seen = new Set();
  }

  isDuplicate(wamid) {
    if (!wamid) return true;
    if (this.seen.has(wamid)) return true;
    if (this.seen.size >= this.maxEntries) {
      const oldest = this.seen.values().next().value;
      this.seen.delete(oldest);
    }
    this.seen.add(wamid);
    return false;
  }
}

export class OwnerBatchDebouncer {
  constructor({ windowMs = 3 * 60 * 1000, hardCapMs = 10 * 60 * 1000 } = {}) {
    this.windowMs = windowMs;
    this.hardCapMs = hardCapMs;
    this.batches = new Map();
  }

  pushMessage({ bsuid, siteSlug, message, nowMs = Date.now() }) {
    const key = `${bsuid}::${siteSlug}`;
    let batch = this.batches.get(key);
    if (!batch) {
      batch = {
        bsuid,
        siteSlug,
        startedAtMs: nowMs,
        flushAtMs: nowMs + this.windowMs,
        messages: [],
      };
      this.batches.set(key, batch);
    } else {
      const maxFlush = batch.startedAtMs + this.hardCapMs;
      batch.flushAtMs = Math.min(maxFlush, nowMs + this.windowMs);
    }
    batch.messages.push(message);
    batch.messages.sort((a, b) => (a.metaTimestamp || 0) - (b.metaTimestamp || 0));
    return {
      key,
      messageCount: batch.messages.length,
      flushAtMs: batch.flushAtMs,
      capped: batch.flushAtMs >= batch.startedAtMs + this.hardCapMs,
    };
  }
}

/**
 * Verifica i magic bytes reali di un file media scaricato da WhatsApp ([SECAI-G18]).
 */
export function sniffSafeImageMagicBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return { ok: false, mime: null, reason: 'BUFFER_TOO_SMALL' };
  }
  if (buffer.length > 5 * 1024 * 1024) {
    return { ok: false, mime: null, reason: 'IMAGE_EXCEEDS_5MB_LIMIT' };
  }
  for (const sig of MAGIC_SIGNATURES) {
    if (sig.check(buffer)) {
      return { ok: true, mime: sig.mime };
    }
  }
  return { ok: false, mime: null, reason: 'UNSUPPORTED_OR_SPOOFED_MEDIA' };
}

/**
 * Guardrail anti-Confused-Deputy ([SECAI-G15]) per `WhatsApp-to-PR`.
 * Blocca rigorosamente qualsiasi utente non `OWNER` e qualsiasi path fuori da `allowed_paths`.
 */
export function validateSafePatchProposal({ senderRole, targetPath, patchObject = null }) {
  if (senderRole !== 'OWNER') {
    return { allowed: false, reason: 'FORBIDDEN_ROLE_NOT_OWNER' };
  }
  const raw = String(targetPath || '').trim().replace(/\\/g, '/');
  if (!raw || raw.startsWith('/') || raw.includes('\0')) {
    return { allowed: false, reason: 'INVALID_RELATIVE_PATH' };
  }
  const normalized = path.posix.normalize(raw);
  if (normalized.startsWith('..') || normalized.includes('/../')) {
    return { allowed: false, reason: 'PATH_TRAVERSAL_BLOCKED' };
  }

  if (ALLOWED_SITE_DATA_FILES.has(normalized)) {
    if (!patchObject || typeof patchObject !== 'object' || Array.isArray(patchObject)) {
      return { allowed: false, reason: 'INVALID_JSON_PATCH_OBJECT' };
    }
    const serialized = JSON.stringify(patchObject);
    if (/<script\b|javascript:/i.test(serialized)) {
      return { allowed: false, reason: 'XSS_PAYLOAD_REJECTED' };
    }
    return { allowed: true, kind: 'json-data', normalizedPath: normalized };
  }

  if (normalized.startsWith('assets/img/')) {
    const base = path.posix.basename(normalized);
    const ext = path.posix.extname(base).toLowerCase();
    if (normalized !== `assets/img/${base}` || !ALLOWED_IMAGE_EXTS.has(ext)) {
      return { allowed: false, reason: 'DISALLOWED_ASSET_PATH_OR_EXT' };
    }
    return { allowed: true, kind: 'client-image', normalizedPath: normalized };
  }

  return { allowed: false, reason: 'DISALLOWED_TARGET_SURFACE' };
}

/**
 * Disclosure obbligatoria per il primo messaggio del Concierge AI (EU AI Act Art. 50)
 * e comando esplicito di passaggio a operatore umano (Meta Business Terms Sez. 4.7).
 */
export function buildArt50OpeningDisclosure(businessName) {
  const safeName = String(businessName || 'questa attività').trim();
  return (
    `Ciao, stai interagendo con l'assistente automatico AI di ${safeName} (informativa ex Art. 50 Reg. UE 2024/1689). ` +
    'Rispondo solo in base ai dati ufficiali verificati; scrivi UMANO in qualsiasi momento per passare la richiesta al titolare.'
  );
}

export function detectHumanHandoverIntent(text) {
  const q = String(text || '').trim().toLowerCase();
  if (q === 'umano' || q === 'operatore') return true;
  return /\b(parlare con (un )?(umano|operatore|titolare|persona)|passami il titolare|assistenza umana)\b/.test(q);
}
