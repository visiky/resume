import { describe, expect, it } from 'vitest';
import { parseQuery } from './query';

describe('parseQuery', () => {
  it('ignores unsupported parameters', () => {
    const q = parseQuery(
      '?mode=edit&unknown=value&lang=en-US&template=template1'
    );
    expect(q).toEqual({ mode: 'edit' });
  });

  it('defaults to edit mode', () => {
    const q = parseQuery('?user=bob');
    expect(q).toEqual({ mode: 'edit' });
  });

});
