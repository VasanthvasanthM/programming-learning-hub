---
title: SQL playground
description: Run SQL in your browser against a real SQLite database. Nothing is uploaded, nothing is installed, and the whole engine is about 700 KB.
kind: reference
track: sql
nav: SQL
reviewed: 2026-12-23
ads: off
styles:
  - css/playground.css
scripts:
  - js/playground.js
answer: A real SQLite database running in your browser through WebAssembly. Type SQL, press Run, see the rows. Nothing is sent to a server, the database lives only in this tab, and reloading the page starts over.
faq:
  - question: Is my data sent anywhere?
    answer: No. SQLite is compiled to WebAssembly and runs inside your browser tab. There is no backend, no request carrying your SQL, and nothing stored after you close the tab.
  - question: Why does the first Run take a moment?
    answer: It downloads about 700 KB of WebAssembly and compiles it. That happens once per visit; afterwards every query is instant, and the file is cached for later visits.
  - question: Is this the same SQLite I would use on a server?
    answer: The same engine, compiled for the browser. Window functions, CTEs, JSON functions and STRICT tables all behave as they do on the command line.
  - question: Why did my query stop after ten seconds?
    answer: A runaway query — usually an unbounded recursive CTE — would otherwise hang the tab. Queries run in a background worker with a ten-second limit, and the worker is replaced when it is hit.
---

Type SQL, press **Run**. The database is real SQLite, running inside this tab
through WebAssembly — no server, no account, no upload.

<div class="pg" data-playground
     data-worker="{{asset:js/sql-worker.js}}"
     data-sql-script="{{asset:vendor/sql-wasm.js}}"
     data-sql-wasm="{{asset:vendor/sql-wasm.wasm}}">
  <div class="pg-bar">
    <button type="button" data-run disabled>Run</button>
    <button type="button" data-reset disabled>Reset database</button>
    <button type="button" data-example="pg-example-schema">Load the sample schema</button>
    <button type="button" data-example="pg-example-join">A join</button>
    <button type="button" data-example="pg-example-window">A window function</button>
    <span class="pg-spacer"></span>
    <span class="pg-status" data-status role="status">Loading the playground…</span>
  </div>
  <label class="pg-source" for="pg-sql">SQL to run</label>
  <textarea id="pg-sql" data-sql-input spellcheck="false" aria-describedby="pg-help">SELECT sqlite_version() AS version;</textarea>
  <div class="pg-out" data-output></div>
</div>

<p id="pg-help" class="pg-note">Ctrl + Enter runs the query. The database is
empty until you create something — start with <strong>Load the sample
schema</strong>.</p>

<pre class="pg-source" id="pg-example-schema">
CREATE TABLE customers (
    id      INTEGER PRIMARY KEY,
    name    TEXT    NOT NULL,
    country TEXT    NOT NULL
) STRICT;

CREATE TABLE orders (
    id          INTEGER PRIMARY KEY,
    customer_id INTEGER NOT NULL REFERENCES customers(id),
    ordered_on  TEXT    NOT NULL,
    total_cents INTEGER NOT NULL CHECK (total_cents >= 0)
) STRICT;

INSERT INTO customers (id, name, country) VALUES
    (1, 'Ana Silva',   'BR'),
    (2, 'Ravi Kumar',  'IN'),
    (3, 'Lin Wei',     'CN'),
    (4, 'Sam Okafor',  'NG'),
    (5, 'Mia Johansson','SE');

INSERT INTO orders (id, customer_id, ordered_on, total_cents) VALUES
    (101, 1, '2026-03-01', 41100),
    (102, 1, '2026-04-17',  2800),
    (103, 2, '2026-04-20', 48000),
    (104, 3, '2026-05-05', 16600),
    (105, 3, '2026-05-06', 24000),
    (106, 3, '2026-07-14', 47050),
    (107, 4, '2026-07-30', 13650),
    (109, 1, '2026-09-28', 31525);

SELECT 'schema created' AS result,
       (SELECT COUNT(*) FROM customers) AS customers,
       (SELECT COUNT(*) FROM orders)    AS orders;
</pre>

