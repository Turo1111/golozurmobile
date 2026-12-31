// Input sanitizers and search normalization used by the form primitives.

export function sanitizeInteger(text) {
  return String(text ?? '').replace(/[^\d]/g, '');
}

/**
 * Keeps digits and a single decimal separator. Accepts comma or dot from the
 * keyboard and normalizes to dot so API payloads stay numeric-friendly.
 */
export function sanitizeDecimal(text, { maxDecimals = 2 } = {}) {
  const cleaned = String(text ?? '')
    .replace(/,/g, '.')
    .replace(/[^\d.]/g, '');
  if (cleaned === '') return '';
  const [rawInt, ...rest] = cleaned.split('.');
  const intPart = rawInt.replace(/^0+(?=\d)/, '');
  if (rest.length === 0) return intPart;
  const decimals = rest.join('').slice(0, maxDecimals);
  return `${intPart || '0'}.${decimals}`;
}

export function parseAmount(text) {
  const value = Number(String(text ?? '').replace(',', '.'));
  return Number.isFinite(value) ? value : 0;
}

/** Lowercase, accent-insensitive text for simple local filtering. */
export function normalizeSearchText(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}
