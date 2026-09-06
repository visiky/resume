import { describe, expect, it } from 'vitest';
import { DRAFT_KEY, readDraft, saveDraft } from './draft';
import { normalizeLoadedData } from './normalize';
import { DEFAULT_THEME } from '@/types/resume';

function memoryStorage() {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
}
describe('draft storage', () => {
  it('returns undefined for a new browser', () => expect(readDraft(memoryStorage())).toBeUndefined());
  it('saves and restores a versioned document and theme', () => {
    const storage = memoryStorage();
    const { config } = normalizeLoadedData({ profile: { name: '草稿' } });
    saveDraft(storage, config, DEFAULT_THEME);
    expect(JSON.parse(storage.getItem(DRAFT_KEY)!).version).toBe(1);
    expect(readDraft(storage)).toEqual({ config, theme: DEFAULT_THEME });
  });
  it.each(['{', '{"version":2,"data":{}}', '{"version":1,"data":[]}'])('reports corrupt drafts instead of replacing them: %s', value => {
    const storage = memoryStorage(); storage.setItem(DRAFT_KEY, value);
    expect(() => readDraft(storage)).toThrow();
    expect(storage.getItem(DRAFT_KEY)).toBe(value);
  });
  it('surfaces quota and disabled-storage failures to the UI', () => {
    const storage = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('quota'); } };
    expect(() => readDraft(storage)).toThrow('blocked');
    expect(() => saveDraft(storage, { profile: { name: 'A' } }, DEFAULT_THEME)).toThrow('quota');
  });
});
