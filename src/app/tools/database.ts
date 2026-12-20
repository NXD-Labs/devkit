import { ToolDefinition } from './contracts';
import { executeWorker } from './worker-client';

export const databaseTools: Record<string, ToolDefinition> = {
  sqlite: {
    example: 'SELECT * FROM items ORDER BY id;', exampleSecondary: "CREATE TABLE items (id INTEGER, name TEXT);\nINSERT INTO items VALUES (1, 'DevKit'), (2, 'SQLite');",
    inputLabel: ['Consulta SQL','SQL query'], secondaryLabel: ['SQL de preparación (opcional)','Setup SQL (optional)'],
    file: { label: ['Base SQLite o tabla JSON/CSV/TSV (opcional)','SQLite database or JSON/CSV/TSV table (optional)'], accept: '.sqlite,.sqlite3,.db,.json,.csv,.tsv,application/x-sqlite3', maxBytes: 16*1024*1024 },
    filename: 'query-result.json', action: ['Ejecutar SQL','Run SQL'],
    note: ['Cada ejecución parte de una base vacía, una base importada o una tabla JSON/CSV/TSV cargada como texto en la tabla data. Aplica la preparación y ejecuta la consulta en un trabajador local. Descarga y vuelve a importar la base modificada. Se muestran hasta 1000 filas por sentencia.', 'Each run starts with an empty database, imported database or JSON/CSV/TSV table loaded as text into data. Setup and query run in a local worker. Download and re-import the modified database. Displays up to 1000 rows per statement.'],
    run: (request,signal) => executeWorker(new Worker(new URL('./sqlite.worker', import.meta.url), { type: 'module' }), request, signal, 10_000),
  },
};
