import fetch from 'cross-fetch';
import type { ResumeConfig } from '@/components/types';

/**
 * 从用户同名仓库（如 visiky/visiky）拉取 resume.json
 * 返回原始配置（含 locales），由调用方决定是否按语言展开
 */
export async function fetchResume(
  branch: string,
  user: string
): Promise<ResumeConfig> {
  const response = await fetch(
    `https://raw.githubusercontent.com/${user}/${user}/${branch}/resume.json`
  );
  if (response.status !== 200) {
    throw new Error(`fetch resume failed with status ${response.status}`);
  }
  return (await response.json()) as ResumeConfig;
}
