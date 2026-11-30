import { config, assertProductionConfig } from './config.js';
import { connect } from './db/connection.js';
import { createApp } from './app.js';

/**
 * Vercel Express entrypoint. It exports the app instead of calling listen().
 * Mongo is connected lazily once per function instance; bindings are injected
 * by Vercel as ML_SERVICE_URL and read by config.js at runtime.
 */
let connectionPromise;

assertProductionConfig();

function ensureConnected() {
  if (!connectionPromise) connectionPromise = connect(config.mongoUri);
  return connectionPromise;
}

export default createApp({ before: ensureConnected });
