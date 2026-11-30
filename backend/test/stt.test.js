import { jest } from '@jest/globals';
import { DeepgramSTT } from '../src/services/stt.js';
import { UpstreamError, ValidationError } from '../src/errors.js';

const audio = Buffer.from('RIFF-test-wav');
const transcript = 'chawal do carton';
const deepgramResponse = (duration = 1.25, language = 'hi') => ({
  data: {
    metadata: { duration },
    results: {
      channels: [{
        detected_language: language,
        alternatives: [{ transcript, confidence: 0.99 }],
      }],
    },
  },
});

describe('DeepgramSTT', () => {
  test('posts raw WAV bytes with a server-side Token and parses the transcript', async () => {
    const post = jest.fn(async () => deepgramResponse());
    const stt = new DeepgramSTT({
      apiKey: 'server-secret',
      apiUrl: 'https://example.test/listen',
      http: { post },
      retryDelayMs: 0,
    });
    const result = await stt.transcribe(audio, 'hi');

    expect(post).toHaveBeenCalledWith(
      'https://example.test/listen?model=nova-3&smart_format=true&language=hi',
      audio,
      expect.objectContaining({
        headers: { Authorization: 'Token server-secret', 'Content-Type': 'audio/wav' },
        timeout: 60000,
      }),
    );
    expect(result).toEqual({
      textRaw: transcript,
      textFormatted: transcript,
      language: 'hi',
      audioSeconds: 1.25,
    });
  });

  test('uses Nova-3 multilingual hints for Hinglish input', async () => {
    const post = jest.fn(async () => deepgramResponse(2, 'hi'));
    const stt = new DeepgramSTT({
      apiKey: 'server-secret',
      apiUrl: 'https://example.test/listen',
      http: { post },
      retryDelayMs: 0,
    });
    await stt.transcribe(audio, 'hi_en');
    expect(post.mock.calls[0][0]).toBe(
      'https://example.test/listen?model=nova-3&smart_format=true&language=multi&language_hint=hi&language_hint=en',
    );
  });

  test('retries transient failures and then succeeds', async () => {
    const post = jest.fn()
      .mockRejectedValueOnce({ message: '503', response: { status: 503 } })
      .mockResolvedValueOnce(deepgramResponse(1));
    const stt = new DeepgramSTT({
      apiKey: 'k',
      apiUrl: 'https://example.test/listen',
      maxRetries: 2,
      retryDelayMs: 0,
      http: { post },
    });
    await expect(stt.transcribe(audio, 'hi')).resolves.toMatchObject({ textRaw: transcript });
    expect(post).toHaveBeenCalledTimes(2);
  });

  test('permanent 4xx failures are not retried and become UpstreamError', async () => {
    const post = jest.fn().mockRejectedValue({ message: 'bad key', response: { status: 401 } });
    const stt = new DeepgramSTT({
      apiKey: 'bad',
      apiUrl: 'https://example.test/listen',
      http: { post },
      retryDelayMs: 0,
    });
    await expect(stt.transcribe(audio, 'hi')).rejects.toBeInstanceOf(UpstreamError);
    expect(post).toHaveBeenCalledTimes(1);
  });

  test('rejects an unconfigured key and empty audio before any network call', async () => {
    const post = jest.fn();
    const stt = new DeepgramSTT({
      apiKey: '',
      apiUrl: 'https://example.test/listen',
      http: { post },
      retryDelayMs: 0,
    });
    await expect(stt.transcribe(audio, 'hi')).rejects.toBeInstanceOf(UpstreamError);
    await expect(stt.transcribe(Buffer.alloc(0), 'hi')).rejects.toBeInstanceOf(ValidationError);
    expect(post).not.toHaveBeenCalled();
  });
});
