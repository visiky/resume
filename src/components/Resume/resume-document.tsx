import type { CSSProperties } from 'react';
import { CalendarDays, Globe, Mail, MapPin, Phone, Plus, Star, Trash2 } from 'lucide-react';
import { InlineField } from '@/components/editor/inline-field';
import { SortableList } from '@/components/editor/sortable-list';
import { MODULE_FIELDS } from '@/data/modules';
import { sectionColumn } from '@/data/templates';
import {
  addEntry, entries, fieldText, moveItem, parseRange, sectionFields,
  sectionHasContent, sectionHidden, sectionOrder, sectionTitle, setEntries,
  setSectionTitle, updateEntry, type ConfigUpdate, type Entry,
} from '@/lib/resume-model';
import type { ResumeConfig, TemplateId, ThemeConfig } from '@/types/resume';
import './resume.css';

export type ResumeProps = {
  value: ResumeConfig;
  theme: ThemeConfig;
  editing?: boolean;
  onUpdate?: ConfigUpdate;
  selected?: string;
  onSelect?: (id: string) => void;
};

const profileIcons = {
  mobile: Phone, email: Mail, github: Globe, zhihu: Globe,
  workExpYear: CalendarDays, workPlace: MapPin,
};
const titleKeys = ['school', 'company_name', 'project_name', 'skill_name', 'award_info', 'work_name', 'title'];
const timeKeys = ['edu_time', 'work_time', 'project_time', 'award_time', 'period'];
const hasText = (value: unknown) => fieldText(value).trim() !== '';
const hasEntryContent = (item: Entry) => Object.entries(item).some(
  ([key, value]) => key !== 'id' && key !== 'skill_level' && hasText(value)
);

function SkillRating({ level, editing, onChange }: {
  level: number;
  editing: boolean;
  onChange: (level: number) => void;
}) {
  return <span className={`skill-stars ${editing ? 'is-editable' : ''}`} aria-label={`掌握程度 ${level}%`}>
    {Array.from({ length: 5 }, (_, index) => {
      const nextLevel = (index + 1) * 20;
      const star = <>
        <Star size={12} />
        <span className="filled-star" style={{ width: `${Math.max(0, Math.min(100, level * 5 - index * 100))}%` }}>
          <Star size={12} fill="currentColor" />
        </span>
      </>;
      return editing ? <button key={index} type="button" className="skill-star-button no-print"
        aria-label={`设置掌握程度为 ${nextLevel}%`} title={`${nextLevel}%`}
        onClick={event => { event.stopPropagation(); onChange(nextLevel); }}>{star}</button>
        : <span key={index}>{star}</span>;
    })}
  </span>;
}

function ResumeEntry({ config, section, item, editing, variant, onUpdate }: {
  config: ResumeConfig; section: string; item: Entry; editing: boolean;
  variant: TemplateId; onUpdate: ConfigUpdate;
}) {
  const fields = sectionFields(config, section);
  // Empty optional fields stay in the sidebar. Showing every placeholder when a
  // section is selected makes compact entries, especially skills, look sparse.
  const showEmpty = editing && !hasEntryContent(item);
  const present = (key: string) => fields.some(field => field.attributeId === key)
    && (showEmpty || hasText(item[key]) || (editing && timeKeys.includes(key)));
  const compactSkill = section === 'skillList' && variant !== 'template1';
  const skillPrimaryKey = section === 'skillList' && (compactSkill || !hasText(item.skill_name))
    ? (hasText(item.skill_desc) ? 'skill_desc' : 'skill_name')
    : undefined;
  const titleKey = skillPrimaryKey ?? fields.find(field => titleKeys.includes(field.attributeId))?.attributeId;
  const timeKey = fields.find(field => timeKeys.includes(field.attributeId))?.attributeId;
  const hiddenSkillKey = compactSkill
    ? (titleKey === 'skill_desc' ? 'skill_name' : 'skill_desc')
    : undefined;
  const inlineMeta = ['department_name', 'project_role'];
  const field = (key: string, className: string) => {
    const schema = fields.find(candidate => candidate.attributeId === key);
    if (!schema || !present(key)) return null;
    return <InlineField key={key} label={schema.displayName!} value={item[key]}
      editing={editing} className={className} multiline={schema.type === 'textarea'}
      minRows={key === 'skill_desc' && titleKey === key ? 1 : undefined}
      linkKind={['url', 'visit_link'].includes(key) ? 'url' : undefined}
      onChange={text => onUpdate(config => updateEntry(config, section, item.id, key,
        ['edu_time', 'work_time'].includes(key) ? parseRange(text) : text))} />;
  };
  const details = fields.filter(schema => schema.attributeId !== titleKey
    && schema.attributeId !== hiddenSkillKey
    && schema.attributeId !== timeKey && !inlineMeta.includes(schema.attributeId)
    && schema.type !== 'number' && present(schema.attributeId));
  const meta = details.filter(schema => schema.type !== 'textarea');
  const paragraphs = details.filter(schema => schema.type === 'textarea');
  const single = section === 'aboutme' || config.customSections?.find(s => s.id === section)?.type === 'text';

  return <div className={`resume-entry ${section === 'skillList' ? 'skill-entry' : ''} ${hasEntryContent(item) ? '' : 'empty-entry'}`} data-entry={item.id}>
    {(titleKey || timeKey) && <div className="entry-heading">
      <div className="entry-heading-main">
        {titleKey && field(titleKey, titleKey === 'skill_desc' ? 'skill-copy' : 'entry-title')}
        {field('department_name', 'entry-subtitle')}
      </div>
      {timeKey && field(timeKey, 'entry-time')}
      {field('project_role', 'entry-role')}
      {section === 'skillList' && <div className="skill-level">
        <SkillRating level={Number(item.skill_level ?? 0)} editing={editing}
          onChange={level => onUpdate(config => updateEntry(config, section, item.id, 'skill_level', level))} />
      </div>}
    </div>}
    {meta.length > 0 && <div className="entry-meta-row">
      {meta.map(schema => field(schema.attributeId, 'entry-meta'))}
    </div>}
    {paragraphs.map(schema => field(schema.attributeId, 'entry-description'))}
    {editing && !single && <button type="button" className="icon-button remove-entry no-print"
      title="删除条目" aria-label="删除条目" onClick={() => {
        if (window.confirm('删除这条内容？')) {
          onUpdate(config => setEntries(config, section, entries(config, section).filter(entry => entry.id !== item.id)));
        }
      }}><Trash2 size={13} /></button>}
  </div>;
}

