export type Language = 'es' | 'en';
export type Localized = readonly [es: string, en: string];
export type CategoryId =
  'data-formats' | 'encoding' | 'security' | 'networking' | 'development' |
  'api-client' | 'databases' | 'data-analysis' | 'design';

const category = (id: CategoryId, icon: string, label: Localized) => ({ id, icon, label });
export const categories = [
  category('data-formats', 'braces', ['JSON y datos', 'JSON & data']),
  category('encoding', 'binary', ['Codificación', 'Encoding']),
  category('security', 'shield-check', ['Seguridad', 'Security']),
  category('networking', 'network', ['Redes y sistemas', 'Networks & systems']),
  category('development', 'code-xml', ['Desarrollo', 'Development']),
  category('design', 'palette', ['Diseño', 'Design']),
  category('api-client', 'send', ['Cliente API', 'API client']),
  category('databases', 'database', ['Bases de datos', 'Databases']),
  category('data-analysis', 'chart-no-axes-column', ['Análisis de datos', 'Data analysis']),
];

export type DataType = 'text' | 'json' | 'markdown' | 'html' | 'report' | 'svg';
export interface Tool {
  id: string;
  route: string;
  category: CategoryId;
  icon: string;
  name: Localized;
  description: Localized;
  keywords: string;
  version: string;
  input: DataType | 'none';
  output: DataType;
  workflow: boolean;
  sensitivity: 'standard' | 'sensitive';
  persistence: 'memory-only';
  status: 'available';
}

function tool(id: string, category: CategoryId, icon: string, name: Localized,
              description: Localized, keywords: string, input: Tool['input'] = 'text',
              output: DataType = 'text', sensitive = false): Tool {
  return {
    id, route: '/tool/' + id, category, icon, name, description, keywords, version: '0.1.0',
    input, output, workflow: input !== 'none' && output !== 'report' && output !== 'svg', status: 'available',
    sensitivity: sensitive ? 'sensitive' : 'standard', persistence: 'memory-only',
  };
}

