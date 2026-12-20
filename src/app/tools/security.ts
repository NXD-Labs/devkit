import { decodeBase64, encodeBase64 } from './encoding';
import { choice, json, result, ToolDefinition, ToolError } from './contracts';

const toHex = (bytes: Uint8Array) => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');

export function generateUuid(version: string, now = Date.now()): string {
  if (version !== '7') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let timestamp = BigInt(now);
  for (let index = 5; index >= 0; index--) {
    bytes[index] = Number(timestamp & 255n);
    timestamp >>= 8n;
  }
  bytes[6] = (bytes[6] & 15) | 0x70;
  bytes[8] = (bytes[8] & 63) | 0x80;
  const hex = toHex(bytes);
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

const groups = [
  'abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '0123456789', '!@#$%^&*_-+=?',
];

function uniform(limit: number): number {
  const range = 0x100000000;
  const boundary = range - range % limit;
  const value = new Uint32Array(1);
  do { crypto.getRandomValues(value); } while (value[0] >= boundary);
  return value[0] % limit;
}

export function generatePassword(length: number, symbols: boolean): string {
  if (!Number.isInteger(length) || length < 8 || length > 128) {
    throw new ToolError(['Elige una longitud entera de 8 a 128.', 'Choose a whole-number length from 8 to 128.']);
  }
  const included = groups.slice(0, symbols ? 4 : 3);
  const alphabet = included.join('');
  let password: string;
  do {
    password = Array.from({ length }, () => alphabet[uniform(alphabet.length)]).join('');
  } while (included.some(group => !Array.from(password).some(character => group.includes(character))));
  return password;
}

export async function hashBytes(bytes: Uint8Array<ArrayBuffer>, algorithm: string): Promise<string> {
  if (algorithm === 'MD5') {
    const { md5 } = await import('@noble/hashes/legacy.js');
    return toHex(md5(bytes));
  }
  if (!['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'].includes(algorithm)) throw new Error('Invalid algorithm');
  return toHex(new Uint8Array(await crypto.subtle.digest(algorithm, bytes)));
}

export function hashText(input: string, algorithm: string): Promise<string> {
  return hashBytes(new TextEncoder().encode(input), algorithm);
}

export async function generateHmac(input: string, secret: string, algorithm: string, encoding: string): Promise<string> {
  if (!secret || !['SHA-256','SHA-384','SHA-512'].includes(algorithm)) throw new ToolError(['Introduce una clave y un algoritmo válidos.', 'Enter a valid key and algorithm.']);
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: algorithm }, false, ['sign']);
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(input)));
  return encoding === 'base64' ? btoa(String.fromCharCode(...bytes)) : toHex(bytes);
}

export function inspectJwt(input: string) {
  const [headerSegment, payloadSegment, signature, ...remaining] = input.trim().split('.');
  if (!headerSegment || !payloadSegment || signature === undefined || remaining.length ||
      ![headerSegment, payloadSegment, signature].every(segment => /^[A-Za-z0-9_-]*$/.test(segment))) {
    throw jwtError();
  }
  try {
    const header: unknown = JSON.parse(decodeBase64(headerSegment, true));
    const payload: unknown = JSON.parse(decodeBase64(payloadSegment, true));
    if (!header || typeof header !== 'object' || Array.isArray(header) ||
        !payload || typeof payload !== 'object' || Array.isArray(payload)) throw jwtError();
    return { header, payload, signaturePresent: signature.length > 0, verified: false };
  } catch { throw jwtError(); }
}
const jwtError = () => new ToolError(['Introduce un JWT compacto de tres segmentos válido.', 'Enter a valid three-segment compact JWT.']);

