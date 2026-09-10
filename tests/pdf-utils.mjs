import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const run = async (command, args) => {
  const { stdout } = await execFileAsync(command, args, {
    windowsHide: true,
    maxBuffer: 16 * 1024 * 1024,
  });
  return stdout;
};

const popplerBin = name => process.platform === 'win32' ? `${name}.exe` : name;

export const readPdfText = pdfPath => run(popplerBin('pdftotext'), ['-enc', 'UTF-8', pdfPath, '-']);

export const readPdfInfo = async pdfPath => {
  const output = await run(popplerBin('pdfinfo'), [pdfPath]);
  const values = new Map(
    output.split(/\r?\n/).flatMap(line => {
      const match = line.match(/^([^:]+):\s*(.*?)\s*$/u);
      return match ? [[match[1], match[2]]] : [];
    }),
  );
  const size = values.get('Page size')?.match(/^(\d+(?:\.\d+)?) x (\d+(?:\.\d+)?)/u);
  return {
    pages: Number(values.get('Pages')),
    width: size ? Number(size[1]) : NaN,
    height: size ? Number(size[2]) : NaN,
  };
};

export const readPdfLinks = async pdfPath => {
  const xml = await run(popplerBin('pdftohtml'), ['-xml', '-stdout', '-nodrm', pdfPath, '-']);
  return [...xml.matchAll(/<a href="([^"]+)"/gu)].map(match => match[1]);
};
