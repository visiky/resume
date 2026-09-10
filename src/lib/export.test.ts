import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyToClipboard } from './export';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function stubDocument(execCommand?: () => boolean) {
  const dummy = {
    value: '',
    style: {} as Record<string, string>,
    setAttribute: vi.fn(),
    select: vi.fn(),
  };
  const activeElement = { focus: vi.fn() };
  const body = {
    appendChild: vi.fn(),
    removeChild: vi.fn(),
  };
  const document = {
    activeElement,
    body,
    createElement: vi.fn(() => dummy),
    ...(execCommand ? { execCommand } : {}),
  } as unknown as Document;
  vi.stubGlobal('document', document);
  vi.stubGlobal('navigator', { clipboard: undefined } as unknown as Navigator);
  return { dummy, activeElement, body, document };
}

describe('copyToClipboard', () => {
  it('returns false when the legacy fallback is unavailable', async () => {
    const { document } = stubDocument();

    await expect(copyToClipboard('配置')).resolves.toBe(false);
    expect(document.createElement).not.toHaveBeenCalled();
  });

  it('cleans up and restores focus when the fallback throws', async () => {
    const execCommand = vi.fn(() => { throw new Error('clipboard blocked'); });
    const { dummy, activeElement, body } = stubDocument(execCommand);

    await expect(copyToClipboard('配置')).resolves.toBe(false);
    expect(dummy.value).toBe('配置');
    expect(dummy.select).toHaveBeenCalledOnce();
    expect(body.appendChild).toHaveBeenCalledWith(dummy);
    expect(body.removeChild).toHaveBeenCalledWith(dummy);
    expect(activeElement.focus).toHaveBeenCalledOnce();
  });
});
