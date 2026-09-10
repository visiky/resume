import { describe, expect, it } from 'vitest';
import { readableAccent } from './color';

describe('readableAccent', () => {
  it('keeps an already readable accent unchanged', () => {
    expect(readableAccent('#2f5785')).toBe('#2f5785');
  });

  it('darkens a light accent to meet the contrast target', () => {
    const result = readableAccent('#f3c94f');
    expect(result).not.toBe('#f3c94f');
    expect(result).toMatch(/^#[\da-f]{6}$/i);
  });

  it('accepts short hex colors without changing them unnecessarily', () => {
    expect(readableAccent('#000')).toBe('#000');
  });
});
