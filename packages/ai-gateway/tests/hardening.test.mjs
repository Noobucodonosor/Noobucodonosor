import test from 'node:test';
import assert from 'node:assert/strict';
import { SmartphoneApprovalGate } from '../src/approval-gate.mjs';
import { AltchaGate } from '../src/altcha.mjs';
import { createGatewayServer } from '../src/server.mjs';

const listen = (server) =>
  new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));

test('il gate di approvazione nega quando la modalità è richiesta ma le credenziali mancano', async () => {
  const gate = new SmartphoneApprovalGate({
    env: { APPROVAL_MODE: 'telegram', TELEGRAM_BOT_TOKEN: '', TELEGRAM_CHAT_ID: '' },
  });
  assert.equal(gate.misconfigured, true);
  assert.equal(gate.isEnabled(), true, 'il server deve comunque interpellare il gate');
  const res = await gate.requestApproval({ serviceId: 'kn5', promptPreview: 'x', clientIp: '1.2.3.4' });
  assert.deepEqual(res, { approved: false, reason: 'misconfigured' });
});

test("APPROVAL_MODE=off resta un passaggio consentito, non una configurazione rotta", async () => {
  const gate = new SmartphoneApprovalGate({ env: { APPROVAL_MODE: 'off' } });
  assert.equal(gate.misconfigured, false);
  assert.equal(gate.isEnabled(), false);
  const res = await gate.requestApproval({ serviceId: 'kn5', promptPreview: 'x', clientIp: '1.2.3.4' });
  assert.deepEqual(res, { approved: true, reason: 'disabled' });
});

test("auto senza credenziali non è una configurazione rotta", () => {
  const gate = new SmartphoneApprovalGate({ env: { APPROVAL_MODE: 'auto' } });
  assert.equal(gate.mode, 'off');
  assert.equal(gate.misconfigured, false);
});

test('la provenienza della chiave di firma è osservabile', () => {
  assert.equal(new AltchaGate({ env: { ALTCHA_ENABLED: '1' } }).keySource, 'ephemeral');
  assert.equal(new AltchaGate({ env: { ALTCHA_ENABLED: '1', ALTCHA_HMAC_KEY: 'abc' } }).keySource, 'env');
  assert.equal(new SmartphoneApprovalGate({ env: {} }).secretSource, 'ephemeral');
  assert.equal(new SmartphoneApprovalGate({ env: { APPROVAL_SECRET: 'abc' } }).secretSource, 'env');
});

test('il webhook Telegram rifiuta le richieste quando il secret non è configurato', async () => {
  const server = createGatewayServer({ env: { APPROVAL_MODE: 'off' } });
  const port = await listen(server);
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/approval/telegram-webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ callback_query: { id: '1', data: 'approve:deadbeef' } }),
    });
    assert.equal(res.status, 503);
    assert.equal((await res.json()).error, 'webhook_secret_not_configured');
  } finally {
    server.close();
  }
});

test('una configurazione di approvazione incompleta blocca la richiesta con 503', async () => {
  const server = createGatewayServer({
    env: { APPROVAL_MODE: 'ntfy', NTFY_TOPIC: 'x', PUBLIC_BASE_URL: '' },
    router: {
      allowedServices: new Set(['kn5']),
      hasCached: () => false,
      getStatus: () => ({ dailyRemaining: 10, dailyCap: 500 }),
      complete: async () => ({ ok: true, text: 'non deve arrivare qui' }),
    },
  });
  const port = await listen(server);
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/ai/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ serviceId: 'kn5', userQuery: 'ciao' }),
    });
    assert.equal(res.status, 503);
    assert.equal((await res.json()).error, 'approval_misconfigured');
  } finally {
    server.close();
  }
});

test('/api/health dichiara la provenienza delle chiavi', async () => {
  const server = createGatewayServer({
    env: { ALTCHA_ENABLED: '1', APPROVAL_MODE: 'off' },
    router: { allowedServices: new Set(), hasCached: () => false, getStatus: () => ({}), complete: async () => ({ ok: true }) },
  });
  const port = await listen(server);
  try {
    const body = await (await fetch(`http://127.0.0.1:${port}/api/health`)).json();
    assert.equal(body.altchaKeySource, 'ephemeral');
    assert.equal(body.approvalMisconfigured, false);
  } finally {
    server.close();
  }
});
