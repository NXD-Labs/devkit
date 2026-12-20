import { renderSVG } from 'uqr';
import { choice, json, result, ToolDefinition, ToolError } from './contracts';

export function encodeBase64(text: string, urlSafe = false): string {
  const bytes = new TextEncoder().encode(text);
  const parts: string[] = [];
  for (let index = 0; index < bytes.length; index += 8192) {
    parts.push(String.fromCharCode(...bytes.subarray(index, index + 8192)));
  }
  const value = btoa(parts.join(''));
  return urlSafe ? value.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : value;
}

export function decodeBase64(text: string, urlSafe = false): string {
  let value = text.replace(/[\t\r\n ]/g, '');
  if (urlSafe) {
    if (!/^[\w-]*={0,2}$/.test(value)) throw new Error('Invalid Base64URL');
    value = value.replace(/-/g, '+').replace(/_/g, '/');
  }
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(value)) throw new Error('Invalid Base64');
  const bytes = Uint8Array.from(atob(value), character => character.charCodeAt(0));
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

export function convertTimestamp(raw: string, unit: string) {
  const value = raw.trim();
  let date: Date;
  if (/^[+-]?\d+$/.test(value) && unit !== 'iso') {
    const timestamp = Number(value);
    const milliseconds = unit === 'ms' || (unit === 'auto' && Math.abs(timestamp) >= 100_000_000_000);
    date = new Date(milliseconds ? timestamp : timestamp * 1000);
  } else if (unit === 'iso' || unit === 'auto') {
    const match = /^(\d{4})-(\d\d)-(\d\d)T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(value);
    if (!match) throw timestampError();
    const [, year, month, day] = match;
    const calendar = new Date(`${year}-${month}-${day}T00:00:00Z`);
    if (!Number.isFinite(calendar.getTime()) || calendar.getUTCDate() !== Number(day)) throw timestampError();
    date = new Date(value);
  } else throw timestampError();
  if (!Number.isFinite(date.getTime())) throw timestampError();
  return { iso: date.toISOString(), utc: date.toUTCString(), unixSeconds: date.getTime() / 1000, unixMilliseconds: date.getTime() };
}
const timestampError = () => new ToolError([
  'Introduce un entero Unix o una fecha ISO 8601 con zona horaria.',
  'Enter a Unix integer or an ISO 8601 date with a time zone.',
]);

export function parseWebUrl(input: string): URL {
  const link = input.trim();
  const url = /^https?:\/\/[^/\\\s]/i.test(link) ? URL.parse(link) : null;
  if (!url) throw new ToolError(['Introduce un enlace válido que empiece por https:// o http://.',
    'Enter a valid link starting with https:// or http://.']);
  return url;
}

export function convertNumberBase(input: string, requestedBase: string) {
  const match = /^([+-]?)(\S+)$/.exec(input.trim());
  const invalid = () => new ToolError(['Introduce un entero válido (hasta 4096 dígitos) para la base elegida.',
    'Enter a valid integer (up to 4096 digits) in the selected base.']);
  if (!match || match[2].length > 4098) throw invalid();
  const [, sign, raw] = match;
  const prefix = raw.slice(0, 2).toLowerCase();
  const formats = [
    { base: '2', prefix: '0b', pattern: /^[01]+$/ },
    { base: '8', prefix: '0o', pattern: /^[0-7]+$/ },
    { base: '10', prefix: '', pattern: /^\d+$/ },
    { base: '16', prefix: '0x', pattern: /^[0-9a-f]+$/i },
  ];
  const format = requestedBase === 'auto' ? formats.find(item => item.prefix === prefix) ?? formats[2]
    : formats.find(item => item.base === requestedBase);
  if (!format) throw invalid();
  const digits = format.prefix && prefix === format.prefix ? raw.slice(2) : raw;
  if (digits.length > 4096 || !format.pattern.test(digits)) throw invalid();
  const value = BigInt(format.prefix + digits) * (sign === '-' ? -1n : 1n);
  return { binary: value.toString(2), octal: value.toString(8), decimal: value.toString(10), hexadecimal: value.toString(16).toUpperCase() };
}

