/** Minimum digits a phone must carry (10-digit national numbers). */
export const MIN_PHONE_DIGITS = 10;

/** Digits kept for the duplicate check: the national number, without country/long-distance prefixes. */
const NORMALIZED_PHONE_DIGITS = 10;

/**
 * Canonical form used to detect duplicate phones: digits only, keeping the last 10 so
 * "+52 272 123 4567", "272-123-4567" and "2721234567" collide. Mirrors the SQL backfill in
 * migration 0001. Returns null when there are no digits.
 */
export function normalizePhone(phone: string | null | undefined): string | null {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits === "") return null;
  return digits.slice(-NORMALIZED_PHONE_DIGITS);
}

/** A 10-digit national number, with or without Mexican prefixes (+52, +52 1, 052, 01, 044, 045). */
const VALID_PHONE_DIGITS = /^(?:52|521|052|0521|01|044|045)?\d{10}$/;

/**
 * Only these reach `normalizePhone`, whose last-10 rule would otherwise let one extra digit turn
 * an already registered number into a "new" one.
 */
export function isValidPhone(phone: string | null | undefined): boolean {
  return VALID_PHONE_DIGITS.test((phone ?? "").replace(/\D/g, ""));
}

export function countPhoneDigits(phone: string | null | undefined): number {
  return (phone ?? "").replace(/\D/g, "").length;
}

/** Mexican area codes of two digits; every other one has three. */
const TWO_DIGIT_AREA_CODES = /^(?:33|55|56|81)/;

/** "55 5555 0103" / "271 123 4567". Anything that is not a Mexican number stays as it was typed. */
export function formatPhone(phone: string): string {
  const national = isValidPhone(phone) ? normalizePhone(phone) : null;
  if (!national) return phone;
  return TWO_DIGIT_AREA_CODES.test(national)
    ? national.replace(/(\d{2})(\d{4})(\d{4})/, "$1 $2 $3")
    : national.replace(/(\d{3})(\d{3})(\d{4})/, "$1 $2 $3");
}

/** `tel:` link: international form, so it also dials from abroad or with an old 044/045 prefix. */
export function telHref(phone: string): string {
  return isValidPhone(phone) ? `tel:+52${normalizePhone(phone)}` : `tel:${phone}`;
}
