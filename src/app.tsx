import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { toast } from 'sonner';
import { ActionBar } from '@/components/editor/action-bar';
import { EditorSidebar } from '@/components/editor/editor-sheet';
import { Header } from '@/components/layout/header';
import { Resume } from '@/components/Resume';
import { templateName } from '@/data/templates';
import { Toaster } from '@/components/ui/sonner';
import { DEFAULT_RESUME } from '@/data/default-resume';
import { getDevice } from '@/lib/device';
import { getWindowQuery, setQueryParam, type ResumeMode } from '@/lib/query';
import { loadResume } from '@/lib/load-resume';
import { normalizeLoadedData } from '@/lib/normalize';
import { decompressShare } from '@/lib/share';
import { DRAFT_KEY, readDraft, saveDraft } from '@/lib/draft';
import type { ConfigUpdate } from '@/lib/resume-model';
import { DEFAULT_THEME, type ResumeConfig, type ThemeConfig } from '@/types/resume';

const AUTO_SAVE_DELAY = 300;

export function App() {
  const query = useMemo(() => getWindowQuery(), []);
  const [config, setConfig] = useState<ResumeConfig>();
  const [theme, setTheme] = useState<ThemeConfig>(DEFAULT_THEME);
  const [mode, setMode] = useState(query.mode);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState(query.data ? '分享简历' : '本地草稿');
  const [selected, setSelected] = useState('');
  const [panel, setPanel] = useState<'templates' | 'content' | 'design'>('templates');
  const [mobile, setMobile] = useState(() => getDevice() === 'mobile' || window.innerWidth < 768);
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth >= 1180);
  const latestDraft = useRef<{ config?: ResumeConfig; theme: ThemeConfig }>({ theme: DEFAULT_THEME });
  const saveTimer = useRef<number>();
  const savePending = useRef(false);
  const draftConflict = useRef(false);
  const shareDataPresent = useRef(Boolean(query.data));
  const editing = mode === 'edit' && !mobile;
  latestDraft.current = { config, theme };

  const flushDraft = useCallback((announce = true) => {
    if (saveTimer.current !== undefined) {
      window.clearTimeout(saveTimer.current);
      saveTimer.current = undefined;
    }
    if (!savePending.current || !latestDraft.current.config) return;
    try {
      saveDraft(window.localStorage, latestDraft.current.config, latestDraft.current.theme);
      savePending.current = false;
      setDirty(false);
      if (announce) setStatus('已自动保存');
    } catch {
      if (announce) setStatus('保存失败，请导出 JSON');
    }
  }, []);

  useEffect(() => {
    const commitBeforePrint = () => {
      flushSync(() => {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      });
      flushDraft();
    };
    const commitBeforeHide = () => flushDraft(false);
    const commitWhenHidden = () => {
      if (document.visibilityState === 'hidden') flushDraft();
    };
    window.addEventListener('beforeprint', commitBeforePrint);
    window.addEventListener('pagehide', commitBeforeHide);
    document.addEventListener('visibilitychange', commitWhenHidden);
    return () => {
      window.removeEventListener('beforeprint', commitBeforePrint);
      window.removeEventListener('pagehide', commitBeforeHide);
      document.removeEventListener('visibilitychange', commitWhenHidden);
    };
  }, [flushDraft]);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 767px)');
    const change = () => setMobile(media.matches || getDevice() === 'mobile');
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function initialize() {
      try {
        if (!query.data) {
          try {
            const draft = readDraft(window.localStorage);
            if (draft) {
              if (!cancelled) { setConfig(draft.config); setTheme(draft.theme ?? DEFAULT_THEME); setStatus('已恢复草稿'); }
              return;
            }
          } catch {
            if (!cancelled) toast.error('本地草稿无法读取，已载入示例；可导入 JSON 恢复');
          }
        }
        const result = await loadResume(query, { defaultResume: DEFAULT_RESUME, decompress: decompressShare });
        if (!cancelled) { setConfig(normalizeLoadedData(result.config).config); setTheme(result.theme ?? DEFAULT_THEME); }
      } catch { if (!cancelled) setError(true); }
      finally { if (!cancelled) setLoading(false); }
    }
    void initialize();
    return () => { cancelled = true; };
  }, [query]);

  useEffect(() => {
    const syncDraft = (event: StorageEvent) => {
      if (event.key !== DRAFT_KEY || !event.newValue) return;
      if (savePending.current) {
        if (saveTimer.current !== undefined) {
          window.clearTimeout(saveTimer.current);
          saveTimer.current = undefined;
        }
        savePending.current = false;
        draftConflict.current = true;
        setStatus('草稿冲突：另一标签页已有更新，请导出当前内容或刷新');
        return;
      }
      try {
        const draft = readDraft(window.localStorage);
        if (!draft) return;
        setConfig(draft.config);
        setTheme(draft.theme ?? DEFAULT_THEME);
        setDirty(false);
        setStatus('已同步另一标签页的草稿');
      } catch {
        toast.error('另一标签页的草稿无法读取，当前内容未更改');
      }
    };
    window.addEventListener('storage', syncDraft);
    return () => window.removeEventListener('storage', syncDraft);
  }, []);

  useEffect(() => {
    // Reading a share never overwrites the visitor's local draft.
    if (!dirty || !config || draftConflict.current) return;
    savePending.current = true;
    setStatus('有未保存更改');
    if (saveTimer.current !== undefined) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => flushDraft(), AUTO_SAVE_DELAY);
    return () => {
      if (saveTimer.current !== undefined) {
        window.clearTimeout(saveTimer.current);
        saveTimer.current = undefined;
      }
    };
  }, [config, theme, dirty, flushDraft]);

  const markChanged = useCallback(() => {
    if (shareDataPresent.current) {
      setQueryParam('data', undefined);
      shareDataPresent.current = false;
    }
    if (draftConflict.current) {
      setStatus('草稿冲突：另一标签页已有更新，请导出当前内容或刷新');
      return;
    }
    savePending.current = true;
    setStatus('有未保存更改');
    setDirty(true);
  }, []);
  const onUpdate = useCallback<ConfigUpdate>(update => {
    setConfig(current => current ? update(current) : current);
    markChanged();
  }, [markChanged]);
  const onThemeChange = (next: ThemeConfig) => { setTheme(next); markChanged(); };
  const replace = (raw: unknown) => {
    const next = normalizeLoadedData(raw);
    setConfig(next.config); setTheme(next.theme ?? DEFAULT_THEME); setSelected(''); setError(false);
    markChanged();
  };
  const reset = () => {
    if (window.confirm('恢复默认内容会替换当前简历和本地草稿，是否继续？')) replace(DEFAULT_RESUME);
  };
  const onModeChange = (next: ResumeMode) => { setMode(next); setQueryParam('mode', next); };

  return <div className={`app-shell ${editing ? 'editing-mode' : 'reading-mode'}`}>
    <Toaster />
    <Header mode={mode} onModeChange={onModeChange} mobile={mobile} status={status} sidebarOpen={sidebarOpen} onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}>
      {config && <ActionBar config={config} theme={theme} onImport={replace} onReset={reset} editing={editing} />}
    </Header>
    {loading && <main className="state-screen" role="status">加载中...</main>}
    {error && <main className="state-screen"><h1>无法打开简历</h1><p>分享链接无效或内容已损坏。</p><button type="button" className="primary-button" onClick={() => { replace(DEFAULT_RESUME); onModeChange('edit'); }}>进入编辑</button></main>}
    {config && !loading && !error && <div className={`workspace ${editing && sidebarOpen ? 'with-sidebar' : ''}`}>
      {editing && sidebarOpen && <EditorSidebar config={config} theme={theme} selected={selected}
        panel={panel} onPanelChange={next => { setPanel(next); if (next !== 'content') setSelected(''); }}
        onSelect={setSelected} onUpdate={onUpdate} onThemeChange={onThemeChange} />}
      <main className="canvas-stage" onMouseDown={event => {
        if (event.target === event.currentTarget) setSelected('');
      }} onKeyDown={event => {
        if (event.key === 'Escape' && !(event.target instanceof HTMLInputElement) && !(event.target instanceof HTMLTextAreaElement)) setSelected('');
      }}>
        <div className="canvas-meta no-print"><span>{templateName(config.template)}</span><span>A4 <span className="paper-dimensions">/ 210 × 297 mm</span></span></div>
        <Resume value={config} theme={theme} editing={editing} onUpdate={onUpdate} selected={selected}
          onSelect={editing ? id => { setSelected(id); setPanel('content'); } : undefined} />
      </main>
    </div>}
  </div>;
}
