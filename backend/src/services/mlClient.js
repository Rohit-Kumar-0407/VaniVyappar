import axios from 'axios';
import { UpstreamError } from '../errors.js';

/**
 * The only ML integration: POST {text, language} to the Python /parse service.
 * Parse-only boundary: this client never resolves entities or writes data.
 * There is deliberately no fallback parser and no mock mode.
 */
export function createMlClient(cfg) {
  return {
    async parse({ text, language }) {
      try {
        const { data } = await axios.post(
          `${cfg.mlUrl}/parse`,
          { text, language },
          { timeout: cfg.mlTimeoutMs, headers: { 'Content-Type': 'application/json' } },
        );
        if (!data || !Array.isArray(data.intents)) throw new Error('invalid /parse response');
        return data;
      } catch (error) {
        if (error instanceof UpstreamError) throw error;
        throw new UpstreamError(`ML service unavailable: ${error.message}`);
      }
    },
  };
}
