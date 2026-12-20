/// <reference lib="webworker" />
import { compareText, evaluateRegex } from './development-operations';
import { ToolError, ToolRequest } from './contracts';

const worker = self as unknown as DedicatedWorkerGlobalScope;
worker.addEventListener('message', (event: MessageEvent<{ mode: 'regex' | 'diff'; request: ToolRequest }>) => {
  const { mode, request } = event.data;
  try {
    const result = mode === 'diff'
      ? compareText(request.input, request.secondary)
      : evaluateRegex(request.input, request.options['pattern'], request.options['flags']);
    worker.postMessage({ result });
  } catch (error) {
    const label = error instanceof ToolError ? error.label : ['Error de procesamiento.', 'Processing failed.'];
    worker.postMessage({ label });
  }
});
worker.postMessage({ ready: true });
