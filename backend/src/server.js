import { createApp } from './app.js';
import { config, assertProductionConfig } from './config.js';
import { connect, disconnect } from './db/connection.js';
import { seedMongo } from './db/seed.js';

const start = async () => {
  assertProductionConfig();
  await connect(config.mongoUri);
  if (config.seedOnStart) console.log('seed:', await seedMongo());
  const server = createApp().listen(config.port, () => {
    console.log(`VaniVyappar backend listening on http://localhost:${config.port}`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await disconnect();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
};

start().catch((error) => {
  console.error('startup failed:', error.message);
  process.exitCode = 1;
});
