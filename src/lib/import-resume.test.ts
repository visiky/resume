import { describe, expect, it } from 'vitest';
import { ImportFileTooLargeError, MAX_IMPORT_BYTES, parseResumeFile } from './import-resume';

describe('parseResumeFile', () => {
  it('parses JSON files within the configured limit', async () => {
    await expect(parseResumeFile({ size: 20, text: async () => '{"profile":{"name":"A"}}' }))
      .resolves.toEqual({ profile: { name: 'A' } });
  });

  it('rejects oversized files before reading their contents', async () => {
    let read = false;
    await expect(parseResumeFile({
      size: MAX_IMPORT_BYTES + 1,
      text: async () => { read = true; return '{}'; },
    })).rejects.toBeInstanceOf(ImportFileTooLargeError);
    expect(read).toBe(false);
  });
});
