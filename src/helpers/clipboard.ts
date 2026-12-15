import { message } from 'antd';
import { intl } from '@/i18n';

/**
 * 复制文本到剪贴板
 * 优先使用异步 Clipboard API（需要 https/localhost），
 * 否则回退到兼容性更好的 execCommand 方案
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  const successText = intl.formatMessage({ id: '复制成功' });
  const failureText = intl.formatMessage({ id: '复制失败，请手动复制' });

  if (navigator?.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      message.success(successText);
      return true;
    } catch (e) {
      // 权限拒绝时继续走降级方案
    }
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();

  let result = false;
  try {
    result = document.execCommand('copy');
  } catch (e) {
    result = false;
  }
  document.body.removeChild(textarea);

  if (result) {
    message.success(successText);
  } else {
    message.error(failureText);
  }
  return result;
}
