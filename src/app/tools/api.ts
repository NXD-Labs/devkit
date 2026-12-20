import { choice, json, result, ToolDefinition, ToolError, ToolRequest } from './contracts';
import { parseYaml } from './structured';
import { parseWebUrl } from './encoding';

const methods = ['GET','HEAD','POST','PUT','PATCH','DELETE','OPTIONS'];
function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function exploreOpenApi(input: string, search: string) {
  try {
    const doc = asObject(parseYaml(input, false));
    const version = String(doc['openapi'] ?? doc['swagger'] ?? '');
    if (!version || !doc['paths'] || typeof doc['paths'] !== 'object') throw Error();
    const operations = [];
    const info = asObject(doc['info']);
    const resolve = (value: unknown) => {
      const ref = asObject(value)['$ref'];
      if (typeof ref !== 'string' || !ref.startsWith('#/')) return value;
      return ref.slice(2).split('/').reduce<unknown>((current,key)=>{
        const object = asObject(current); const name = key.replace(/~1/g,'/').replace(/~0/g,'~');
        return Object.hasOwn(object,name) ? object[name] : undefined;
      },doc) ?? value;
    };
    for (const [path, item] of Object.entries(asObject(doc['paths']))) {
      const pathItem = asObject(item);
      for (const [method, operation] of Object.entries(pathItem)) {
        if (!methods.includes(method.toUpperCase()) && method !== 'trace') continue;
        const detail = asObject(operation);
        const summary = String(detail['summary'] ?? detail['operationId'] ?? '');
        if (search && !`${method} ${path} ${summary}`.toLowerCase().includes(search.toLowerCase())) continue;
        const parameters = [...(Array.isArray(pathItem['parameters']) ? pathItem['parameters'] : []), ...(Array.isArray(detail['parameters']) ? detail['parameters'] : [])].map(resolve);
        const servers = [detail['servers'],pathItem['servers'],doc['servers']].find(value=>Array.isArray(value) && value.length) as unknown[] | undefined;
        const server = String(asObject(servers?.[0])['url'] ?? (doc['host'] ? `https://${doc['host']}${doc['basePath'] ?? ''}` : ''));
        const requestBody = resolve(detail['requestBody']);
        const content = asObject(asObject(requestBody)['content']);
        const contentType = Object.keys(content)[0];
        const body = contentType ? asObject(content[contentType])['example'] ?? null : null;
        operations.push({ method: method.toUpperCase(), path, summary, parameters, requestBody: requestBody ?? null,
          example: { method: method.toUpperCase(), url: server.replace(/\/$/,'') + path, headers: contentType ? { 'Content-Type': contentType } : {}, body } });
        if (operations.length >= 500) break;
      }
      if (operations.length >= 500) break;
    }
    const output = json({ version, title: info['title'] ?? null, servers: doc['servers'] ?? [], operations });
    if (output.length > 2_000_000) throw Error();
    return output;
  } catch { throw new ToolError(['Especificación OpenAPI no válida o demasiado grande.', 'Invalid or overly large OpenAPI specification.']); }
}

export async function executeHttp(request: ToolRequest, signal: AbortSignal) {
  const url = parseWebUrl(request.input);
  const verb = request.options['method'];
  if (!methods.includes(verb) || url.username || url.password) throw new ToolError(['Método o URL no válidos.', 'Invalid method or URL.']);
  let headers: Headers;
  try {
    const input = JSON.parse(request.options['headers'] || '{}');
    if (!input || Array.isArray(input) || typeof input !== 'object' || Object.values(input).some(value => typeof value !== 'string')) throw Error();
    headers = new Headers(input);
  } catch { throw new ToolError(['Las cabeceras deben ser un objeto JSON con valores de texto.', 'Headers must be a JSON object with string values.']); }
  if (['GET', 'HEAD'].includes(verb) && request.secondary) throw new ToolError(['GET y HEAD no admiten cuerpo.', 'GET and HEAD do not accept a body.']);
  const controller = new AbortController();
  const abort = () => controller.abort(signal.reason);
  signal.addEventListener('abort', abort, { once: true });
  if (signal.aborted) abort();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  try {
    const start = performance.now();
    const response = await fetch(url.href, { method: verb, headers, body: request.secondary || undefined, mode: 'cors', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store', signal: controller.signal });
    const reader = response.body?.getReader();
    const decoder = new TextDecoder();
    let body = '', bytes = 0, truncated = false;
    if (reader) {
      try {
        while (true) {
          const next = await reader.read();
          if (next.done) break;
          const remaining = 1_048_576 - bytes;
          body += decoder.decode(next.value.subarray(0, remaining), { stream: true });
          bytes += next.value.length;
          if (bytes > 1_048_576) { truncated = true; break; }
        }
        body += decoder.decode();
      } finally { await reader.cancel().catch(() => undefined); }
    }
    return { status: response.status, statusText: response.statusText, elapsedMs: Math.round(performance.now()-start), headers: Object.fromEntries(response.headers.entries()), body, truncated };
  } catch { throw new ToolError(['No se pudo completar la petición. Comprueba CORS, red, redirecciones y el tiempo de espera.', 'Request failed. Check CORS, network, redirects and timeout.']); }
  finally { clearTimeout(timeout); signal.removeEventListener('abort', abort); }
}

export const apiTools: Record<string, ToolDefinition> = {
  openapi: { example: 'openapi: 3.0.3\ninfo:\n  title: DevKit API\n  version: 1.0.0\npaths:\n  /health:\n    get:\n      summary: Health check\n      responses:\n        "200":\n          description: OK', filename: 'openapi-report.json', action: ['Explorar API','Explore API'],
    options: [{ key: 'search', label: ['Filtrar operación','Filter operation'], kind: 'text', initial: '', maxLength: 100 }],
    note: ['Admite JSON y YAML. Muestra hasta 500 operaciones, sus parámetros y cuerpo declarado sin consultar endpoints ni resolver referencias externas.', 'Accepts JSON and YAML. Shows up to 500 operations, parameters and declared body without calling endpoints or resolving external references.'],
    run: ({ input, options }) => result(exploreOpenApi(input, options['search'])) },
  rest: { example: 'https://example.com/', exampleSecondary: '', inputLabel: ['URL de destino','Destination URL'], secondaryLabel: ['Cuerpo de la petición (opcional)','Request body (optional)'], manualRun: true,
    filename: 'response.json', action: ['Enviar petición','Send request'], options: [choice('method',['Método','Method'],'GET',methods.map(method=>[method,[method,method]])),
      { key: 'headers', label: ['Cabeceras (JSON)','Headers (JSON)'], kind: 'text', initial: '{}', maxLength: 8192 }],
    note: ['Al pulsar Enviar, los datos se transmiten al destino indicado. El navegador aplica CORS. No se incluyen cookies, ni se siguen redirecciones. Límite de respuesta: 1 MiB y 20 segundos.', 'Send transmits data to the specified destination. Browser CORS applies. Cookies are omitted and redirects are blocked. Response limit: 1 MiB and 20 seconds.'],
    run: async (request,signal) => result(json(await executeHttp(request,signal))) },
};
