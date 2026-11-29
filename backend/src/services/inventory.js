import { dec, q6, nowIso } from '../utils.js';
import { NotFoundError } from '../errors.js';

export class InsufficientStock extends Error {}

/** Inventory view with computed available. Quantities are decimal strings, never floats. */
export async function getInventory(repo, businessId, ctx, productId = null) {
  const [rows, products] = await Promise.all([
    repo.listInventory(businessId, ctx),
    repo.listProducts(businessId, ctx),
  ]);
  return rows
    .filter((row) => !productId || row.productId === productId)
    .map((row) => {
      const product = products.find((p) => p.id === row.productId) ?? {};
      const onHand = dec(row.onHand);
      const reserved = dec(row.reserved);
      const available = onHand.minus(reserved);
      const reorderLevel = dec(product.reorderLevel ?? 0);
      return {
        id: row.id,
        productId: row.productId,
        name: product.name ?? null,
        variant: product.variant ?? null,
        brand: product.brand ?? null,
        sku: product.sku ?? null,
        baseUnit: product.baseUnit ?? null,
        onHand: q6(onHand),
        reserved: q6(reserved),
        available: q6(available),
        reorderLevel: q6(reorderLevel),
        low: available.lessThanOrEqualTo(reorderLevel),
      };
    });
}

export async function getLowStock(repo, businessId, ctx) {
  return (await getInventory(repo, businessId, ctx)).filter((row) => row.low);
}

export async function ensureInventory(repo, businessId, productId, ctx) {
  const row = await repo.getInventory(businessId, productId, ctx);
  if (row) return row;
  return repo.setInventory(businessId, productId, { onHand: q6(0), reserved: q6(0) }, ctx);
}

/** Apply deltas with invariants: on_hand >= 0, reserved >= 0, reserved <= on_hand. */
export async function adjustInventory(repo, businessId, row, onHandDelta, reservedDelta, ctx) {
  const nextOnHand = dec(row.onHand).plus(dec(onHandDelta));
  const nextReserved = dec(row.reserved).plus(dec(reservedDelta));
  if (nextOnHand.isNegative()) throw new InsufficientStock('on_hand would go negative');
  if (nextReserved.isNegative()) throw new InsufficientStock('reserved would go negative');
  if (nextReserved.greaterThan(nextOnHand)) throw new InsufficientStock('reserved would exceed on_hand');
  return repo.setInventory(
    businessId,
    row.productId,
    { onHand: q6(nextOnHand), reserved: q6(nextReserved) },
    ctx,
  );
}

export function applyMovement(repo, businessId, data, ctx) {
  return repo.addStockMovement({
    businessId,
    productId: data.productId,
    onHandDelta: q6(data.onHandDelta ?? 0),
    reservedDelta: q6(data.reservedDelta ?? 0),
    reason: data.reason,
    commitId: data.commitId ?? null,
    refId: data.refId ?? null,
    actor: data.actor ?? null,
    occurredAt: data.occurredAt ?? nowIso(),
  }, ctx);
}

export async function requireProduct(repo, businessId, productId, ctx) {
  const product = await repo.findProductById(businessId, productId, ctx);
  if (!product) throw new NotFoundError('product not found');
  return product;
}
