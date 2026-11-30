import axios from 'axios';
import { UpstreamError, ValidationError } from '../errors.js';

/** One interface, exactly one production implementation: Deepgram. No MockSTT. */
export class SpeechToText {
  async transcribe(_audio, _languageHint) {
    throw new Error('SpeechToText.transcribe must be implemented');
  }
}

/**
 * Deepgram Pre-Recorded REST API. The API key stays server-side and audio bytes
 * live only in memory for the duration of the call: never logged, never persisted.
 */
export class DeepgramSTT extends SpeechToText {
  constructor({
    apiKey,
    apiUrl,
    model = 'nova-3',
    timeoutMs = 60000,
    maxRetries = 3,
    retryDelayMs = 250,
    http = axios,
  }) {
    super();
    this.apiKey = apiKey;
    this.apiUrl = apiUrl;
    this.model = model;
    this.timeoutMs = timeoutMs;
    this.maxRetries = Math.max(1, maxRetries);
    this.retryDelayMs = retryDelayMs;
    this.http = http;
  }

  /** Map the app's three hints onto Deepgram's language parameters. */
  buildUrl(languageHint) {
    const hint = String(languageHint || 'hi_en');
    const params = new URLSearchParams({ model: this.model, smart_format: 'true' });

    if (hint === 'hi_en') {
      // Nova-3 multilingual: code-switching between Hindi and English.
      params.set('language', 'multi');
      params.append('language_hint', 'hi');
      params.append('language_hint', 'en');
    } else if (hint === 'hi' || hint === 'en') {
      params.set('language', hint);
    }

    const separator = this.apiUrl.includes('?') ? '&' : '?';
    return `${this.apiUrl}${separator}${params.toString()}`;
  }

  async transcribe(audio, languageHint = 'hi_en') {
    if (!Buffer.isBuffer(audio) || audio.length === 0) {
      throw new ValidationError('audio must be a non-empty buffer');
    }
    if (!this.apiKey) throw new UpstreamError('DEEPGRAM_API_KEY is not configured');

    const url = this.buildUrl(languageHint);
    const hint = String(languageHint || 'hi_en');

    for (let attempt = 0; attempt < this.maxRetries; attempt += 1) {
      try {
        // Raw audio body: Deepgram accepts binary WAV with a Token header.
        const { data } = await this.http.post(url, audio, {
          headers: {
            Authorization: `Token ${this.apiKey}`,
            'Content-Type': 'audio/wav',
          },
          timeout: this.timeoutMs,
        });
        const channel = data?.results?.channels?.[0];
        const alternative = channel?.alternatives?.[0];
        if (!alternative || typeof alternative.transcript !== 'string') {
          throw new Error('invalid STT response');
        }
        const language = channel.detected_language
          || alternative.languages?.[0]
          || hint;
        const transcript = alternative.transcript;
        return {
          textRaw: transcript,
          textFormatted: transcript,
          language,
          audioSeconds: typeof data.metadata?.duration === 'number' ? data.metadata.duration : null,
        };
      } catch (error) {
        const status = error.response?.status;
        const permanent = status >= 400 && status < 500 && status !== 429;
        if (permanent || attempt === this.maxRetries - 1) {
          throw new UpstreamError(`Deepgram STT failed: ${error.message}`);
        }
        await new Promise((resolve) => setTimeout(resolve, this.retryDelayMs * 2 ** attempt));
      }
    }
    throw new UpstreamError('Deepgram STT failed');
  }
}
