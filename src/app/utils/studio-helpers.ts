export interface ParsedBlock {
  type: 'heading' | 'paragraph' | 'code' | 'list';
  level?: number;
  language?: string;
  text?: string;
  items?: string[];
}

export function parseMarkdownBlocks(raw: string): ParsedBlock[] {
  const lines = (raw || '').split('\n');
  const blocks: ParsedBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (line.trim().startsWith('```')) {
      const lang = line.trim().slice(3).trim() || 'text';
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      blocks.push({type: 'code', language: lang, text: codeLines.join('\n')});
      i++;
      continue;
    }

    // Heading
    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(line.trim());
    if (headingMatch) {
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length,
        text: headingMatch[2].replace(/\*\*/g, ''),
      });
      i++;
      continue;
    }

    // Bullet / numbered list
    if (/^(\*|-|\d+\.)\s+/.test(line.trim())) {
      const items: string[] = [];
      while (i < lines.length && /^(\*|-|\d+\.)\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^(\*|-|\d+\.)\s+/, '').replace(/\*\*/g, ''));
        i++;
      }
      blocks.push({type: 'list', items});
      continue;
    }

    if (line.trim() === '') {
      i++;
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('```') &&
      !/^(#{1,3})\s+/.test(lines[i].trim()) &&
      !/^(\*|-|\d+\.)\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    blocks.push({type: 'paragraph', text: paraLines.join(' ').replace(/\*\*/g, '')});
  }

  return blocks;
}

// Safe Spreadsheet Formula Evaluator (1-based: row 1 is headers, row 2 is rows[0])
function colLetterToIndex(letter: string): number {
  let idx = 0;
  const upper = letter.toUpperCase();
  for (let i = 0; i < upper.length; i++) {
    idx = idx * 26 + (upper.charCodeAt(i) - 64);
  }
  return idx - 1;
}

export function indexToColLetter(idx: number): string {
  let n = idx + 1;
  let str = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    str = String.fromCharCode(65 + rem) + str;
    n = Math.floor((n - 1) / 26);
  }
  return str;
}

function parseCellRef(ref: string): {row: number; col: number} | null {
  const m = /^([A-Z]+)(\d+)$/i.exec(ref.trim());
  if (!m) return null;
  const col = colLetterToIndex(m[1]);
  const row = parseInt(m[2], 10) - 2; // row 2 -> index 0
  if (row < 0 || col < 0) return null;
  return {row, col};
}

function toNumericValue(val: string | number | undefined): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (!val) return 0;
  const cleaned = String(val).replace(/[$,%\s,]/g, '');
  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function evalSimpleArithmetic(expr: string): number {
  const tokens = expr.match(/(\d+(?:\.\d+)?|[+\-*/()])/g);
  if (!tokens) return 0;
  let pos = 0;

  function parseExpression(): number {
    let val = parseTerm();
    while (pos < tokens!.length && (tokens![pos] === '+' || tokens![pos] === '-')) {
      const op = tokens![pos++];
      const right = parseTerm();
      val = op === '+' ? val + right : val - right;
    }
    return val;
  }

  function parseTerm(): number {
    let val = parseFactor();
    while (pos < tokens!.length && (tokens![pos] === '*' || tokens![pos] === '/')) {
      const op = tokens![pos++];
      const right = parseFactor();
      if (op === '*') val *= right;
      else val = right === 0 ? 0 : val / right;
    }
    return val;
  }

  function parseFactor(): number {
    if (tokens![pos] === '(') {
      pos++;
      const val = parseExpression();
      if (tokens![pos] === ')') pos++;
      return val;
    }
    if (tokens![pos] === '-') {
      pos++;
      return -parseFactor();
    }
    const num = parseFloat(tokens![pos++] ?? '0');
    return Number.isFinite(num) ? num : 0;
  }

  return parseExpression();
}

