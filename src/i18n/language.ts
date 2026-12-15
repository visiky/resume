import { windowIsDefined } from '@/helpers/detect-device';
import { getSearchObj } from '@/helpers/location';

let lastAppliedLang: string | undefined;

/**
 * 获取语言
 * 该函数在渲染过程中会被调用多次，因此重复的 DOM 写入做去重
 */
export function getLanguage(): string {
  const query = getSearchObj();
  const lang =
    (query.lang as string) ||
    (windowIsDefined() ? navigator?.language : 'zh-CN') ||
    'zh-CN';

  if (lang !== lastAppliedLang && typeof document !== 'undefined') {
    document.body?.setAttribute('lang', lang);
    lastAppliedLang = lang;
  }
  return lang;
}
