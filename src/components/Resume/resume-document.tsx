import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { CalendarDays, Globe, Mail, MapPin, Phone, Plus, Star, Trash2 } from 'lucide-react';
import { InlineField } from '@/components/editor/inline-field';
import { SortableList, SortableRoot } from '@/components/editor/sortable-list';
import { MODULE_FIELDS } from '@/data/modules';
import { sectionColumn } from '@/data/templates';
import { readableAccent } from '@/lib/color';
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

type PageSection = { id: string; entryIds: string[] };
type PagePlan = { profile: boolean; sections: PageSection[]; oversized?: boolean };
type PageKey = {
  value: ResumeConfig;
  variant: TemplateId;
  editing: boolean;
  selected: string;
  layoutWidth: number;
  layoutVersion: number;
};

function samePagePlan(left: PagePlan[], right: PagePlan[]) {
  if (left.length !== right.length) return false;
  return left.every((page, pageIndex) => {
    const next = right[pageIndex];
    if (page.profile !== next.profile || page.oversized !== next.oversized
      || page.sections.length !== next.sections.length) return false;
    return page.sections.every((section, sectionIndex) => {
      const nextSection = next.sections[sectionIndex];
      return section.id === nextSection.id
        && section.entryIds.length === nextSection.entryIds.length
        && section.entryIds.every((id, entryIndex) => id === nextSection.entryIds[entryIndex]);
    });
  });
}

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
      return editing ? <button key={index} type="button" className="skill-star-button"
        aria-label={`设置掌握程度为 ${nextLevel}%`} title={`${nextLevel}%`}
        onClick={event => { event.stopPropagation(); onChange(nextLevel); }}>{star}</button>
        : <span key={index}>{star}</span>;
    })}
  </span>;
}

