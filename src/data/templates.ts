import type { ResumeConfig, SectionColumn, TemplateId } from '@/types/resume';

export const TEMPLATES: { id: TemplateId; name: string; label: string }[] = [
  { id: 'template1', name: '经典双栏', label: '01' },
  { id: 'template2', name: '简约单栏', label: '02' },
  { id: 'template3', name: '色带单栏', label: '03' },
];

export function resolveTemplate(value: unknown): TemplateId {
  return TEMPLATES.some(template => template.id === value)
    ? value as TemplateId
    : 'template3';
}

export function templateName(value: unknown): string {
  return TEMPLATES.find(template => template.id === resolveTemplate(value))!.name;
}

export function sectionColumn(config: ResumeConfig, id: string): SectionColumn {
  return config.sectionColumns?.[id] ?? (
    ['educationList', 'workList', 'aboutme', 'skillList', 'awardList'].includes(id)
      ? 'sidebar'
      : 'main'
  );
}
