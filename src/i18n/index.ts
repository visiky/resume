import { createIntl, createIntlCache } from 'react-intl';
import type { Locale } from './types';
import { getLanguage } from './language';

const LocaleMap: Record<string, Locale> = {};

/**
 * register a locale
 * @param locale
 * @param localeObj
 */
export function registerLocale(locale: string, localeObj: Locale): void {
  LocaleMap[locale] = localeObj;
}

export function getLocale(locale: string): Record<string, string> {
  return LocaleMap[locale] as Record<string, string>;
}

// 避免重复创建 intl 实例造成内存泄漏
const cache = createIntlCache();

/** 非组件环境（helpers、antd message 等）使用的 intl 实例 */
export const intl = createIntl(
  {
    locale: getLanguage(),
    messages: {},
  },
  cache
);

export { getLanguage } from './language';
