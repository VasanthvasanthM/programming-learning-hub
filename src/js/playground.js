/**
 * The SQL playground's page controller.
 *
 * Owns the worker, the editor, the result table and the timeout. The worker
 * owns the database; this file never touches SQLite directly.
 *
 * Progressive enhancement: the markup ships a working <textarea> and a disabled
 * Run button. If this script fails to load, or WASM is unavailable, the reader
 * still sees the schema, the example queries and an honest message — rather
 * than a Run button that does nothing.
 */

const root = document.querySelector('[data-playground]');

if (root) {
  const editor = root.querySelector('[data-sql-input]');
  const runButton = root.querySelector('[data-run]');
  const resetButton = root.querySelector('[data-reset]');
  const output = root.querySelector('[data-output]');
  const status = root.querySelector('[data-status]');
  const examples = root.querySelectorAll('[data-example]');

  // Asset URLs are content-hashed, so they are passed in from the markup
  // rather than written here. A missing attribute is a build error, not a
  // runtime fallback.
  const workerUrl = root.dataset.worker;
  const scriptUrl = root.dataset.sqlScript;
  const wasmUrl = root.dataset.sqlWasm;

  /** How long a single query may run before the worker is killed. */
  const TIMEOUT_MS = 10_000;
  /** How long the initial ~700 KB download and WASM compile may take. */
  const LOAD_TIMEOUT_MS = 30_000;

  let worker = null;
  let nextId = 1;
  let pending = null;
  let ready = false;

  function setStatus(text, kind) {
    status.textContent = text;
    status.dataset.kind = kind || '';
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  /**
   * Every promise here is raced against a timer.
   *
   * A promise that never settles is what users report as "stuck at 100%", and
   * a WASM fetch over a bad connection is exactly the case that produces one.
   */
  function send(message, timeoutMs) {
    return new Promise((resolve, reject) => {
      const id = nextId;
      nextId += 1;

      const timer = setTimeout(() => {
        pending = null;
        // The worker may be mid-query and unresponsive, so it is terminated
        // rather than asked to stop. The next run builds a fresh one.
        if (worker) {
          worker.terminate();
          worker = null;
          ready = false;
        }
        reject(new Error(`Timed out after ${Math.round(timeoutMs / 1000)}s and was stopped.`));
      }, timeoutMs);

      pending = {
        id,
        resolve: (payload) => {
          clearTimeout(timer);
          pending = null;
          resolve(payload);
        },
        reject: (error) => {
          clearTimeout(timer);
          pending = null;
          reject(error);
        },
      };

      worker.postMessage({ id, ...message });
    });
  }

  async function ensureReady() {
    if (ready && worker) return;

    worker = new Worker(workerUrl);
    worker.onmessage = (event) => {
      if (pending && event.data && event.data.id === pending.id) pending.resolve(event.data);
    };
    worker.onerror = (event) => {
      if (pending) pending.reject(new Error(event.message || 'The database worker failed.'));
    };

    setStatus('Loading SQLite (about 700 KB, once)…', 'busy');
    const result = await send({ type: 'init', scriptUrl, wasmUrl }, LOAD_TIMEOUT_MS);
    if (!result.ok) throw new Error(result.error);
    ready = true;
  }

  /** Render one result set as a table, or a row count for a write. */
  function renderResults(payload) {
    if (!payload.results.length) {
      const changed = payload.rowsModified;
      return `<p class="pg-note">Statement completed in ${payload.elapsedMs} ms${
        changed ? ` · ${changed} row${changed === 1 ? '' : 's'} changed` : ''
      }. No rows returned.</p>`;
    }

    return payload.results
      .map((result) => {
        const head = result.columns.map((c) => `<th scope="col">${escapeHtml(c)}</th>`).join('');
        const body = result.values
          .map(
            (row) =>
              `<tr>${row
                .map((cell) =>
                  cell === null
                    ? '<td class="pg-null">NULL</td>'
                    : `<td>${escapeHtml(cell)}</td>`,
                )
                .join('')}</tr>`,
          )
          .join('');
        const count = result.values.length;
        return [
          '<div class="pg-table-wrap">',
          `<table class="pg-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`,
          `<p class="pg-note">${count} row${count === 1 ? '' : 's'} · ${payload.elapsedMs} ms</p>`,
          '</div>',
        ].join('');
      })
      .join('');
  }

  async function runQuery() {
    const sql = editor.value.trim();
    if (!sql) {
      setStatus('Nothing to run — the editor is empty.', 'error');
      return;
    }

    runButton.disabled = true;
    try {
      await ensureReady();
      setStatus('Running…', 'busy');
      const payload = await send({ type: 'exec', sql }, TIMEOUT_MS);

      if (!payload.ok) {
        output.innerHTML = `<pre class="pg-error">${escapeHtml(payload.error)}</pre>`;
        setStatus('SQLite returned an error.', 'error');
        return;
      }

      output.innerHTML = renderResults(payload);
      setStatus('Done.', 'ok');
    } catch (error) {
      output.innerHTML = `<pre class="pg-error">${escapeHtml(error.message)}</pre>`;
      setStatus('Stopped.', 'error');
    } finally {
      runButton.disabled = false;
    }
  }

  async function resetDatabase() {
    resetButton.disabled = true;
    try {
      await ensureReady();
      const payload = await send({ type: 'reset' }, TIMEOUT_MS);
      if (!payload.ok) throw new Error(payload.error);
      output.innerHTML = '';
      setStatus('Database reset. Every table is gone.', 'ok');
    } catch (error) {
      setStatus(error.message, 'error');
    } finally {
      resetButton.disabled = false;
    }
  }

  // Ctrl/Cmd + Enter runs, which is the convention in every SQL client.
  editor.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      runQuery();
    }
  });

  runButton.addEventListener('click', runQuery);
  resetButton.addEventListener('click', resetDatabase);

  for (const button of examples) {
    button.addEventListener('click', () => {
      const source = document.getElementById(button.dataset.example);
      if (!source) return;
      editor.value = source.textContent.trim();
      editor.focus();
      setStatus('Example loaded. Press Run, or Ctrl + Enter.', '');
    });
  }

  if (typeof WebAssembly === 'undefined') {
    setStatus('This browser has no WebAssembly, so the playground cannot run.', 'error');
  } else {
    runButton.disabled = false;
    resetButton.disabled = false;
    setStatus('Ready. SQLite downloads on your first Run.', '');
  }
}
