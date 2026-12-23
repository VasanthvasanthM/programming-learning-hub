/**
 * The SQL playground's database, running in a Web Worker.
 *
 * Why a worker rather than the main thread: SQLite is synchronous, and a
 * visitor can write `WITH RECURSIVE n AS (SELECT 1 UNION ALL SELECT n+1 FROM n)
 * SELECT * FROM n` by accident. On the main thread that freezes the tab with no
 * way back. In a worker it freezes one worker, which the page can terminate.
 *
 * The URLs of the vendored sql.js files are not hard-coded here. They are
 * content-hashed at build time, so the page reads them from the asset manifest
 * and sends them in the `init` message — a worker cannot resolve a manifest
 * key, and baking a hash into source would go stale on the next edit.
 */

/* global importScripts, initSqlJs */

let db = null;
let SQL = null;

/** Post a reply tagged with the request id, so the page can match it up. */
function reply(id, payload) {
  self.postMessage({ id, ...payload });
}

/**
 * Run one script and return a result per statement that produced rows.
 *
 * `db.exec` already splits on semicolons using SQLite's own tokenizer, so a
 * semicolon inside a string literal does not split a statement — which a naive
 * `split(';')` would get wrong.
 */
function run(sql) {
  const started = performance.now();
  const results = db.exec(sql);
  const elapsed = performance.now() - started;

  return {
    results: results.map((result) => ({
      columns: result.columns,
      values: result.values,
    })),
    // db.getRowsModified() reports the rows changed by the LAST INSERT, UPDATE
    // or DELETE. It is the only feedback a write statement gives, since those
    // produce no result set at all.
    rowsModified: db.getRowsModified(),
    elapsedMs: Math.round(elapsed * 10) / 10,
  };
}

self.onmessage = async (event) => {
  const { id, type, sql, scriptUrl, wasmUrl } = event.data || {};

  try {
    if (type === 'init') {
      importScripts(scriptUrl);
      SQL = await initSqlJs({
        // Without this, sql.js asks for `sql-wasm.wasm` relative to the script
        // — which does not exist, because the build renamed it to carry a
        // content hash.
        locateFile: () => wasmUrl,
      });
      db = new SQL.Database();
      reply(id, { ok: true, ready: true });
      return;
    }

    if (!db) {
      reply(id, { ok: false, error: 'The database is not ready yet.' });
      return;
    }

    if (type === 'reset') {
      db.close();
      db = new SQL.Database();
      reply(id, { ok: true, reset: true });
      return;
    }

    if (type === 'exec') {
      reply(id, { ok: true, ...run(sql) });
      return;
    }

    reply(id, { ok: false, error: `Unknown request: ${type}` });
  } catch (error) {
    // SQLite's messages are the useful part of the playground — "no such
    // column: naem" teaches more than "query failed" — so they are passed
    // through verbatim rather than wrapped.
    reply(id, { ok: false, error: String((error && error.message) || error) });
  }
};
