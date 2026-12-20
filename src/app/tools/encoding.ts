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

export function qrContent(input: string, mode: string) {
  if (mode === 'url' || !mode) return parseWebUrl(input).href;
  if (mode === 'text' && input) return input;
  try {
    const data = JSON.parse(input);
    if (mode === 'wifi') {
      const { ssid, password = '', type = 'WPA', hidden = false } = data;
      if (typeof ssid !== 'string' || !ssid || typeof password !== 'string' || !['WPA','WEP','nopass'].includes(type) || typeof hidden !== 'boolean') throw Error();
      const escape = (value: string) => value.replace(/([\\;,:\"])/g, '\\$1');
      return `WIFI:T:${type};S:${escape(ssid)};P:${escape(password)};H:${hidden};;`;
    }
    if (mode === 'vcard') {
      const { name, phone = '', email = '', organization = '' } = data;
      if (!name || [name,phone,email,organization].some(value => typeof value !== 'string')) throw Error();
      const escape = (value: string) => value.replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/([;,])/g,'\\$1');
      return ['BEGIN:VCARD','VERSION:3.0',`FN:${escape(name)}`, `N:${escape(name)};;;;`, phone && `TEL:${escape(phone)}`, email && `EMAIL:${escape(email)}`, organization && `ORG:${escape(organization)}`,'END:VCARD'].filter(Boolean).join('\r\n');
    }
  } catch { /* Localized validation below. */ }
  throw new ToolError(['Contenido QR no válido para el modo elegido.', 'Invalid QR content for the selected mode.']);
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
    options: [choice('mode',['Contenido','Content'],'url',[['url',['Enlace','Link']],['text',['Texto','Text']],['wifi',['Wi-Fi','Wi-Fi']],['vcard',['Contacto vCard','vCard contact']]]),
      choice('ecc',['Corrección de errores','Error correction'],'M',[['L',['L (7%)','L (7%)']],['M',['M (15%)','M (15%)']],['Q',['Q (25%)','Q (25%)']],['H',['H (30%)','H (30%)']]]),
      choice('size',['Tamaño PNG','PNG size'],'1024',['256','512','1024','2048'].map(size=>[size,[size+' px',size+' px']]))],
    note: ['Admite HTTP(S), texto, Wi-Fi (JSON con ssid, password, type y hidden) y contacto (JSON con name, phone, email y organization). Descarga SVG o PNG.',
      'Supports HTTP(S), text, Wi-Fi (JSON with ssid, password, type and hidden) and contact (JSON with name, phone, email and organization). Download SVG or PNG.'],
    run: ({ input, options }) => {
      const content = qrContent(input, options['mode']);
      const ecc = options['ecc'] || 'M';
      const pngSize = Number(options['size'] || '1024');
      if (!['L','M','Q','H'].includes(ecc) || ![256,512,1024,2048].includes(pngSize)) throw new ToolError(['Configuración QR no válida.', 'Invalid QR configuration.']);
      try {
        let qrModules: boolean[][] | undefined;
        const text = renderSVG(content, {
          ecc: ecc as 'L'|'M'|'Q'|'H', border: 4, pixelSize: 1,
          onEncoded: qr => { qrModules = qr.data; },
        });
        return { text, qrModules, pngSize };
      } catch (error) {
        if (!(error instanceof RangeError) || error.message !== 'Data too long') throw error;
        throw new ToolError(['El contenido es demasiado largo para generar un código QR.',
          'The content is too long to generate a QR code.']);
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
