import { describe, expect, it } from 'vitest';
import { visibilityOf } from './visibility';

describe('visibilityOf', () => {
  const read = { items: [], error: null };
  const forbidden = { items: [], error: { status: 403 } };

  it('is only full when no list failed', () => {
    expect(visibilityOf([read, { items: null, error: null }])).toBe('full');
    expect(visibilityOf([read, forbidden])).toBe('partial');
    expect(visibilityOf([forbidden, forbidden])).toBe('none');
    // Read in some of the allowed namespaces.
    expect(visibilityOf([{ items: [{}], error: { status: 403 } }])).toBe('partial');
  });

  it('does not count kinds that are not installed as missing data', () => {
    const notFound = { items: [], error: { status: 404 } };
    expect(visibilityOf([read, notFound])).toBe('full');
    expect(visibilityOf([forbidden, notFound])).toBe('none');
  });
});
