import { jest } from '@jest/globals';
import axios from 'axios';
import request from 'supertest';
import { makeTestApp, loginAsOwner, authHeader } from './helpers/testApp.js';
import { createMlClient } from '../src/services/mlClient.js';
import { UpstreamError } from '../src/errors.js';
import { config } from '../src/config.js';

const readParse = {
  language: 'hi_en',
  intents: [{
    type: 'check_stock',
    issues: [],
    fields: {
      product: { value: 'chawal', state: 'needs_check', candidates: [], raw_span: 'chawal' },
      low_flag: { value: null, state: 'blank', candidates: [], raw_span: null },
    },
  }],
};

const mutatingParse = {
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

describe('/api/text', () => {
  afterEach(() => jest.restoreAllMocks());

  test('ML client calls only POST /parse with {text, language}', async () => {
    const post = jest.spyOn(axios, 'post').mockResolvedValue({ data: readParse });
    const client = createMlClient(config);
    const result = await client.parse({ text: 'chawal stock?', language: 'hi_en' });
    expect(result).toEqual(readParse);
    expect(post).toHaveBeenCalledWith(
      `${config.mlUrl}/parse`,
      { text: 'chawal stock?', language: 'hi_en' },
      expect.objectContaining({ timeout: config.mlTimeoutMs }),
    );
  });

  test('ML transport failure becomes UpstreamError (no fallback parser)', async () => {
    jest.spyOn(axios, 'post').mockRejectedValue(new Error('ECONNREFUSED'));
    const client = createMlClient(config);
    await expect(client.parse({ text: 'x', language: 'hi_en' })).rejects.toBeInstanceOf(UpstreamError);
  });

  test('unavailable ML returns 502 and creates no draft', async () => {
    const state = makeTestApp();
    state.mlClient.parse = async () => {
      throw new UpstreamError('ML service unavailable: ECONNREFUSED');
    };
    const { accessToken: token } = await loginAsOwner(state.app);
    const res = await request(state.app)
      .post('/api/text')
      .set(authHeader(token))
      .send({ text: 'chawal do carton', languageHint: 'hi_en' });
    expect(res.status).toBe(502);
    expect(res.body.detail).toMatch(/^ML service unavailable/u);
    expect(await state.repo.listPending(state.businessId)).toEqual([]);
  });

  test('read-only intent returns results with pending=null', async () => {
    const state = makeTestApp({ parse: () => readParse });
    const products = await state.repo.listProducts(state.businessId);
    await state.repo.setInventory(state.businessId, products[2].id, { onHand: '5', reserved: '0' });
    const { accessToken: token } = await loginAsOwner(state.app);
    const res = await request(state.app)
      .post('/api/text')
      .set(authHeader(token))
      .send({ text: 'chawal stock?', languageHint: 'hi_en' });
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual([
      'language', 'parse', 'pending', 'results', 'transcript', 'transcriptId', 'warnings',
    ].sort());
    expect(res.body.pending).toBeNull();
    expect(res.body.results[0].type).toBe('check_stock');
    expect(res.body.results[0].rows.length).toBeGreaterThan(0);
    expect(res.body.warnings).toEqual([]);
    expect(await state.repo.listPending(state.businessId)).toEqual([]);
  });

  test('mutating intent creates a deterministic pending draft and audit trail', async () => {
    const state = makeTestApp({ parse: () => mutatingParse });
    const { accessToken: token } = await loginAsOwner(state.app);
    const res = await request(state.app)
      .post('/api/text')
      .set(authHeader(token))
      .send({ text: 'chawal do carton', languageHint: 'hi_en' });
    expect(res.status).toBe(200);
    expect(res.body.pending.status).toBe('pending');
    expect(res.body.pending.payload.actions[0]).toEqual(expect.objectContaining({
      type: 'add_stock',
      quantityBase: '20.000000',
      unit: 'carton',
    }));
    expect(res.body.pending.payload.actions[0].productId).toMatch(/^22222222/u);

    const transcript = await state.repo.getTranscript(state.businessId, res.body.transcriptId);
    expect(transcript.parse).toEqual(mutatingParse);
    const audits = await state.repo.listAudits(state.businessId);
    expect(audits.map((a) => a.action)).toEqual(['transcript', 'draft']);
    expect(audits[1].transcriptId).toBe(res.body.transcriptId);
  });

  test('voice uses stubbed STT and never persists audio', async () => {
    const stt = {
      transcribe: jest.fn(async (_audio, languageHint) => ({
        textRaw: 'chawal do carton',
        textFormatted: null,
        language: languageHint,
        audioSeconds: 1.5,
      })),
    };
    const state = makeTestApp({ parse: () => mutatingParse, stt });
    const { accessToken: token } = await loginAsOwner(state.app);
    const res = await request(state.app)
      .post('/api/voice')
      .set(authHeader(token))
      .field('languageHint', 'hi_en')
      .attach('audio', Buffer.from('RIFFfake-wav'), 'sample.wav');
    expect(res.status).toBe(200);
    expect(stt.transcribe).toHaveBeenCalledTimes(1);
    expect(res.body.transcript).toBe('chawal do carton');
    const stored = await state.repo.getTranscript(state.businessId, res.body.transcriptId);
    expect(stored.text).toBe('chawal do carton');
    expect(Object.keys(stored)).not.toContain('audio');
    expect(Object.keys(stored)).not.toContain('audioBase64');
  });
});