export const tools = [
  tool('json-format', 'data-formats', 'braces', ['Formateador JSON', 'JSON Formatter'],
    ['Formatea y minifica JSON con indentación configurable.', 'Format and minify JSON with configurable indentation.'],
    'prettify minify pretty print sangría aplanar beautify indent formato', 'json', 'json'),
  tool('base64', 'encoding', 'binary', ['Codificador Base64', 'Base64 Encoder'],
    ['Codifica y decodifica texto Base64 con soporte UTF-8.', 'Encode and decode Base64 text with UTF-8 support.'],
    'b64 base64url encode decode unicode codificar decodificar'),
  tool('uuid', 'security', 'fingerprint', ['Generador UUID', 'UUID Generator'],
    ['Genera identificadores únicos UUID v4 y v7.', 'Generate unique UUID v4 and v7 identifiers.'],
    'guid id ids identificadores random generar uuidv4 uuidv7', 'none'),
  tool('jwt', 'security', 'shield-check', ['Inspector JWT', 'JWT Inspector'],
    ['Inspecciona la cabecera y el contenido de un JWT.', 'Inspect the header and payload of a JWT.'],
    'json web token decodificar bearer decode claims auth jws', 'text', 'report', true),
  tool('regex', 'development', 'regex', ['Evaluador Regex', 'Regex Tester'],
    ['Prueba expresiones regulares y examina sus coincidencias.', 'Test regular expressions and inspect matches.'],
    'regexp regular expressions test patrón pattern javascript matching', 'text', 'report'),
  tool('ipv4', 'networking', 'network', ['Calculadora IPv4 y CIDR', 'IPv4 & CIDR Calculator'],
    ['Calcula subred, máscara, broadcast y rango de hosts.', 'Calculate subnet, mask, broadcast and host range.'],
    'ip subnet address redes tcp network netmask bits', 'text', 'report'),
  tool('hash', 'security', 'hash', ['Generador de hashes', 'Hash Generator'],
    ['Calcula huellas MD5, SHA-1, SHA-256, SHA-384 y SHA-512.', 'Calculate MD5, SHA-1, SHA-256, SHA-384 and SHA-512 digests.'],
    'digest resumen checksum criptografía crypto sha256 sha512 md5 sha1', 'text', 'text', true),
  tool('timestamp', 'encoding', 'clock-3', ['Conversor de timestamps', 'Timestamp Converter'],
    ['Convierte entre Unix, UTC y fechas ISO 8601.', 'Convert between Unix, UTC and ISO 8601 dates.'],
    'epoch time fecha hora convert date segundos milliseconds', 'text', 'report'),
  tool('json-validate', 'data-formats', 'file-check', ['Validador JSON', 'JSON Validator'],
    ['Valida la sintaxis JSON y localiza errores por línea.', 'Validate JSON syntax and locate errors by line.'],
    'validation syntax parse lint comprobar verificar analizar validate', 'json', 'report'),
  tool('url', 'encoding', 'link', ['Codificador URL', 'URL Encoder'],
    ['Codifica y decodifica componentes de URL y texto UTF-8.', 'Encode and decode URL components and UTF-8 text.'],
    'uri percent encode decode url escaping escape porcentaje codificar decodificar'),
  tool('csv-json', 'data-formats', 'file-spreadsheet', ['Conversor CSV a JSON', 'CSV to JSON Converter'],
    ['Convierte tablas CSV o TSV en una lista de objetos JSON.', 'Convert CSV or TSV tables into a JSON array of objects.'],
    'csv tsv spreadsheet excel tabla delimitador tabular data convertir', 'text', 'json'),
  tool('json-csv', 'data-formats', 'file-spreadsheet', ['Conversor JSON a CSV', 'JSON to CSV Converter'],
    ['Exporta objetos JSON a columnas y filas tabulares.', 'Export JSON objects to tabular rows and columns.'],
    'csv tsv spreadsheet excel tabla delimitador tabular data convertir export', 'json'),
  tool('url-inspector', 'networking', 'scan-search', ['Inspector de URL', 'URL Inspector'],
    ['Desglosa el dominio, la ruta, los parámetros y el fragmento de un enlace.', 'Break down a link into its domain, path, parameters and fragment.'],
    'url uri link querystring query string parametros analizar parse http https', 'text', 'json', true),
  tool('number-base', 'encoding', 'calculator', ['Conversor de bases numéricas', 'Number Base Converter'],
    ['Convierte enteros entre binario, octal, decimal y hexadecimal sin perder precisión.', 'Convert integers between binary, octal, decimal and hexadecimal without losing precision.'],
    'binary decimal octal hexadecimal radix base2 base8 base10 base16 binario conversor bigint number', 'text', 'json'),
  tool('qr', 'encoding', 'qr-code', ['Generador de códigos QR', 'QR Code Generator'],
    ['Crea un código QR escaneable a partir de un enlace.', 'Create a scannable QR code from a link.'],
    'qrcode url enlace link http https svg', 'text', 'svg'),
  tool('password', 'security', 'key-round', ['Generador de contraseñas', 'Password Generator'],
    ['Genera contraseñas con aleatoriedad criptográfica.', 'Generate passwords using cryptographic randomness.'],
    'pass contraseña credential seguridad security random clave', 'none', 'text', true),
  tool('diff', 'development', 'git-compare-arrows', ['Comparador de texto', 'Text Diff'],
    ['Compara dos textos y resalta adiciones y eliminaciones.', 'Compare two texts and highlight additions and removals.'],
    'comparar compare differences diff cambios code código line lines', 'text', 'report'),
  tool('markdown', 'development', 'file-text', ['Editor Markdown', 'Markdown Editor'],
    ['Edita Markdown con vista previa y código HTML.', 'Edit Markdown with a preview and HTML source.'],
    'md markup preview github docs render documentation', 'markdown', 'html'),
  tool('color', 'design', 'palette', ['Conversor de colores', 'Color Converter'],
    ['Convierte entre HEX, RGB, RGBA, HSL y HSV.', 'Convert between HEX, RGB, RGBA, HSL and HSV.'],
    'colour picker hexadecimal contraste css design rgba hsva diseño', 'text', 'report'),
];

export const availableCategories = categories.filter(category => tools.some(tool => tool.category === category.id));
export const toolById = (id: string) => tools.find(tool => tool.id === id);
export const categoryById = (id: string) => categories.find(category => category.id === id);
export const localize = (language: Language, label: Localized) => label[language === 'es' ? 0 : 1];

function normalize(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').trim();
}

export function searchTools(value: string): Tool[] {
  const terms = normalize(value).split(/\s+/).filter(Boolean);
  if (!terms.length) return tools;
  return tools.flatMap(tool => {
    const names = normalize(tool.name.join(' ') + ' ' + tool.id);
    const searchable = normalize([
      names, ...tool.description, tool.keywords, ...categoryById(tool.category)!.label,
    ].join(' '));
    if (!terms.every(term => searchable.includes(term))) return [];
    const score = terms.reduce((total, term) => total + (names.includes(term) ? 3 : 1), 0);
    return [{ tool, score }];
  }).sort((a, b) => b.score - a.score).map(match => match.tool);
}
