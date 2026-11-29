import bcrypt from 'bcryptjs';
import { nameKey } from '../services/entity.js';
import { config } from '../config.js';

export const SEED_BUSINESS_ID = '11111111-1111-1111-1111-111111111111';
export const SEED_OWNER_PHONE = '9999999999';
export const SEED_OWNER_PIN = '1234';

const seededId = (n) => `22222222-2222-4222-8222-${String(n).padStart(12, '0')}`;

/**
 * Demo grocery wholesaler with deliberately ambiguous names/variants.
 * Mirrors the legacy init_db.py seed: two Cooking Oil variants, Rice (chawal),
 * Sugar (chini), two Rahul customers. Deterministic IDs keep tests reproducible.
 */
export function buildSeed({ rounds = config.bcryptRounds, pinHash = null, now = new Date().toISOString() } = {}) {
  const business = {
    id: SEED_BUSINESS_ID,
    name: 'Kirana Wholesalers',
    timezone: 'Asia/Kolkata',
    settings: {},
    createdAt: now,
    updatedAt: now,
  };
  const user = {
    id: seededId(1),
    businessId: SEED_BUSINESS_ID,
    name: 'Owner',
    phone: SEED_OWNER_PHONE,
    pinHash: pinHash ?? bcrypt.hashSync(SEED_OWNER_PIN, rounds),
    role: 'owner',
    active: true,
    createdAt: now,
    updatedAt: now,
  };

  const rawProducts = [
    { name: 'Cooking Oil', aliases: ['cooking oil', 'refined oil', 'tel'], variant: '1L', brand: 'Fortune', baseUnit: 'packet', sku: 'OIL-1L', reorderLevel: '10' },
    { name: 'Cooking Oil', aliases: ['cooking oil', 'refined oil', 'tel'], variant: '5L', brand: 'Fortune', baseUnit: 'packet', sku: 'OIL-5L', reorderLevel: '5' },
    { name: 'Rice', aliases: ['chawal', 'basmati'], variant: '5kg', brand: 'India Gate', baseUnit: 'kg', sku: 'RICE-5KG', reorderLevel: '20' },
    { name: 'Sugar', aliases: ['chini'], variant: '1kg', brand: '', baseUnit: 'kg', sku: 'SUGAR-1KG', reorderLevel: '10' },
  ];
  const products = rawProducts.map((p, i) => ({
    ...p,
    id: seededId(10 + i),
    businessId: SEED_BUSINESS_ID,
    nameKey: nameKey(p.name),
    productUnits: [
      { unit: 'carton', factorToBase: '10' },
      { unit: 'dozen', factorToBase: '12' },
      { unit: 'packet', factorToBase: '1' },
    ],
    createdAt: now,
    updatedAt: now,
  }));

  const rawCustomers = [
    { name: 'Rahul Traders', aliases: ['rahul traders', 'rahul bhai', 'rahul'], phone: '9876543210', notes: '' },
    { name: 'Rahul Trading Co.', aliases: ['rahul trading co', 'rahul company', 'rahul'], phone: '9876543211', notes: '' },
  ];
  const customers = rawCustomers.map((c, i) => ({
    ...c,
    id: seededId(30 + i),
    businessId: SEED_BUSINESS_ID,
    nameKey: nameKey(c.name),
    createdAt: now,
    updatedAt: now,
  }));

  const inventories = [
    { id: seededId(50), businessId: SEED_BUSINESS_ID, productId: products[0].id, onHand: '100', reserved: '0', createdAt: now, updatedAt: now },
    { id: seededId(51), businessId: SEED_BUSINESS_ID, productId: products[1].id, onHand: '20', reserved: '0', createdAt: now, updatedAt: now },
  ];

  return { business, user, products, customers, inventories };
}
