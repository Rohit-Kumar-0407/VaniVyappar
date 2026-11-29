import { normalizeQuantity, parseDateTimeExpr, normalizeText } from './normalizers.js';
import { resolveProduct, resolveCustomer, resolveOrderRef, resolveDeliveryRef } from './entity.js';
import { getInventory } from './inventory.js';

/** Intent classification stays parse-only; every field below is resolved deterministically here. */
export const MUTATING_INTENTS = new Set([
  'add_stock', 'create_order', 'edit_order', 'create_delivery', 'mark_delivery_done', 'mark_delivery_missed',
]);
export const READ_ONLY_INTENTS = new Set(['check_stock', 'list_orders', 'list_deliveries', 'undo_last']);
export const MUTATING_ACTIONS = new Set([
  'add_stock', 'create_order', 'cancel_order', 'create_delivery', 'mark_delivery_done', 'mark_delivery_missed',
]);

export const isMutatingIntent = (type) => MUTATING_INTENTS.has(type);
export const isReadOnlyIntent = (type) => READ_ONLY_INTENTS.has(type);

const field = (fields, name) => fields?.[name] ?? null;
const valueOf = (f) => {
  if (!f) return null;
  return f.value ?? f.raw_span ?? null;
};
function resolveOne(spoken, candidates, resolve, label, warnings) {
  const match = resolve(spoken, candidates);
  if (match.state === 'blank') {
    const details = (match.candidates ?? []).map((c) => c.label).filter(Boolean).join(', ');
    warnings.push(
      `unresolved ${label}${spoken ? ` "${spoken}"` : ''}${details ? ` (candidates: ${details})` : ''}`,
    );
  }
  return match;
}

function quantityLine(qtyValue, unitValue, productDoc, warnings, label = 'product') {
  const num = normalizeQuantity(qtyValue == null ? null : String(qtyValue), unitValue == null ? null : String(unitValue), productDoc);
  const needsCheck = [];
  if (num.state !== 'filled') needsCheck.push('quantityBase');
  if (!productDoc) needsCheck.push(label);
  if (num.state !== 'filled') {
    const details = (num.candidates ?? []).map((c) => c.label).filter(Boolean).join(', ');
    warnings.push(`unresolved quantity${qtyValue ? ` "${qtyValue}"` : ''}${unitValue ? ` "${unitValue}"` : ''}${details ? ` (${details})` : ''}`);
  }
  return { quantityBase: num.quantityBase, unit: num.unit, state: num.state, needsCheck };
}

function dateField(fields, name, warnings, opts) {
  const f = field(fields, name);
  const spoken = valueOf(f);
  if (spoken === null) return null;
  const parsed = parseDateTimeExpr(String(spoken), opts);
  if (parsed.state !== 'filled') {
    warnings.push(`unresolved ${name} "${spoken}" (candidates: ${(parsed.candidates ?? []).map((c) => c.label).join(', ')})`);
    return null;
  }
  return parsed.value;
}

function orderRefFrom(fields) {
  const f = field(fields, 'order_ref');
  const value = valueOf(f);
  if (value && typeof value === 'object') return { ref: value.ref ?? value.value ?? null, customerId: value.customerId ?? null };
  return { ref: value == null ? null : String(value), customerId: null };
}

/**
 * Convert a tenant-agnostic ML /parse response into typed ActionSpecs plus read-only results.
 * No entity ID is ever invented; unresolved values become null + needsCheck + a warning.
 */
