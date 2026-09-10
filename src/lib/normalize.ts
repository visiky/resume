import { emptyListItem, MODULE_FIELDS, type ModuleKey } from '@/data/modules';
import { DEFAULT_THEME, DEFAULT_TITLE_NAME_MAP, type ResumeConfig, type ThemeConfig, type CustomSection } from '@/types/resume';
import { SECTION_ORDER, sectionOrder, parseRange } from './resume-model';
import { resolveTemplate } from '@/data/templates';

export const CURRENT_SCHEMA_VERSION = 1;

export class UnsupportedSchemaVersionError extends Error {
  readonly version: unknown;

  constructor(version: unknown) {
    super(`不支持的简历配置版本：${String(version)}`);
    this.name = 'UnsupportedSchemaVersionError';
    this.version = version;
  }
}

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): string => typeof value === 'string' || typeof value === 'number' ? String(value) : '';
function normalizeColor(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  if (/^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(value)) return value;
  const match = value.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(0|1|0?\.\d+))?\s*\)$/i);
  if (!match) return undefined;
  const channels = match.slice(1, 4).map(Number);
  if (channels.some(channel => channel > 255)) return undefined;
  const alpha = match[4] == null ? 1 : Number(match[4]);
  if (alpha < 0 || alpha > 1) return undefined;
  return `#${channels.map(channel => channel.toString(16).padStart(2, '0')).join('')}`;
}
function group(raw: Record<string, unknown>, key: ModuleKey): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const field of MODULE_FIELDS[key]) {
    const value = raw[field.attributeId];
    if (value == null) continue;
    if (field.type === 'checkbox') result[field.attributeId] = value === true;
    else if (field.type === 'number') result[field.attributeId] = Math.max(0, Math.min(100, Number(value) || 0));
    else if (field.attributeId === 'edu_time' || field.attributeId === 'work_time') result[field.attributeId] = Array.isArray(value) ? [text(value[0]), text(value[1])] : parseRange(text(value));
    else result[field.attributeId] = text(value);
  }
  return result;
}
export function normalizeLoadedData(raw: unknown): { config: ResumeConfig; theme?: ThemeConfig } {
  if (!record(raw)) throw new Error('无效的简历配置');
  if ('schemaVersion' in raw && raw.schemaVersion !== CURRENT_SCHEMA_VERSION) {
    throw new UnsupportedSchemaVersionError(raw.schemaVersion);
  }
  const recognized = ['profile', 'avatar', ...SECTION_ORDER, 'customSections', 'sectionOrder', 'titleNameMap'];
  if (!recognized.some(key => key in raw)) throw new Error('文件中没有简历内容');
  const config: ResumeConfig = { schemaVersion: CURRENT_SCHEMA_VERSION, titleNameMap: { ...DEFAULT_TITLE_NAME_MAP } };
  for (const key of ['profile', 'avatar', 'aboutme'] as const) {
    if (raw[key] != null && !record(raw[key])) throw new Error(`${key} 格式错误`);
    if (record(raw[key])) Object.assign(config, { [key]: group(raw[key], key) });
  }
  for (const key of SECTION_ORDER.filter(key => key !== 'aboutme')) {
    if (raw[key] != null && !Array.isArray(raw[key])) throw new Error(`${key} 格式错误`);
    const ids = new Set<string>();
    const items = ((raw[key] ?? []) as unknown[]).map((item, index) => {
      if (!record(item)) throw new Error(`${key} 条目格式错误`);
      let id = text(item.id) || `${key}-${index}`;
      while (ids.has(id)) id += '-copy';
      ids.add(id);
      return { ...emptyListItem(key), ...group(item, key), id };
    });
    Object.assign(config, { [key]: items });
  }
  if (record(raw.titleNameMap)) for (const key of SECTION_ORDER) {
    if (text(raw.titleNameMap[key]).trim()) config.titleNameMap![key] = text(raw.titleNameMap[key]);
  }
  const sectionIds = new Set<string>(SECTION_ORDER);
  if (raw.customSections != null && !Array.isArray(raw.customSections)) throw new Error('自定义区块格式错误');
  config.customSections = ((raw.customSections ?? []) as unknown[]).map((section, index): CustomSection => {
    if (!record(section) || !Array.isArray(section.items) || !['text', 'list'].includes(text(section.type))) throw new Error('自定义区块格式错误');
    let id = text(section.id) || `custom-${index}`;
    while (sectionIds.has(id)) id += '-copy';
    sectionIds.add(id);
    const itemIds = new Set<string>();
    const items = section.items.map((item, i) => {
      if (!record(item)) throw new Error('自定义条目格式错误');
      let itemId = text(item.id) || `${id}-${i}`;
      while (itemIds.has(itemId)) itemId += '-copy';
      itemIds.add(itemId);
      return { id: itemId, title: text(item.title), subtitle: text(item.subtitle), period: text(item.period), content: text(item.content), url: text(item.url) };
    });
    if (section.type === 'text' && items.length > 1) throw new Error('文本区块只能有一个条目');
    return { id, title: text(section.title) || '自定义区块', type: section.type as 'text' | 'list', hidden: section.hidden === true,
      items: section.type === 'text' && !items.length ? [{ id: `${id}-0`, title: '', content: '' }] : items };
  });
  config.sectionOrder = sectionOrder({ ...config, sectionOrder: Array.isArray(raw.sectionOrder) ? raw.sectionOrder.filter((id): id is string => typeof id === 'string') : [] });
  config.hiddenSections = Array.isArray(raw.hiddenSections) ? raw.hiddenSections.filter((id): id is string => SECTION_ORDER.includes(id)) : [];
  config.template = resolveTemplate(raw.template);
  config.sectionColumns = {};
  if (record(raw.sectionColumns)) {
    for (const id of sectionOrder(config)) {
      const column = raw.sectionColumns[id];
      if (column === 'sidebar' || column === 'main') config.sectionColumns[id] = column;
    }
  }
  if (record(raw.avatar) && typeof raw.avatar.size === 'string') config.avatar = { ...config.avatar, size: raw.avatar.size };
  let theme: ThemeConfig | undefined;
  if (record(raw.theme)) {
    const themeColor = normalizeColor(raw.theme.color);
    if (themeColor) theme = {
      color: themeColor,
      tagColor: normalizeColor(raw.theme.tagColor) ?? DEFAULT_THEME.tagColor,
    };
  }
  return { config, theme };
}
export function getExportData(config: ResumeConfig, theme: ThemeConfig): Record<string, unknown> {
  const rest = { ...config };
  delete rest.locales;
  return { ...rest, schemaVersion: CURRENT_SCHEMA_VERSION, theme };
}

export function getExportPayload(config: ResumeConfig, theme: ThemeConfig): string {
  return JSON.stringify(getExportData(config, theme), null, 2);
}
