import { describe, expect, it } from 'vitest';
import { CURRENT_SCHEMA_VERSION, normalizeLoadedData, UnsupportedSchemaVersionError } from './normalize';

describe('normalizeLoadedData', () => {
  it('extracts theme and drops locales', () => {
    const result = normalizeLoadedData({
      profile: { name: '张三' },
      theme: { color: '#111', tagColor: '#222' },
      locales: { 'en-US': { profile: { name: 'San' } } },
    });
    expect(result.theme).toEqual({ color: '#111', tagColor: '#222' });
    expect(result.config.profile).toEqual({ name: '张三' });
    expect(result.config.locales).toBeUndefined();
    expect('theme' in result.config).toBe(false);
  });

  it('fills missing tagColor', () => {
    const result = normalizeLoadedData({
      profile: { name: 'A' },
      theme: { color: '#abc' },
    });
    expect(result.theme?.tagColor).toBe('#8bc34a');
  });

  it('converts legacy rgba theme colors to color-input compatible hex', () => {
    const result = normalizeLoadedData({
      profile: { name: 'A' },
      theme: {
        color: 'rgba(139, 55, 197, 1)',
        tagColor: 'rgba(48, 191, 120, 1)',
      },
    });
    expect(result.theme).toEqual({ color: '#8b37c5', tagColor: '#30bf78' });
  });

  it('rejects unsafe or out-of-range theme colors', () => {
    expect(normalizeLoadedData({ profile: { name: 'A' }, theme: { color: 'url(javascript:1)' } }).theme).toBeUndefined();
    expect(normalizeLoadedData({ profile: { name: 'A' }, theme: { color: 'rgb(300, 0, 0)' } }).theme).toBeUndefined();
  });

  it('rejects future document versions instead of silently downgrading them', () => {
    expect(() => normalizeLoadedData({ schemaVersion: CURRENT_SCHEMA_VERSION + 1, profile: { name: '未来版本' }, futureField: true }))
      .toThrow(UnsupportedSchemaVersionError);
    expect(normalizeLoadedData({ profile: { name: '旧版本' } }).config.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
  });
});
