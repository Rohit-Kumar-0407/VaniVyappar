import { inflateRawSync } from 'node:zlib';
import Decimal from 'decimal.js';
import { randomUUID } from '../utils.js';
import { nameKey } from './entity.js';

/** Minimal RFC-4180 CSV reader (quoted commas/newlines supported). */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const input = String(text).replace(/^\uFEFF/u, '');
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (quoted) {
      if (ch === '"' && input[i + 1] === '"') { field += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n') { row.push(field.replace(/\r$/u, '')); rows.push(row); row = []; field = ''; }
    else if (ch !== '\r') field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

/** Dependency-free XLSX reader: ZIP central directory + shared strings + first worksheet. */
export function parseXlsx(buffer) {
  const entries = new Map();
  for (let offset = 0; offset < buffer.length - 4; offset += 1) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) continue; // PK\x01\x02
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const nameLen = buffer.readUInt16LE(offset + 28);
    const extraLen = buffer.readUInt16LE(offset + 30);
    const commentLen = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer.subarray(offset + 46, offset + 46 + nameLen).toString('utf8');
    entries.set(name, { method, compressedSize, localOffset });
    offset += 45 + nameLen + extraLen + commentLen;
  }
  const readEntry = (name) => {
    const entry = entries.get(name);
    if (!entry) return '';
    const nameLen = buffer.readUInt16LE(entry.localOffset + 26);
    const extraLen = buffer.readUInt16LE(entry.localOffset + 28);
    const start = entry.localOffset + 30 + nameLen + extraLen;
    const raw = buffer.subarray(start, start + entry.compressedSize);
    return (entry.method === 8 ? inflateRawSync(raw) : raw).toString('utf8');
  };
  const strings = [...readEntry('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/gu)]
    .map((m) => [...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/gu)].map((t) => t[1]).join(''))
    .map((s) => s.replaceAll(/&amp;/gu, '&').replaceAll(/&lt;/gu, '<').replaceAll(/&gt;/gu, '>'));
  const sheet = readEntry('xl/worksheets/sheet1.xml');
  const columnIndex = (ref) => {
    const letters = /^[A-Z]+/u.exec(ref)?.[0] ?? 'A';
    return [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
  };
  return [...sheet.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/gu)].map((rowMatch) => {
    const cells = [];
    for (const cell of rowMatch[1].matchAll(/<c[^>]*r="([A-Z]+\d+)"[^>]*?(?:t="([^"]+)")?[^>]*>([\s\S]*?)<\/c>/gu)) {
      const [, ref, type, body] = cell;
      const raw = /<v>([\s\S]*?)<\/v>/u.exec(body)?.[1] ?? (/<t[^>]*>([\s\S]*?)<\/t>/u.exec(body)?.[1] ?? '');
      cells[columnIndex(ref)] = type === 's' ? (strings[Number(raw)] ?? '') : raw;
    }
    return cells.map((c) => c ?? '');
  });
}

const isDecimal = (value) => {
  try { return Number.isFinite(new Decimal(value).toNumber()); } catch { return false; }
};

/** Convert spreadsheet rows to Product documents; never silently accepts malformed numbers. */
export function rowsToProducts(businessId, rows, { now = new Date().toISOString() } = {}) {
  if (!rows.length) return { products: [], errors: ['file is empty'] };
  const headers = rows[0].map((h) => String(h).trim().toLowerCase().replace(/\s+/gu, '_'));
  const products = [];
  const errors = [];
  for (let r = 1; r < rows.length; r += 1) {
    const cells = rows[r];
    if (!cells.some((c) => String(c).trim())) continue;
    const row = Object.fromEntries(headers.map((h, i) => [h, String(cells[i] ?? '').trim()]));
    const name = row.name ?? '';
    if (!name) { errors.push(`row ${r + 1}: name is required`); continue; }
    const reorderLevel = row.reorder_level || '0';
    if (!isDecimal(reorderLevel)) { errors.push(`row ${r + 1}: reorder_level must be a decimal string`); continue; }
    const baseUnit = row.base_unit || 'packet';
    const units = [{ unit: baseUnit, factorToBase: '1' }];
    for (const unit of ['carton', 'dozen', 'packet', 'kg', 'liter']) {
      const factor = row[`${unit}_factor`];
      if (factor) {
        if (!isDecimal(factor)) { errors.push(`row ${r + 1}: ${unit}_factor must be a decimal string`); continue; }
        units.push({ unit, factorToBase: new Decimal(factor).toFixed() });
      }
    }
    const aliases = (row.aliases ?? '').split(/[|,]/u).map((a) => a.trim()).filter(Boolean);
    products.push({
      id: randomUUID(),
      businessId,
      name,
      aliases,
      nameKey: nameKey(name),
      variant: row.variant || null,
      brand: row.brand || null,
      baseUnit,
      sku: row.sku || `IMP-${randomUUID()}`,
      reorderLevel: new Decimal(reorderLevel).toFixed(),
      productUnits: units,
      createdAt: now,
      updatedAt: now,
    });
  }
  return { products, errors };
}
