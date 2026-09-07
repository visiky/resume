import type { ReactNode } from 'react';
import { FileText, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import type { ResumeMode } from '@/lib/query';

export function Header({ mode, onModeChange, mobile, status, sidebarOpen, onToggleSidebar, children }: {
  mode: ResumeMode; onModeChange: (mode: ResumeMode) => void; mobile: boolean; status: string;
  sidebarOpen: boolean; onToggleSidebar: () => void; children?: ReactNode;
}) {
  const saveError = status.includes('失败') || status.includes('冲突');
  return <header className="app-header no-print">
    <div className="brand-group"><span className="brand-mark"><FileText size={19} /></span><span className="brand-name">简历工作台</span>
      <span className={`save-status ${saveError ? 'save-error' : ''}`} role="status">{status}</span>
    </div>
    {!mobile && <div className="mode-controls">
      {mode === 'edit' && <button type="button" className="icon-button sidebar-toggle" aria-label={sidebarOpen ? '收起侧栏' : '展开侧栏'} title={sidebarOpen ? '收起侧栏' : '展开侧栏'} onClick={onToggleSidebar}>{sidebarOpen ? <PanelLeftClose size={17} /> : <PanelLeftOpen size={17} />}</button>}
      <div className="mode-switch" aria-label="页面模式"><button type="button" aria-pressed={mode === 'edit'} onClick={() => onModeChange('edit')}>编辑</button><button type="button" aria-pressed={mode === 'read'} onClick={() => onModeChange('read')}>预览</button></div>
    </div>}
    {children}
  </header>;
}
