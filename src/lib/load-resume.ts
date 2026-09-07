import type { ResumeConfig, ThemeConfig } from '@/types/resume';
import { normalizeLoadedData } from './normalize';
import type { ResumeQuery } from './query';

export const MAX_SHARE_DATA_LENGTH = 8_000;
export const MAX_SHARE_PAYLOAD_LENGTH = 5 * 1024 * 1024;

export type LoadSource = 'data' | 'default';

export type LoadResumeResult = {
  config: ResumeConfig;
  theme?: ThemeConfig;
  source: LoadSource;
};

export type LoadResumeOptions = {
  defaultResume: ResumeConfig;
  decompress?: (data: string) => Promise<string>;
};

export async function loadResume(
  query: ResumeQuery,
  options: LoadResumeOptions
): Promise<LoadResumeResult> {
  const { defaultResume, decompress } = options;

  if (query.data) {
    if (!decompress) {
      throw new Error('获取简历信息失败');
    }
    if (query.data.length > MAX_SHARE_DATA_LENGTH) {
      throw new Error('分享链接内容过大');
    }
    const json = await decompress(query.data);
    if (json.length > MAX_SHARE_PAYLOAD_LENGTH) {
      throw new Error('分享内容过大');
    }
    const { config, theme } = normalizeLoadedData(JSON.parse(json));
    return { config, theme, source: 'data' };
  }

  return { config: defaultResume, source: 'default' };
}
