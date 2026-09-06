export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

export class ImportFileTooLargeError extends Error {
  readonly size: number;

  constructor(size: number) {
    super('简历配置文件超过 5 MiB');
    this.name = 'ImportFileTooLargeError';
    this.size = size;
  }
}

type ImportFile = Pick<File, 'size' | 'text'>;

export async function parseResumeFile(file: ImportFile): Promise<unknown> {
  if (file.size > MAX_IMPORT_BYTES) throw new ImportFileTooLargeError(file.size);
  return JSON.parse(await file.text());
}