export async function parseActions({ repo, businessId, parse, config, now = new Date() }) {
  const [products, customers, orders, deliveries] = await Promise.all([
    repo.listProducts(businessId),
    repo.listCustomers(businessId),
    repo.listOrders(businessId),
    repo.listDeliveries(businessId),
  ]);
  const opts = {
    timeZone: config.timezone,
    businessStart: Number(String(config.businessHoursStart).split(':')[0]),
    businessEnd: Number(String(config.businessHoursEnd).split(':')[0]),
    now,
  };

  const actions = [];
  const results = [];
  const warnings = [];
  let mutating = false;

  for (const intent of parse?.intents ?? []) {
    const fields = intent.fields ?? {};
    for (const issue of intent.issues ?? []) warnings.push(`parse issue: ${issue}`);

    switch (intent.type) {
      case 'add_stock': {
        mutating = true;
        const spoken = valueOf(field(fields, 'product'));
        const match = resolveOne(spoken, products, resolveProduct, 'product', warnings);
        const productDoc = products.find((p) => p.id === match.id) ?? null;
        const q = quantityLine(valueOf(field(fields, 'quantity')), valueOf(field(fields, 'unit')), productDoc, warnings);
        actions.push({
          type: 'add_stock',
          productId: match.id,
          quantityBase: q.quantityBase,
          unit: q.unit,
          needsCheck: [...(match.id ? [] : ['product']), ...q.needsCheck],
        });
        break;
      }

      case 'create_order': {
        mutating = true;
        const spokenCustomer = valueOf(field(fields, 'customer'));
        const customer = resolveOne(spokenCustomer, customers, resolveCustomer, 'customer', warnings);
        const itemsField = valueOf(field(fields, 'items'));
        const rawItems = Array.isArray(itemsField)
          ? itemsField
          : [{
              product: valueOf(field(fields, 'product')),
              quantity: valueOf(field(fields, 'quantity')),
              unit: valueOf(field(fields, 'unit')),
            }];
        const items = [];
        for (const raw of rawItems) {
          const entry = typeof raw === 'string' ? { product: raw } : (raw ?? {});
          const spokenProduct = entry.product ?? entry.productId ?? null;
          const match = resolveOne(spokenProduct, products, resolveProduct, 'product', warnings);
          const productDoc = products.find((p) => p.id === match.id) ?? null;
          const q = quantityLine(entry.quantity ?? entry.quantityBase ?? null, entry.unit ?? null, productDoc, warnings);
          items.push({
            productId: match.id,
            quantityBase: q.quantityBase,
            unit: q.unit,
            needsCheck: [...(match.id ? [] : ['product']), ...q.needsCheck],
          });
        }
        const deliveryDate = dateField(fields, 'delivery_date', warnings, { ...opts, isScheduling: true });
        const deliveryTime = valueOf(field(fields, 'delivery_time'));
        const deliveryWindowEnd = dateField(fields, 'delivery_window_end', warnings, opts);
        actions.push({
          type: 'create_order',
          customerId: customer.id,
          items,
          deliveryDate,
          deliveryTime: deliveryTime == null ? null : String(deliveryTime),
          deliveryWindowEnd,
          needsCheck: [
            ...(customer.id ? [] : ['customer']),
            ...items.flatMap((item) => item.needsCheck.map((n) => `items.${n}`)),
          ],
        });
        break;
      }

      case 'cancel_order': {
        mutating = true;
        const { ref, customerId: refCustomer } = orderRefFrom(fields);
        const customer = resolveOne(valueOf(field(fields, 'customer')), customers, resolveCustomer, 'customer', warnings);
        const match = resolveOrderRef({
          ref,
          customerId: refCustomer ?? customer.id,
          orders,
        });
        if (match.state === 'blank') warnings.push(`unresolved order${ref ? ` "${ref}"` : ''} (candidates: ${(match.candidates ?? []).map((c) => c.label).join(', ')})`);
        actions.push({ type: 'cancel_order', orderId: match.id, needsCheck: match.id ? [] : ['orderId'] });
        break;
      }

      case 'create_delivery': {
        mutating = true;
        const { ref } = orderRefFrom(fields);
        const customer = resolveOne(valueOf(field(fields, 'customer')), customers, resolveCustomer, 'customer', warnings);
        const order = resolveOrderRef({ ref, customerId: customer.id, orders });
        if (order.state === 'blank') warnings.push(`unresolved order${ref ? ` "${ref}"` : ''} (candidates: ${(order.candidates ?? []).map((c) => c.label).join(', ')})`);
        const scheduledFor = dateField(fields, 'delivery_date', warnings, { ...opts, isScheduling: true });
        const windowEnd = dateField(fields, 'delivery_window_end', warnings, opts);
        actions.push({
          type: 'create_delivery',
          orderId: order.id,
          scheduledFor,
          windowEnd,
          notes: valueOf(field(fields, 'notes')) ?? null,
          needsCheck: [...(order.id ? [] : ['orderId']), ...(scheduledFor ? [] : ['scheduledFor'])],
        });
        break;
      }

      case 'mark_delivery_done':
      case 'mark_delivery_missed': {
        mutating = true;
        const spokenCustomer = valueOf(field(fields, 'customer'));
        if (spokenCustomer) resolveOne(spokenCustomer, customers, resolveCustomer, 'customer', warnings);
        const ref = valueOf(field(fields, 'delivery_id')) ?? valueOf(field(fields, 'order_ref'));
        const delivery = resolveDeliveryRef({ ref: ref == null ? null : String(ref), deliveries });
        if (delivery.state === 'blank') warnings.push(`unresolved delivery${ref ? ` "${ref}"` : ''} (candidates: ${(delivery.candidates ?? []).map((c) => c.label).join(', ')})`);
        const quantitiesRaw = valueOf(field(fields, 'quantity'));
        const quantities = quantitiesRaw && typeof quantitiesRaw === 'object' && !Array.isArray(quantitiesRaw)
          ? Object.fromEntries(Object.entries(quantitiesRaw).map(([k, v]) => [String(k), String(v)]))
          : {};
        actions.push({
          type: intent.type,
          deliveryId: delivery.id,
          ...(intent.type === 'mark_delivery_done' ? { quantities } : {}),
          needsCheck: delivery.id ? [] : ['deliveryId'],
        });
        break;
      }

      case 'check_stock': {
        const lowFlag = valueOf(field(fields, 'low_flag'));
        const match = resolveOne(valueOf(field(fields, 'product')), products, resolveProduct, 'product', warnings);
        const rows = match.id ? await getInventory(repo, businessId, null, match.id) : [];
        results.push({
          type: 'check_stock',
          productId: match.id,
          product: match.label,
          rows: lowFlag ? rows.filter((r) => r.low) : rows,
          needsCheck: match.id ? [] : ['product'],
        });
        break;
      }

      case 'list_orders': {
        const statusRaw = valueOf(field(fields, 'status'));
        const status = statusRaw == null ? null : normalizeText(String(statusRaw)) || null;
        const customer = resolveOne(valueOf(field(fields, 'customer')), customers, resolveCustomer, 'customer', warnings);
        const matched = orders.filter((o) => (!status || o.status === status) && (!customer.id || o.customerId === customer.id));
        results.push({
          type: 'list_orders',
          status,
          customerId: customer.id,
          orders: matched.map((o) => ({ id: o.id, customerId: o.customerId, status: o.status, lines: o.items.length, createdAt: o.createdAt })),
          needsCheck: customer.id ? [] : (valueOf(field(fields, 'customer')) ? ['customer'] : []),
        });
        break;
      }

      case 'list_deliveries': {
        const dateFrom = dateField(fields, 'date_from', warnings, { ...opts, isScheduling: false });
        const dateTo = dateField(fields, 'date_to', warnings, { ...opts, isScheduling: false });
        const spokenCustomer = valueOf(field(fields, 'customer'));
        const customer = spokenCustomer
          ? resolveOne(spokenCustomer, customers, resolveCustomer, 'customer', warnings)
          : { id: null };
        const matched = deliveries
          .filter((d) => (!dateFrom || String(d.scheduledFor) >= dateFrom) && (!dateTo || String(d.scheduledFor) <= dateTo))
          .filter((d) => !customer.id || orders.find((o) => o.id === d.orderId)?.customerId === customer.id);
        results.push({
          type: 'list_deliveries',
          deliveries: matched.map((d) => ({ id: d.id, orderId: d.orderId, status: d.status, scheduledFor: d.scheduledFor })),
        });
        break;
      }

      case 'undo_last': {
        results.push({
          type: 'undo_last',
          message: 'Undo requires POST /api/commits/:id/undo with an Idempotency-Key',
        });
        break;
      }

      case 'edit_order': {
        // No edit_order ActionSpec exists: create no draft rather than invent one.
        const { ref } = orderRefFrom(fields);
        const spokenCustomer = valueOf(field(fields, 'customer'));
        const customer = spokenCustomer
          ? resolveOne(spokenCustomer, customers, resolveCustomer, 'customer', warnings)
          : { id: null };
        const order = resolveOrderRef({ ref, customerId: customer.id, orders });
        if (order.state === 'blank') {
          warnings.push(`unresolved order${ref ? ` "${ref}"` : ''} (candidates: ${(order.candidates ?? []).map((c) => c.label).join(', ')})`);
        }
        const spokenProduct = valueOf(field(fields, 'product'));
        if (spokenProduct) resolveOne(spokenProduct, products, resolveProduct, 'product', warnings);
        warnings.push('unsupported mutating intent "edit_order": review manually or patch the draft');
        break;
      }

      default:
        warnings.push(`unsupported intent "${intent.type}": no action created`);
        break;
    }
  }

  return { actions, results, warnings, mutating };
}
