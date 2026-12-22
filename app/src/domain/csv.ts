/**
 * A small CSV reader for hand-kept spreadsheets. Copes with what Excel and Google
 * Sheets export: byte-order marks, Windows or old Mac line endings, blank rows and quoted
 * cells. Line breaks inside a quoted cell are not supported.
 */

export interface CsvRow {
  /** Line in the file, counting the header as line 1, for error messages. */
  line: number;
  /** Cell text by column name, trimmed. Missing cells are ''. */
  values: Record<string, string>;
}

function splitCells(line: string): string[] {
  const cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted && ch === '"' && line[i + 1] === '"') {
      cell += '"'; // a doubled quote is one literal quote
      i++;
    } else if (ch === '"') {
      quoted = !quoted;
    } else if (ch === ',' && !quoted) {
      cells.push(cell.trim());
      cell = '';
    } else {
      cell += ch;
    }
  }
  cells.push(cell.trim());
  return cells;
}

/** Read rows keyed by the header line's column names. Blank rows are skipped. */
export function parseCsv(text: string): CsvRow[] {
  const [header = '', ...lines] = text.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/);
  const columns = splitCells(header);
  const rows: CsvRow[] = [];
  lines.forEach((text, i) => {
    const cells = splitCells(text);
    if (cells.every((c) => c === '')) return;
    const values = Object.fromEntries(columns.map((name, col) => [name, cells[col] ?? '']));
    rows.push({ line: i + 2, values });
  });
  return rows;
}
