import type { ReactNode } from 'react';
import { FileText, PanelLeftClose, PanelLeftOpen, RotateCw } from 'lucide-react';
import type { ResumeMode } from '@/lib/query';

export function Header({ mode, onModeChange, mobile, status, revision, sidebarOpen, onToggleSidebar, onRetrySave, children }: {
  mode: ResumeMode; onModeChange: (mode: ResumeMode) => void; mobile: boolean; status: string;
  revision?: number; sidebarOpen: boolean; onToggleSidebar: () => void; onRetrySave?: () => void; children?: ReactNode;
}) {
  const saveError = status.includes('失败') || status.includes('冲突');
  const saveFailed = status.includes('失败');
  const savePending = status === '有未保存更改';
  const saveSuccess = status === '已自动保存' || status === '已恢复草稿' || status === '已同步另一标签页的草稿' || status === '已导入简历';
  return <header className="app-header no-print">
    <div className="brand-group"><span className="brand-mark"><FileText size={19} /></span><span className="brand-name">简历工作台</span>
      <span className={`save-status ${saveError ? 'save-error' : savePending ? 'save-pending' : saveSuccess ? 'save-success' : 'save-info'}`} role="status" aria-live="polite">{status}</span>
      {revision !== undefined && <span className="save-revision" title={`第 ${revision} 版`} aria-label={`第 ${revision} 版`}>v{revision}</span>}
      {saveFailed && onRetrySave && <button type="button" className="save-retry icon-button" aria-label="重试保存" title="重试保存" onClick={onRetrySave}><RotateCw size={14} /></button>}
    </div>
    <div className="mode-controls">
      {mode === 'edit' && <button type="button" className="icon-button sidebar-toggle" aria-label={sidebarOpen ? '收起侧栏' : '展开侧栏'} title={sidebarOpen ? '收起侧栏' : '展开侧栏'} onClick={onToggleSidebar}>{sidebarOpen ? <PanelLeftClose size={17} /> : <PanelLeftOpen size={17} />}</button>}
      {!mobile && <div className="mode-switch" role="group" aria-label="页面模式"><button type="button" aria-pressed={mode === 'edit'} onClick={() => onModeChange('edit')}>编辑</button><button type="button" aria-pressed={mode === 'read'} onClick={() => onModeChange('read')}>预览</button></div>}
    </div>
    {children}
  </header>;
}
