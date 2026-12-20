import type { Localized } from '../core/catalog';

export type Option =
  | { key: string; label: Localized; kind: 'select'; initial: string; items: ReadonlyArray<readonly [string, Localized]> }
  | { key: string; label: Localized; kind: 'number'; initial: string; min: number; max: number }
  | { key: string; label: Localized; kind: 'text'; initial: string; maxLength?: number };

export type Options = Readonly<Record<string, string>>;
export interface ToolRequest { input: string; secondary: string; options: Options; file?: File; }
export interface DiffPart { value: string; added?: boolean; removed?: boolean; }
export interface ToolResult {
  text: string;
  filename?: string;
  diff?: DiffPart[];
  color?: string;
  qrModules?: boolean[][];
  pngSize?: number;
  binary?: { blob: Blob; filename: string };
  status?: Localized;
}
export interface ToolDefinition {
  example: string;
  exampleSecondary?: string;
  inputLabel?: Localized;
  secondaryLabel?: Localized;
  action?: Localized;
  options?: Option[];
  filename?: string;
  file?: { label: Localized; accept?: string; maxBytes: number; required?: boolean };
  manualRun?: boolean;
  note?: Localized;
  run: (request: ToolRequest, signal: AbortSignal) => ToolResult | Promise<ToolResult>;
}
export const choice = (key: string, label: Localized, initial: string,
                       items: ReadonlyArray<readonly [string, Localized]>): Option =>
  ({ key, label, kind: 'select', initial, items });
export const result = (text: string): ToolResult => ({ text });
export const json = (value: unknown) => JSON.stringify(value, null, 2);

export class ToolError extends Error {
  constructor(readonly label: Localized) { super(label[1]); }
}
