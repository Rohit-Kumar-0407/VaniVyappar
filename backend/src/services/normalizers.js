import Decimal from 'decimal.js';

/**
 * Deterministic number / unit / date-time normalizers.
 * Ported from the Python prototype; quantities stay decimal strings, never JSON numbers.
 * Ambiguity returns state 'blank' with candidates and is never silently defaulted.
 */

const DEVANAGARI_DIGITS = { '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9' };

export const DEVANAGARI_TO_ROMAN = {
  'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ii', 'उ': 'u', 'ऊ': 'oo', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au',
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'ng', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'ny',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh',
  'ष': 'sh', 'स': 's', 'ह': 'h', 'क्ष': 'ksh', 'त्र': 'tr', 'ज्ञ': 'gy',
  'ा': 'a', 'ि': 'i', 'ी': 'ii', 'ु': 'u', 'ू': 'oo', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au',
  '्': '', 'ं': 'n', 'ाँ': 'aan', 'ँ': 'n', 'ः': 'h',
};

const DEVANAGARI_CONSONANTS = new Set([...'कखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसह']);
const DEVANAGARI_VOWEL_MARKS = new Set([...'ािीुूेैोौंँः्']);

export function transliterate(text = '') {
  let prepared = text;
  for (const [conjunct, roman] of [
    ['क्ष', 'ksh'], ['त्र', 'tr'], ['ज्ञ', 'gy'], ['ाँ', 'aan'],
  ]) {
    prepared = prepared.replaceAll(conjunct, `\u0000${roman}\u0000`);
  }
  const chars = [...prepared];
  let out = '';
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    if (ch === '\u0000') continue;
    out += DEVANAGARI_TO_ROMAN[ch] ?? (DEVANAGARI_DIGITS[ch] ?? ch);
    // Devanagari consonants carry an inherent 'a' unless a vowel mark, a virama,
    // a multi-character marker, or end-of-word suppresses it.
    if (DEVANAGARI_CONSONANTS.has(ch)) {
      const next = chars[i + 1];
      const hasVowel = next && (DEVANAGARI_VOWEL_MARKS.has(next) || next === '\u0000');
      if (next && !hasVowel) out += 'a';
    }
  }
  return out;
}

const HONORIFICS = ['bhai', 'bhaiya', 'ji', 'sahab', 'sir', 'madam', 'seth', 'श्रीमती', 'श्री'];

export function normalizeText(text = '') {
  let out = String(text).toLowerCase();
  for (const h of HONORIFICS) out = out.replace(new RegExp(`\\b${h}\\b`, 'gu'), ' ');
  out = [...out].map((ch) => DEVANAGARI_DIGITS[ch] ?? ch).join('');
  out = out.replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ');
  return out.replace(/\s+/gu, ' ').trim();
}

const HINDI_NUMBERS = {
  ek: 1, do: 2, teen: 3, tiin: 3, char: 4, chaar: 4, paanch: 5, panch: 5,
  cheh: 6, chhe: 6, saat: 7, sat: 7, aath: 8, nau: 9, das: 10,
  gyarah: 11, gyaarah: 11, gyarh: 11, baarah: 12, baarh: 12, barah: 12, barh: 12, haarh: 12, terah: 13, chaudah: 14,
  pandrah: 15, solah: 16, satrah: 17, atharah: 18, unnees: 19, bees: 20, biis: 20,
  pachchis: 25, pachcis: 25, pachiis: 25,
  tees: 30, chalis: 40, pachas: 50, saath: 60, sattar: 70, assi: 80, nabbe: 90,
  sau: 100, hazaar: 1000, hazar: 1000, lakh: 100000,
};
for (const [k, v] of Object.entries(HINDI_NUMBERS)) HINDI_NUMBERS[k] = new Decimal(v);

const SPECIAL_NUMBERS = {
  aadha: '0.5', adha: '0.5', half: '0.5', dedh: '1.5', dhai: '2.5',
  sava: '1.25', saava: '1.25', paune: '0.75', pauna: '0.75',
};
for (const [k, v] of Object.entries(SPECIAL_NUMBERS)) SPECIAL_NUMBERS[k] = new Decimal(v);

