/**
 * Small PDF writer: A4 pages, the built-in Helvetica faces, filled boxes and
 * JPEG images. Coordinates are in points from the top left corner.
 */
export const PAGE_WIDTH = 595;
export const PAGE_HEIGHT = 842;

// Helvetica advance widths for characters 32–126, in 1/1000 em (Adobe core font metrics).
const REGULAR = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const BOLD = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];

const SPECIAL: Record<string, string> = { '‘': "'", '’': "'", '“': '"', '”': '"', '–': '-', '—': '-', '…': '...', 'ł': 'l', 'Ł': 'L', 'đ': 'd', 'Đ': 'D', '€': 'EUR',
  // These six Turkish letters take the codes of six rarer ones.
  'Ğ': '\xd0', 'İ': '\xdd', 'Ş': '\xde', 'ğ': '\xf0', 'ı': '\xfd', 'ş': '\xfe', 'Ð': 'D', 'Ý': 'Y', 'Þ': 'Th', 'ð': 'd', 'ý': 'y', 'þ': 'th' };

const ENCODING = '<< /Type /Encoding /BaseEncoding /WinAnsiEncoding /Differences [253 /dotlessi] >>';
/**
 * Many viewers replace Helvetica with a font that lacks these five letters, so
 * the plain letter is written and its mark is drawn separately.
 */
const MARKED: Record<string, { base: string; mark: 'breve' | 'dot' | 'cedilla'; height: number }> = {
  '\xd0': { base: 'G', mark: 'breve', height: 770 }, '\xf0': { base: 'g', mark: 'breve', height: 610 }, '\xdd': { base: 'I', mark: 'dot', height: 770 },
  '\xde': { base: 'S', mark: 'cedilla', height: 0 }, '\xfe': { base: 's', mark: 'cedilla', height: 0 },
};

/** Page text covers Latin-1 plus Turkish. Other accents lose their mark; other scripts become "?". */
export function toLatin(text: string): string {
  return [...text].map((c) => {
    if (SPECIAL[c]) return SPECIAL[c];
    if (c.charCodeAt(0) < 256) return c;
    const plain = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return [...plain].every((p) => p.charCodeAt(0) < 256) ? plain : '?';
  }).join('');
}

/** Width of text that has already been through `toLatin`. */
function encodedWidth(latin: string, size: number, bold: boolean): number {
  const table = bold ? BOLD : REGULAR;
  let units = 0;
  for (const c of latin) {
    // Accented letters are as wide as their plain letter; the dotless i matches the capital I.
    const plain = c === '\xfd' ? 'I' : MARKED[c]?.base ?? c.normalize('NFD').charAt(0);
    units += table[plain.charCodeAt(0) - 32] ?? 556;
  }
  return (units * size) / 1000;
}

