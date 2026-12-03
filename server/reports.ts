import fs from 'node:fs';
import path from 'node:path';
import { REPORTS_DIR } from './db';

function escapePdfText(text: string): string {
  return text
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapLines(lines: string[], maxChars = 84): string[] {
  const out: string[] = [];
  for (const raw of lines) {
    if (!raw) {
      out.push('');
      continue;
    }
    const clean = raw.replace(/\r?\n/g, ' ');
    if (clean.length <= maxChars) {
      out.push(clean);
      continue;
    }
    let remaining = clean;
    while (remaining.length > maxChars) {
      let splitAt = remaining.lastIndexOf(' ', maxChars);
      if (splitAt <= 20) splitAt = maxChars;
      out.push(remaining.slice(0, splitAt));
      remaining = remaining.slice(splitAt).trimStart();
    }
    if (remaining) out.push(remaining);
  }
  return out;
}

/**
 * Generates a valid multi-page PDF 1.4 document with Helvetica typography
 * stored safely in private server report storage.
 */
export function buildSimplePdfBuffer(rawLines: string[]): Buffer {
  const lines = wrapLines(rawLines, 84);
  const linesPerPage = 42;
  const pages: string[][] = [];

  for (let i = 0; i < lines.length; i += linesPerPage) {
    pages.push(lines.slice(i, i + linesPerPage));
  }
  if (pages.length === 0) pages.push(['FocusLedger Report']);

  const fontObjNum = 3 + pages.length * 2;
  const pageObjNums: number[] = [];
  const pageObjects: string[] = [];
  const contentObjects: string[] = [];

  pages.forEach((pageLines, pageIdx) => {
    const pageObjNum = 3 + pageIdx * 2;
    const contentObjNum = pageObjNum + 1;
    pageObjNums.push(pageObjNum);

    const contentOps: string[] = ['BT'];
    pageLines.forEach((line, idx) => {
      const safe = escapePdfText(line);
      if (pageIdx === 0 && idx === 0) {
        contentOps.push('/F1 15 Tf');
        contentOps.push('50 755 Td');
        contentOps.push(`(${safe}) Tj`);
        contentOps.push('/F1 10.5 Tf');
        contentOps.push('0 -22 Td');
      } else {
        if (idx === 0) {
          contentOps.push('/F1 10.5 Tf');
          contentOps.push('50 755 Td');
        }
        contentOps.push(`(${safe}) Tj`);
        contentOps.push('0 -15 Td');
      }
    });
    contentOps.push('ET');
    const streamData = contentOps.join('\n');

    pageObjects.push(
      `${pageObjNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentObjNum} 0 R /Resources << /Font << /F1 ${fontObjNum} 0 R >> >> >>\nendobj\n`
    );
    contentObjects.push(
      `${contentObjNum} 0 obj\n<< /Length ${Buffer.byteLength(streamData, 'utf8')} >>\nstream\n${streamData}\nendstream\nendobj\n`
    );
  });

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pages.length} >>\nendobj\n`,
  ];

  for (let i = 0; i < pages.length; i++) {
    objects.push(pageObjects[i]);
    objects.push(contentObjects[i]);
  }
  objects.push(`${fontObjNum} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`);

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}

export function writePrivateReportPdf(storageFileName: string, lines: string[]): string {
  fs.mkdirSync(REPORTS_DIR, { recursive: true });
  const safeName = path.basename(storageFileName);
  const resolved = path.resolve(REPORTS_DIR, safeName);
  if (!resolved.startsWith(REPORTS_DIR + path.sep)) {
    throw new Error('Invalid report storage path');
  }
  const pdfBuffer = buildSimplePdfBuffer(lines);
  fs.writeFileSync(resolved, pdfBuffer);
  return resolved;
}

export function resolvePrivateReportPath(storageFileName: string): string {
  const safeName = path.basename(storageFileName);
  const resolved = path.resolve(REPORTS_DIR, safeName);
  if (!resolved.startsWith(REPORTS_DIR + path.sep)) {
    throw new Error('Invalid report path');
  }
  return resolved;
}
