import { findFormTemplate, normaliseKey, type FormRow } from './formTemplates';

export type DraftField = { label: string; value: string };

const PAGE_WIDTH_PT = 595;
const CANVAS_WIDTH = 1240;
const PADDING = 90;
const VALUE_FONT = '"Noto Sans Devanagari", "Noto Sans Telugu", Arial, Helvetica, sans-serif';
const VALUE_COLOR = '#111827';

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return [''];
  const lines: string[] = [];
  let current = words[0];
  for (const word of words.slice(1)) {
    const candidate = `${current} ${word}`;
    if (ctx.measureText(candidate).width <= maxWidth) current = candidate;
    else { lines.push(current); current = word; }
  }
  lines.push(current);
  return lines;
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

type PdfPage = { jpeg: Uint8Array; width: number; height: number };

function buildPdf(pages: PdfPage[], pageWidth: number): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;

  const push = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part;
    chunks.push(bytes);
    length += bytes.length;
  };
  const beginObject = () => { offsets.push(length); };

  push('%PDF-1.4\n');
  beginObject(); push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  const kids = pages.map((_, index) => `${3 + index * 3} 0 R`).join(' ');
  beginObject(); push(`2 0 obj\n<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>\nendobj\n`);

  pages.forEach((page, index) => {
    const pageNumber = 3 + index * 3;
    const contentNumber = pageNumber + 1;
    const imageNumber = pageNumber + 2;
    const height = Math.round((pageWidth * page.height) / page.width);

    beginObject();
    push(
      `${pageNumber} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${height}] ` +
      `/Resources << /XObject << /Im${index} ${imageNumber} 0 R >> >> /Contents ${contentNumber} 0 R >>\nendobj\n`
    );

    const content = `q\n${pageWidth} 0 0 ${height} 0 0 cm\n/Im${index} Do\nQ\n`;
    beginObject(); push(`${contentNumber} 0 obj\n<< /Length ${content.length} >>\nstream\n${content}endstream\nendobj\n`);

    beginObject();
    push(
      `${imageNumber} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length} >>\nstream\n`
    );
    push(page.jpeg);
    push('\nendstream\nendobj\n');
  });

  const xrefStart = length;
  let xref = `xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) xref += `${String(offset).padStart(10, '0')} 00000 n \n`;
  xref += `trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  push(xref);

  const out = new Uint8Array(new ArrayBuffer(length));
  let position = 0;
  for (const chunk of chunks) { out.set(chunk, position); position += chunk.length; }
  return out;
}

function savePdf(bytes: Uint8Array, fileName: string) {
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function fileSlug(title: string): string {
  return (title || '')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase() || 'civic-senses-draft';
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('The form template could not be loaded. Check your connection and retry.'));
    image.src = src;
  });
}

function pickValue(row: FormRow, answers: Map<string, string>): string {
  for (const key of row.keys) {
    const value = answers.get(key);
    if (value) return value;
  }
  return '';
}

/** Draws the spoken answers into the blank spaces of the scanned form. */
function drawAnswers(
  ctx: CanvasRenderingContext2D,
  scale: number,
  rows: FormRow[],
  answers: Map<string, string>
) {
  ctx.fillStyle = VALUE_COLOR;
  ctx.textBaseline = 'alphabetic';

  for (const row of rows) {
    const value = pickValue(row, answers).replace(/\s+/g, ' ').trim();
    if (!value) continue;

    const maxLines = row.lines ?? 1;
    const maxWidth = row.width * scale;
    let size = row.size ?? 8;

    const setFont = (points: number) => {
      ctx.font = `${points * scale}px ${VALUE_FONT}`;
    };

    setFont(size);
    while (size > 6 && ctx.measureText(value).width > maxWidth * maxLines) {
      size -= 0.25;
      setFont(size);
    }

    const lines = wrap(ctx, value, maxWidth).slice(0, maxLines);
    lines.forEach((line, index) => {
      ctx.fillText(line, row.x * scale, (row.y + index * size * 1.25) * scale);
    });
  }
}

/**
 * Fills the official form PDF template with the collected answers and downloads it.
 * Answers are drawn onto the scanned form page through a canvas, so Telugu and
 * Devanagari text renders correctly. Returns false when no template matches.
 */
