import { useRef, useState } from 'react';
import { Copy, Download, FileDown, MoreHorizontal, RotateCcw, Share2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { copyToClipboard, exportDataToLocal } from '@/lib/export';
import { getExportPayload } from '@/lib/normalize';
import { buildShareUrl } from '@/lib/share';
import type { ResumeConfig, ThemeConfig } from '@/types/resume';

export function ActionBar({ config, theme, onImport, onReset, editing }: {
  config: ResumeConfig; theme: ThemeConfig; onImport: (raw: unknown) => void; onReset: () => void; editing: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [sharing, setSharing] = useState(false);
  const payload = () => getExportPayload(config, theme);
  const share = async () => {
    if (!window.confirm('分享链接包含完整简历内容，任何持有链接的人均可查看。继续生成？')) return;
    setSharing(true);
    try {
      const url = await buildShareUrl(payload());
      if (!await copyToClipboard(url)) throw new Error();
      toast.success('分享链接已复制');
    } catch { toast.error('分享失败，请导出 JSON 保存'); }
    finally { setSharing(false); }
  };
  return <div className="action-bar no-print">
    {editing && <>
      <button type="button" className="icon-button" aria-label="导入 JSON" title="导入 JSON" onClick={() => fileRef.current?.click()}><Upload size={17} /></button>
      <button type="button" className="icon-button" aria-label="导出 JSON" title="导出 JSON" onClick={() => { exportDataToLocal(payload(), 'resume.json'); toast.success('JSON 已下载'); }}><Download size={17} /></button>
      <details className="more-menu"><summary aria-label="更多操作" title="更多操作"><MoreHorizontal size={18} /></summary><div>
        <button type="button" onClick={async () => toast(await copyToClipboard(payload()) ? '已复制配置' : '复制失败')}><Copy size={14} />复制配置</button>
        <button type="button" onClick={onReset}><RotateCcw size={14} />恢复默认内容</button>
      </div></details>
    </>}
    <button type="button" className="icon-button" aria-label="分享链接" title="分享链接" disabled={sharing} onClick={share}><Share2 size={17} /></button>
    <button type="button" className="primary-button" onClick={() => window.print()}><FileDown size={16} /><span>导出 PDF</span></button>
    <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" aria-label="导入简历文件" onChange={async e => {
      const file = e.target.files?.[0]; e.target.value = '';
      if (!file) return;
      try {
        const raw = JSON.parse(await file.text());
        if (!window.confirm('导入将替换当前简历，是否继续？')) return;
        onImport(raw); toast.success('已导入简历');
      } catch { toast.error('配置文件无效，当前简历未更改'); }
    }} />
  </div>;
}
