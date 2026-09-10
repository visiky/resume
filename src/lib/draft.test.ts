import { describe, expect, it } from 'vitest';
import { DRAFT_KEY, HISTORY_KEY, MAX_DRAFT_HISTORY, RECOVERY_KEY, readDraft, readDraftHistory, readRecoveryPoint, saveDraft } from './draft';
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
    expect(JSON.parse(storage.getItem(DRAFT_KEY)!).revision).toBe(1);
    expect(JSON.parse(storage.getItem(DRAFT_KEY)!).updatedAt).toEqual(expect.any(String));
    expect(readDraft(storage)).toEqual({ config, theme: DEFAULT_THEME });
  });
  it('keeps the previous valid draft as a recovery point', () => {
    const storage = memoryStorage();
    const first = normalizeLoadedData({ profile: { name: '第一次保存' } }).config;
    const second = normalizeLoadedData({ profile: { name: '第二次保存' } }).config;
    saveDraft(storage, first, DEFAULT_THEME);
    saveDraft(storage, second, DEFAULT_THEME);
    expect(storage.getItem(RECOVERY_KEY)).toContain('第一次保存');
    expect(readRecoveryPoint(storage)?.config.profile?.name).toBe('第一次保存');
    expect(readDraft(storage)?.config.profile?.name).toBe('第二次保存');
    expect(readDraftHistory(storage).map(item => item.revision)).toEqual([1]);
    expect(JSON.parse(storage.getItem(HISTORY_KEY)!).length).toBe(1);
  });
  it('keeps a bounded history of valid previous drafts', () => {
    const storage = memoryStorage();
    for (let index = 0; index < MAX_DRAFT_HISTORY + 3; index++) {
      const config = normalizeLoadedData({ profile: { name: `版本 ${index}` } }).config;
      saveDraft(storage, config, DEFAULT_THEME);
    }
    const history = readDraftHistory(storage);
    expect(history).toHaveLength(MAX_DRAFT_HISTORY);
    expect(history[0].revision).toBe(MAX_DRAFT_HISTORY + 3 - 1);
    expect(history.at(-1)?.revision).toBe(3);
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
