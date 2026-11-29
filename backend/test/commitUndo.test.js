import request from 'supertest';
import { makeTestApp, loginAsOwner, authHeader } from './helpers/testApp.js';

const businessId = '11111111-1111-1111-1111-111111111111';

const field = (value) => ({ value, state: 'needs_check', candidates: [], raw_span: null });
const parseOf = (intents) => ({ language: 'hi_en', intents });

async function postText(app, token, text, _intents) {
  const response = await request(app)
    .post('/api/text')
    .set(authHeader(token))
    .send({ text, languageHint: 'hi_en' });
  if (response.status !== 200) throw new Error(`text failed: ${JSON.stringify(response.body)}`);
  return response.body;
}

async function confirm(app, token, pendingId, key) {
  return request(app)
    .post(`/api/pending/${pendingId}/confirm`)
    .set(authHeader(token))
    .set('Idempotency-Key', key)
    .send({});
}

async function undo(app, token, commitId, key) {
  return request(app)
    .post(`/api/commits/${commitId}/undo`)
    .set(authHeader(token))
    .set('Idempotency-Key', key)
    .send({});
}

async function stockOf(repo, productId) {
  return repo.getInventory(businessId, productId);
}

describe('commit and undo', () => {
  let state;
  let token;
  let riceId;

  beforeEach(async () => {
    state = makeTestApp({ parse: () => parseOf([]) });
    ({ accessToken: token } = await loginAsOwner(state.app));
    const products = await state.repo.listProducts(businessId);
    riceId = products[2].id;
  });

  test('add_stock commit and undo restore exact decimal inventory and write audits', async () => {
    await state.repo.setInventory(businessId, riceId, { onHand: '10', reserved: '0' });
    state.mlClient.parse = async () => parseOf([{
      type: 'add_stock',
      issues: [],
      fields: { product: field('chawal'), quantity: field('do'), unit: field('carton') },
    }]);

    const draft = await postText(state.app, token, 'chawal do carton', []);
    const confirmed = await confirm(state.app, token, draft.pending.id, 'add-stock-confirm-1');
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.commit.summary.actionCount).toBe(1);
    expect((await stockOf(state.repo, riceId)).onHand).toBe('30.000000');

    const undone = await undo(state.app, token, confirmed.body.commit.id, 'add-stock-undo-1');
    expect(undone.status).toBe(200);
    expect(undone.body.commit.status).toBe('undone');
    expect((await stockOf(state.repo, riceId)).onHand).toBe('10.000000');

    const audits = await state.repo.listAudits(businessId);
    expect(audits.map((a) => a.action)).toEqual(expect.arrayContaining([
      'transcript', 'draft', 'add_stock', 'undo_add_stock', 'undo_commit',
    ]));
    const movements = await state.repo.listStockMovements(businessId);
    expect(movements.map((m) => m.reason)).toEqual(['receipt', 'undo_receipt']);
  });

  test('create_order commits reservations; undo cancels the order and releases them', async () => {
    await state.repo.setInventory(businessId, riceId, { onHand: '10', reserved: '0' });
    state.mlClient.parse = async () => parseOf([{
      type: 'create_order',
      issues: [],
      fields: {
        customer: field('Rahul Traders'),
        items: field([{ product: 'chawal', quantity: 'do', unit: 'packet' }]),
      },
    }]);

    const draft = await postText(state.app, token, 'rahul bhai ko do packet chawal do', []);
    const confirmed = await confirm(state.app, token, draft.pending.id, 'create-order-confirm-1');
    expect(confirmed.status).toBe(200);

    const orders = await state.repo.listOrders(businessId);
    expect(orders).toHaveLength(1);
    expect(orders[0].status).toBe('confirmed');
    expect(orders[0].items[0].reservedBase).toBe('2.000000');
    expect((await stockOf(state.repo, riceId)).reserved).toBe('2.000000');

    const undone = await undo(state.app, token, confirmed.body.commit.id, 'create-order-undo-1');
    expect(undone.status).toBe(200);
    const after = (await state.repo.listOrders(businessId))[0];
    expect(after.status).toBe('cancelled');
    expect((await stockOf(state.repo, riceId)).reserved).toBe('0.000000');
  });

  test('undo refuses a changed order state with 409 cannot undo:', async () => {
    await state.repo.setInventory(businessId, riceId, { onHand: '10', reserved: '0' });
    state.mlClient.parse = async () => parseOf([{
      type: 'create_order',
      issues: [],
      fields: {
        customer: field('Rahul Traders'),
        items: field([{ product: 'chawal', quantity: 'do', unit: 'packet' }]),
      },
    }]);

    const draft = await postText(state.app, token, 'order', []);
    const confirmed = await confirm(state.app, token, draft.pending.id, 'changed-state-confirm');
    const order = (await state.repo.listOrders(businessId))[0];
    await state.repo.updateOrder(businessId, order.id, { status: 'cancelled' });

    const undone = await undo(state.app, token, confirmed.body.commit.id, 'changed-state-undo');
    expect(undone.status).toBe(409);
    expect(undone.body.detail).toMatch(/^cannot undo:/u);
  });

  test('add_stock creates an inventory row for a product with no stock row', async () => {
    // Rice has no seeded inventory row; a receipt must not be rejected for that.
    expect(await state.repo.getInventory(businessId, riceId)).toBeNull();
    state.mlClient.parse = async () => parseOf([{
      type: 'add_stock',
      issues: [],
      fields: { product: field('chawal'), quantity: field('do'), unit: field('carton') },
    }]);

    const draft = await postText(state.app, token, 'chawal do carton', []);
    const confirmed = await confirm(state.app, token, draft.pending.id, 'new-row-confirm-1');
    expect(confirmed.status).toBe(200);
    expect((await stockOf(state.repo, riceId)).onHand).toBe('20.000000');

    const undone = await undo(state.app, token, confirmed.body.commit.id, 'new-row-undo-1');
    expect(undone.status).toBe(200);
    expect((await stockOf(state.repo, riceId)).onHand).toBe('0.000000');
  });

  test('failed commits roll back completely', async () => {
    await state.repo.setInventory(businessId, riceId, { onHand: '10', reserved: '0' });
    state.mlClient.parse = async () => parseOf([{
      type: 'add_stock',
      issues: [],
      fields: { product: field('chawal'), quantity: field('do'), unit: field('carton') },
    }]);

    const draft = await postText(state.app, token, 'chawal do carton', []);
    const payload = JSON.parse(JSON.stringify(draft.pending.payload));
    payload.actions.push({
      type: 'create_order',
      customerId: 'missing-customer',
      items: [{ productId: riceId, quantityBase: '1.000000', unit: 'packet', needsCheck: [] }],
      deliveryDate: null,
      deliveryTime: null,
      deliveryWindowEnd: null,
      needsCheck: [],
    });
    const patched = await request(state.app)
      .patch(`/api/pending/${draft.pending.id}`)
      .set(authHeader(token))
      .send({ expectedVersion: 1, payload });
    expect(patched.status).toBe(200);

    const confirmed = await confirm(state.app, token, draft.pending.id, 'rollback-confirm-1');
    expect(confirmed.status).toBe(404);
    expect(await state.repo.listCommits(businessId)).toEqual([]);
    expect((await state.repo.getPending(businessId, draft.pending.id)).status).toBe('pending');
    expect((await stockOf(state.repo, riceId)).onHand).toBe('10');
  });

  test('delivery done commit can be undone back to the reserved state', async () => {
    await state.repo.setInventory(businessId, riceId, { onHand: '10', reserved: '0' });

    let parse = parseOf([{
      type: 'create_order',
      issues: [],
      fields: {
        customer: field('Rahul Traders'),
        items: field([{ product: 'chawal', quantity: 'do', unit: 'packet' }]),
      },
    }]);
    state.mlClient.parse = async () => parse;
    const orderDraft = await postText(state.app, token, 'order', []);
    await confirm(state.app, token, orderDraft.pending.id, 'delivery-order-confirm');

    parse = parseOf([{
      type: 'create_delivery',
      issues: [],
      fields: { order_ref: field('latest'), delivery_date: field('kal') },
    }]);
    const deliveryDraft = await postText(state.app, token, 'delivery', []);
    const deliveryCommit = await confirm(state.app, token, deliveryDraft.pending.id, 'delivery-create-confirm');
    expect(deliveryCommit.status).toBe(200);
    const delivery = (await state.repo.listDeliveries(businessId))[0];
    expect(delivery.status).toBe('scheduled');

    parse = parseOf([{
      type: 'mark_delivery_done',
      issues: [],
      fields: { delivery_id: field('latest') },
    }]);
    const doneDraft = await postText(state.app, token, 'done', []);
    const doneCommit = await confirm(state.app, token, doneDraft.pending.id, 'delivery-done-confirm');
    expect(doneCommit.status).toBe(200);
    expect((await stockOf(state.repo, riceId)).onHand).toBe('8.000000');
    expect((await stockOf(state.repo, riceId)).reserved).toBe('0.000000');

    const undone = await undo(state.app, token, doneCommit.body.commit.id, 'delivery-done-undo');
    expect(undone.status).toBe(200);
    expect((await stockOf(state.repo, riceId)).onHand).toBe('10.000000');
    expect((await stockOf(state.repo, riceId)).reserved).toBe('2.000000');
    expect((await state.repo.getDelivery(businessId, delivery.id)).status).toBe('scheduled');
  });
});
