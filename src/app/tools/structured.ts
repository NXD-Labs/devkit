import { parseDocument } from 'yaml';
import { parse as parseToml } from 'smol-toml';
import { choice, json, result, ToolDefinition, ToolError } from './contracts';
import { executeWorker } from './worker-client';

export function parseYaml(input: string, preserveIntegers = true): unknown {
  const document = parseDocument(input, { uniqueKeys: true, intAsBigInt: preserveIntegers });
  if (document.errors.length) throw new Error(document.errors[0].message);
  return document.toJS({ maxAliasCount: 30 });
}

function structuredJson(input: string, kind: 'YAML' | 'TOML') {
  try {
    const parsed = kind === 'YAML' ? parseYaml(input) : parseToml(input, { integersAsBigInt: true });
    const output = JSON.stringify(parsed, (_, value) => typeof value === 'bigint' ? value <= BigInt(Number.MAX_SAFE_INTEGER) && value >= BigInt(Number.MIN_SAFE_INTEGER) ? Number(value) : value.toString() : typeof value === 'number' && !Number.isFinite(value) ? String(value) : value, 2);
    if (output === undefined || output.length > 2_000_000) throw Error('Output limit');
    return output;
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    throw new ToolError([`${kind} no válido o demasiado complejo. ${message}`, `Invalid or overly complex ${kind}. ${message}`]);
  }
}

export const structuredTools: Record<string, ToolDefinition> = {
  'json-schema': {
    example: '{"name":"DevKit","version":1}', exampleSecondary: '{"type":"object","required":["name"],"properties":{"name":{"type":"string"}}}',
    inputLabel: ['Datos JSON', 'JSON data'], secondaryLabel: ['Esquema JSON', 'JSON Schema'], action: ['Validar esquema', 'Validate schema'], filename: 'schema-validation.json',
    options: [choice('draft', ['Versión', 'Draft'], '7', [['7', ['Draft 7', 'Draft 7']], ['2020', ['2020-12', '2020-12']]])],
    note: ['Valida estructura y referencias locales. Los formatos se tratan como anotaciones. No se descargan esquemas remotos.', 'Validates structure and local references. Formats are annotations. Remote schemas are not downloaded.'],
    run: (request, signal) => executeWorker(new Worker(new URL('./schema.worker', import.meta.url), { type: 'module' }), request, signal),
  },
  'yaml-json': {
    example: 'project: DevKit\nlocal: true\ntools:\n  - JSON\n  - QR', filename: 'data.json', action: ['Convertir a JSON', 'Convert to JSON'],
    note: ['Valida un documento YAML. Los enteros fuera del rango seguro se representan como cadenas y las referencias tienen un límite.', 'Validates a YAML document. Integers outside the safe range become strings and aliases have a limit.'],
    run: ({ input }) => result(structuredJson(input, 'YAML')),
  },
  'toml-json': {
    example: '[project]\nname = "DevKit"\nlocal = true\nversion = 1', filename: 'data.json', action: ['Convertir a JSON', 'Convert to JSON'],
    note: ['Convierte TOML a JSON. Los enteros fuera del rango seguro se representan como cadenas.', 'Converts TOML to JSON. Integers outside the safe range become strings.'],
    run: ({ input }) => result(structuredJson(input, 'TOML')),
  },
};
