import axios from 'axios';
import { UpstreamError, ValidationError } from '../errors.js';

/** One interface, exactly one production implementation: Wispr Flow. No MockSTT. */
export class SpeechToText {
  async transcribe(_audio, _languageHint) {
    throw new Error('SpeechToText.transcribe must be implemented');
  }
}

/**
 * Official Wispr Flow Voice Interface API. The API key stays server-side.
 * Audio bytes live only in memory for the duration of the call: never logged, never persisted.
 */
export class WisprFlowSTT extends SpeechToText {
  constructor({ apiKey, apiUrl, timeoutMs = 60000, maxRetries = 3, http = axios }) {
    super();
    this.apiKey = apiKey;
    this.apiUrl = apiUrl;
    this.timeoutMs = timeoutMs;
    this.maxRetries = Math.max(1, maxRetries);
    this.http = http;
  }

  async transcribe(audio, languageHint = 'hi') {
    if (!Buffer.isBuffer(audio) || audio.length === 0) {
      throw new ValidationError('audio must be a non-empty buffer');
    }
    if (!this.apiKey) throw new UpstreamError('WISPR_API_KEY is not configured');

    const payload = {
      audio: audio.toString('base64'),
      language: [languageHint],
      context: {
        app: { type: 'other', name: 'VaniVyappar' },
        dictionary_context: [],
      },
    };

    for (let attempt = 0; attempt < this.maxRetries; attempt += 1) {
      try {
        const { data } = await this.http.post(this.apiUrl, payload, {
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          timeout: this.timeoutMs,
        });
        if (!data || typeof data.text !== 'string') throw new Error('invalid STT response');
        return {
          textRaw: data.text,
          textFormatted: data.formatted_text ?? null,
          language: data.detected_language || languageHint,
          audioSeconds: typeof data.total_time === 'number' ? data.total_time : null,
        };
      } catch (error) {
        const status = error.response?.status;
        const permanent = status >= 400 && status < 500 && status !== 429;
        if (permanent || attempt === this.maxRetries - 1) {
          throw new UpstreamError(`Wispr Flow STT failed: ${error.message}`);
        }
        await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** attempt));
      }
    }
    throw new UpstreamError('Wispr Flow STT failed');
  }
}
