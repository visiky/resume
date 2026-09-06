import { describe, expect, it, vi } from 'vitest';

vi.mock('json-url', () => ({
  default: () => ({
    compress: async (value: string) => value,
    decompress: async (value: string) => value,
  }),
}));

import {
  createShareUrl, MAX_SHARE_DATA_AVATAR_LENGTH, MAX_SHARE_URL_LENGTH,
  ShareAvatarTooLargeError, SharePayloadTooLargeError, validateSharePayload,
} from './share';

describe('share links', () => {
  it('builds a canonical URL without unrelated query parameters or fragments', () => {
    const url = new URL(createShareUrl('compressed', {
      origin: 'https://resume.example',
      pathname: '/builder',
    }));
    expect([...url.searchParams.keys()]).toEqual(['data', 'mode']);
    expect(url.searchParams.get('mode')).toBe('read');
    expect(url.hash).toBe('');
  });

  it('rejects large embedded avatars before compression', () => {
    const payload = JSON.stringify({ avatar: { src: `data:image/png;base64,${'A'.repeat(MAX_SHARE_DATA_AVATAR_LENGTH)}` } });
    expect(() => validateSharePayload(payload)).toThrow(ShareAvatarTooLargeError);
  });

  it('rejects URLs beyond the reliable transport limit', () => {
    expect(() => createShareUrl('A'.repeat(MAX_SHARE_URL_LENGTH), {
      origin: 'https://resume.example',
      pathname: '/',
    })).toThrow(SharePayloadTooLargeError);
  });
});
