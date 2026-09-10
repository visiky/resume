import { useRef, useState } from 'react';
import { Check, Eye, EyeOff, LayoutTemplate, Plus, SlidersHorizontal, TextCursorInput, Trash2, UserRound } from 'lucide-react';
import { Field } from './field';
import { SortableList } from './sortable-list';
import { MODULE_FIELDS } from '@/data/modules';
import { resolveTemplate, sectionColumn, TEMPLATES } from '@/data/templates';
import { addEntry, entries, fieldText, isBuiltin, moveItem, newId, sectionFields, sectionHidden, sectionOrder, sectionTitle, setEntries, setSectionHidden, setSectionTitle, updateEntry, type ConfigUpdate } from '@/lib/resume-model';
import type { ResumeConfig, ThemeConfig } from '@/types/resume';

type Props = {
  config: ResumeConfig; theme: ThemeConfig; selected: string;
  panel: 'templates' | 'content' | 'design';
  onPanelChange: (panel: 'templates' | 'content' | 'design') => void;
  onSelect: (id: string) => void; onUpdate: ConfigUpdate; onThemeChange: (theme: ThemeConfig) => void;
};
export function EditorSidebar({ config, theme, selected, panel: tab, onPanelChange: setTab, onSelect, onUpdate, onThemeChange }: Props) {
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [type, setType] = useState<'text' | 'list'>('list');
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const order = sectionOrder(config);
  const current = config.customSections?.find(s => s.id === selected);
  const single = selected === 'aboutme' || current?.type === 'text';
  const tabs = [
    { id: 'templates', label: '模板', icon: <LayoutTemplate size={15} /> },
    { id: 'content', label: '内容', icon: <TextCursorInput size={15} /> },
    { id: 'design', label: '外观', icon: <SlidersHorizontal size={15} /> },
  ] as const;
  const focusTab = (index: number) => {
    const next = (index + tabs.length) % tabs.length;
    setTab(tabs[next].id);
    tabRefs.current[next]?.focus();
  };
  const removeSection = (id: string) => {
    if (!window.confirm(`删除“${sectionTitle(config, id)}”及其内容？`)) return;
    onUpdate(c => isBuiltin(id) ? setSectionHidden(setEntries(c, id, []), id, true)
      : { ...c, customSections: c.customSections?.filter(s => s.id !== id), sectionOrder: sectionOrder(c).filter(key => key !== id) });
    if (selected === id) onSelect('profile');
  };
  return <aside className="editor-sidebar no-print" aria-label="简历设置">
    <div className="sidebar-tabs" role="tablist" aria-label="设置分类">
      {tabs.map((item, index) => <button key={item.id} ref={node => { tabRefs.current[index] = node; }} type="button" role="tab"
        id={`settings-tab-${item.id}`} aria-selected={tab === item.id} aria-controls={`settings-panel-${item.id}`}
        tabIndex={tab === item.id ? 0 : -1}
        onClick={() => setTab(item.id)} onKeyDown={event => {
          if (event.key === 'ArrowRight' || event.key === 'ArrowDown') { event.preventDefault(); focusTab(index + 1); }
          else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') { event.preventDefault(); focusTab(index - 1); }
          else if (event.key === 'Home') { event.preventDefault(); focusTab(0); }
          else if (event.key === 'End') { event.preventDefault(); focusTab(tabs.length - 1); }
        }}>{item.icon}{item.label}</button>)}
    </div>
    <div className="sidebar-scroll" role="tabpanel" id={`settings-panel-${tab}`} aria-labelledby={`settings-tab-${tab}`} tabIndex={0}>
      {tab === 'templates' ? <div className="sidebar-group templates-group">
        <div className="group-heading"><h2>简历模板</h2><span className="template-count">03</span></div>
        <div className="template-options">
          {TEMPLATES.map(template => <button key={template.id} type="button"
            className={`template-option ${resolveTemplate(config.template) === template.id ? 'active' : ''}`}
            aria-label={`使用${template.name}`} aria-pressed={resolveTemplate(config.template) === template.id}
            onClick={() => onUpdate(config => ({ ...config, template: template.id }))}>
            <img src={`/templates/${template.id}.png`} alt={`${template.name}版式预览`} width={88} height={124} />
            <span className="template-option-text"><span className="template-number">{template.label}</span><strong>{template.name}</strong></span>
            {resolveTemplate(config.template) === template.id && <span className="template-check"><Check size={13} /></span>}
          </button>)}
        </div>
      </div> : tab === 'design' ? <div className="sidebar-group">
        <h2>页面样式</h2>
        {([{ key: 'color', label: '主题色' }, { key: 'tagColor', label: '强调色' }] as const).map(({ key, label }) => <div className="color-setting" key={key}>
          <label htmlFor={`theme-${key}`}>{label}</label>
          <input type="color" id={`theme-${key}`} value={theme[key].length === 4 ? '#' + theme[key].slice(1).split('').map(x => x + x).join('') : theme[key]} onChange={e => onThemeChange({ ...theme, [key]: e.target.value })} />
          <span>{theme[key]}</span>
        </div>)}
        <div className="theme-swatches">
          {['#2f5785', '#16766b', '#333333', '#a23b50'].map(color => <button type="button" key={color} aria-label={`主题色 ${color}`} title={`主题色 ${color}`} style={{ background: color }} aria-pressed={theme.color === color} onClick={() => onThemeChange({ ...theme, color })} />)}
        </div>
        <h2>头像</h2>
        <div className="field-stack">{MODULE_FIELDS.avatar.map(field => <Field key={field.attributeId} field={field}
          value={config.avatar?.[field.attributeId as keyof NonNullable<ResumeConfig['avatar']>]}
          onChange={v => onUpdate(c => ({ ...c, avatar: { ...c.avatar, [field.attributeId]: v, ...(field.attributeId === 'src' && v ? { hidden: false } : {}) } }))} />)}</div>
      </div> : <>
        <div className="sidebar-group structure-group">
          <div className="group-heading"><h2>简历结构</h2><button type="button" className="icon-button" title="添加区块" aria-label="添加区块" onClick={() => setAdding(!adding)}><Plus size={16} /></button></div>
          <button type="button" className={`profile-nav ${selected === 'profile' ? 'active' : ''}`} aria-current={selected === 'profile' ? 'page' : undefined} onClick={() => onSelect('profile')}><UserRound size={15} />个人信息</button>
          <SortableList ids={order} enabled label={id => `侧栏${sectionTitle(config, id)}`} kind="nav-sortable"
            onMove={(from, to) => onUpdate(c => { const all = sectionOrder(c); return { ...c, sectionOrder: moveItem(all, all.indexOf(from), all.indexOf(to)) }; })}>
            {id => <div className={`section-nav ${selected === id ? 'active' : ''} ${sectionHidden(config, id) ? 'is-hidden' : ''}`}>
              <button type="button" className="section-nav-label" aria-current={selected === id ? 'page' : undefined} onClick={() => onSelect(id)}>{sectionTitle(config, id)}</button>
              <button type="button" className="icon-button" title={sectionHidden(config, id) ? '显示区块' : '隐藏区块'} aria-label={`${sectionHidden(config, id) ? '显示' : '隐藏'}${sectionTitle(config, id)}`}
                onClick={() => onUpdate(c => setSectionHidden(c, id, !sectionHidden(c, id)))}>{sectionHidden(config, id) ? <EyeOff size={14} /> : <Eye size={14} />}</button>
              <button type="button" className="icon-button danger" title="删除区块" aria-label={`删除${sectionTitle(config, id)}`} onClick={() => removeSection(id)}><Trash2 size={14} /></button>
            </div>}
          </SortableList>
          {adding && <form className="add-section-form" onSubmit={e => {
            e.preventDefault();
            if (!title.trim()) return;
            const id = `custom-${newId()}`;
            const itemId = newId();
            onUpdate(c => ({ ...c, customSections: [...(c.customSections ?? []), { id, title: title.trim(), type, items: [{ id: itemId, title: '', content: '' }] }], sectionOrder: [...sectionOrder(c), id] }));
            onSelect(id); setAdding(false); setTitle('');
          }}>
            <label htmlFor="new-section-title">区块名称</label><input id="new-section-title" value={title} onChange={e => setTitle(e.target.value)} required autoFocus />
            <label htmlFor="new-section-type">内容类型</label><select id="new-section-type" value={type} onChange={e => setType(e.target.value as typeof type)}><option value="list">多条目列表</option><option value="text">文本段落</option></select>
            <button className="primary-button" type="submit"><Plus size={14} />添加区块</button>
          </form>}
        </div>
        {selected && <div className="sidebar-group detail-group" key={selected}>
          <h2>{selected === 'profile' ? '个人信息' : sectionTitle(config, selected)}</h2>
          {selected === 'profile' ? <div className="field-stack">{MODULE_FIELDS.profile.map(field => <Field key={field.attributeId} field={field}
            value={config.profile?.[field.attributeId as keyof NonNullable<ResumeConfig['profile']>]}
            onChange={v => onUpdate(c => ({ ...c, profile: { name: '', ...c.profile, [field.attributeId]: v } }))} />)}</div> : <>
            <Field field={{ type: 'input', attributeId: 'section-title', displayName: '区块名称' }} value={sectionTitle(config, selected)} onChange={v => onUpdate(c => setSectionTitle(c, selected, String(v)))} />
            {resolveTemplate(config.template) === 'template1' && <div className="column-setting">
              <label htmlFor="section-column">所在栏</label>
              <select id="section-column" value={sectionColumn(config, selected)} onChange={event => {
                const column = event.target.value as 'sidebar' | 'main';
                onUpdate(config => ({ ...config, sectionColumns: { ...config.sectionColumns, [selected]: column } }));
              }}><option value="sidebar">左栏</option><option value="main">正文</option></select>
            </div>}
            {entries(config, selected).map((item, index) => <details key={item.id} className="entry-details" open={single || undefined}>
              <summary>{fieldText(item[sectionFields(config, selected).find(f => ['school', 'company_name', 'project_name', 'skill_name', 'award_info', 'work_name', 'title'].includes(f.attributeId))?.attributeId ?? '']) || `条目 ${index + 1}`}</summary>
              <div className="field-stack">{sectionFields(config, selected).map(field => <Field key={field.attributeId} field={field} value={item[field.attributeId]} onChange={v => onUpdate(c => updateEntry(c, selected, item.id, field.attributeId, v))} />)}</div>
              {!single && <button type="button" className="text-button danger" onClick={() => { if (window.confirm('删除这条内容？')) onUpdate(c => setEntries(c, selected, entries(c, selected).filter(x => x.id !== item.id))); }}><Trash2 size={13} />删除条目</button>}
            </details>)}
            {!single && <button type="button" className="text-button" onClick={() => onUpdate(c => addEntry(c, selected))}><Plus size={14} />添加条目</button>}
          </>}
        </div>}
      </>}
    </div>
  </aside>;
}
