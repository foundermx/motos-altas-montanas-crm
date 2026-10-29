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

export function countPhoneDigits(phone: string | null | undefined): number {
  return (phone ?? "").replace(/\D/g, "").length;
}
