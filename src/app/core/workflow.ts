import { canTransfer, toolById } from './catalog';
import { maxFileBytes } from '../shared/browser';
import { ToolDefinition, ToolError, ToolResult } from '../tools/contracts';
import { loadTool } from '../tools/load-tool';

export interface StepConfig { toolId: string; options: Record<string,string>; secondary: string; }
export interface WorkflowStep extends StepConfig { definition: ToolDefinition; }

export async function makeStep(toolId: string, imported?: Partial<StepConfig>): Promise<WorkflowStep> {
  const tool = toolById(toolId);
    if (!tool?.workflow) throw new ToolError(['Herramienta incompatible con workflows.', 'Tool incompatible with workflows.']);
  const definition = await loadTool(tool);
  const options = Object.fromEntries((definition.options ?? []).map(option => {
    const candidate = imported?.options?.[option.key];
    const valid = typeof candidate === 'string' && (option.kind === 'select' ? option.items.some(item => item[0] === candidate) : option.kind === 'number' ? Number.isFinite(Number(candidate)) && Number(candidate) >= option.min && Number(candidate) <= option.max : candidate.length <= (option.maxLength ?? 2048));
    return [option.key, valid ? candidate : option.initial];
  }));
  const secondary = typeof imported?.secondary === 'string' ? imported.secondary : definition.exampleSecondary ?? '';
  return { toolId, definition, options, secondary };
}

export async function executeWorkflow(input: string, steps: readonly WorkflowStep[], signal: AbortSignal, progress: (index: number, result: ToolResult) => void) {
  if (!steps.length || steps.length > 10) throw new ToolError(['Configura de 1 a 10 pasos.', 'Configure 1 to 10 steps.']);
  let text = input;
  for (let index = 0; index < steps.length; index++) {
    signal.throwIfAborted();
    const step = steps[index];
    const tool = toolById(step.toolId);
    if (!tool?.workflow || (index > 0 && !canTransfer(toolById(steps[index-1].toolId)!.output, tool))) throw new ToolError([`Formatos incompatibles en el paso ${index+1}.`, `Incompatible formats at step ${index+1}.`]);
    if ([text,step.secondary].some(value => new Blob([value]).size > maxFileBytes)) throw new ToolError([`La entrada del paso ${index+1} supera 1 MiB.`, `Step ${index+1} input exceeds 1 MiB.`]);
    const result = await step.definition.run({ input: text, secondary: step.secondary, options: step.options },signal);
    signal.throwIfAborted();
    progress(index,result);
    text = result.text;
  }
  return text;
}
