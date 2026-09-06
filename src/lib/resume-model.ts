import { emptyListItem, MODULE_FIELDS, type ModuleKey } from '@/data/modules';
import { DEFAULT_TITLE_NAME_MAP, type ResumeConfig } from '@/types/resume';

export type SectionKey = keyof typeof DEFAULT_TITLE_NAME_MAP;
export type ConfigUpdate = (update: (current: ResumeConfig) => ResumeConfig) => void;
export type Entry = Record<string, unknown> & { id: string };
export const SECTION_ORDER: SectionKey[] = [
  'educationList', 'workList', 'aboutme', 'skillList', 'awardList', 'workExpList', 'projectList',
];
export function newId(): string { return crypto.randomUUID(); }
export function isBuiltin(id: string): id is SectionKey { return SECTION_ORDER.includes(id as SectionKey); }
export function sectionOrder(config: ResumeConfig): string[] {
  const known = [...SECTION_ORDER, ...(config.customSections ?? []).map(s => s.id)];
  return [...new Set([...(config.sectionOrder ?? []), ...known])].filter(id => known.includes(id));
}
export function sectionTitle(config: ResumeConfig, id: string): string {
  return isBuiltin(id) ? config.titleNameMap?.[id] || DEFAULT_TITLE_NAME_MAP[id]!
    : config.customSections?.find(s => s.id === id)?.title || '自定义区块';
}
export function sectionHidden(config: ResumeConfig, id: string): boolean {
  return isBuiltin(id) ? !!config.hiddenSections?.includes(id) : !!config.customSections?.find(s => s.id === id)?.hidden;
}
export function setSectionHidden(config: ResumeConfig, id: string, hidden: boolean): ResumeConfig {
  if (!isBuiltin(id)) return { ...config, customSections: config.customSections?.map(s => s.id === id ? { ...s, hidden } : s) };
  return { ...config, hiddenSections: hidden ? [...new Set([...(config.hiddenSections ?? []), id])] : config.hiddenSections?.filter(key => key !== id) };
}
export function setSectionTitle(config: ResumeConfig, id: string, title: string): ResumeConfig {
  return isBuiltin(id) ? { ...config, titleNameMap: { ...config.titleNameMap, [id]: title } }
    : { ...config, customSections: config.customSections?.map(s => s.id === id ? { ...s, title } : s) };
}
export function entries(config: ResumeConfig, id: string): Entry[] {
  if (id === 'aboutme') return [{ id: 'aboutme-text', ...config.aboutme }];
  if (isBuiltin(id)) return (config[id] ?? []) as Entry[];
  return config.customSections?.find(s => s.id === id)?.items ?? [];
}
export function setEntries(config: ResumeConfig, id: string, items: Entry[]): ResumeConfig {
  if (id === 'aboutme') return { ...config, aboutme: { aboutme_desc: String(items[0]?.aboutme_desc ?? '') } };
  if (isBuiltin(id)) return { ...config, [id]: items };
  return { ...config, customSections: config.customSections?.map(s => s.id === id ? { ...s, items: items as unknown as typeof s.items } : s) };
}
export function updateEntry(config: ResumeConfig, section: string, id: string, field: string, value: unknown): ResumeConfig {
  return setEntries(config, section, entries(config, section).map(item => item.id === id ? { ...item, [field]: value } : item));
}
export function addEntry(config: ResumeConfig, section: string): ResumeConfig {
  const item = isBuiltin(section) ? emptyListItem(section as ModuleKey) : { title: '', content: '' };
  return setEntries(config, section, [...entries(config, section), { ...item, id: newId() }]);
}
export function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (from < 0 || to < 0 || from >= items.length || to >= items.length || from === to) return items;
  const next = [...items];
  next.splice(to, 0, next.splice(from, 1)[0]);
  return next;
}
export function fieldText(value: unknown): string {
  return Array.isArray(value) ? value.filter(v => v != null && v !== '').join(' ~ ') : String(value ?? '');
}
export function parseRange(raw: string): [string, string] {
  // Hyphens inside ISO dates are not range delimiters.
  const parts = raw.split(/\s*(?:~|～|,)\s*|\s+-\s+/);
  return [parts[0]?.trim() ?? '', parts.slice(1).join(' ~ ').trim()];
}
export function safeHref(value: string, kind?: string): string | undefined {
  if (kind === 'mobile') return `tel:${value.replace(/[^+\d() -]/g, '')}`;
  if (kind === 'email') return `mailto:${encodeURIComponent(value)}`;
  try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) ? url.href : undefined; }
  catch { return undefined; }
}
export function sectionHasContent(config: ResumeConfig, id: string): boolean {
  return entries(config, id).some(item => Object.entries(item).some(([key, value]) => key !== 'id' && key !== 'skill_level' && fieldText(value).trim() !== ''));
}
export const CUSTOM_FIELDS = [
  { attributeId: 'title', displayName: '标题', type: 'input' as const },
  { attributeId: 'subtitle', displayName: '副标题', type: 'input' as const },
  { attributeId: 'period', displayName: '时间', type: 'input' as const },
  { attributeId: 'content', displayName: '内容', type: 'textarea' as const },
  { attributeId: 'url', displayName: '链接', type: 'input' as const },
];
export function sectionFields(config: ResumeConfig, id: string) {
  if (isBuiltin(id)) return MODULE_FIELDS[id];
  return config.customSections?.find(s => s.id === id)?.type === 'text' ? CUSTOM_FIELDS.filter(f => f.attributeId === 'content') : CUSTOM_FIELDS;
}
