/**
 * Canonical full name for the "same name" warning: lowercase, no accents, single spaces.
 * `PERSON_NAME_SQL_*` below is the SQL twin used to compare against stored rows.
 */
export function normalizePersonName(firstName: string, lastName?: string | null): string {
  return [firstName, lastName ?? ""]
    .join(" ")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Accented characters folded by the SQL twin (`translate(...)`); keep in sync with NFD above. */
export const PERSON_NAME_SQL_FROM = "áéíóúüñàèìòùâêîôûäëïöÁÉÍÓÚÜÑÀÈÌÒÙÂÊÎÔÛÄËÏÖ";
export const PERSON_NAME_SQL_TO = "aeiouunaeiouaeiouaeioAEIOUUNAEIOUAEIOUAEIO";
