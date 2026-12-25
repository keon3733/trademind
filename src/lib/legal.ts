/** Bump when the Terms or Privacy Policy change in a way users must re-accept. Stored with each sign-up. */
export const LEGAL_VERSION = '1.0';

/** Finds unfilled template placeholders such as [COMPANY / LEGAL NAME] or [SUPPORT EMAIL]. */
export function findPlaceholders(text: string): string[] {
  const found = text.match(/\[[A-Z][A-Z0-9 /,.&'()\-]{2,}\]/g) ?? [];
  return [...new Set(found)];
}
