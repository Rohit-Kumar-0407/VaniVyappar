/**
 * Stub only the ML transport: derive a /parse response from each golden case's
 * clause intents/spans. The backend resolver under test is completely real.
 * Golden cases are hand-written fixtures and are never used for training.
 */
const span = (spans, label) => spans.find((s) => s.label === label)?.text ?? null;
const allSpans = (spans, label) => spans.filter((s) => s.label === label).map((s) => s.text);

function field(value) {
  return value === null || value === undefined
    ? { value: null, state: 'blank', confidence: 0, candidates: [], raw_span: null }
    : { value, state: 'needs_check', confidence: 0.97, candidates: [], raw_span: String(Array.isArray(value) ? '' : value) };
}

/** Zip PRODUCT/QTY/UNIT spans into item records; multiple product spans become multiple lines. */
function itemsFrom(spans) {
  const products = allSpans(spans, 'PRODUCT');
  const quantities = allSpans(spans, 'QTY');
  const units = allSpans(spans, 'UNIT');
  const items = products.length
    ? products.map((product, i) => ({
      product,
      quantity: quantities[i] ?? null,
      unit: units[i] ?? null,
    }))
    : quantities.map((quantity, i) => ({ product: null, quantity, unit: units[i] ?? null }));
  return items.length ? field(items) : field(null);
}

export function mlParseFromGolden(goldenCase) {
  const intents = goldenCase.clauses.map((clause) => {
    const spans = clause.spans ?? [];
    const product = span(spans, 'PRODUCT');
    const quantity = span(spans, 'QTY');
    const unit = span(spans, 'UNIT');
    const customer = span(spans, 'CUSTOMER');
    const dates = allSpans(spans, 'DATE_EXPR');
    const times = allSpans(spans, 'TIME_EXPR');
    const fields = {};

    switch (clause.intent) {
      case 'add_stock':
        fields.product = field(product);
        fields.quantity = field(quantity);
        fields.unit = field(unit);
        break;
      case 'create_order':
        fields.customer = field(customer);
        fields.items = itemsFrom(spans);
        fields.delivery_date = field(dates[0] ?? null);
        fields.delivery_time = field(times[0] ?? null);
        break;
      case 'check_stock':
        fields.product = field(product);
        fields.low_flag = field(span(spans, 'LOW_FLAG'));
        break;
      case 'list_orders':
        fields.status = field(span(spans, 'STATUS_FILTER'));
        fields.customer = field(customer);
        break;
      case 'list_deliveries':
        fields.date_from = field(dates[0] ?? null);
        fields.date_to = field(dates[1] ?? null);
        fields.customer = field(customer);
        break;
      case 'create_delivery':
        fields.customer = field(customer);
        fields.order_ref = field(span(spans, 'ORDER_REF'));
        fields.delivery_date = field(dates[0] ?? null);
        fields.delivery_time = field(times[0] ?? null);
        break;
      case 'edit_order':
        fields.customer = field(customer);
        fields.order_ref = field(span(spans, 'ORDER_REF'));
        fields.product = field(product);
        fields.quantity = field(quantity);
        fields.unit = field(unit);
        fields.delivery_date = field(dates[0] ?? null);
        fields.delivery_time = field(times[0] ?? null);
        fields.changes = field(span(spans, 'EDIT_ACTION'));
        break;
      case 'mark_delivery_done':
      case 'mark_delivery_missed':
        fields.delivery_id = field(span(spans, 'ORDER_REF'));
        fields.customer = field(customer);
        fields.quantity = field(quantity);
        fields.unit = field(unit);
        break;
      case 'undo_last':
      default:
        break;
    }
    return { type: clause.intent, issues: [], fields };
  });
  return { language: goldenCase.language, intents };
}
