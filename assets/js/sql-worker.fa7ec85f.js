let db = null;
let SQL = null;
function reply(id, payload) {
self.postMessage({ id, ...payload });
}
function run(sql) {
const started = performance.now();
const results = db.exec(sql);
const elapsed = performance.now() - started;
return {
results: results.map((result) => ({
columns: result.columns,
values: result.values,
})),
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
reply(id, { ok: false, error: String((error && error.message) || error) });
}
};