import bcrypt from 'bcryptjs';
import { nameKey } from '../../src/services/entity.js';

export const TEST_BUSINESS_ID = '11111111-1111-1111-1111-111111111111';
export const TEST_OWNER_PHONE = '9999999999';
export const TEST_OWNER_PIN = '1234';

const fid = (n) => `22222222-2222-4222-8222-${String(n).padStart(12, '0')}`;

/** Deterministic test fixture. Not used by production runtime. */
export function buildTestFixture({ pinHash = null, now = new Date().toISOString() } = {}) {
  const business = {
    id: TEST_BUSINESS_ID,
    name: 'Kirana Wholesalers',
    timezone: 'Asia/Kolkata',
    settings: {},
    createdAt: now,
    updatedAt: now,
  };
  const user = {
    id: fid(1),
    businessId: TEST_BUSINESS_ID,
    name: 'Owner',
    phone: TEST_OWNER_PHONE,
    pinHash: pinHash ?? bcrypt.hashSync(TEST_OWNER_PIN, 4),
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
    id: fid(10 + i),
    businessId: TEST_BUSINESS_ID,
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
    id: fid(30 + i),
    businessId: TEST_BUSINESS_ID,
    nameKey: nameKey(c.name),
    createdAt: now,
    updatedAt: now,
  }));

  const inventories = [
    { id: fid(50), businessId: TEST_BUSINESS_ID, productId: products[0].id, onHand: '100', reserved: '0', createdAt: now, updatedAt: now },
    { id: fid(51), businessId: TEST_BUSINESS_ID, productId: products[1].id, onHand: '20', reserved: '0', createdAt: now, updatedAt: now },
  ];

  return { business, user, products, customers, inventories };
}