export const securityTools: Record<string, ToolDefinition> = {
  'file-hash': {
    example: '', inputLabel: ['Hash esperado (opcional)', 'Expected hash (optional)'], file: { label: ['Archivo binario','Binary file'], maxBytes: 32*1024*1024, required: true }, filename: 'file-hash.json', action: ['Verificar archivo','Verify file'],
    options: [choice('algorithm',['Algoritmo','Algorithm'],'SHA-256',['SHA-256','SHA-384','SHA-512','SHA-1','MD5'].map(name=>[name,[name,name]]))],
    note: ['Calcula el hash de los bytes del archivo sin convertirlos a texto. Límite de 32 MiB.', 'Hashes file bytes without decoding them as text. Limit of 32 MiB.'],
    run: async ({ input, file, options }) => {
      if (!file || file.size > 32*1024*1024) throw new ToolError(['Selecciona un archivo de hasta 32 MiB.', 'Select a file up to 32 MiB.']);
      const digest = await hashBytes(new Uint8Array(await file.arrayBuffer()), options['algorithm']);
      const expected = input.trim().toLowerCase();
      if (expected && (!/^[\da-f]+$/.test(expected) || expected.length !== digest.length)) throw new ToolError(['El hash esperado no tiene el formato del algoritmo seleccionado.', 'Expected hash does not match the selected algorithm format.']);
      return result(json({ algorithm: options['algorithm'], bytes: file.size, digest, matches: expected ? digest === expected : null }));
    },
  },
  hmac: { example: 'DevKit', exampleSecondary: 'demo-key', inputLabel: ['Mensaje','Message'], secondaryLabel: ['Clave secreta','Secret key'], filename: 'hmac.txt', action: ['Calcular HMAC','Calculate HMAC'],
    options: [choice('algorithm',['Algoritmo','Algorithm'],'SHA-256',['SHA-256','SHA-384','SHA-512'].map(name=>[name,[name,name]])), choice('encoding',['Salida','Output'],'hex',[['hex',['HEX','HEX']],['base64',['Base64','Base64']]])],
    note: ['El mensaje y la clave son UTF-8 y permanecen en la memoria del navegador.', 'Message and key are UTF-8 and stay in browser memory.'],
    run: async ({ input, secondary, options }) => result(await generateHmac(input, secondary, options['algorithm'], options['encoding'])) },
  uuid: {
    example: '', action: ['Generar UUID', 'Generate UUID'], filename: 'uuid.txt',
    options: [choice('version', ['Versión', 'Version'], '4', [
      ['4', ['UUID v4 (aleatorio)', 'UUID v4 (random)']], ['7', ['UUID v7 (ordenable por tiempo)', 'UUID v7 (time-sortable)']],
    ]), { key: 'count', label: ['Cantidad', 'Count'], kind: 'number', initial: '1', min: 1, max: 100 }],
    run: ({ options }) => {
      const count = Number(options['count']);
      if (!Number.isInteger(count) || count < 1 || count > 100) {
        throw new ToolError(['Elige una cantidad entera de 1 a 100.', 'Choose a whole-number count from 1 to 100.']);
      }
      return result(Array.from({ length: count }, () => generateUuid(options['version'])).join('\n'));
    },
  },
  password: {
    example: '', action: ['Generar contraseña', 'Generate password'], filename: 'password.txt',
    options: [
      { key: 'length', label: ['Longitud', 'Length'], kind: 'number', initial: '24', min: 8, max: 128 },
      choice('symbols', ['Símbolos', 'Symbols'], 'yes', [['yes', ['Incluir', 'Include']], ['no', ['Excluir', 'Exclude']]]),
    ],
    note: ['La contraseña permanece en memoria. Puedes copiarla o descargarla explícitamente.',
      'The password stays in memory. You can explicitly copy or download it.'],
    run: ({ options }) => result(generatePassword(Number(options['length']), options['symbols'] === 'yes')),
  },
  hash: {
    example: 'abc', action: ['Calcular hash', 'Calculate hash'], filename: 'hash.txt',
    options: [choice('algorithm', ['Algoritmo', 'Algorithm'], 'SHA-256',
      ['SHA-256', 'SHA-384', 'SHA-512', 'SHA-1', 'MD5'].map(name => [name, [name, name]]))],
    note: ['MD5 y SHA-1 sirven para comprobaciones heredadas. No los uses para contraseñas ni para criptografía moderna.',
      'MD5 and SHA-1 are for legacy checks. Do not use them for passwords or modern cryptography.'],
    run: async ({ input, options }) => result(await hashText(input, options['algorithm'])),
  },
  jwt: {
    example: [encodeBase64('{"alg":"none","typ":"JWT"}', true), encodeBase64('{"sub":"demo","name":"DevKit"}', true), ''].join('.'),
    action: ['Inspeccionar JWT', 'Inspect JWT'],
    note: ['La inspección decodifica los datos. La firma queda sin verificar y los datos podrían estar manipulados.',
      'Inspection decodes the data. The signature remains unverified and the data may have been tampered with.'],
    run: ({ input }) => result(json(inspectJwt(input))),
  },
};
