import jsonUrl from 'json-url';
import { MAX_SHARE_DATA_AVATAR_LENGTH } from './avatar';

const codec = jsonUrl('lzma');

export const MAX_SHARE_URL_LENGTH = 8_000;
export { MAX_SHARE_DATA_AVATAR_LENGTH } from './avatar';

export class ShareAvatarTooLargeError extends Error {
  constructor() {
    super('本地头像过大，无法放入分享链接');
    this.name = 'ShareAvatarTooLargeError';
  }
}

export class SharePayloadTooLargeError extends Error {
  readonly length: number;

  constructor(length: number) {
    super('简历内容过大，无法生成可靠的分享链接');
    this.name = 'SharePayloadTooLargeError';
    this.length = length;
  }
}

export async function compressShare(payload: string): Promise<string> {
  return codec.compress(payload);
}

export async function decompressShare(data: string): Promise<string> {
  return codec.decompress(data);
}

export function validateSharePayload(payload: string): void {
  const document = JSON.parse(payload) as { avatar?: { src?: unknown } };
  const avatar = document.avatar?.src;
  if (typeof avatar === 'string' && avatar.startsWith('data:') && avatar.length > MAX_SHARE_DATA_AVATAR_LENGTH) {
    throw new ShareAvatarTooLargeError();
  }
}

export function createShareUrl(compressed: string, location: Pick<Location, 'origin' | 'pathname'> = window.location): string {
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set('data', compressed);
  url.searchParams.set('mode', 'read');
  const result = url.toString();
  if (result.length > MAX_SHARE_URL_LENGTH) throw new SharePayloadTooLargeError(result.length);
  return result;
}

export async function buildShareUrl(payload: string): Promise<string> {
  validateSharePayload(payload);
  return createShareUrl(await compressShare(payload));
}
