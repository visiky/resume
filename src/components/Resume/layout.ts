import type { ResumeConfig, SectionColumn } from '../types';

const CUSTOM_KEY_PREFIX = 'custom:';

/** 自定义分类在 moduleOrder / 拖拽标识中的 key */
export const customSectionKey = (id: string) => `${CUSTOM_KEY_PREFIX}${id}`;

export const isCustomSectionKey = (key?: string) =>
  !!key && key.startsWith(CUSTOM_KEY_PREFIX);

export const parseCustomSectionId = (key: string) =>
  key.slice(CUSTOM_KEY_PREFIX.length);

type BuiltinSection = {
  key: string;
  /** 渲染所在栏位 */
  column: SectionColumn;
  /** 是否参与拖拽排序；头像与个人信息是简历头部，位置固定 */
  sortable: boolean;
};

/** 内置分类及其默认栏位、是否可排序 */
export const BUILTIN_SECTIONS: BuiltinSection[] = [
  { key: 'avatar', column: 'basic', sortable: false },
  { key: 'profile', column: 'basic', sortable: false },
  { key: 'aboutme', column: 'basic', sortable: true },
  { key: 'educationList', column: 'basic', sortable: true },
  { key: 'workList', column: 'basic', sortable: true },
  { key: 'skillList', column: 'basic', sortable: true },
  { key: 'awardList', column: 'basic', sortable: true },
  { key: 'workExpList', column: 'main', sortable: true },
  { key: 'projectList', column: 'main', sortable: true },
];

const SORTABLE_BUILTIN_KEYS = BUILTIN_SECTIONS.filter(s => s.sortable).map(
  s => s.key
);

/** 未配置 moduleOrder 时的默认分类顺序 */
export const DEFAULT_MODULE_ORDER = [...SORTABLE_BUILTIN_KEYS];

/** 头像与个人信息固定作为简历头部，不参与排序 */
export const HEADER_SECTION_KEYS = ['avatar', 'profile'];

/** 内置分类的默认栏位 */
export function getBuiltinSectionColumn(key: string): SectionColumn {
  const builtin = BUILTIN_SECTIONS.find(item => item.key === key);
  return builtin?.column === 'main' ? 'main' : 'basic';
}

/** 分类所属栏位 */
export function getSectionColumn(
  config: ResumeConfig | undefined,
  key: string
): SectionColumn {
  if (isCustomSectionKey(key)) {
    const id = parseCustomSectionId(key);
    const section = (config?.customSections || []).find(item => item.id === id);
    return section?.column === 'basic' ? 'basic' : 'main';
  }
  const override = config?.moduleColumns?.[key];
  if (override === 'basic' || override === 'main') {
    return override;
  }
  return getBuiltinSectionColumn(key);
}

/**
 * 整理出完整的分类顺序：
 * 保留用户顺序中仍然存在的 key，丢弃无效 key，并把新出现的 key 追加到末尾
 */
export function normalizeModuleOrder(
  config: ResumeConfig | undefined
): string[] {
  const customKeys = (config?.customSections || []).map(section =>
    customSectionKey(section.id)
  );
  const allKeys = [...SORTABLE_BUILTIN_KEYS, ...customKeys];
  const order = config?.moduleOrder || [];

  const result: string[] = [];
  order.forEach(key => {
    if (allKeys.includes(key) && !result.includes(key)) {
      result.push(key);
    }
  });
  allKeys.forEach(key => {
    if (!result.includes(key)) {
      result.push(key);
    }
  });
  return result;
}

/** 按配置顺序返回某一栏位中需要渲染的分类 key */
export function resolveSectionOrder(
  config: ResumeConfig | undefined,
  column: SectionColumn
): string[] {
  return normalizeModuleOrder(config).filter(
    key => getSectionColumn(config, key) === column
  );
}
