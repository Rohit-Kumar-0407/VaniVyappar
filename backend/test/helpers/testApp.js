import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { config } from '../../src/config.js';
import { MemoryRepository } from '../../src/repositories/memory.js';
import { SEED_BUSINESS_ID } from '../../src/db/seedData.js';

/** Test app with the injected in-memory repository and a caller-provided ML parse stub. */
export function makeTestApp({ parse, stt, repo } = {}) {
  const store = repo ?? new MemoryRepository({ pinHash: bcrypt.hashSync('1234', 4) });
  const mlClient = {
    parse: parse
      ? async (input) => parse(input)
      : async () => ({ language: 'hi_en', intents: [] }),
  };
  const app = createApp({ repo: store, mlClient, stt, cfg: config });
  return { app, repo: store, mlClient, cfg: config, businessId: SEED_BUSINESS_ID };
}

export async function loginAsOwner(app) {
  const response = await request(app)
    .post('/api/auth/login')
    .send({ phone: '9999999999', pin: '1234' });
  if (response.status !== 200) throw new Error(`login failed: ${JSON.stringify(response.body)}`);
  return response.body;
}

export const authHeader = (token) => ({ Authorization: `Bearer ${token}` });