const rgb = (hex: string) => [1, 3, 5].map((i) => (Number.parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ');
export const textWidth = (text: string, size: number, bold = false) => encodedWidth(toLatin(text), size, bold);

const utf16 = (text: string) => `FEFF${Array.from({ length: text.length }, (_, i) => text.charCodeAt(i).toString(16).padStart(4, '0')).join('')}`;
const n = (v: number) => (Math.round(v * 100) / 100).toString();

export interface TextOptions { size?: number; bold?: boolean; color?: string }

export class PdfDocument {
  private readonly pages: { content: string[]; images: Set<number> }[] = [];
  private readonly images: { data: Uint8Array; width: number; height: number }[] = [];

  constructor(private readonly title: string) { this.addPage(); }

  get pageCount() { return this.pages.length; }
  private get page() { return this.pages[this.pages.length - 1]!; }

  addPage(): void { this.pages.push({ content: [], images: new Set() }); }

  rect(x: number, y: number, w: number, h: number, fill: string): void {
    this.page.content.push(`${rgb(fill)} rg ${n(x)} ${n(PAGE_HEIGHT - y - h)} ${n(w)} ${n(h)} re f`);
  }

  outline(x: number, y: number, w: number, h: number, color: string): void {
    this.page.content.push(`${rgb(color)} RG 0.6 w ${n(x)} ${n(PAGE_HEIGHT - y - h)} ${n(w)} ${n(h)} re S`);
  }

  text(text: string, x: number, baseline: number, { size = 10, bold = false, color = '#1c1c1c' }: TextOptions = {}): void {
    const line = text.replace(/[\r\n]+/g, ' '), latin = toLatin(line), y = PAGE_HEIGHT - baseline;
    const show = (part: string, at: number) => `BT ${rgb(color)} rg /${bold ? 'F2' : 'F1'} ${n(size)} Tf ${n(at)} ${n(y)} Td (${part.replace(/[\\()]/g, '\\$&')}) Tj ET`;
    const parts = [show([...latin].map((c) => MARKED[c]?.base ?? c).join(''), x)];
    const em = size / 1000, stroke = (bold ? 95 : 65) * em;
    [...latin].forEach((c, i) => {
      const marked = MARKED[c];
      if (!marked) return;
      const middle = x + encodedWidth(latin.slice(0, i), size, bold) + textWidth(marked.base, size, bold) / 2, top = y + marked.height * em;
      if (marked.mark === 'cedilla') parts.push(show('\xb8', middle - 166 * em));
      else if (marked.mark === 'dot') parts.push(`${rgb(color)} rg ${n(middle - 0.75 * stroke)} ${n(top)} ${n(1.5 * stroke)} ${n(1.5 * stroke)} re f`);
      else parts.push(`${rgb(color)} RG ${n(stroke)} w ${n(middle - 115 * em)} ${n(top + 125 * em)} m ${n(middle - 85 * em)} ${n(top)} ${n(middle + 85 * em)} ${n(top)} ${n(middle + 115 * em)} ${n(top + 125 * em)} c S`);
    });
    // The real wording goes along, so searching and copying find the right letters.
    this.page.content.push(parts.length > 1 ? `/Span << /ActualText <${utf16(line)}> >> BDC\n${parts.join('\n')}\nEMC` : parts[0]!);
  }

  wrap(text: string, width: number, { size = 10, bold = false }: TextOptions = {}): string[] {
    const lines: string[] = [];
    let line = '';
    for (const word of text.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (line && textWidth(next, size, bold) > width) { lines.push(line); line = word; } else line = next;
    }
    return line ? [...lines, line] : lines;
  }

  addImage(data: Uint8Array, width: number, height: number): number { return this.images.push({ data, width, height }) - 1; }

  image(id: number, x: number, y: number, w: number, h: number): void {
    this.page.images.add(id);
    this.page.content.push(`q ${n(w)} 0 0 ${n(h)} ${n(x)} ${n(PAGE_HEIGHT - y - h)} cm /I${id} Do Q`);
  }

  toBytes(): Uint8Array<ArrayBuffer> {
    const latin = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
    const chunks: Uint8Array[] = [];
    const offsets: number[] = [];
    let length = 0;
    const push = (part: string | Uint8Array) => { const bytes = typeof part === 'string' ? latin(part) : part; chunks.push(bytes); length += bytes.length; };
    const object = (id: number, ...parts: (string | Uint8Array)[]) => { offsets[id] = length; push(`${id} 0 obj\n`); parts.forEach(push); push('\nendobj\n'); };
    const imageBase = 6, pageBase = imageBase + this.images.length, total = pageBase + this.pages.length * 2;
    push('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
    object(1, '<< /Type /Catalog /Pages 2 0 R >>');
    object(2, `<< /Type /Pages /Count ${this.pages.length} /Kids [${this.pages.map((_, i) => `${pageBase + i * 2} 0 R`).join(' ')}] >>`);
    object(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding ' + ENCODING + ' >>');
    object(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding ' + ENCODING + ' >>');
    object(5, `<< /Title <${utf16(this.title)}> /Producer (PIXELMIND) >>`);
    this.images.forEach((im, i) => object(imageBase + i, `<< /Type /XObject /Subtype /Image /Width ${im.width} /Height ${im.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.data.length} >>\nstream\n`, im.data, '\nendstream'));
    this.pages.forEach((page, i) => {
      const id = pageBase + i * 2, content = page.content.join('\n');
      const xobjects = page.images.size ? ` /XObject << ${[...page.images].map((k) => `/I${k} ${imageBase + k} 0 R`).join(' ')} >>` : '';
      object(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${xobjects} >> /Contents ${id + 1} 0 R >>`);
      object(id + 1, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    });
    const xref = length;
    push(`xref\n0 ${total}\n0000000000 65535 f \n${offsets.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`);
    push(`trailer\n<< /Size ${total} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF`);
    const result = new Uint8Array(length);
    let at = 0;
    for (const chunk of chunks) { result.set(chunk, at); at += chunk.length; }
    return result;
  }
}