const MULTIPLIERS = new Set(['sau', 'hazaar', 'hazar', 'lakh']);

/** Parse Arabic/Devanagari digits or Hindi/Hinglish number words into a decimal string. */
export function parseNumber(text) {
  if (text === null || text === undefined) return { value: null, raw: null };
  const original = String(text).trim();
  const digits = [...original].map((ch) => DEVANAGARI_DIGITS[ch] ?? ch).join('');
  if (/^\d+(?:\.\d+)?$/u.test(digits)) return { value: digits, raw: original };

  let norm = normalizeText(original);
  // Word expressions in Devanagari are transliterated to the same keys as Hinglish words.
  norm = transliterate(norm);
  if (!norm) return { value: null, raw: original };
  const tokens = norm.split(/\s+/u);
  let total = new Decimal(0);
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (HINDI_NUMBERS[token] || SPECIAL_NUMBERS[token]) {
      const val = HINDI_NUMBERS[token] ?? SPECIAL_NUMBERS[token];
      if (i + 1 < tokens.length && MULTIPLIERS.has(tokens[i + 1])) {
        total = total.plus(val.times(HINDI_NUMBERS[tokens[i + 1]]));
        i += 1;
      } else total = total.plus(val);
    } else if (MULTIPLIERS.has(token)) total = total.plus(HINDI_NUMBERS[token]);
    else return { value: null, raw: original };
  }
  return { value: total.toFixed(), raw: original };
}

const UNIT_ALIASES = {
  packet: 'packet', packets: 'packet', paacket: 'packet', paiket: 'packet', pyaquet: 'packet',
  carton: 'carton', cartons: 'carton', peti: 'carton', petis: 'carton',
  dozen: 'dozen', dozens: 'dozen',
  kg: 'kg', kgs: 'kg', kilo: 'kg', kilos: 'kg', kilogram: 'kg', kilograms: 'kg', kilogramme: 'kg',
  quintal: 'quintal', quintals: 'quintal',
  liter: 'liter', litre: 'liter', litres: 'liter', liters: 'liter', liitar: 'liter',
  box: 'box', boxes: 'box',
};

/** Canonical unit key or null. Never guesses an unknown unit. */
export function normalizeUnit(text) {
  if (!text) return null;
  const norm = normalizeText(text);
  const roman = transliterate(norm);
  return UNIT_ALIASES[roman] ?? UNIT_ALIASES[norm] ?? null;
}

/** Normalize a spoken quantity+unit into the product's base unit using productUnits. */
export function normalizeQuantity(qtyText, unitText, product) {
  const rawSpan = qtyText ?? null;
  if (qtyText === null || qtyText === undefined) {
    return { quantity: null, unit: null, quantityBase: null, state: 'blank', candidates: [], rawSpan };
  }
  const num = parseNumber(qtyText);
  if (num.value === null) {
    return { quantity: null, unit: null, quantityBase: null, state: 'blank', candidates: [], rawSpan };
  }
  const unit = normalizeUnit(unitText);
  const unitRow = (product?.productUnits ?? []).find(
    (pu) => String(pu.unit).toLowerCase() === unit,
  );
  if (!unit || !unitRow) {
    return {
      quantity: num.value,
      unit,
      quantityBase: null,
      state: 'blank',
      candidates: [{ id: unit ?? '', label: unit ?? 'unknown unit', score: 1 }],
      rawSpan,
    };
  }
  const quantityBase = new Decimal(num.value)
    .times(new Decimal(String(unitRow.factorToBase)))
    .toDecimalPlaces(6, Decimal.ROUND_HALF_UP)
    .toFixed(6);
  return { quantity: num.value, unit, quantityBase, state: 'filled', candidates: [], rawSpan };
}

const BUSINESS_DAY_PARTS = { subah: 6, dopahar: 12, shaam: 16, raat: 20 };
const HINDI_DAYS = { aaj: 0, today: 0, kal: 1, tomorrow: 1, parso: 2, 'day after tomorrow': 2 };

