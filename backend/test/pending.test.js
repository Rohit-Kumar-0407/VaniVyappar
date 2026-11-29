import jwt from 'jsonwebtoken';
import request from 'supertest';
import { makeTestApp, loginAsOwner, authHeader } from './helpers/testApp.js';

const addStockParse = {
  language: 'hi_en',
  intents: [{
    type: 'add_stock',
    issues: [],
    fields: {
      product: { value: 'chawal', state: 'needs_check', candidates: [], raw_span: 'chawal' },
      quantity: { value: 'do', state: 'needs_check', candidates: [], raw_span: 'do' },
      unit: { value: 'carton', state: 'needs_check', candidates: [], raw_span: 'carton' },
    },
  }],
};

const clone = (value) => JSON.parse(JSON.stringify(value));

describe('pending draft lifecycle', () => {
  async function setup() {
    const appState = makeTestApp({ parse: () => addStockParse });
    const tokens = await loginAsOwner(appState.app);
    const created = await request(appState.app)
      .post('/api/text')
      .set(authHeader(tokens.accessToken))
      .send({ text: 'chawal do carton', languageHint: 'hi_en' });
    return { ...appState, tokens, pending: created.body.pending };
  }

  test('drafts are listed and fetched with the documented PendingOut shape', async () => {
    const { app, tokens, pending } = await setup();
    const list = await request(app).get('/api/pending').set(authHeader(tokens.accessToken));
    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(1);

    const fetched = await request(app).get(`/api/pending/${pending.id}`).set(authHeader(tokens.accessToken));
    expect(fetched.status).toBe(200);
    expect(Object.keys(fetched.body).sort()).toEqual([
      'autoConfirmEligible', 'businessId', 'createdAt', 'expiresAt', 'id', 'mode',
      'payload', 'status', 'summary', 'transcriptId', 'version',
    ].sort());
    expect(fetched.body.status).toBe('pending');
    expect(fetched.body.version).toBe(1);
  });

  test('PATCH updates payload and increments version; stale version is a 409', async () => {
    const { app, tokens, pending } = await setup();
    const payload = clone(pending.payload);
    payload.notes = 'checked by owner';

    const patched = await request(app)
      .patch(`/api/pending/${pending.id}`)
      .set(authHeader(tokens.accessToken))
      .send({ expectedVersion: 1, payload, summary: 'Reviewed' });
    expect(patched.status).toBe(200);
    expect(patched.body.version).toBe(2);
    expect(patched.body.summary).toBe('Reviewed');
    expect(patched.body.payload.notes).toBe('checked by owner');

    const stale = await request(app)
      .patch(`/api/pending/${pending.id}`)
      .set(authHeader(tokens.accessToken))
      .send({ expectedVersion: 1, payload });
    expect(stale.status).toBe(409);
  });

  test('PATCH with unresolved fields is accepted as a draft but cannot be confirmed', async () => {
    const { app, tokens, pending } = await setup();
    const payload = clone(pending.payload);
    payload.actions[0].productId = null;

    const patched = await request(app)
      .patch(`/api/pending/${pending.id}`)
      .set(authHeader(tokens.accessToken))
      .send({ expectedVersion: 1, payload });
    expect(patched.status).toBe(200);

    const confirmed = await request(app)
      .post(`/api/pending/${pending.id}/confirm`)
      .set(authHeader(tokens.accessToken))
      .set('Idempotency-Key', 'pending-unresolved-1')
      .send({});
    expect(confirmed.status).toBe(400);
    expect(confirmed.body.detail).toMatch(/cannot commit: unresolved fields/u);
  });

  test('reject is terminal and a rejected draft cannot be confirmed', async () => {
    const { app, tokens, pending } = await setup();
    const rejected = await request(app)
      .post(`/api/pending/${pending.id}/reject`)
      .set(authHeader(tokens.accessToken));
    expect(rejected.status).toBe(200);
    expect(rejected.body.status).toBe('rejected');

    const confirmed = await request(app)
      .post(`/api/pending/${pending.id}/confirm`)
      .set(authHeader(tokens.accessToken))
      .set('Idempotency-Key', 'pending-rejected-1')
      .send({});
    expect(confirmed.status).toBe(409);
  });

  test('a draft from another tenant is invisible', async () => {
    const { app, tokens, pending } = await setup();
    const foreign = { ...tokens, businessId: '33333333-3333-4333-8333-333333333333' };
    const { config } = await import('../src/config.js');
    foreign.accessToken = jwt.sign(
      { sub: 'unknown', businessId: foreign.businessId, role: 'owner', type: 'access' },
      config.jwtSecret,
      { expiresIn: '5m' },
    );
    const res = await request(app).get(`/api/pending/${pending.id}`).set(authHeader(foreign.accessToken));
    expect(res.status).toBe(401);
  });
});
