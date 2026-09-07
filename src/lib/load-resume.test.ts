import { describe, expect, it, vi } from 'vitest';
import { loadResume } from './load-resume';
import type { ResumeConfig } from '@/types/resume';

const fallback: ResumeConfig = { profile: { name: '默认' } };

describe('loadResume', () => {
  it('loads compressed share data before the default resume', async () => {
    const result = await loadResume(
      {
        data: 'compressed',
        mode: 'read',
      },
      {
        defaultResume: fallback,
        decompress: async () =>
          JSON.stringify({ profile: { name: '分享' } }),
      }
    );
    expect(result.config.profile?.name).toBe('分享');
    expect(result.source).toBe('data');
  });

  it('uses the default resume when no share data is present', async () => {
    const result = await loadResume(
      {
        mode: 'edit',
      },
      { defaultResume: fallback }
    );
    expect(result.config.profile?.name).toBe('默认');
    expect(result.source).toBe('default');
  });

  it('falls back to default resume', async () => {
    const result = await loadResume(
      { mode: 'edit' },
      { defaultResume: fallback }
    );
    expect(result.config.profile?.name).toBe('默认');
    expect(result.source).toBe('default');
  });

  it('rejects oversized share inputs before decompression and parsing', async () => {
    const decompress = vi.fn(async () => JSON.stringify({ profile: { name: '不应调用' } }));
    await expect(loadResume({ mode: 'read', data: 'A'.repeat(8_001) }, {
      defaultResume: fallback,
      decompress,
    })).rejects.toThrow('分享链接内容过大');
    expect(decompress).not.toHaveBeenCalled();

    await expect(loadResume({ mode: 'read', data: 'compressed' }, {
      defaultResume: fallback,
      decompress: async () => JSON.stringify({ profile: { name: '过大' }, extra: 'A'.repeat(5 * 1024 * 1024) }),
    })).rejects.toThrow('分享内容过大');
  });
});
