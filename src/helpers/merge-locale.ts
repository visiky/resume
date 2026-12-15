import _ from 'lodash-es';
import type { ResumeConfig } from '@/components/types';
import { customAssign } from './customAssign';

/**
 * 将配置与指定语言的内容合并，并移除 `locales` 字段
 * （多语言配置只在需要展示时展开，避免传出冗余数据）
 */
export function mergeLocaleConfig(
  config: ResumeConfig = {},
  lang: string
): ResumeConfig {
  const localeConfig = _.get(config, ['locales', lang]);
  return _.omit(customAssign({}, config, localeConfig), [
    'locales',
  ]) as ResumeConfig;
}
