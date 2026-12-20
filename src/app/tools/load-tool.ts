import { CategoryId, Tool } from '../core/catalog';
import type { ToolDefinition } from './contracts';

const load: Partial<Record<CategoryId, () => Promise<Record<string, ToolDefinition>>>> = {
  'data-formats': () => import('./data-formats').then(module => module.dataTools),
  encoding: () => import('./encoding').then(module => module.encodingTools),
  security: () => import('./security').then(module => module.securityTools),
  networking: () => import('./networking').then(module => module.networkTools),
  development: () => import('./development').then(module => module.developmentTools),
  design: () => import('./design').then(module => module.designTools),
  'api-client': () => import('./api').then(module => module.apiTools),
  databases: () => import('./database').then(module => module.databaseTools),
};

const specialized: Record<string, () => Promise<Record<string, ToolDefinition>>> = {
  'json-schema': () => import('./structured').then(module => module.structuredTools),
  'yaml-json': () => import('./structured').then(module => module.structuredTools),
  'toml-json': () => import('./structured').then(module => module.structuredTools),
  'cron': () => import('./advanced-development').then(module => module.advancedTools),
  'cron-build': () => import('./advanced-development').then(module => module.advancedTools),
  'text-case': () => import('./advanced-development').then(module => module.advancedTools),
  'text-stats': () => import('./advanced-development').then(module => module.advancedTools),
  'text-unique': () => import('./advanced-development').then(module => module.advancedTools),
  'sql-format': () => import('./advanced-development').then(module => module.advancedTools),
  'qr-reader': () => import('./qr-reader').then(module => module.qrReaderTools),
};

export async function loadTool(tool: Tool): Promise<ToolDefinition> {
  const definition = (await (specialized[tool.id] ?? load[tool.category])?.())?.[tool.id];
  if (!definition) throw new Error('Tool definition missing: ' + tool.id);
  return definition;
}
