import { json, ToolError, ToolRequest } from './contracts';
import { validateSchema } from './schema-operations';

addEventListener('message', ({ data }: MessageEvent<ToolRequest>) => {
  try { postMessage({ result: { text: json(validateSchema(data.input, data.secondary, data.options['draft'])) } }); }
  catch (error) { postMessage({ label: error instanceof ToolError ? error.label : ['Esquema no válido.', 'Invalid schema.'] }); }
});
