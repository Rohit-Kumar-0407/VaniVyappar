/** Idempotent seed script: node src/db/seed.js */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, disconnect } from './connection.js';
import { config } from '../config.js';
import { buildSeed } from './seedData.js';
import { Business, User, Product, Customer, Inventory } from './models.js';

export async function seedMongo() {
  if (await Business.countDocuments()) return { seeded: false, reason: 'already populated' };
  const data = buildSeed();
  await Promise.all([
    Business.create(data.business),
    User.create(data.user),
    Product.insertMany(data.products),
    Customer.insertMany(data.customers),
    Inventory.insertMany(data.inventories),
  ]);
  return { seeded: true, businessId: data.business.id };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  try {
    await connect(config.mongoUri);
    console.log('seed:', await seedMongo());
  } catch (error) {
    console.error('seed failed:', error.message);
    process.exitCode = 1;
  } finally {
    await disconnect();
  }
}
