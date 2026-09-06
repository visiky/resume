import { describe, expect, it } from 'vitest';
import { resolveTemplate, sectionColumn, TEMPLATES } from './templates';
import { normalizeLoadedData, getExportPayload } from '@/lib/normalize';
import { DEFAULT_THEME } from '@/types/resume';

describe('template selection', () => {
  it.each(TEMPLATES)('preserves $id on JSON round trip', ({ id }) => {
    const { config } = normalizeLoadedData({ profile: { name: '姓名' }, template: id });
    expect(normalizeLoadedData(JSON.parse(getExportPayload(config, DEFAULT_THEME))).config.template).toBe(id);
  });

  it('defaults legacy and unknown selections to template 3', () => {
    expect(resolveTemplate(undefined)).toBe('template3');
    expect(resolveTemplate('unknown')).toBe('template3');
    expect(normalizeLoadedData({ profile: { name: '姓名' } }).config.template).toBe('template3');
  });

  it('preserves explicit column assignments and ignores unknown sections', () => {
    const { config } = normalizeLoadedData({ profile: { name: '姓名' }, sectionColumns: {
      educationList: 'main', projectList: 'sidebar', aboutme: 'invalid', unknown: 'sidebar',
    } });
    expect(config.sectionColumns).toEqual({ educationList: 'main', projectList: 'sidebar' });
    expect(sectionColumn(config, 'educationList')).toBe('main');
    expect(sectionColumn(config, 'projectList')).toBe('sidebar');
    expect(sectionColumn(config, 'skillList')).toBe('sidebar');
    expect(sectionColumn(config, 'custom-section')).toBe('main');
  });
});