const direction = choice('mode', ['Operación', 'Operation'], 'encode', [
  ['encode', ['Codificar', 'Encode']], ['decode', ['Decodificar', 'Decode']],
]);

export const encodingTools: Record<string, ToolDefinition> = {
  base64: {
    example: 'DevKit · ¡Hola, mundo! 🌍', filename: 'base64.txt',
    options: [direction, choice('alphabet', ['Alfabeto', 'Alphabet'], 'standard', [
      ['standard', ['Estándar', 'Standard']], ['url', ['Base64URL', 'Base64URL']],
    ])],
    run: ({ input, options }) => {
      const url = options['alphabet'] === 'url';
      if (options['mode'] !== 'decode') return result(encodeBase64(input, url));
      try { return result(decodeBase64(input, url)); }
      catch { throw new ToolError(['Base64 o UTF-8 no válido.', 'Invalid Base64 or UTF-8.']); }
    },
  },
  url: {
    example: 'DevKit y espacios / 🛠', options: [direction], filename: 'url.txt',
    run: ({ input, options }) => {
      try { return result(options['mode'] === 'decode' ? decodeURIComponent(input) : encodeURIComponent(input)); }
      catch { throw new ToolError(['Codificación URL no válida.', 'Invalid URL encoding.']); }
    },
  },
  'number-base': {
    example: '0xDEADBEEF', filename: 'number-bases.json', action: ['Convertir número', 'Convert number'],
    options: [choice('base', ['Base de entrada', 'Input base'], 'auto', [
      ['auto', ['Automática (prefijos 0b, 0o, 0x)', 'Automatic (0b, 0o, 0x prefixes)']],
      ['2', ['Binario (2)', 'Binary (2)']], ['8', ['Octal (8)', 'Octal (8)']],
      ['10', ['Decimal (10)', 'Decimal (10)']], ['16', ['Hexadecimal (16)', 'Hexadecimal (16)']],
    ])],
    note: ['Admite enteros con signo. En modo automático, sin prefijo se interpreta como decimal. Los resultados son cadenas para conservar todos los dígitos.',
      'Supports signed integers. Automatic mode treats unprefixed inputs as decimal. Results are strings to preserve every digit.'],
    run: ({ input, options }) => result(json(convertNumberBase(input, options['base']))),
  },
  qr: {
    example: 'https://example.com/', filename: 'codigo-qr.svg',
    inputLabel: ['Enlace', 'Link'], action: ['Generar QR', 'Generate QR'],
    note: ['Pega un enlace que empiece por https:// o http://. Puedes escanear el resultado o descargarlo como SVG o PNG.',
      'Paste a link starting with https:// or http://. You can scan the result or download it as SVG or PNG.'],
    run: ({ input }) => {
      const url = parseWebUrl(input);
      try {
        let qrModules: boolean[][] | undefined;
        const text = renderSVG(url.href, {
          ecc: 'M', border: 4, pixelSize: 1,
          onEncoded: qr => { qrModules = qr.data; },
        });
        return { text, qrModules };
      } catch (error) {
        if (!(error instanceof RangeError) || error.message !== 'Data too long') throw error;
        throw new ToolError(['El enlace es demasiado largo para generar un código QR.',
          'The link is too long to generate a QR code.']);
      }
    },
  },
  timestamp: {
    example: '2026-01-01T00:00:00Z', filename: 'timestamp.json',
    options: [choice('unit', ['Formato de entrada', 'Input format'], 'auto', [
      ['auto', ['Automático', 'Automatic']], ['s', ['Unix en segundos', 'Unix seconds']],
      ['ms', ['Unix en milisegundos', 'Unix milliseconds']], ['iso', ['ISO 8601', 'ISO 8601']],
    ])],
    note: ['En modo automático, los enteros de valor absoluto igual o superior a 100 000 000 000 se leen como milisegundos.',
      'Automatic mode reads integers with an absolute value of 100,000,000,000 or greater as milliseconds.'],
    run: ({ input, options }) => result(json(convertTimestamp(input, options['unit']))),
  },
};
