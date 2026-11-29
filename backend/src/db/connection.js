import mongoose from 'mongoose';

/** Connect once per process. Exposed so tests can inject their own repository. */
export async function connect(mongoUri) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
  return mongoose.connection;
}

export async function disconnect() {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
}
