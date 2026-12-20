import { applyEdits, createScanner, format, parseTree, printParseErrorCode } from 'jsonc-parser';
import type { ParseError } from 'jsonc-parser';
import { tools } from '../core/catalog';
import { choice, json, result, ToolDefinition, ToolError } from './contracts';

const example = JSON.stringify({ project: 'DevKit', tools: tools.length, local: true });

export function parseJson(input: string) {
  const errors: ParseError[] = [];
  const tree = parseTree(input, errors, { disallowComments: true, allowTrailingComma: false });
  if (!tree || errors.length) {
    const offset = errors[0]?.offset ?? 0;
    const lines = input.slice(0, offset).split(/\r\n|\r|\n/);
    const column = lines.at(-1)!.length + 1;
    const reason = errors[0] ? printParseErrorCode(errors[0].error) : 'ValueExpected';
    throw new ToolError([
      `JSON no válido · Línea ${lines.length}, columna ${column} (${reason}).`,
      `Invalid JSON · Line ${lines.length}, column ${column} (${reason}).`,
    ]);
  }
  return tree;
}

export function formatJson(input: string, spacing: string, minify: boolean) {
  parseJson(input);
  if (!minify) {
    return applyEdits(input, format(input, undefined, {
      insertSpaces: spacing !== 'tab', tabSize: spacing === '4' ? 4 : 2, eol: '\n',
    })).trim();
  }
  const scanner = createScanner(input, true);
  const tokens: string[] = [];
  for (scanner.scan(); scanner.getTokenLength() > 0; scanner.scan()) {
    const start = scanner.getTokenOffset();
    tokens.push(input.slice(start, start + scanner.getTokenLength()));
  }
  return tokens.join('');
}

const tableLimit = 200_000;
const outputLimit = 2_000_000;
const tableTooLarge = () => new ToolError(['La tabla es demasiado grande (máximo 200 000 celdas y 2 000 000 caracteres de salida).',
  'The table is too large (maximum 200,000 cells and 2,000,000 output characters).']);
const invalidHeaders = () => new ToolError(['La primera fila debe contener nombres de columnas únicos y no vacíos.',
  'The first row must contain unique, non-empty column names.']);

function validateSeparator(separator: string) {
  if (![',', ';', '\t'].includes(separator)) throw new ToolError(['Separador no válido.', 'Invalid delimiter.']);
}

function parseCsv(input: string, separator: string): string[][] {
  validateSeparator(separator);
  const source = input.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let closed = false;
  let cells = 0;
  const invalid = () => new ToolError([`Comillas no válidas en el registro ${rows.length + 1}.`,
    `Invalid quoting in record ${rows.length + 1}.`]);
  const finishField = () => {
    if (++cells > tableLimit) throw tableTooLarge();
    row.push(field);
    field = '';
    closed = false;
  };
  const finishRow = () => {
    finishField();
    rows.push(row);
    row = [];
  };

  for (let index = 0; index < source.length; index++) {
    const character = source[index];
    if (quoted) {
      if (character !== '"') field += character;
      else if (source[index + 1] === '"') { field += '"'; index++; }
      else { quoted = false; closed = true; }
    } else if (character === separator) finishField();
    else if (character === '\r' || character === '\n') {
      finishRow();
      if (character === '\r' && source[index + 1] === '\n') index++;
    } else if (closed) throw invalid();
    else if (character === '"') {
      if (field) throw invalid();
      quoted = true;
    } else field += character;
  }
  if (quoted) throw invalid();
  if (row.length || field || closed) finishRow();
  return rows;
}

export function csvToJson(input: string, separator = ','): string {
  const [headers, ...records] = parseCsv(input, separator);
  if (!headers?.length || headers.some(header => !header.trim()) || new Set(headers).size !== headers.length) throw invalidHeaders();
  const headerSize = headers.reduce((length, header) => length + JSON.stringify(header).length, 0);
  if (headerSize * records.length > outputLimit) throw tableTooLarge();
  const rows = records.map((record, index) => {
    if (record.length !== headers.length) throw new ToolError([
      `El registro ${index + 2} contiene ${record.length} columnas y se esperaban ${headers.length}.`,
      `Record ${index + 2} contains ${record.length} columns. Expected ${headers.length}.`,
    ]);
    return Object.fromEntries(headers.map((header, column) => [header, record[column]]));
  });
  const output = json(rows);
  if (output.length > outputLimit) throw tableTooLarge();
  return output;
}

