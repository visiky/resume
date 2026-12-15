import { message } from 'antd';
import _ from 'lodash-es';
import type { ResumeConfig } from '@/components/types';
import { intl } from '@/i18n';
import { RESUME_INFO } from '@/data/resume';
import { fetchResume } from './fetch-resume';
import { mergeLocaleConfig } from './merge-locale';

export const LOCAL_KEY = (user?: string) => `${user ?? ''}resume-config`;

/** 读取本地缓存的配置，缓存缺失或损坏时返回 undefined */
export function getLocalConfig(user?: string): ResumeConfig | undefined {
  if (typeof localStorage === 'undefined') {
    return undefined;
  }
  try {
    const raw = localStorage.getItem(LOCAL_KEY(user));
    return raw ? (JSON.parse(raw) as ResumeConfig) : undefined;
  } catch (e) {
    return undefined;
  }
}

/** 优先取本地缓存，其次远程仓库，最后回退到内置模板 */
export async function getConfig(
  lang: string,
  branch: string,
  user: string
): Promise<ResumeConfig> {
  const cachedConfig = getLocalConfig(user);
  if (cachedConfig) {
    return cachedConfig;
  }

  try {
    return await fetchResume(branch, user);
  } catch (e) {
    message.warn(intl.formatMessage({ id: '从模板中获取' }), 1);
    return mergeLocaleConfig(RESUME_INFO, lang);
  }
}

/** 编辑内容写入 localStorage（节流，避免频繁写入） */
export const saveToLocalStorage = _.throttle(
  (user: string | undefined, config: ResumeConfig) => {
    if (typeof localStorage === 'undefined') {
      return;
    }
    try {
      localStorage.setItem(LOCAL_KEY(user), JSON.stringify(config));
      message.success(intl.formatMessage({ id: '已缓存在本地' }), 0.65);
    } catch (e) {
      message.warning(
        intl.formatMessage({ id: '本地缓存写入失败，请及时导出配置' })
      );
    }
  },
  3000
);
