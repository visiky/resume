import { normalizeLoadedData, getExportPayload } from './normalize';
import type { ResumeConfig, ThemeConfig } from '@/types/resume';
export const DRAFT_KEY = 'myresume:draft:v1';
type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;
export function readDraft(storage: StorageLike): ReturnType<typeof normalizeLoadedData> | undefined {
  const raw = storage.getItem(DRAFT_KEY);
  if (!raw) return undefined;
  const envelope: unknown = JSON.parse(raw);
  if (!envelope || typeof envelope !== 'object' || !('version' in envelope) || envelope.version !== 1 || !('data' in envelope)) throw new Error('草稿格式不兼容');
  return normalizeLoadedData(envelope.data);
}
export function saveDraft(storage: StorageLike, config: ResumeConfig, theme: ThemeConfig): void {
  storage.setItem(DRAFT_KEY, JSON.stringify({ version: 1, data: JSON.parse(getExportPayload(config, theme)) }));
}
