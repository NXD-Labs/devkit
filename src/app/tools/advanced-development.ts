import { choice, json, result, ToolDefinition, ToolError } from './contracts';
import type { SqlLanguage } from 'sql-formatter';

const timezone = { key: 'timezone', label: ['Zona horaria', 'Time zone'], kind: 'text', initial: 'UTC', maxLength: 80 } as const;
const start = { key: 'start', label: ['Desde (ISO opcional)', 'From (optional ISO)'], kind: 'text', initial: '', maxLength: 40 } as const;

export async function inspectCron(expression: string, zone: string, date = '') {
  try {
    const { CronExpressionParser } = await import('./cron-runtime');
    const currentDate = date ? new Date(date) : new Date();
    const clock = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, dateStyle: 'short', timeStyle: 'long' });
    if (!Number.isFinite(currentDate.getTime()) || !expression.trim() || expression.length > 200) throw Error();
    const schedule = CronExpressionParser.parse(expression, { tz: zone, currentDate });
    return { expression, timezone: zone, next: schedule.take(5).map(value => ({ utc: value.toISOString(), local: clock.format(value.toDate()) })) };
  } catch { throw new ToolError(['Expresión cron, zona horaria o fecha inicial no válida.', 'Invalid cron expression, time zone or start date.']); }
}

export function textCase(input: string, mode: string) {
  if (mode === 'upper') return input.toUpperCase();
  if (mode === 'lower') return input.toLowerCase();
  const words = input.replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2').replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, '$1 $2')
    .match(/[\p{L}\p{N}\p{M}]+/gu)?.map(word => word.toLowerCase()) ?? [];
  const capitalize = (word: string) => word.replace(/^\p{L}/u, letter => letter.toUpperCase());
  if (mode === 'camel') return words.map((word, index) => index ? capitalize(word) : word).join('');
  if (mode === 'pascal') return words.map(capitalize).join('');
  if (mode === 'title') return words.map(capitalize).join(' ');
  return words.join(mode === 'snake' ? '_' : '-');
}

export function textStatistics(input: string) {
  return { characters: [...input].length, utf16Units: input.length, words: input.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)?.length ?? 0,
    lines: input ? input.split(/\r\n|\n|\r/).length : 0, bytes: new TextEncoder().encode(input).length };
}

export function uniqueLines(input: string, ignoreCase: boolean) {
  const seen = new Set<string>();
  return input.split(/\r\n|\n|\r/).filter(line => {
    const key = ignoreCase ? line.toLowerCase() : line;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).join('\n');
}

export async function formatSql(input: string, dialect: string, compact: boolean) {
  try {
    const { format, supportedDialects } = await import('sql-formatter');
    if (!supportedDialects.includes(dialect as SqlLanguage)) throw Error();
    const formatted = format(input, { language: dialect as SqlLanguage, keywordCase: 'upper' });
    if (!compact) return formatted;
    // Keep literal and identifier whitespace and preserve the line ending of line comments.
    const tokens = /(?:--|#)[^\r\n]*(?:\r\n|\r|\n|$)|\/\*[\s\S]*?\*\/|\$([A-Za-z_][\w]*|)\$[\s\S]*?\$\1\$|'(?:''|\\[\s\S]|[^'])*'|"(?:""|\\[\s\S]|[^"])*"|`(?:``|\\[\s\S]|[^`])*`|\[(?:\]\]|[^\]])*\]|\s+/g;
    return formatted.replace(tokens, value => /^\s+$/.test(value) ? ' ' : value).trim();
  } catch { throw new ToolError(['SQL o dialecto no válido.', 'Invalid SQL or dialect.']); }
}

export const advancedTools: Record<string, ToolDefinition> = {
  cron: { example: '0 9 * * 1-5', filename: 'cron.json', action: ['Calcular ejecuciones', 'Calculate runs'], options: [timezone, start],
    note: ['Admite cron de cinco o seis campos, con expresiones predefinidas. Muestra cinco siguientes ejecuciones.', 'Supports five- or six-field cron and predefined expressions. Shows the next five runs.'],
    run: async ({ input, options }) => result(json(await inspectCron(input, options['timezone'], options['start']))) },
  'cron-build': { example: '', filename: 'cron.txt', action: ['Generar expresión', 'Generate expression'], options: [
    { key: 'minute', label: ['Minuto', 'Minute'], kind: 'text', initial: '0', maxLength: 50 }, { key: 'hour', label: ['Hora', 'Hour'], kind: 'text', initial: '9', maxLength: 50 },
    { key: 'day', label: ['Día del mes', 'Day of month'], kind: 'text', initial: '*', maxLength: 50 }, { key: 'month', label: ['Mes', 'Month'], kind: 'text', initial: '*', maxLength: 50 },
    { key: 'weekday', label: ['Día de semana', 'Weekday'], kind: 'text', initial: '1-5', maxLength: 50 },
  ], note: ['Combina los campos tradicionales. Admite comodines, intervalos y listas.', 'Combines traditional fields. Supports wildcards, ranges and lists.'],
  run: async ({ options }) => { const expression = ['minute','hour','day','month','weekday'].map(key => options[key].trim()).join(' '); await inspectCron(expression, 'UTC'); return result(expression); } },
  'text-case': { example: 'DevKit API example', filename: 'text.txt', action: ['Convertir texto', 'Convert text'], options: [choice('mode', ['Formato', 'Style'], 'camel', [
    ['camel',['camelCase','camelCase']], ['pascal',['PascalCase','PascalCase']], ['snake',['snake_case','snake_case']], ['kebab',['kebab-case','kebab-case']], ['title',['Título','Title']], ['upper',['Mayúsculas','Uppercase']], ['lower',['Minúsculas','Lowercase']],
  ])], run: ({ input, options }) => result(textCase(input, options['mode'])) },
  'text-stats': { example: 'DevKit · ¡Hola, mundo! 🌍\nProcesamiento local', filename: 'statistics.json', action: ['Contar texto','Analyze text'],
    note: ['Los caracteres se cuentan como puntos de código Unicode. Las palabras contienen letras o números.', 'Characters are counted as Unicode code points. Words contain letters or numbers.'], run: ({ input }) => result(json(textStatistics(input))) },
  'text-unique': { example: 'DevKit\nJSON\nDevKit\nQR', filename: 'unique.txt', action: ['Eliminar duplicados','Remove duplicates'], options: [choice('case', ['Mayúsculas y minúsculas', 'Letter case'], 'exact', [['exact',['Distinguir','Match case']],['ignore',['Ignorar','Ignore case']]])], run: ({ input, options }) => result(uniqueLines(input, options['case'] === 'ignore')) },
  'sql-format': { example: 'select id,name from users where active=1 order by name;', filename: 'query.sql', action: ['Procesar SQL','Process SQL'], options: [
    choice('dialect',['Dialecto','Dialect'],'sql', [['sql',['SQL','SQL']],['postgresql',['PostgreSQL','PostgreSQL']],['mysql',['MySQL','MySQL']],['sqlite',['SQLite','SQLite']],['transactsql',['SQL Server','SQL Server']]]),
    choice('mode',['Operación','Operation'],'format',[['format',['Formatear','Format']],['compact',['Compactar','Compact']]]),
  ], note: ['Procesa el texto de la consulta sin ejecutarlo.', 'Processes query text without executing it.'], run: async ({ input, options }) => result(await formatSql(input, options['dialect'], options['mode'] === 'compact')) },
};
