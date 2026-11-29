import request from 'supertest';
import { makeTestApp, loginAsOwner, authHeader } from './helpers/testApp.js';

const businessId = '11111111-1111-1111-1111-111111111111';
const parse = {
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

async function setup() {
  const state = makeTestApp({ parse: () => parse });
  const { accessToken: token } = await loginAsOwner(state.app);
  const products = await state.repo.listProducts(businessId);
  await state.repo.setInventory(businessId, products[2].id, { onHand: '10', reserved: '0' });
  const text = await request(state.app)
    .post('/api/text')
    .set(authHeader(token))
    .send({ text: 'chawal do carton', languageHint: 'hi_en' });
  return { ...state, token, pendingId: text.body.pending.id, productId: products[2].id };
}

const confirm = (app, token, pendingId, key) => request(app)
  .post(`/api/pending/${pendingId}/confirm`)
  .set(authHeader(token))
  .set('Idempotency-Key', key)
  .send({});

const undo = (app, token, commitId, key) => request(app)
  .post(`/api/commits/${commitId}/undo`)
  .set(authHeader(token))
  .set('Idempotency-Key', key)
  .send({});

describe('idempotency', () => {
  test('confirm/undo require a sufficiently long Idempotency-Key', async () => {
    const { app, token, pendingId } = await setup();
    const missing = await request(app)
      .post(`/api/pending/${pendingId}/confirm`)
      .set(authHeader(token))
      .send({});
    expect(missing.status).toBe(400);

    const short = await confirm(app, token, pendingId, 'short');
    expect(short.status).toBe(400);
  });

  test('replaying a confirm key returns the same commit without reapplying stock', async () => {
    const { app, repo, token, pendingId, productId } = await setup();
    const first = await confirm(app, token, pendingId, 'idem-confirm-key-1');
    expect(first.status).toBe(200);
    const second = await confirm(app, token, pendingId, 'idem-confirm-key-1');
    expect(second.status).toBe(200);
    expect(second.body.commit.id).toBe(first.body.commit.id);

    const row = await repo.getInventory(businessId, productId);
    expect(row.onHand).toBe('30.000000');
    expect(await repo.listCommits(businessId)).toHaveLength(1);
  });

  test('a different key on the same draft is a 409 conflict', async () => {
    const { app, token, pendingId } = await setup();
    expect((await confirm(app, token, pendingId, 'idem-confirm-key-2')).status).toBe(200);
    const conflict = await confirm(app, token, pendingId, 'idem-confirm-other-2');
    expect(conflict.status).toBe(409);
  });

  test('replaying an undo key is safe; a second undo key conflicts', async () => {
    const { app, repo, token, pendingId, productId } = await setup();
    const confirmed = await confirm(app, token, pendingId, 'idem-undo-key-1');
    const commitId = confirmed.body.commit.id;

    const first = await undo(app, token, commitId, 'idem-undo-key-1');
    expect(first.status).toBe(200);
    const replay = await undo(app, token, commitId, 'idem-undo-key-1');
    expect(replay.status).toBe(200);
    expect(replay.body.commit.id).toBe(commitId);
    expect((await repo.getInventory(businessId, productId)).onHand).toBe('10.000000');

    const conflict = await undo(app, token, commitId, 'idem-undo-key-2');
    expect(conflict.status).toBe(409);
  });

  test('one idempotency key cannot confirm two different drafts', async () => {
    const { app, repo, token, pendingId, productId } = await setup();
    expect((await confirm(app, token, pendingId, 'shared-confirm-key')).status).toBe(200);

    await repo.setInventory(businessId, productId, { onHand: '30', reserved: '0' });
    const another = await request(app)
      .post('/api/text')
      .set(authHeader(token))
      .send({ text: 'chawal do carton', languageHint: 'hi_en' });
    const conflict = await confirm(app, token, another.body.pending.id, 'shared-confirm-key');
    expect(conflict.status).toBe(409);
  });
});
