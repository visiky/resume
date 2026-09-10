export function exportDataToLocal(data: string, fileName: string) {
  const a = document.createElement('a');
  a.download = fileName;
  const url = URL.createObjectURL(
    new Blob([data], { type: 'application/json' })
  );
  a.href = url;
  a.click();
  // Let the browser start the download before releasing the object URL.
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through
  }
  if (typeof document === 'undefined' || !document.body || typeof document.execCommand !== 'function') return false;

  const activeElement = document.activeElement as HTMLElement | null;
  let dummy: HTMLTextAreaElement | undefined;
  let appended = false;
  try {
    dummy = document.createElement('textarea');
    dummy.value = text;
    dummy.setAttribute('aria-hidden', 'true');
    dummy.style.position = 'fixed';
    dummy.style.top = '0';
    dummy.style.left = '-9999px';
    dummy.style.opacity = '0';
    dummy.style.pointerEvents = 'none';
    document.body.appendChild(dummy);
    appended = true;
    dummy.select();
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    if (appended && dummy) document.body.removeChild(dummy);
    if (activeElement && typeof activeElement.focus === 'function') activeElement.focus();
  }
}
