import { normalizeLoadedData, getExportData } from './normalize';
import { DEFAULT_THEME, type ResumeConfig, type ThemeConfig } from '@/types/resume';

export const DRAFT_KEY = 'myresume:draft:v1';
export const RECOVERY_KEY = 'myresume:draft:recovery:v1';
export const HISTORY_KEY = 'myresume:draft:history:v1';
export const MAX_DRAFT_HISTORY = 10;

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;
type DraftData = ReturnType<typeof normalizeLoadedData>;

export type DraftMeta = {
  revision: number;
  updatedAt: string;
};

export type DraftRecord = DraftData & DraftMeta;

type DraftEnvelope = {
  version: 1;
  data: unknown;
  revision: number;
  updatedAt: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function parseEnvelope(raw: string): DraftEnvelope {
  const envelope: unknown = JSON.parse(raw);
  if (!isRecord(envelope) || envelope.version !== 1 || !('data' in envelope)) {
    throw new Error('草稿格式不兼容');
  }
  const revision = typeof envelope.revision === 'number' && Number.isInteger(envelope.revision) && envelope.revision > 0
    ? envelope.revision : 1;
  const updatedAt = typeof envelope.updatedAt === 'string' ? envelope.updatedAt : '';
  return { version: 1, data: envelope.data, revision, updatedAt };
}

function toDraftRecord(envelope: DraftEnvelope): DraftRecord {
  return { ...normalizeLoadedData(envelope.data), revision: envelope.revision, updatedAt: envelope.updatedAt };
}

function readEnvelope(storage: StorageLike, key: string): DraftEnvelope | undefined {
  const raw = storage.getItem(key);
  return raw ? parseEnvelope(raw) : undefined;
}

function withoutMeta(record: DraftRecord): DraftData {
  const { revision: _revision, updatedAt: _updatedAt, ...data } = record;
  return data;
}

export function readDraftInfo(storage: StorageLike): DraftRecord | undefined {
  const envelope = readEnvelope(storage, DRAFT_KEY);
  return envelope ? toDraftRecord(envelope) : undefined;
}

export function readDraft(storage: StorageLike): DraftData | undefined {
  const record = readDraftInfo(storage);
  return record ? withoutMeta(record) : undefined;
}

export function readRecoveryPointInfo(storage: StorageLike): DraftRecord | undefined {
  const envelope = readEnvelope(storage, RECOVERY_KEY);
  return envelope ? toDraftRecord(envelope) : undefined;
}

export function readRecoveryPoint(storage: StorageLike): DraftData | undefined {
  const record = readRecoveryPointInfo(storage);
  return record ? withoutMeta(record) : undefined;
}

export function readDraftHistory(storage: StorageLike): DraftRecord[] {
  let raw: string | null;
  try {
    raw = storage.getItem(HISTORY_KEY);
  } catch {
    return [];
  }
  if (!raw) return [];
  try {
    const values: unknown = JSON.parse(raw);
    if (!Array.isArray(values)) return [];
    return values.flatMap(value => {
      try {
        if (typeof value !== 'string') return [];
        return [toDraftRecord(parseEnvelope(value))];
      } catch {
        return [];
      }
    }).slice(0, MAX_DRAFT_HISTORY);
  } catch {
    return [];
  }
}

function serializeRecord(record: DraftRecord): string {
  const data = withoutMeta(record);
  return JSON.stringify({
    version: 1,
    data: getExportData(data.config, data.theme ?? DEFAULT_THEME),
    revision: record.revision,
    updatedAt: record.updatedAt,
  });
}

export function saveDraft(storage: StorageLike, config: ResumeConfig, theme: ThemeConfig): DraftMeta {
  let previous: DraftEnvelope | undefined;
  try {
    previous = readEnvelope(storage, DRAFT_KEY);
  } catch {
    // Some browsers allow writes while reads are restricted; keep saving the current draft.
  }
  const next: DraftEnvelope = {
    version: 1,
    data: getExportData(config, theme),
    revision: (previous?.revision ?? 0) + 1,
    updatedAt: new Date().toISOString(),
  };
  storage.setItem(DRAFT_KEY, JSON.stringify(next));
  if (previous) {
    const serializedPrevious = JSON.stringify(previous);
    try { storage.setItem(RECOVERY_KEY, serializedPrevious); } catch { /* current draft is already saved */ }
    try {
      const history = readDraftHistory(storage).map(record => serializeRecord(record));
      storage.setItem(HISTORY_KEY, JSON.stringify([serializedPrevious, ...history].slice(0, MAX_DRAFT_HISTORY)));
    } catch { /* history is best effort; never hide a successful current save */ }
  }
  return { revision: next.revision, updatedAt: next.updatedAt };
}
