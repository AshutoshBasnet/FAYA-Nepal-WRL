const UUID_V4_OR_GENERIC_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Generates a URL-safe lowercase slug from a title or label.
 */
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

/**
 * Checks whether a string is a valid canonical UUID before querying `@db.Uuid` columns.
 */
export function isValidUuid(value: string): boolean {
  return UUID_V4_OR_GENERIC_REGEX.test(value.trim());
}
