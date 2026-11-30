import fs from 'node:fs';
import { DeepgramSTT } from '../src/services/stt.js';
import { config } from '../src/config.js';

/** Opt-in real Deepgram call. Run with: LIVE_STT=1 LIVE_AUDIO_PATH=sample.wav npm run test:live */
const live = process.env.LIVE_STT === '1' ? describe : describe.skip;

live('live Deepgram STT', () => {
  test('transcribes a real audio file', async () => {
    const audioPath = process.env.LIVE_AUDIO_PATH;
    if (!audioPath) throw new Error('LIVE_AUDIO_PATH is required for live STT');
    const audio = await fs.promises.readFile(audioPath);
    const stt = new DeepgramSTT({
      apiKey: process.env.DEEPGRAM_API_KEY || config.deepgramApiKey,
      apiUrl: config.deepgramApiUrl,
      model: config.deepgramModel,
      timeoutMs: config.deepgramTimeoutMs,
      maxRetries: config.deepgramMaxRetries,
      retryDelayMs: config.deepgramRetryDelayMs,
    });
    const result = await stt.transcribe(audio, process.env.LIVE_STT_LANGUAGE || 'hi_en');
    expect(typeof result.textRaw).toBe('string');
    expect(result.textRaw.length).toBeGreaterThan(0);
  }, 120000);
});
