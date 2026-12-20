import type { Localized } from '../core/catalog';
import { result, ToolDefinition, ToolError, ToolRequest, ToolResult } from './contracts';

function runWorker(mode: 'regex' | 'diff', request: ToolRequest, signal: AbortSignal): Promise<ToolResult> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(signal.reason); return; }
    const worker = new Worker(new URL('./development.worker', import.meta.url), { type: 'module' });
    const dispose = () => {
      clearTimeout(timeout);
      worker.terminate();
      signal.removeEventListener('abort', cancel);
    };
    const cancel = () => { dispose(); reject(signal.reason); };
    let timeout = setTimeout(() => {
      dispose();
      reject(new ToolError(['No se pudo iniciar el trabajador local a tiempo.', 'The local worker could not start in time.']));
    }, 10000);
    signal.addEventListener('abort', cancel, { once: true });
    worker.onmessage = (event: MessageEvent<{ ready: true } | { result: ToolResult } | { label: Localized }>) => {
      if ('ready' in event.data) {
        clearTimeout(timeout);
        timeout = setTimeout(() => {
          dispose();
          reject(new ToolError(['Se superó el tiempo máximo de procesamiento.', 'Processing exceeded the time limit.']));
        }, 1500);
        worker.postMessage({ mode, request });
        return;
      }
      dispose();
      if ('result' in event.data) resolve(event.data.result);
      else reject(new ToolError(event.data.label));
    };
    worker.onerror = () => {
      dispose();
      reject(new ToolError(['No se pudo ejecutar el trabajador local.', 'The local worker could not run.']));
    };
  });
}

export const developmentTools: Record<string, ToolDefinition> = {
  regex: {
    example: 'DevKit 2026\nNXDLabs 2027', filename: 'matches.json',
    action: ['Buscar coincidencias', 'Find matches'],
    options: [
      { key: 'pattern', label: ['Patrón', 'Pattern'], kind: 'text', initial: '\\b\\d{4}\\b' },
      { key: 'flags', label: ['Indicadores', 'Flags'], kind: 'text', initial: 'g' },
    ],
    note: ['Sintaxis JavaScript. Usa g para ver varias coincidencias. La salida se limita a 500 coincidencias y el proceso se cancela si tarda demasiado.',
      'JavaScript syntax. Use g to see multiple matches. Output is limited to 500 matches and processing stops if it takes too long.'],
    run: (request, signal) => runWorker('regex', request, signal),
  },
  diff: {
    example: 'DevKit\nPrimera versión\nProcesamiento local\n',
    exampleSecondary: 'DevKit\nVersión 0.1\nProcesamiento local\n',
    inputLabel: ['Texto original', 'Original text'], secondaryLabel: ['Texto modificado', 'Modified text'],
    action: ['Comparar textos', 'Compare texts'], filename: 'diff.txt',
    note: ['La comparación distingue saltos de línea y resalta cambios con los prefijos + y −.',
      'The comparison distinguishes line breaks and marks changes with + and − prefixes.'],
    run: (request, signal) => runWorker('diff', request, signal),
  },
  markdown: {
    example: '# DevKit\n\nHerramientas **locales** para el navegador.\n\n- JSON\n- Base64\n\n```json\n{"local": true}\n```',
    filename: 'document.html', action: ['Previsualizar', 'Preview'],
    note: ['El HTML incrustado se muestra como texto y las imágenes no se cargan.',
      'Embedded HTML is shown as text and images are not loaded.'],
    run: async ({ input }) => {
      const { marked, Renderer } = await import('marked');
      const renderer = new Renderer();
      const escape = (text: string) => text.replace(/[&<>]/g, value => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[value]!);
      renderer.html = ({ text }) => escape(text);
      renderer.image = ({ text }) => escape(text);
      return result(await marked.parse(input, { renderer }));
    },
  },
};
