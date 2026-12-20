import Ajv from 'ajv';
import Ajv2020 from 'ajv/dist/2020.js';
import { ToolError } from './contracts';

export function validateSchema(data: string, schemaText: string, draft: string) {
  try {
    const schema = JSON.parse(schemaText);
    const value = JSON.parse(data);
    const ajv = draft === '2020' ? new Ajv2020({ allErrors: true, strict: false, validateFormats: false }) : new Ajv({ allErrors: true, strict: false, validateFormats: false });
    const validate = ajv.compile(schema);
    const valid = validate(value);
    return { valid, errors: (validate.errors ?? []).slice(0, 100).map(error => ({ path: error.instancePath || '/', schemaPath: error.schemaPath, keyword: error.keyword, message: error.message, parameters: error.params })) };
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    throw new ToolError(['JSON o esquema no válido. ' + message, 'Invalid JSON or schema. ' + message]);
  }
}
