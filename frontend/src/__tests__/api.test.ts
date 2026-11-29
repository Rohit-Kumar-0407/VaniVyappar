import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../services/api';

const fetchMock = vi.fn();

function fakeResponse(data: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
    headers: new Headers(),
  } as unknown as Response;
}

function callAt(index: number): [string, RequestInit] {
  return fetchMock.mock.calls[index] as unknown as [string, RequestInit];
}

beforeEach(() => {
  fetchMock.mockReset();
  api.clearTokens();
  vi.stubGlobal('fetch', fetchMock);
});

describe('API client', () => {
  it('logs in against the backend and sends the bearer token afterwards', async () => {
    fetchMock.mockResolvedValueOnce(
      fakeResponse({ accessToken: 'access-1', refreshToken: 'refresh-1', businessId: 'biz-1' }),
    );
    await api.login('9999999999', '1234');

    expect(callAt(0)[0]).toMatch(/\/auth\/login$/);
    expect(JSON.parse(String(callAt(0)[1].body))).toEqual({ phone: '9999999999', pin: '1234' });

    fetchMock.mockResolvedValueOnce(fakeResponse([]));
    await api.getInventory();
    const headers = callAt(1)[1].headers as Headers;
    expect(headers.get('Authorization')).toBe('Bearer access-1');
    expect(callAt(1)[0]).toMatch(/\/inventory$/);
  });

  it('refreshes an expired access token once and retries', async () => {
    api.storeTokens({ accessToken: 'expired', refreshToken: 'refresh-1', businessId: 'biz-1' });
    fetchMock
      .mockResolvedValueOnce(fakeResponse({ message: 'expired' }, 401))
      .mockResolvedValueOnce(fakeResponse({ accessToken: 'fresh-1' }))
      .mockResolvedValueOnce(fakeResponse([{ productId: 'p1' }]));

    const rows = await api.getInventory();

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(callAt(1)[0]).toMatch(/\/auth\/refresh$/);
    expect(api.getAccessToken()).toBe('fresh-1');
    expect(rows).toEqual([{ productId: 'p1' }]);
  });

  it('sends a crypto-generated idempotency key on confirm', async () => {
    vi.stubGlobal('crypto', { randomUUID: () => 'idem-1234' });
    fetchMock.mockResolvedValue(fakeResponse({ commit: { id: 'c1', businessId: 'biz-1' } }));

    const result = await api.confirmPending('p1');

    const headers = callAt(0)[1].headers as Headers;
    expect(headers.get('Idempotency-Key')).toBe('idem-1234');
    expect(result.commit.id).toBe('c1');
  });

  it('uploads voice audio as multipart form data', async () => {
    fetchMock.mockResolvedValue(fakeResponse({ transcript: 'test' }));
    const audio = new File(['audio'], 'voice.wav', { type: 'audio/wav' });

    await api.sendVoice({
      audio,
      filename: audio.name,
      mode: 'short',
      languageHint: 'hi_en',
      autoConfirmEligible: true,
    });

    const form = callAt(0)[1].body as FormData;
    expect(callAt(0)[0]).toMatch(/\/voice$/);
    expect(form.get('mode')).toBe('short');
    expect(form.get('languageHint')).toBe('hi_en');
    expect(form.get('autoConfirmEligible')).toBe('true');
    expect(form.get('audio')).toBeTruthy();
  });

  it('uses only documented backend endpoints and never the ML service', async () => {
    vi.stubGlobal('crypto', { randomUUID: () => 'idem-1234' });
    fetchMock.mockResolvedValue(fakeResponse({}));
    const payload = { actions: [], language: null, notes: null };

    await api.getPending('p1');
    await api.patchPending('p1', { expectedVersion: 1, payload });
    await api.rejectPending('p1');
    await api.undoCommit('c1');
    await api.listCommits();
    await api.getOrders({ status: 'pending' });
    await api.getDeliveries({ from: '2026-01-01' });
    await api.getDailySummary('2026-01-01');
    await api.importProducts(new File(['a,b\n1,2'], 'products.csv', { type: 'text/csv' }));

    const urls = fetchMock.mock.calls.map((call) => String((call as unknown as [string])[0]));
    expect(urls.some((url) => url.includes('/pending/p1'))).toBe(true);
    expect(urls.some((url) => url.includes('/pending/p1/reject'))).toBe(true);
    expect(urls.some((url) => url.includes('/commits/c1/undo'))).toBe(true);
    expect(urls.some((url) => url.includes('/orders?status=pending'))).toBe(true);
    expect(urls.some((url) => url.includes('/deliveries?from=2026-01-01'))).toBe(true);
    expect(urls.some((url) => url.includes('/summary/daily?date=2026-01-01'))).toBe(true);
    expect(urls.some((url) => url.includes('/import/products'))).toBe(true);
    expect(urls.every((url) => !url.includes('8001'))).toBe(true);
  });

  it('raises a typed error with the backend message', async () => {
    fetchMock.mockResolvedValueOnce(fakeResponse({ message: 'Version conflict' }, 409));
    await expect(api.patchPending('p1', { expectedVersion: 1, payload: { actions: [], language: null, notes: null } })).rejects.toMatchObject({
      name: 'ApiError',
      status: 409,
      message: 'Version conflict',
    });
  });
});
