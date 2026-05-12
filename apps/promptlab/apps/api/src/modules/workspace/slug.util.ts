/**
 * Slug utilities for workspaces.
 *
 * Slug format: lowercase, alphanumeric + hyphens, 3-64 chars.
 * Collisions resolved by appending an incrementing numeric suffix.
 */

const SLUG_MAX_LENGTH = 64;
const SLUG_MIN_LENGTH = 3;

export function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

  const truncated = base.slice(0, SLUG_MAX_LENGTH);
  return truncated.length >= SLUG_MIN_LENGTH ? truncated : `ws-${truncated || 'workspace'}`;
}

/**
 * Resolve a slug collision by appending `-2`, `-3`, … until unique.
 * Caller passes an async predicate that returns true when a slug is free.
 */
export async function resolveUniqueSlug(
  base: string,
  isAvailable: (candidate: string) => Promise<boolean>,
): Promise<string> {
  const seed = slugify(base);
  if (await isAvailable(seed)) return seed;

  for (let i = 2; i < 1000; i++) {
    const candidate = `${seed}-${i}`.slice(0, SLUG_MAX_LENGTH);
    if (await isAvailable(candidate)) return candidate;
  }
  throw new Error(`Unable to resolve unique slug for "${base}"`);
}