export function hasFormTemplate(formName: string): boolean {
  return findFormTemplate(formName) !== null;
}

export async function downloadFilledFormPdf(formName: string, fields: DraftField[]): Promise<boolean> {
  const template = findFormTemplate(formName);
  if (!template) return false;

  const answers = new Map<string, string>();
  for (const field of fields) {
    const value = (field.value || '').replace(/\s+/g, ' ').trim();
    if (!value) continue;
    const key = normaliseKey(field.label);
    if (key && !answers.has(key)) answers.set(key, value);
  }

  const images = await Promise.all(template.pages.map(loadImage));
  const canvases = images.map((image, index) => {
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser cannot render the form.');
    ctx.drawImage(image, 0, 0);
    if (index === template.page) {
      drawAnswers(ctx, canvas.width / template.pageWidth, template.rows, answers);
    }
    return canvas;
  });

  const pages: PdfPage[] = canvases.map(canvas => ({
    jpeg: base64ToBytes(canvas.toDataURL('image/jpeg', 0.95).split(',')[1] || ''),
    width: canvas.width,
    height: canvas.height,
  }));

  savePdf(buildPdf(pages, template.pageWidth), `filled-${fileSlug(formName)}.pdf`);
  return true;
}

/**
 * Renders a free-form draft to a canvas and wraps it in a one-page PDF. Used for
 * forms that have no official template bundled with the app.
 */
export function downloadDraftPdf(title: string, fields: DraftField[], note: string) {
  const measure = document.createElement('canvas').getContext('2d');
  if (!measure) throw new Error('This browser cannot render the PDF.');

  const textWidth = CANVAS_WIDTH - PADDING * 2;
  const bodyFont = '28px Inter, "Noto Sans Devanagari", "Noto Sans Telugu", Arial, sans-serif';
  const labelFont = 'bold 24px Inter, "Noto Sans Devanagari", "Noto Sans Telugu", Arial, sans-serif';
  const titleFont = 'bold 44px Inter, "Noto Sans Devanagari", "Noto Sans Telugu", Arial, sans-serif';
  const noteFont = '22px Inter, "Noto Sans Devanagari", "Noto Sans Telugu", Arial, sans-serif';

  measure.font = titleFont;
  const titleLines = wrap(measure, title, textWidth);
  measure.font = noteFont;
  const noteLines = wrap(measure, note, textWidth);

  const blocks: { label?: string; lines: string[] }[] = [];
  for (const field of fields) {
    measure.font = labelFont;
    const labelLines = wrap(measure, field.label || 'Detail', textWidth);
    measure.font = bodyFont;
    const valueLines = wrap(measure, field.value || '—', textWidth);
    blocks.push({ label: labelLines.join('\n'), lines: valueLines });
  }

  const height =
    PADDING + titleLines.length * 56 + 28 + blocks.reduce((sum, block) => sum + 34 + block.lines.length * 38 + 26, 0) +
    noteLines.length * 32 + PADDING;
  const canvasHeight = Math.max(1754, Math.ceil(height));

  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_WIDTH;
  canvas.height = canvasHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot render the PDF.');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, CANVAS_WIDTH, canvasHeight);
  ctx.fillStyle = '#111827';
  ctx.textBaseline = 'top';

  let y = PADDING;
  ctx.font = titleFont;
  for (const line of titleLines) { ctx.fillText(line, PADDING, y); y += 56; }

  y += 28;
  for (const block of blocks) {
    ctx.fillStyle = '#6b7280';
    ctx.font = labelFont;
    ctx.fillText(block.label || '', PADDING, y);
    y += 34;
    ctx.fillStyle = '#111827';
    ctx.font = bodyFont;
    for (const line of block.lines) { ctx.fillText(line, PADDING, y); y += 38; }
    y += 26;
  }

  ctx.fillStyle = '#6b7280';
  ctx.font = noteFont;
  for (const line of noteLines) { ctx.fillText(line, PADDING, y); y += 32; }

  const base64 = canvas.toDataURL('image/jpeg', 0.92).split(',')[1] || '';
  savePdf(buildPdf([{ jpeg: base64ToBytes(base64), width: canvas.width, height: canvas.height }], PAGE_WIDTH_PT),
    `${fileSlug(title)}.pdf`);
}