function csvField(value: string, separator: string, protect = false): string {
  const formula = protect && (/^[\t\r\n]/.test(value) || /^\s*[=+\-@＝＋－＠]/.test(value));
  if (formula) value = "'" + value;
  return !value || formula || value.includes(separator) || /["\r\n]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value;
}

export function jsonToCsv(input: string, separator = ',', protect = false): string {
  validateSeparator(separator);
  const tree = parseJson(input);
  const invalid = () => new ToolError(['Introduce una lista JSON de objetos con nombres de columnas únicos y no vacíos.',
    'Enter a JSON array of objects with unique, non-empty column names.']);
  if (tree.type !== 'array' || !tree.children?.length || tree.children.some(row => row.type !== 'object')) throw invalid();

  const headers = new Set<string>();
  const rows = tree.children.map(row => {
    const fields = new Map<string, string>();
    for (const property of row.children ?? []) {
      const [key, value] = property.children!;
      const name = key.value as string;
      if (!name.trim() || fields.has(name)) throw invalid();
      headers.add(name);
      const text = value.type === 'null' ? '' : value.type === 'string' ? String(value.value) : input.slice(value.offset, value.offset + value.length);
      fields.set(name, csvField(text, separator, protect && value.type === 'string'));
    }
    return fields;
  });
  if (!headers.size) throw invalid();
  if (headers.size * (rows.length + 1) > tableLimit) throw tableTooLarge();

  const columns = [...headers];
  const lines = [columns.map(header => csvField(header, separator, protect)).join(separator)];
  let length = lines[0].length;
  if (length > outputLimit) throw tableTooLarge();
  for (const row of rows) {
    const line = columns.map(header => row.get(header) ?? '""').join(separator);
    length += line.length + 2;
    if (length > outputLimit) throw tableTooLarge();
    lines.push(line);
  }
  return lines.join('\r\n');
}

const delimiter = choice('separator', ['Separador', 'Delimiter'], ',', [
  [',', ['Coma (,)', 'Comma (,)']], [';', ['Punto y coma (;)', 'Semicolon (;)']], ['\t', ['Tabulador (TSV)', 'Tab (TSV)']],
]);

export const dataTools: Record<string, ToolDefinition> = {
  'json-format': {
    example, filename: 'devkit.json', action: ['Procesar JSON', 'Process JSON'],
    options: [
      choice('mode', ['Operación', 'Operation'], 'format', [
        ['format', ['Formatear', 'Format']], ['minify', ['Minificar', 'Minify']],
      ]),
      choice('indent', ['Indentación', 'Indentation'], '2', [
        ['2', ['2 espacios', '2 spaces']], ['4', ['4 espacios', '4 spaces']], ['tab', ['Tabulador', 'Tab']],
      ]),
    ],
    run: ({ input, options }) => result(formatJson(input, options['indent'], options['mode'] === 'minify')),
  },
  'json-validate': {
    example, action: ['Validar JSON', 'Validate JSON'], filename: 'validation.json',
    run: ({ input }) => ({
      text: json({ valid: true, type: parseJson(input).type }),
      status: ['JSON válido', 'Valid JSON'],
    }),
  },
  'csv-json': {
    example: 'id,nombre,ciudad\n001,Ana,"Madrid, España"\n002,Alex,Valencia', filename: 'data.json',
    action: ['Convertir a JSON', 'Convert to JSON'], options: [delimiter],
    note: ['La primera fila contiene las cabeceras. Los valores se conservan como texto, incluidos ceros iniciales. Admite campos entre comillas, saltos de línea y comillas dobles escapadas.',
      'The first row contains headers. Values stay as text, including leading zeroes. Supports quoted fields, line breaks and escaped double quotes.'],
    run: ({ input, options }) => result(csvToJson(input, options['separator'])),
  },
  'json-csv': {
    example: '[{"id":1,"nombre":"Ana","ciudad":"Madrid, España"},{"id":2,"nombre":"Alex","ciudad":"Valencia"}]',
    filename: 'data.csv', action: ['Convertir a CSV', 'Convert to CSV'],
    options: [delimiter, choice('formulas', ['Texto de fórmulas', 'Formula-like text'], 'preserve', [
      ['preserve', ['Conservar valores', 'Preserve values']], ['protect', ['Anteponer apóstrofo', 'Prefix apostrophe']],
    ])],
    note: ['Combina las columnas de todos los objetos. Los valores anidados se conservan como JSON y los nulos o ausentes quedan vacíos. Para hojas de cálculo, el apóstrofo opcional reduce el riesgo de fórmulas sin garantizarlo en todos los programas.',
      'Combines columns from all objects. Nested values stay as JSON and nulls or missing values are empty. For spreadsheets, the optional apostrophe reduces formula risk, with behavior depending on the program.'],
    run: ({ input, options }) => ({ text: jsonToCsv(input, options['separator'], options['formulas'] === 'protect'),
      filename: options['separator'] === '\t' ? 'data.tsv' : 'data.csv' }),
  },
};