export function ResumeDocument({ value, theme, variant, editing = false,
  onUpdate = () => {}, selected = '', onSelect }: ResumeProps & { variant: TemplateId }) {
  const order = sectionOrder(value).filter(id => !sectionHidden(value, id)
    && (sectionHasContent(value, id) || (editing && selected === id)));
  const profile = value.profile ?? { name: '' };
  const profileField = (key: keyof typeof profile, label: string, className = '') => (
    <InlineField value={profile[key]} label={label} className={className} editing={editing}
      linkKind={key === 'email' || key === 'mobile' ? key : ['github', 'zhihu'].includes(key) ? 'url' : undefined}
      onChange={text => onUpdate(config => ({ ...config, profile: { name: '', ...config.profile, [key]: text } }))} />
  );
  const profileHeader = <header className={`resume-profile ${selected === 'profile' && editing ? 'is-selected' : ''}`}
    onClick={() => onSelect?.('profile')}>
    <div className="profile-main">
      <h1>{profileField('name', '姓名')}</h1>
      {(hasText(profile.positionTitle) || (editing && selected === 'profile')) && profileField('positionTitle', '职位', 'profile-position')}
      <div className="profile-contacts">
        {MODULE_FIELDS.profile.filter(field => field.attributeId in profileIcons).map(field => {
          const key = field.attributeId as keyof typeof profileIcons;
          if (!hasText(profile[key]) && !(editing && selected === 'profile')) return null;
          const Icon = profileIcons[key];
          return <div key={key} className={`contact-field ${hasText(profile[key]) ? '' : 'empty-contact'}`}>
            <Icon size={12} />{profileField(key, field.displayName!)}
          </div>;
        })}
      </div>
    </div>
    {value.avatar?.src && !value.avatar.hidden && <img className={`resume-avatar ${value.avatar.shape === 'square' ? 'square' : ''}`}
      src={value.avatar.src} alt={profile.name || '头像'} />}
  </header>;

  const sections = (ids: string[]) => <div className="resume-sections">
    <SortableList ids={ids} enabled={editing} kind="section-sortable" label={id => sectionTitle(value, id)}
      onMove={(from, to) => onUpdate(config => {
        const all = sectionOrder(config);
        return { ...config, sectionOrder: moveItem(all, all.indexOf(from), all.indexOf(to)) };
      })}>
      {id => {
        const items = entries(value, id).filter(item => editing || hasEntryContent(item));
        const single = id === 'aboutme' || value.customSections?.find(section => section.id === id)?.type === 'text';
        return <section data-section={id} className={`resume-section ${editing && selected === id ? 'is-selected' : ''} ${sectionHasContent(value, id) ? '' : 'empty-section'} ${['workExpList', 'projectList'].includes(id) ? 'experience-section' : ''}`}
          onClick={() => onSelect?.(id)}>
          <h2><InlineField label="区块标题" value={sectionTitle(value, id)} editing={editing}
            onChange={title => onUpdate(config => setSectionTitle(config, id, title))} />
            {editing && !single && <button type="button" className="add-entry icon-button no-print"
              aria-label="添加条目" title="添加条目" onClick={() => onUpdate(config => addEntry(config, id))}><Plus size={14} /></button>}
          </h2>
          <SortableList ids={items.map(item => item.id)} enabled={editing && !single}
            label={() => `${sectionTitle(value, id)}条目`} onMove={(from, to) => onUpdate(config => {
              const list = entries(config, id);
              return setEntries(config, id, moveItem(list, list.findIndex(item => item.id === from), list.findIndex(item => item.id === to)));
            })}>
            {entryId => <ResumeEntry config={value} section={id} item={items.find(item => item.id === entryId)!}
              editing={editing} variant={variant} onUpdate={onUpdate} />}
          </SortableList>
        </section>;
      }}
    </SortableList>
  </div>;

  return <article className={`resume-content ${variant}-resume ${editing ? 'is-editing' : ''}`}
    style={{ '--resume-color': theme.color, '--resume-tag': theme.tagColor } as CSSProperties}
    aria-label="简历画布" data-template={variant}>
    {variant === 'template1' ? <div className="resume-columns">
      <div className="resume-sidebar-column" data-column="sidebar">
        {profileHeader}{sections(order.filter(id => sectionColumn(value, id) === 'sidebar'))}
      </div>
      <div className="resume-main-column" data-column="main">
        {sections(order.filter(id => sectionColumn(value, id) === 'main'))}
      </div>
    </div> : <>{profileHeader}{sections(order)}</>}
  </article>;
}
