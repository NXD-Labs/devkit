import initSqlJs from 'sql.js';
import { json, ToolRequest } from './contracts';
import { csvToJson, jsonToCsv } from './data-formats';

addEventListener('message', async ({ data }: MessageEvent<ToolRequest>) => {
  try {
    const SQL = await initSqlJs({ locateFile: () => new URL('./sqlite/sql-wasm-browser.wasm', self.location.href).href });
    const extension = data.file?.name.split('.').at(-1)?.toLowerCase();
    const tabular = extension === 'json' || extension === 'csv' || extension === 'tsv';
    const database = new SQL.Database(data.file && !tabular ? new Uint8Array(await data.file.arrayBuffer()) : undefined);
    try {
      if (tabular && data.file) {
        if (data.file.size > 1_048_576) throw Error('Tabular file exceeds 1 MiB');
        const source = new TextDecoder('utf-8',{fatal:true}).decode(await data.file.arrayBuffer());
        const rows: Record<string,string>[] = JSON.parse(csvToJson(extension === 'json' ? jsonToCsv(source) : source, extension === 'tsv' ? '\t' : ','));
        const columns = Object.keys(rows[0] ?? {});
        if (!columns.length) throw Error('Import requires at least one row');
        database.run('CREATE TABLE data ('+columns.map(column=>'"'+column.replace(/"/g,'""')+'" TEXT').join(',')+')');
        const statement = database.prepare('INSERT INTO data VALUES ('+columns.map(()=>'?').join(',')+')');
        try { for (const row of rows) statement.run(columns.map(column=>row[column])); } finally { statement.free(); }
      }
      if (data.secondary) database.run(data.secondary);
      const results = [];
      for (const statement of database.iterateStatements(data.input)) {
        const columns = statement.getColumnNames();
        const rows = [];
        let truncated = false;
        while (statement.step()) {
          if (rows.length >= 1000) { truncated = true; break; }
          rows.push(statement.get().map(value => value instanceof Uint8Array ? { bytes: value.length } : value));
        }
        results.push({ columns, rows, truncated, modified: columns.length ? null : database.getRowsModified() });
        if (results.length >= 50) break;
      }
      const text = json(results);
      const bytes = database.export();
      if (text.length > 2_000_000 || bytes.length > 32*1024*1024) throw Error('Output limit');
      postMessage({ result: { text, binary: { blob: new Blob([new Uint8Array(bytes).buffer], { type: 'application/x-sqlite3' }), filename: 'devkit.sqlite' } } });
    } finally { database.close(); }
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    postMessage({ label: ['No se pudo ejecutar SQLite. ' + message, 'SQLite execution failed. ' + message] });
  }
});