function zonedParts(date, timeZone) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  return {
    year: Number(parts.year), month: Number(parts.month), day: Number(parts.day),
    hour: Number(parts.hour), minute: Number(parts.minute),
  };
}

function zoneOffsetMinutes(date, timeZone) {
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' });
  const part = fmt.formatToParts(date).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT+00:00';
  const match = /GMT([+-])(\d{2}):(\d{2})/u.exec(part);
  if (!match) return 0;
  const sign = match[1] === '-' ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3]));
}

/** Build an ISO UTC timestamp from wall-clock components in a business timezone. */
export function wallTimeToIso({ year, month, day, hour = 0, minute = 0 }, timeZone) {
  const guess = new Date(Date.UTC(year, month - 1, day, hour, minute));
  return new Date(guess.getTime() - zoneOffsetMinutes(guess, timeZone) * 60000).toISOString();
}

/** Parse a Hinglish date/time expression. Returns {state, value, candidates, rawSpan}. */
export function parseDateTimeExpr(text, options = {}) {
  const {
    timeZone = 'Asia/Kolkata', businessStart = 9, businessEnd = 21,
    isScheduling = true, now = new Date(),
  } = options;
  const result = { state: 'blank', value: null, candidates: [], rawSpan: text ?? null };
  if (!text) return result;

  const norm = normalizeText(text);
  const local = zonedParts(now, timeZone);
  const base = { year: local.year, month: local.month, day: local.day };

  const before = /before\s+(\d{1,2})(?:\s*(am|pm))?/u.exec(norm);
  const tak = /(\d{1,2})\s*baje\s*tak/u.exec(norm);
  const windowMatch = before ?? tak;
  if (windowMatch) {
    let hour = Number(windowMatch[1]);
    const ampm = before ? windowMatch[2] : null;
    if (ampm === 'pm' && hour !== 12) hour += 12;
    if (ampm === 'am' && hour === 12) hour = 0;
    let value = wallTimeToIso({ ...base, hour }, timeZone);
    if (new Date(value) <= now) value = wallTimeToIso({ ...base, day: base.day + 1, hour }, timeZone);
    return { ...result, state: 'filled', value };
  }

  const bare = /(\d{1,2})\s*baje/u.exec(norm);
  if (bare && !before && !tak) {
    const hour = Number(bare[1]);
    const hours = [hour, hour < 12 ? hour + 12 : hour].map((h) => h % 24);
    const viable = hours.filter((h) => h >= businessStart && h < businessEnd);
    if (viable.length === 1) {
      let value = wallTimeToIso({ ...base, hour: viable[0] }, timeZone);
      if (new Date(value) <= now) value = wallTimeToIso({ ...base, day: base.day + 1, hour: viable[0] }, timeZone);
      return { ...result, state: 'filled', value };
    }
    return {
      ...result,
      candidates: hours.map((h) => ({ label: `${h} ${h < 12 ? 'AM' : 'PM'}`, score: 0.5 })),
    };
  }

  for (const [part, hour] of Object.entries(BUSINESS_DAY_PARTS)) {
    if (new RegExp(`\\b${part}\\b`, 'u').test(norm)) {
      let value = wallTimeToIso({ ...base, hour }, timeZone);
      if (new Date(value) <= now) value = wallTimeToIso({ ...base, day: base.day + 1, hour }, timeZone);
      return { ...result, state: 'filled', value };
    }
  }

  for (const [dayName, offset] of Object.entries(HINDI_DAYS)) {
    if (new RegExp(`\\b${dayName}\\b`, 'u').test(norm)) {
      let target = { ...base, day: base.day + offset, hour: businessStart };
      let value = wallTimeToIso(target, timeZone);
      if (isScheduling && new Date(value) <= now) {
        value = wallTimeToIso({ ...target, day: target.day + 1 }, timeZone);
      }
      return { ...result, state: 'filled', value };
    }
  }

  return {
    ...result,
    candidates: [
      { label: 'today', score: 0.5 },
      { label: 'tomorrow', score: 0.5 },
    ],
  };
}
