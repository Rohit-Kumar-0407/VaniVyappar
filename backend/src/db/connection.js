import mongoose from 'mongoose';
import dns from 'node:dns';

/** Connect once per process. Exposed so tests can inject their own repository. */
export async function connect(mongoUri) {
  dns.setServers(['1.1.1.1', '8.8.8.8']);
  mongoose.set('strictQuery', true);
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
  return mongoose.connection;
}

export async function disconnect() {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
}
