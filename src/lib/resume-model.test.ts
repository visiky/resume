import { describe, expect, it } from 'vitest';
import { DEFAULT_RESUME } from '@/data/default-resume';
import { normalizeLoadedData, getExportPayload } from './normalize';
import { DEFAULT_THEME } from '@/types/resume';
import { addEntry, entries, moveItem, parseRange, safeHref, sectionOrder, setSectionHidden, sectionHidden, setSectionTitle, updateEntry } from './resume-model';

describe('resume model', () => {
  it('migrates legacy lists with stable IDs and fills missing fields', () => {
    const { config } = normalizeLoadedData({ projectList: [{ project_name: 'A' }, { project_name: 'B' }], titleNameMap: { projectList: '研究项目' } });
    expect(config.projectList?.map(x => x.id)).toEqual(['projectList-0', 'projectList-1']);
    expect(config.projectList?.[0].project_content).toBe('');
    expect(config.titleNameMap?.projectList).toBe('研究项目');
    expect(config.sectionOrder).toHaveLength(7);
    expect(normalizeLoadedData(config).config).toEqual(config);
  });
  it('deduplicates IDs and removes unknown section order entries', () => {
    const { config } = normalizeLoadedData({ projectList: [{ id: 'same' }, { id: 'same' }], sectionOrder: ['projectList', 'projectList', 'unknown'] });
    expect(config.projectList?.map(x => x.id)).toEqual(['same', 'same-copy']);
    expect(config.sectionOrder?.[0]).toBe('projectList');
    expect(config.sectionOrder).not.toContain('unknown');
  });
  it('round-trips custom text and list sections, visibility, and ordering', () => {
    const { config } = normalizeLoadedData({ profile: { name: 'A' }, customSections: [
      { id: 'custom-a', type: 'text', title: '研究方向', items: [{ id: 'a', content: '机器学习' }], hidden: true },
      { id: 'custom-b', type: 'list', title: '发表论文', items: [{ id: 'b', title: '论文', content: '摘要', period: '2025', url: 'https://example.com' }] },
    ], sectionOrder: ['custom-b', 'custom-a'] });
    const output = normalizeLoadedData(JSON.parse(getExportPayload(config, DEFAULT_THEME)));
    expect(output.config).toEqual(config);
    expect(output.theme).toEqual(DEFAULT_THEME);
  });
  it('updates entries by identity after sorting without mutating input', () => {
    const { config } = normalizeLoadedData(DEFAULT_RESUME);
    const next = addEntry(config, 'projectList');
    expect(next.projectList).toHaveLength(2);
    expect(config.projectList).toHaveLength(1);
    const id = next.projectList![1].id!;
    const sorted = { ...next, projectList: moveItem(next.projectList!, 1, 0) };
    const updated = updateEntry(sorted, 'projectList', id, 'project_name', '新项目');
    expect(updated.projectList?.[0].project_name).toBe('新项目');
    expect(updated.projectList?.[1].project_name).toBe('项目名称');
    expect(entries(updated, 'projectList')[0].id).toBe(id);
  });
  it('keeps hidden modules in the order and allows restoring them', () => {
    const { config } = normalizeLoadedData(DEFAULT_RESUME);
    const hidden = setSectionHidden(config, 'projectList', true);
    expect(sectionHidden(hidden, 'projectList')).toBe(true);
    expect(sectionOrder(hidden)).toContain('projectList');
    expect(sectionHidden(setSectionHidden(hidden, 'projectList', false), 'projectList')).toBe(false);
    expect(setSectionTitle(config, 'projectList', '开源项目').titleNameMap?.projectList).toBe('开源项目');
  });
  it('guards invalid drag indexes', () => {
    expect(moveItem([1, 2], -1, 1)).toEqual([1, 2]);
    expect(moveItem([1, 2], 0, 9)).toEqual([1, 2]);
  });
  it('does not split hyphens inside ISO dates', () => {
    expect(parseRange('2022-09 ~ 2025-06')).toEqual(['2022-09', '2025-06']);
    expect(parseRange('2022.09 - 至今')).toEqual(['2022.09', '至今']);
    expect(parseRange('2022-09')).toEqual(['2022-09', '']);
  });
  it('only allows safe external link protocols', () => {
    expect(safeHref('javascript:alert(1)')).toBeUndefined();
    expect(safeHref('data:text/html,test')).toBeUndefined();
    expect(safeHref('https://example.com')).toBe('https://example.com/');
    expect(safeHref('a@example.com', 'email')).toContain('mailto:');
  });
  it.each([null, [], {}, { projectList: 'bad' }, { profile: [] }, { customSections: [{ type: 'html', items: [] }] }, { customSections: [{ type: 'list', items: [null] }] }])('rejects malformed documents: %j', raw => {
    expect(() => normalizeLoadedData(raw)).toThrow();
  });
});
