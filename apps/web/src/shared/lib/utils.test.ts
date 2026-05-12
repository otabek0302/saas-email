import { describe, expect, it } from 'vitest';
import { cn } from './utils';

describe('cn()', () => {
  it('combines plain strings', () => {
    expect(cn('a', 'b', 'c')).toBe('a b c');
  });

  it('skips falsy values', () => {
    expect(cn('a', false, null, undefined, '', 'b')).toBe('a b');
  });

  it('resolves Tailwind utility conflicts via tailwind-merge', () => {
    // p-2 and p-4 conflict — last one wins.
    expect(cn('p-2', 'p-4')).toBe('p-4');
  });

  it('handles conditional objects from clsx', () => {
    expect(cn({ foo: true, bar: false }, 'baz')).toBe('foo baz');
  });

  it('accepts arrays', () => {
    expect(cn(['a', 'b'], ['c'])).toBe('a b c');
  });
});