export function evaluateFormula(
  formula: string,
  rows: string[][],
  depth = 0,
): string {
  const raw = (formula ?? '').trim();
  if (!raw.startsWith('=')) return raw;
  if (depth > 8) return '#REF!';

  const expr = raw.slice(1).trim();

  // Range aggregate functions: SUM, AVERAGE, MIN, MAX, COUNT
  const fnMatch = /^(SUM|AVG|AVERAGE|MIN|MAX|COUNT)\(([A-Z]+\d+):([A-Z]+\d+)\)$/i.exec(expr);
  if (fnMatch) {
    const fn = fnMatch[1].toUpperCase();
    const start = parseCellRef(fnMatch[2]);
    const end = parseCellRef(fnMatch[3]);
    if (!start || !end) return '#REF!';

    const values: number[] = [];
    for (let r = Math.min(start.row, end.row); r <= Math.max(start.row, end.row); r++) {
      for (let c = Math.min(start.col, end.col); c <= Math.max(start.col, end.col); c++) {
        const cellRaw = rows[r]?.[c] ?? '';
        const evaluated = cellRaw.startsWith('=')
          ? evaluateFormula(cellRaw, rows, depth + 1)
          : cellRaw;
        values.push(toNumericValue(evaluated));
      }
    }
    if (values.length === 0) return '0';
    let result = 0;
    if (fn === 'SUM') result = values.reduce((a, b) => a + b, 0);
    else if (fn === 'AVG' || fn === 'AVERAGE') {
      result = values.reduce((a, b) => a + b, 0) / values.length;
    } else if (fn === 'MIN') result = Math.min(...values);
    else if (fn === 'MAX') result = Math.max(...values);
    else if (fn === 'COUNT') result = values.length;

    return Number.isInteger(result) ? String(result) : result.toFixed(2);
  }

  // Replace cell references like B2 with numeric values
  const substituted = expr.replace(/\b([A-Z]+\d+)\b/gi, (match) => {
    const ref = parseCellRef(match);
    if (!ref) return '0';
    const cellRaw = rows[ref.row]?.[ref.col] ?? '0';
    const evaluated = cellRaw.startsWith('=')
      ? evaluateFormula(cellRaw, rows, depth + 1)
      : cellRaw;
    return String(toNumericValue(evaluated));
  });

  if (/^[0-9+\-*/().\s]+$/.test(substituted)) {
    const result = evalSimpleArithmetic(substituted);
    if (!Number.isFinite(result)) return '#DIV/0!';
    return Number.isInteger(result) ? String(result) : result.toFixed(2);
  }

  return raw;
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain') {
  const blob = new Blob([content], {type: `${mime};charset=utf-8`});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function downloadCsv(filename: string, headers: string[], rows: string[][]) {
  const escape = (cell: string) => {
    const s = String(cell ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const lines = [
    headers.map(escape).join(','),
    ...rows.map((r) => r.map(escape).join(',')),
  ];
  downloadTextFile(filename, lines.join('\n'), 'text/csv');
}

export function downloadSvgAsPng(
  svgMarkup: string,
  width: number,
  height: number,
  filename: string,
) {
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const blob = new Blob([svgMarkup], {type: 'image/svg+xml;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.onload = () => {
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url);
    canvas.toBlob((pngBlob) => {
      if (!pngBlob) return;
      const pngUrl = URL.createObjectURL(pngBlob);
      const a = document.createElement('a');
      a.href = pngUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(pngUrl);
    }, 'image/png');
  };
  img.src = url;
}

export function extractApiError(err: unknown): string {
  if (typeof err === 'object' && err !== null) {
    const anyErr = err as {error?: {error?: string} | string; message?: string};
    if (typeof anyErr.error === 'object' && anyErr.error?.error) {
      return anyErr.error.error;
    }
    if (typeof anyErr.error === 'string') {
      return anyErr.error;
    }
    if (anyErr.message) return anyErr.message;
  }
  return 'Request failed. Please try again.';
}
