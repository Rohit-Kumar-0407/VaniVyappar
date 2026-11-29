import fs from 'node:fs';
import { WisprFlowSTT } from '../src/services/stt.js';
import { config } from '../src/config.js';

/** Opt-in real Wispr Flow call. Run with: LIVE_STT=1 LIVE_AUDIO_PATH=sample.wav npm run test:live */
const live = process.env.LIVE_STT === '1' ? describe : describe.skip;

live('live Wispr Flow STT', () => {
  test('transcribes a real audio file', async () => {
    const audioPath = process.env.LIVE_AUDIO_PATH;
    if (!audioPath) throw new Error('LIVE_AUDIO_PATH is required for live STT');
    const audio = await fs.promises.readFile(audioPath);
    const stt = new WisprFlowSTT({
      apiKey: process.env.WISPR_API_KEY || config.wisprApiKey,
      apiUrl: config.wisprApiUrl,
      timeoutMs: config.wisprTimeoutMs,
      maxRetries: config.wisprMaxRetries,
    });
    const result = await stt.transcribe(audio, process.env.LIVE_STT_LANGUAGE || 'hi');
    expect(typeof result.textRaw).toBe('string');
    expect(result.textRaw.length).toBeGreaterThan(0);
  }, 120000);
});
