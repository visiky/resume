import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Eye, Pencil } from 'lucide-react';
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
import { getExportPayload, normalizeLoadedData } from '@/lib/normalize';
import { DRAFT_KEY, readDraftHistory, readDraftInfo, readRecoveryPoint, saveDraft, type DraftRecord } from '@/lib/draft';
import { exportDataToLocal } from '@/lib/export';
import type { ConfigUpdate } from '@/lib/resume-model';
import { DEFAULT_THEME, type ResumeConfig, type ThemeConfig } from '@/types/resume';

const AUTO_SAVE_DELAY = 300;
const HISTORY_GROUP_DELAY = 650;
const MAX_HISTORY = 50;

function formatDraftTimestamp(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return '';
  return new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

type DraftSnapshot = {
  config: ResumeConfig;
  theme: ThemeConfig;
};

type HistoryState = {
  past: DraftSnapshot[];
  future: DraftSnapshot[];
  groupActive: boolean;
  groupTimer?: number;
};

function cloneSnapshot(snapshot: DraftSnapshot): DraftSnapshot {
  if (typeof structuredClone === 'function') return structuredClone(snapshot);
  return JSON.parse(JSON.stringify(snapshot)) as DraftSnapshot;
}

export function App() {
  const query = useMemo(() => getWindowQuery(), []);
  const [config, setConfig] = useState<ResumeConfig>();
  const [theme, setTheme] = useState<ThemeConfig>(DEFAULT_THEME);
  const [mode, setMode] = useState(query.mode);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState('本地草稿');
  const [recovery, setRecovery] = useState<DraftSnapshot>();
  const [draftMeta, setDraftMeta] = useState<{ revision: number; updatedAt: string }>();
  const [conflictMeta, setConflictMeta] = useState<{ revision: number; updatedAt: string }>();
  const [draftHistory, setDraftHistory] = useState<DraftRecord[]>([]);
  const [selected, setSelected] = useState('');
  const [panel, setPanel] = useState<'templates' | 'content' | 'design'>('templates');
  const [mobile, setMobile] = useState(() => getDevice() === 'mobile' || window.innerWidth < 768);
  const [compactLayout, setCompactLayout] = useState(() => window.innerWidth < 1180);
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth >= 1180);
  const latestDraft = useRef<{ config?: ResumeConfig; theme: ThemeConfig }>({ theme: DEFAULT_THEME });
  const saveTimer = useRef<number>();
  const savePending = useRef(false);
  const draftConflict = useRef(false);
  const history = useRef<HistoryState>({ past: [], future: [], groupActive: false });
  const [historyVersion, setHistoryVersion] = useState(0);
  const editing = mode === 'edit';
  latestDraft.current = { config, theme };

  const clearHistoryGroup = useCallback(() => {
    const state = history.current;
    if (state.groupTimer !== undefined) {
      window.clearTimeout(state.groupTimer);
      state.groupTimer = undefined;
    }
    state.groupActive = false;
  }, []);

  const clearHistory = useCallback(() => {
    clearHistoryGroup();
    history.current.past = [];
    history.current.future = [];
    setHistoryVersion(version => version + 1);
  }, [clearHistoryGroup]);

  const recordHistory = useCallback(() => {
    const current = latestDraft.current.config;
    if (!current || draftConflict.current) return;
    const state = history.current;
    if (!state.groupActive) {
      state.past.push(cloneSnapshot({ config: current, theme: latestDraft.current.theme }));
      if (state.past.length > MAX_HISTORY) state.past.shift();
    }
    state.future = [];
    state.groupActive = true;
    if (state.groupTimer !== undefined) window.clearTimeout(state.groupTimer);
    state.groupTimer = window.setTimeout(() => {
      state.groupActive = false;
      state.groupTimer = undefined;
    }, HISTORY_GROUP_DELAY);
    setHistoryVersion(version => version + 1);
  }, []);

  useEffect(() => () => clearHistoryGroup(), [clearHistoryGroup]);

  const flushDraft = useCallback((announce = true) => {
    if (saveTimer.current !== undefined) {
      window.clearTimeout(saveTimer.current);
      saveTimer.current = undefined;
    }
    if (!savePending.current || !latestDraft.current.config) return;
    try {
      const meta = saveDraft(window.localStorage, latestDraft.current.config, latestDraft.current.theme);
      savePending.current = false;
      setDirty(false);
      setDraftMeta(meta);
      setDraftHistory(readDraftHistory(window.localStorage));
      if (announce) setStatus('已自动保存');
    } catch {
      if (announce) setStatus('保存失败，请导出 JSON');
    }
  }, []);

  useEffect(() => {
    const commitActiveField = () => {
      flushSync(() => {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      });
    };
    const commitBeforePrint = () => {
      commitActiveField();
      flushDraft();
    };
    const commitBeforeHide = () => {
      commitActiveField();
      flushDraft(false);
    };
    const commitWhenHidden = () => {
      if (document.visibilityState === 'hidden') {
        commitActiveField();
        flushDraft();
      }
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
    const media = window.matchMedia('(max-width: 1179px)');
    const syncCompactLayout = () => {
      setCompactLayout(media.matches);
      if (media.matches) setSidebarOpen(false);
    };
    syncCompactLayout();
    media.addEventListener('change', syncCompactLayout);
    return () => media.removeEventListener('change', syncCompactLayout);
  }, []);

  useEffect(() => {
    if (!editing || !compactLayout || !sidebarOpen) return;
    const getFocusables = () => [...document.querySelectorAll<HTMLElement>(
      '.sidebar-backdrop, .editor-sidebar button:not([disabled]):not([tabindex="-1"]), .editor-sidebar input:not([disabled]), .editor-sidebar select:not([disabled]), .editor-sidebar textarea:not([disabled]), .editor-sidebar [href], .editor-sidebar [tabindex]:not([tabindex="-1"])',
    )].filter(node => node.getClientRects().length > 0 && getComputedStyle(node).visibility !== 'hidden');
    const closeSidebar = () => {
      setSidebarOpen(false);
      document.querySelector<HTMLButtonElement>('.sidebar-toggle')?.focus();
    };
    const focusSidebar = () => {
      const sidebar = document.querySelector<HTMLElement>('.editor-sidebar');
      const target = sidebar?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
        ?? sidebar?.querySelector<HTMLElement>('button, input, select, textarea');
      target?.focus();
    };
    const frame = window.requestAnimationFrame(() => {
      const focusables = getFocusables();
      if (!focusables.includes(document.activeElement as HTMLElement)) focusSidebar();
    });
    const trapFocus = (event: KeyboardEvent) => {
      if (event.key === 'Tab') {
        const focusables = getFocusables();
        if (!focusables.length) return;
        const active = document.activeElement as HTMLElement | null;
        if (!active || !focusables.includes(active)) {
          event.preventDefault();
          focusables[0].focus();
        } else if (event.shiftKey && active === focusables[0]) {
          event.preventDefault();
          focusables[focusables.length - 1].focus();
        } else if (!event.shiftKey && active === focusables[focusables.length - 1]) {
          event.preventDefault();
          focusables[0].focus();
        }
        return;
      }
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement) return;
      closeSidebar();
    };
    window.addEventListener('keydown', trapFocus);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('keydown', trapFocus);
    };
  }, [compactLayout, editing, sidebarOpen]);

  useEffect(() => {
    let cancelled = false;
    async function initialize() {
      try {
        try {
          const draft = readDraftInfo(window.localStorage);
          if (draft) {
            if (!cancelled) {
              setConfig(draft.config); setTheme(draft.theme ?? DEFAULT_THEME); setDraftMeta(draft); setDraftHistory(readDraftHistory(window.localStorage)); setStatus('已恢复草稿');
            }
            return;
          }
        } catch {
          let recoveryPoint: DraftSnapshot | undefined;
          try {
            const saved = readRecoveryPoint(window.localStorage);
            if (saved) recoveryPoint = { config: saved.config, theme: saved.theme ?? DEFAULT_THEME };
          } catch {
            // Keep the example available even when both local draft slots are unusable.
          }
          if (!cancelled) {
            setRecovery(recoveryPoint);
            setStatus(recoveryPoint ? '草稿损坏，可恢复最近保存版本' : '草稿损坏，已载入示例');
            toast.error(recoveryPoint ? '本地草稿无法读取，可恢复最近保存版本' : '本地草稿无法读取，已载入示例；可导入 JSON 恢复');
          }
        }
        if (!cancelled) setConfig(normalizeLoadedData(DEFAULT_RESUME).config);
      } catch { if (!cancelled) setError(true); }
      finally { if (!cancelled) setLoading(false); }
    }
    void initialize();
    return () => { cancelled = true; };
  }, [query]);

  useEffect(() => {
    const syncDraft = (event: StorageEvent) => {
      if (event.key !== DRAFT_KEY || !event.newValue) return;
      if (draftConflict.current) return;
      const activeInlineEditor = document.querySelector<HTMLElement>('.inline-input');
      if (activeInlineEditor) {
        flushSync(() => activeInlineEditor.blur());
      }
      // Opening an inline editor alone does not create a competing draft. Blur it
      // first so actual text changes become pending before deciding whether to sync.
      if (savePending.current) {
        if (saveTimer.current !== undefined) {
          window.clearTimeout(saveTimer.current);
          saveTimer.current = undefined;
        }
        savePending.current = false;
        draftConflict.current = true;
        try {
          const incoming = JSON.parse(event.newValue) as { revision?: unknown; updatedAt?: unknown };
          setConflictMeta({
            revision: typeof incoming.revision === 'number' && Number.isInteger(incoming.revision) && incoming.revision > 0 ? incoming.revision : 1,
            updatedAt: typeof incoming.updatedAt === 'string' ? incoming.updatedAt : '',
          });
        } catch {
          setConflictMeta(undefined);
        }
        setStatus('草稿冲突：另一标签页已有更新，请导出当前内容或刷新');
        return;
      }
      try {
        const draft = readDraftInfo(window.localStorage);
        if (!draft) return;
        setConfig(draft.config);
        setTheme(draft.theme ?? DEFAULT_THEME);
        setDraftMeta(draft);
        setConflictMeta(undefined);
        setDraftHistory(readDraftHistory(window.localStorage));
        clearHistory();
        setSelected('');
        setDirty(false);
        setStatus('已同步另一标签页的草稿');
      } catch {
        toast.error('另一标签页的草稿无法读取，当前内容未更改');
      }
    };
    window.addEventListener('storage', syncDraft);
    return () => window.removeEventListener('storage', syncDraft);
  }, [clearHistory]);

  useEffect(() => {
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
    if (draftConflict.current) {
      setStatus('草稿冲突：另一标签页已有更新，请导出当前内容或刷新');
      return;
    }
    savePending.current = true;
    setStatus('有未保存更改');
    setDirty(true);
  }, []);

  const restoreRecovery = () => {
    if (!recovery) return;
    if (!window.confirm('恢复最近保存版本会替换当前内容，是否继续？')) return;
    const next = cloneSnapshot(recovery);
    setConfig(next.config);
    setTheme(next.theme);
    setRecovery(undefined);
    setSelected('');
    clearHistory();
    markChanged();
    setStatus('已恢复最近保存版本');
  };

  const restoreHistory = useCallback((entry: DraftRecord) => {
    if (!window.confirm(`恢复第 ${entry.revision} 版会替换当前内容，是否继续？`)) return;
    const next = cloneSnapshot({ config: entry.config, theme: entry.theme ?? DEFAULT_THEME });
    recordHistory();
    setConfig(next.config);
    setTheme(next.theme);
    setSelected('');
    markChanged();
    setStatus(`已恢复第 ${entry.revision} 版`);
  }, [markChanged, recordHistory]);

  const undo = useCallback(() => {
    if (draftConflict.current || !latestDraft.current.config) return;
    const state = history.current;
    const previous = state.past.pop();
    if (!previous) return;
    clearHistoryGroup();
    state.future.push(cloneSnapshot({ config: latestDraft.current.config, theme: latestDraft.current.theme }));
    const next = cloneSnapshot(previous);
    latestDraft.current = next;
    setConfig(next.config);
    setTheme(next.theme);
    setSelected('');
    setHistoryVersion(version => version + 1);
    markChanged();
  }, [clearHistoryGroup, markChanged]);

  const redo = useCallback(() => {
    if (draftConflict.current || !latestDraft.current.config) return;
    const state = history.current;
    const nextFuture = state.future.pop();
    if (!nextFuture) return;
    clearHistoryGroup();
    state.past.push(cloneSnapshot({ config: latestDraft.current.config, theme: latestDraft.current.theme }));
    const next = cloneSnapshot(nextFuture);
    latestDraft.current = next;
    setConfig(next.config);
    setTheme(next.theme);
    setSelected('');
    setHistoryVersion(version => version + 1);
    markChanged();
  }, [clearHistoryGroup, markChanged]);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (!editing || event.defaultPrevented || event.isComposing || event.altKey) return;
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement
        || (target instanceof HTMLElement && target.isContentEditable)) return;
      if (!event.ctrlKey && !event.metaKey) return;
      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) {
        event.preventDefault();
        undo();
      } else if ((key === 'z' && event.shiftKey) || (key === 'y' && !event.shiftKey)) {
        event.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [editing, redo, undo]);

  const onUpdate = useCallback<ConfigUpdate>(update => {
    recordHistory();
    setConfig(current => current ? update(current) : current);
    markChanged();
  }, [markChanged, recordHistory]);
  const onThemeChange = (next: ThemeConfig) => { recordHistory(); setTheme(next); markChanged(); };
  const replace = (raw: unknown) => {
    const next = normalizeLoadedData(raw);
    recordHistory();
    setConfig(next.config); setTheme(next.theme ?? DEFAULT_THEME); setSelected(''); setError(false);
    markChanged();
  };
  const reset = () => {
    if (window.confirm('恢复默认内容会替换当前简历和本地草稿，是否继续？')) replace(DEFAULT_RESUME);
  };
  const onModeChange = (next: ResumeMode) => {
    setMode(next);
    setQueryParam('mode', next);
    if (next === 'edit' && window.innerWidth >= 1180) setSidebarOpen(true);
  };
  const exportCurrent = useCallback(() => {
    // Commit a field that is still being edited before reading the backup payload.
    flushSync(() => {
      const active = document.activeElement;
      if (active instanceof HTMLElement && active.matches('.inline-input')) active.blur();
    });
    const current = latestDraft.current.config;
    if (!current) return;
    exportDataToLocal(getExportPayload(current, latestDraft.current.theme), 'resume.json');
    toast.success('JSON 已下载');
  }, []);
  const canUndo = useMemo(() => history.current.past.length > 0, [historyVersion]);
  const canRedo = useMemo(() => history.current.future.length > 0, [historyVersion]);

  return <div className={`app-shell ${editing ? 'editing-mode' : 'reading-mode'}`}>
    <Toaster />
    <Header mode={mode} onModeChange={onModeChange} mobile={mobile} status={status} revision={draftMeta?.revision} sidebarOpen={sidebarOpen} onToggleSidebar={() => setSidebarOpen(!sidebarOpen)} onRetrySave={() => flushDraft()}>
      {config && <ActionBar config={config} theme={theme} onImport={replace} onReset={reset} editing={editing}
        canUndo={canUndo} canRedo={canRedo} historyEntries={draftHistory} onRestoreHistory={restoreHistory}
        onUndo={undo} onRedo={redo} onExportJson={exportCurrent} />}
    </Header>
    {recovery && <div className="recovery-banner no-print" role="alert">
      <span>本地草稿无法读取，当前显示示例内容。</span>
      <button type="button" className="text-button" onClick={restoreRecovery}>恢复最近保存版本</button>
    </div>}
    {status.includes('草稿冲突') && <div className="conflict-banner no-print" role="alert">
      <span>另一标签页已保存第 {conflictMeta?.revision ?? '?'} 版{formatDraftTimestamp(conflictMeta?.updatedAt) ? `（${formatDraftTimestamp(conflictMeta?.updatedAt)}）` : ''}，当前内容暂停自动保存。</span>
      <button type="button" className="text-button" onClick={exportCurrent}>导出当前 JSON</button>
      <button type="button" className="text-button" onClick={() => {
        if (window.confirm('刷新后将载入另一标签页的版本，当前未保存内容请先导出 JSON。是否继续？')) window.location.reload();
      }}>刷新并载入最新版本</button>
    </div>}
    {mobile && !sidebarOpen && <button type="button" className="mobile-mode-toggle no-print" aria-label={editing ? '切换到预览' : '切换到编辑'} title={editing ? '切换到预览' : '切换到编辑'} onClick={() => onModeChange(editing ? 'read' : 'edit')}>
      {editing ? <Eye size={19} /> : <Pencil size={18} />}
    </button>}
    {editing && compactLayout && sidebarOpen && <button type="button" className="sidebar-backdrop no-print" aria-label="关闭设置" onClick={() => {
      setSidebarOpen(false);
      document.querySelector<HTMLButtonElement>('.sidebar-toggle')?.focus();
    }} />}
    {loading && <main className="state-screen" role="status">加载中...</main>}
    {error && <main className="state-screen"><h1>无法打开简历</h1><p>本地草稿无法读取，请点击“进入编辑”恢复默认内容。</p><button type="button" className="primary-button" onClick={() => { replace(DEFAULT_RESUME); onModeChange('edit'); }}>进入编辑</button></main>}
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
