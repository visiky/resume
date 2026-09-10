import { useEffect, useRef, useState } from 'react';
import { Copy, Download, FileDown, History, MoreHorizontal, Redo2, RotateCcw, Undo2, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { copyToClipboard } from '@/lib/export';
import { getExportPayload, UnsupportedSchemaVersionError } from '@/lib/normalize';
import { ImportFileTooLargeError, parseResumeFile } from '@/lib/import-resume';
import type { DraftRecord } from '@/lib/draft';
import type { ResumeConfig, ThemeConfig } from '@/types/resume';

export function ActionBar({ config, theme, onImport, onReset, editing, canUndo, canRedo, onUndo, onRedo, historyEntries, onRestoreHistory, onExportJson }: {
  config: ResumeConfig; theme: ThemeConfig; onImport: (raw: unknown) => void; onReset: () => void; editing: boolean;
  canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void;
  historyEntries: DraftRecord[]; onRestoreHistory: (entry: DraftRecord) => void; onExportJson: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const moreMenuRef = useRef<HTMLDetailsElement>(null);
  const historyDialogRef = useRef<HTMLDialogElement>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  useEffect(() => {
    const closeMoreMenuOnOutside = (event: PointerEvent) => {
      const menu = moreMenuRef.current;
      if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) menu.open = false;
    };
    const closeMoreMenuOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && moreMenuRef.current?.open) {
        event.preventDefault();
        closeMoreMenu(true);
      }
    };
    document.addEventListener('pointerdown', closeMoreMenuOnOutside);
    document.addEventListener('keydown', closeMoreMenuOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeMoreMenuOnOutside);
      document.removeEventListener('keydown', closeMoreMenuOnEscape);
    };
  }, []);
  useEffect(() => {
    const dialog = historyDialogRef.current;
    if (!dialog) return;
    if (historyOpen && !dialog.open) {
      dialog.showModal();
      dialog.querySelector<HTMLElement>('button')?.focus();
    }
    if (!historyOpen && dialog.open) dialog.close();
  }, [historyOpen]);
  const closeHistory = () => {
    setHistoryOpen(false);
    window.requestAnimationFrame(() => moreMenuRef.current?.querySelector<HTMLElement>(':scope > summary')?.focus());
  };
  const closeMoreMenu = (restoreFocus = false) => {
    const menu = moreMenuRef.current;
    if (!menu) return;
    menu.open = false;
    if (restoreFocus) menu.querySelector<HTMLElement>(':scope > summary')?.focus();
  };
  const payload = () => getExportPayload(config, theme);
  return <div className="action-bar no-print">
    {editing && <>
      <button type="button" className="icon-button" aria-label="撤销" title="撤销" disabled={!canUndo} onClick={onUndo}><Undo2 size={17} /></button>
      <button type="button" className="icon-button" aria-label="重做" title="重做" disabled={!canRedo} onClick={onRedo}><Redo2 size={17} /></button>
      <button type="button" className="icon-button" aria-label="导入 JSON" title="导入 JSON" onClick={() => fileRef.current?.click()}><Upload size={17} /></button>
      <button type="button" className="icon-button" aria-label="导出 JSON" title="导出 JSON" onClick={onExportJson}><Download size={17} /></button>
      <details ref={moreMenuRef} className="more-menu"><summary aria-label="更多操作" title="更多操作"><MoreHorizontal size={18} /></summary><div>
        <button type="button" onClick={async () => { closeMoreMenu(true); toast(await copyToClipboard(payload()) ? '已复制配置' : '复制失败'); }}><Copy size={14} />复制配置</button>
        <button type="button" disabled={!historyEntries.length} onClick={() => { closeMoreMenu(true); setHistoryOpen(true); }}><History size={14} />保存历史{historyEntries.length ? `（${historyEntries.length}）` : ''}</button>
        <button type="button" onClick={() => { closeMoreMenu(true); onReset(); }}><RotateCcw size={14} />恢复默认内容</button>
      </div></details>
    </>}
    <button type="button" className="primary-button" aria-label="导出 PDF" title="导出 PDF" onClick={() => window.print()}><FileDown size={16} /><span>导出 PDF</span></button>
    <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" aria-label="导入简历文件" onChange={async e => {
      const file = e.target.files?.[0]; e.target.value = '';
      if (!file) return;
      try {
        const raw = await parseResumeFile(file);
        if (!window.confirm('导入将替换当前简历，是否继续？')) return;
        onImport(raw); toast.success('已导入简历');
      } catch (error) {
        if (error instanceof ImportFileTooLargeError) toast.error('配置文件超过 5 MiB，当前简历未更改');
        else if (error instanceof UnsupportedSchemaVersionError) toast.error('配置版本过新，请升级应用后再导入');
        else toast.error('配置文件无效，当前简历未更改');
      }
    }} />
    <dialog ref={historyDialogRef} className="history-dialog" aria-labelledby="history-dialog-title" onClose={closeHistory} onClick={event => { if (event.target === event.currentTarget) closeHistory(); }}>
      <div className="history-dialog-header"><div><h2 id="history-dialog-title">保存历史</h2><p>最近的有效版本</p></div><button type="button" className="icon-button" aria-label="关闭保存历史" title="关闭" onClick={closeHistory}><X size={17} /></button></div>
      <div className="history-list">
        {historyEntries.length ? historyEntries.map(entry => {
          const date = entry.updatedAt ? new Date(entry.updatedAt) : undefined;
          const timestamp = date && !Number.isNaN(date.valueOf()) ? new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' }).format(date) : '时间未知';
          return <div className="history-entry" key={`${entry.revision}-${entry.updatedAt}`}>
            <div className="history-entry-info"><strong>第 {entry.revision} 版</strong><span>{timestamp}</span><span>{entry.config.profile?.name || '未命名简历'}</span></div>
            <button type="button" className="text-button" onClick={() => { closeHistory(); onRestoreHistory(entry); }}>恢复</button>
          </div>;
        }) : <p className="history-empty">还没有可恢复的历史版本</p>}
      </div>
    </dialog>
  </div>;
}