function ResumeEntry({ config, section, item, editing, onUpdate }: {
  config: ResumeConfig; section: string; item: Entry; editing: boolean;
  onUpdate: ConfigUpdate;
}) {
  const fields = sectionFields(config, section);
  // Empty optional fields stay in the sidebar. Showing every placeholder when a
  // section is selected makes compact entries, especially skills, look sparse.
  const showEmpty = editing && !hasEntryContent(item);
  const present = (key: string) => fields.some(field => field.attributeId === key)
    && (showEmpty || hasText(item[key]) || (editing && timeKeys.includes(key)));
  const skillPrimaryKey = section === 'skillList' && !hasText(item.skill_name)
    ? (hasText(item.skill_desc) ? 'skill_desc' : 'skill_name')
    : undefined;
  const titleKey = skillPrimaryKey ?? fields.find(field => titleKeys.includes(field.attributeId))?.attributeId;
  const timeKey = fields.find(field => timeKeys.includes(field.attributeId))?.attributeId;
  const hiddenSkillKey = section === 'skillList' && titleKey === 'skill_desc' ? 'skill_name' : undefined;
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
  const measureRef = useRef<HTMLElement>(null);
  const [pageState, setPageState] = useState<{ key: PageKey; pages: PagePlan[] }>();
  const [layoutWidth, setLayoutWidth] = useState(0);
  const [layoutVersion, setLayoutVersion] = useState(0);
  const paginated = variant !== 'template1';
  const order = sectionOrder(value).filter(id => !sectionHidden(value, id)
    && (sectionHasContent(value, id) || (editing && selected === id)));
  // Theme colors do not change text metrics, so color picking should not trigger
  // a full pagination pass for a long desktop resume.
  const pageKey = useMemo<PageKey>(() => ({ value, variant, editing, selected, layoutWidth, layoutVersion }),
    [value, variant, editing, selected, layoutWidth, layoutVersion]);
  const profile = value.profile ?? { name: '' };
  const style = { '--resume-color': readableAccent(theme.color), '--resume-tag': readableAccent(theme.tagColor) } as CSSProperties;
  const articleClass = `resume-content ${variant}-resume ${editing ? 'is-editing' : ''}`;
  const sectionItems = (id: string, ids?: string[]) => entries(value, id).filter(item => (editing || hasEntryContent(item))
    && (!ids || ids.includes(item.id)));
  const isSingle = (id: string) => id === 'aboutme' || value.customSections?.find(section => section.id === id)?.type === 'text';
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
  const sectionHeading = (id: string) => <h2><InlineField label="区块标题" value={sectionTitle(value, id)} editing={editing}
    onChange={title => onUpdate(config => setSectionTitle(config, id, title))} />
    {editing && !isSingle(id) && <button type="button" className="add-entry icon-button no-print"
      aria-label="添加条目" title="添加条目" onClick={() => onUpdate(config => addEntry(config, id))}><Plus size={14} /></button>}
  </h2>;
  const sectionClass = (id: string) => `resume-section ${editing && selected === id ? 'is-selected' : ''} ${sectionHasContent(value, id) ? '' : 'empty-section'} ${['workExpList', 'projectList'].includes(id) ? 'experience-section' : ''}`;
  const renderEntry = (id: string, item: Entry) => <ResumeEntry key={item.id} config={value} section={id} item={item}
    editing={editing} onUpdate={onUpdate} />;
  const renderSection = (id: string, ids?: string[]) => {
    const items = sectionItems(id, ids);
    return <section key={id} data-section={id} className={sectionClass(id)} onClick={() => onSelect?.(id)}>
      {sectionHeading(id)}
      <SortableList ids={items.map(item => item.id)} enabled={editing && !isSingle(id)}
        group={`entries:${id}`} sortableId={entryId => `entry:${id}:${entryId}`}
        label={() => `${sectionTitle(value, id)}条目`} onMove={(from, to) => onUpdate(config => {
          const list = entries(config, id);
          return setEntries(config, id, moveItem(list, list.findIndex(item => item.id === from), list.findIndex(item => item.id === to)));
        })}>
        {entryId => renderEntry(id, items.find(item => item.id === entryId)!)}
      </SortableList>
    </section>;
  };
  const sections = (ids: string[], group = 'sections') => <div className="resume-sections">
    <SortableList ids={ids} enabled={editing} kind="section-sortable" group={group}
      sortableId={id => `section:${group}:${id}`} label={id => sectionTitle(value, id)}
      onMove={(from, to) => onUpdate(config => {
        const all = sectionOrder(config);
        return { ...config, sectionOrder: moveItem(all, all.indexOf(from), all.indexOf(to)) };
      })}>
      {id => renderSection(id)}
    </SortableList>
  </div>;
  const renderContinuous = () => <article className={articleClass} style={style} aria-label="简历画布" data-template={variant}>
    {variant === 'template1' ? <div className="resume-columns">
      <div className="resume-sidebar-column" data-column="sidebar">
        {profileHeader}{sections(order.filter(id => sectionColumn(value, id) === 'sidebar'), 'sections:sidebar')}
      </div>
      <div className="resume-main-column" data-column="main">
        {sections(order.filter(id => sectionColumn(value, id) === 'main'), 'sections:main')}
      </div>
    </div> : <>{profileHeader}{sections(order)}</>}
  </article>;

  useLayoutEffect(() => {
    if (!paginated || !measureRef.current) return;
    const measureNode = measureRef.current;
    const updateWidth = () => {
      const width = Math.round(measureNode.getBoundingClientRect().width);
      setLayoutWidth(current => current === width ? current : width);
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(measureNode);
    window.addEventListener('resize', updateWidth);
    let cancelled = false;
    const refreshFonts = () => {
      if (!cancelled) setLayoutVersion(version => version + 1);
    };
    const fonts = document.fonts;
    if (fonts) {
      fonts.addEventListener('loadingdone', refreshFonts);
      void fonts.ready.then(refreshFonts);
    }
    return () => {
      cancelled = true;
      observer.disconnect();
      window.removeEventListener('resize', updateWidth);
      fonts?.removeEventListener('loadingdone', refreshFonts);
    };
  }, [paginated]);

  useLayoutEffect(() => {
    if (!paginated || !measureRef.current) return;
    const document = measureRef.current;
    const pageStyle = getComputedStyle(document);
    const pageHeight = parseFloat(pageStyle.minHeight);
    const capacity = pageHeight - parseFloat(pageStyle.paddingTop) - parseFloat(pageStyle.paddingBottom);
    if (!Number.isFinite(capacity) || capacity <= 0) return;
    const nodes = [...document.querySelectorAll<HTMLElement>('[data-page-block]')];
    const headerHeights = new Map<string, number>();
    for (const node of nodes) {
      if (node.dataset.heading !== 'true' || !node.dataset.section) continue;
      const entry = node.querySelector<HTMLElement>('[data-page-entry]');
      headerHeights.set(node.dataset.section, entry
        ? entry.getBoundingClientRect().top - node.getBoundingClientRect().top
        : node.getBoundingClientRect().height);
    }
    const pages: PagePlan[] = [{ profile: false, sections: [] }];
    let page = pages[0];
    let previousBottom = 0;
    for (const [index, node] of nodes.entries()) {
      const rect = node.getBoundingClientRect();
      const section = node.dataset.section;
      const entryId = node.dataset.entry;
      const hasHeading = node.dataset.heading === 'true';
      const add = (target: PagePlan) => {
        if (!section) { target.profile = true; return; }
        const segment = target.sections.at(-1);
        if (segment?.id === section) segment.entryIds.push(entryId!);
        else target.sections.push({ id: section, entryIds: [entryId!] });
      };
      const needsHeading = (target: PagePlan) => !!section && (hasHeading || target.sections.at(-1)?.id !== section);
      const gap = index ? Math.max(0, rect.top - previousBottom) : 0;
      const size = (target: PagePlan, includeGap: boolean) => rect.height + (includeGap ? gap : 0)
        + (needsHeading(target) && !hasHeading ? headerHeights.get(section!) ?? 0 : 0);
      const currentUsed = (page as PagePlan & { used?: number }).used ?? 0;
      const blockSize = size(page, currentUsed > 0);
      if (currentUsed > 0 && (page.oversized || currentUsed + blockSize > capacity)) {
        page = { profile: false, sections: [] };
        pages.push(page);
      }
      const used = (page as PagePlan & { used?: number }).used ?? 0;
      const placedSize = size(page, used > 0);
      if (placedSize > capacity) page.oversized = true;
      (page as PagePlan & { used?: number }).used = used + placedSize;
      add(page);
      previousBottom = rect.bottom;
    }
    for (const page of pages) delete (page as PagePlan & { used?: number }).used;
    setPageState(current => current?.key === pageKey && samePagePlan(current.pages, pages)
      ? current : { key: pageKey, pages });
  }, [pageKey, paginated]);

  if (!paginated) {
    const content = renderContinuous();
    return editing ? <SortableRoot>{content}</SortableRoot> : content;
  }

  const measure = <article ref={measureRef} className={`${articleClass} resume-measure`} style={style}
    aria-hidden="true" data-template={variant}>
    <div data-page-block>{profileHeader}</div>
    {order.map(id => {
      const items = sectionItems(id);
      return <section key={id} className={sectionClass(id)}>
        <div data-page-block data-section={id} data-entry={items[0]?.id} data-heading="true">
          {sectionHeading(id)}
          {items[0] && <div data-page-entry>{renderEntry(id, items[0])}</div>}
        </div>
        {items.slice(1).map(item => <div key={item.id} data-page-block data-section={id} data-entry={item.id}>
          {renderEntry(id, item)}
        </div>)}
      </section>;
    })}
  </article>;
  // Keep the previous page plan mounted while the next layout measurement runs.
  // This preserves focused inline editors as their values change.
  const pages = pageState?.pages ?? [];
  const renderPageSections = (page: PagePlan, pageIndex: number) => editing
    ? <SortableList ids={page.sections.map(section => section.id)} enabled kind="section-sortable" group="sections:pages"
      sortableId={id => `section:pages:${id}:${pageIndex}`} label={id => sectionTitle(value, id)}
      onMove={(from, to) => onUpdate(config => {
        const all = sectionOrder(config);
        return { ...config, sectionOrder: moveItem(all, all.indexOf(from), all.indexOf(to)) };
      })}>
      {id => renderSection(id, page.sections.find(section => section.id === id)?.entryIds)}
    </SortableList>
    : page.sections.map(section => renderSection(section.id, section.entryIds));
  const renderedPages = pages.length > 0 && <div className="resume-pages" aria-label="A4 简历预览">
    {pages.map((page, index) => <article key={index} className={`${articleClass} resume-page ${page.oversized ? 'is-oversized' : ''}`} style={style}
      aria-label={`简历第 ${index + 1} 页`} data-template={variant}>
      {page.profile && profileHeader}
      {renderPageSections(page, index)}
    </article>)}
  </div>;
  return <>{measure}{renderedPages && (editing ? <SortableRoot>{renderedPages}</SortableRoot> : renderedPages)}</>;
}
