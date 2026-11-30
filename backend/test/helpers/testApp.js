import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { config } from '../../src/config.js';
import { MemoryRepository } from '../../src/repositories/memory.js';
import { buildTestFixture, TEST_BUSINESS_ID, TEST_OWNER_PHONE, TEST_OWNER_PIN } from './fixture.js';

/** Test app with the injected in-memory repository and a caller-provided ML parse stub. */
export function makeTestApp({ parse, stt, repo } = {}) {
  const fixture = buildTestFixture({ pinHash: bcrypt.hashSync(TEST_OWNER_PIN, 4) });
  const store = repo ?? new MemoryRepository({ fixture });
  const mlClient = {
    parse: parse
      ? async (input) => parse(input)
      : async () => ({ language: 'hi_en', intents: [] }),
  };
  const app = createApp({ repo: store, mlClient, stt, cfg: config });
  return { app, repo: store, mlClient, cfg: config, businessId: TEST_BUSINESS_ID };
}

export async function loginAsOwner(app) {
  const response = await request(app)
    .post('/api/auth/login')
    .send({ phone: TEST_OWNER_PHONE, pin: TEST_OWNER_PIN });
  if (response.status !== 200) throw new Error(`login failed: ${JSON.stringify(response.body)}`);
  return response.body;
}

export const authHeader = (token) => ({ Authorization: `Bearer ${token}` });
