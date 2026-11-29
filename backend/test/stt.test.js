import { jest } from '@jest/globals';
import { WisprFlowSTT } from '../src/services/stt.js';
import { UpstreamError, ValidationError } from '../src/errors.js';

const audio = Buffer.from('RIFF-test-wav');
const basePayload = {
  audio: audio.toString('base64'),
  language: ['hi'],
  context: {
    app: { type: 'other', name: 'VaniVyappar' },
    dictionary_context: [],
  },
};

describe('WisprFlowSTT', () => {
  test('sends the documented payload with a server-side bearer token', async () => {
    const post = jest.fn(async () => ({
      data: { text: 'chawal do carton', detected_language: 'hi', total_time: 1.25 },
    }));
    const stt = new WisprFlowSTT({ apiKey: 'server-secret', apiUrl: 'https://example.test/stt', http: { post } });
    const result = await stt.transcribe(audio, 'hi');
    expect(post).toHaveBeenCalledWith('https://example.test/stt', basePayload, expect.objectContaining({
      headers: { Authorization: 'Bearer server-secret', 'Content-Type': 'application/json' },
    }));
    expect(result).toEqual({
      textRaw: 'chawal do carton',
      textFormatted: null,
      language: 'hi',
      audioSeconds: 1.25,
    });
  });

  test('retries transient failures and then succeeds', async () => {
    const post = jest.fn()
      .mockRejectedValueOnce({ message: '503', response: { status: 503 } })
      .mockResolvedValueOnce({ data: { text: 'done', detected_language: 'hi_en' } });
    const stt = new WisprFlowSTT({ apiKey: 'k', apiUrl: 'https://example.test/stt', maxRetries: 2, http: { post } });
    await expect(stt.transcribe(audio, 'hi')).resolves.toMatchObject({ textRaw: 'done' });
    expect(post).toHaveBeenCalledTimes(2);
  });

  test('permanent 4xx failures are not retried and become UpstreamError', async () => {
    const post = jest.fn().mockRejectedValue({ message: 'bad key', response: { status: 401 } });
    const stt = new WisprFlowSTT({ apiKey: 'bad', apiUrl: 'https://example.test/stt', http: { post } });
    await expect(stt.transcribe(audio, 'hi')).rejects.toBeInstanceOf(UpstreamError);
    expect(post).toHaveBeenCalledTimes(1);
  });

  test('empty audio is rejected before any network call', async () => {
    const post = jest.fn();
    const stt = new WisprFlowSTT({ apiKey: 'k', apiUrl: 'https://example.test/stt', http: { post } });
    await expect(stt.transcribe(Buffer.alloc(0), 'hi')).rejects.toBeInstanceOf(ValidationError);
    expect(post).not.toHaveBeenCalled();
  });
});