<pre class="pg-source" id="pg-example-join">
SELECT c.name,
       c.country,
       COUNT(o.id)                       AS orders,
       COALESCE(SUM(o.total_cents), 0) / 100.0 AS total_spent
FROM customers   AS c
LEFT JOIN orders AS o ON o.customer_id = c.id
GROUP BY c.id, c.name, c.country
ORDER BY total_spent DESC;
</pre>

<pre class="pg-source" id="pg-example-window">
SELECT c.name,
       o.ordered_on,
       o.total_cents / 100.0 AS amount,
       SUM(o.total_cents) OVER (PARTITION BY o.customer_id
                                ORDER BY o.ordered_on, o.id
                                ROWS UNBOUNDED PRECEDING) / 100.0 AS running_total,
       RANK() OVER (ORDER BY o.total_cents DESC) AS size_rank
FROM orders    AS o
JOIN customers AS c ON c.id = o.customer_id
ORDER BY c.name, o.ordered_on;
</pre>

## What you can do here

Everything SQLite can do, which is more than most people expect:

```text
window functions       ROW_NUMBER, RANK, LAG, LEAD, running totals
common table expressions   WITH, and WITH RECURSIVE
JSON                   json_extract, json_valid, json_array_length
strict tables          CREATE TABLE ... STRICT
upserts                INSERT ... ON CONFLICT DO UPDATE
partial indexes        CREATE UNIQUE INDEX ... WHERE
EXPLAIN QUERY PLAN     read the plan for your own query
generated columns      GENERATED ALWAYS AS (...) STORED
```

Start from **Load the sample schema** and then paste any query from the
lessons in this track. Every example on every page of this track was run
against the same engine you are about to use.

## What it is not

Being plain about the limits is more useful than a feature list.

```text
not persistent    the database lives in this tab. Reload and it is gone.
not shared        nobody else can see it, and you cannot send somebody a link
                  to your data — only to the page.
not a server      no network round trip, so no concurrency, no other
                  connections, and no transaction isolation to observe.
single writer     SQLite serialises writers anyway, so this matches how it
                  behaves on disk.
ten-second limit  a query that exceeds it is stopped. See below.
```

The last one deserves explaining rather than apologising for.

## Why there is a time limit

SQLite's API is synchronous. A query runs to completion before anything else
happens, which means a runaway query freezes whatever thread it is on — and on
a web page that thread is usually the one drawing the interface.

The classic way to write one is an unbounded recursive CTE:

```text
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n)
SELECT * FROM n;
```

There is no termination condition, so it generates integers until something
stops it. Try it — it is a useful thing to have seen.

Two decisions make that safe here:

**The database runs in a Web Worker**, not on the page's main thread. A
runaway query blocks the worker, and the page stays responsive enough to do
something about it.

**Every query is raced against a timer.** At ten seconds the worker is
terminated outright rather than asked politely to stop, because a worker
executing a synchronous query cannot receive a message. The next Run builds a
fresh worker — which is also why the time limit resets your database.

## Why the first run is slower

The engine is about 700 KB of WebAssembly, downloaded and compiled the first
time you press Run rather than when the page loads. That ordering is
deliberate: most readers arrive for the lessons and never press Run, and
making them all pay 700 KB for a button they will not use is the wrong trade.

Afterwards it is cached. The file name contains a hash of its contents, so it
is served with a one-year `immutable` cache header and a later visit pays
nothing — and an upgrade changes the name, so nobody is ever served a stale
engine.

## How this page is built

Worth stating, because "runs in your browser" is a claim people are right to
be sceptical of:

```text
sql.js 1.17.0        SQLite compiled to WebAssembly, vendored into this site
same origin          no CDN. A cross-origin Worker throws in every browser
                     and no header fixes it, so the files are served from here
pinned               the build fails if the installed version is not the one
                     these pages were reviewed against
content-hashed       immutable caching that cannot serve stale bytes
wasm-unsafe-eval     the CSP for this page only; every other page forbids it
no ads               permanently, on this page
```

There is no analytics event on your queries and no request that carries them.
The SQL never leaves the tab, because there is nowhere for it to go.
