import { Localized } from '../core/catalog';
import { ToolError, ToolRequest, ToolResult } from './contracts';

export function executeWorker(worker: Worker, request: ToolRequest, signal: AbortSignal, timeoutMs = 5000): Promise<ToolResult> {
  return new Promise((resolve, reject) => {
    const cleanup = () => { clearTimeout(timeout); signal.removeEventListener('abort', cancel); worker.terminate(); };
    const cancel = () => { cleanup(); reject(signal.reason); };
    const timeout = setTimeout(() => { cleanup(); reject(new ToolError(['Se superó el tiempo máximo de procesamiento.', 'Processing exceeded the time limit.'])); }, timeoutMs);
    signal.addEventListener('abort', cancel, { once: true });
    if (signal.aborted) { cancel(); return; }
    worker.onmessage = (event: MessageEvent<{ result: ToolResult } | { label: Localized }>) => {
      cleanup();
      if ('result' in event.data) resolve(event.data.result);
      else reject(new ToolError(event.data.label));
    };
    worker.onerror = () => { cleanup(); reject(new ToolError(['No se pudo ejecutar el trabajador local.', 'The local worker could not run.'])); };
    worker.postMessage(request);
  });
}
