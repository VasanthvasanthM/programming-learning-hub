---
title: Reading EXPLAIN
description: How to read a query plan, what SCAN and SEARCH really mean, how join order shows up, and the difference between an estimated plan and a measured one.
kind: lesson
track: sql
block: I · Performance
order: 54
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: EXPLAIN shows how the database intends to run a query. Read it for the access method on each table — SCAN means every row, SEARCH means an index lookup — and for any temporary sort or hash it has to build.
faq:
  - question: What is the difference between EXPLAIN and EXPLAIN ANALYZE?
    answer: EXPLAIN shows the estimated plan without running the query. EXPLAIN ANALYZE runs it and reports actual row counts and timings, which is what you need when the estimate is wrong.
  - question: What should I look for first?
    answer: A SCAN on a large table, a temporary sort, and any step whose estimated row count is wildly different from reality. Those three cover most slow queries.
  - question: Why does the plan change when I change a literal?
    answer: Because the planner estimates how many rows each value matches. A different literal can make an index worth using, or not — assuming your engine keeps per-value statistics.
  - question: Is a SCAN always bad?
    answer: No. Scanning a small table, or one where most rows match, is cheaper than an index lookup per row. A SCAN is only a problem when it is large and avoidable.
---

A query plan is the database telling you what it is about to do. Reading one
is a skill with a small vocabulary.

```sql standalone
CREATE TABLE customers (
    id   INTEGER PRIMARY KEY,
    name TEXT    NOT NULL,
    city TEXT    NOT NULL
) STRICT;

CREATE TABLE orders (
    id          INTEGER PRIMARY KEY,
    customer_id INTEGER NOT NULL REFERENCES customers(id),
    status      TEXT    NOT NULL,
    total_cents INTEGER NOT NULL
) STRICT;

INSERT INTO customers (id, name, city)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 100)
SELECT i, 'Customer ' || i, CASE i % 4 WHEN 0 THEN 'Lagos' WHEN 1 THEN 'Osaka'
                                       WHEN 2 THEN 'Milan' ELSE 'Accra' END
FROM n;

INSERT INTO orders (id, customer_id, status, total_cents)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 500)
SELECT i, (i % 100) + 1, CASE i % 5 WHEN 0 THEN 'cancelled' ELSE 'shipped' END, i * 100
FROM n;

ANALYZE;

EXPLAIN QUERY PLAN
SELECT c.name, o.total_cents
FROM orders AS o
JOIN customers AS c ON c.id = o.customer_id
WHERE c.city = 'Osaka';
```

```output
id | parent | notused | detail
---+--------+---------+---------------------------------------------
3  | 0      | 0       | SCAN o
6  | 0      | 0       | BLOOM FILTER ON c (id=?)
14 | 0      | 0       | SEARCH c USING INTEGER PRIMARY KEY (rowid=?)
(3 rows)
```

Three lines. Taking the vocabulary one word at a time:

```text
SCAN t                        read every row of t
SEARCH t USING INDEX x (c=?)  descend index x to find matching rows
SEARCH t USING INTEGER
       PRIMARY KEY (rowid=?)  look up one row directly by its rowid
USING COVERING INDEX          answered from the index; table not read
USE TEMP B-TREE FOR ORDER BY  the database sorted the rows itself
USE TEMP B-TREE FOR GROUP BY  the database grouped by building a temp index
CO-ROUTINE / MATERIALIZE      a subquery, streamed or written to a temp table
BLOOM FILTER ON t (c=?)       a cheap pre-check that skips doomed lookups
```

So the plan above reads: scan all 500 orders, and for each one fetch its
customer directly by primary key, discarding the ones not in Osaka.

Note which table is scanned. The filter is on `customers.city`, and there is
no index on `city` — so SQLite cannot find the Osaka customers without
reading every customer. Given that, it starts from `orders` instead and
checks each order's city on the way through.

The `BLOOM FILTER` line is SQLite being clever about the lookup: a small
probabilistic structure that answers "is this id definitely absent?" without
touching the table, so hopeless probes are skipped. You will see it on joins
like this one, and it is a symptom rather than a fix — the real problem is
still the missing index.

A plan is a **tree of nested loops**, not a list of steps. Read it inside-out.

| What you see | Means |
| --- | --- |
| `SCAN table` | Every row read — fine on a small table, or when most rows match |
| `SEARCH table USING INDEX` | The index was used |
| `USING COVERING INDEX` | Answered from the index alone, without touching the table |
| `USE TEMP B-TREE FOR ORDER BY` | A sort, because no index provided the order |

| Tool | Gives |
| --- | --- |
| `EXPLAIN` | The plan, with **estimates** |
| `EXPLAIN ANALYZE` | The plan plus **actual** rows and timings |

:::warning
`EXPLAIN ANALYZE` on a write **executes the write**. Wrap it in a transaction
and roll back.
:::

## Join order

The plan's indentation and row order tell you which table drives the join.

```sql standalone
CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT NOT NULL, city TEXT NOT NULL) STRICT;
CREATE TABLE orders (
    id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL, total_cents INTEGER NOT NULL
) STRICT;
CREATE INDEX idx_customers_city ON customers(city);
CREATE INDEX idx_orders_customer ON orders(customer_id);

INSERT INTO customers (id, name, city)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 100)
SELECT i, 'Customer ' || i, CASE i % 4 WHEN 0 THEN 'Lagos' WHEN 1 THEN 'Osaka'
                                       WHEN 2 THEN 'Milan' ELSE 'Accra' END FROM n;
INSERT INTO orders (id, customer_id, total_cents)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 500)
SELECT i, (i % 100) + 1, i * 100 FROM n;
ANALYZE;

EXPLAIN QUERY PLAN
SELECT c.name, o.total_cents
FROM orders AS o
JOIN customers AS c ON c.id = o.customer_id
WHERE c.city = 'Osaka';
```

```output
id | parent | notused | detail
---+--------+---------+---------------------------------------------------------
5  | 0      | 0       | SEARCH c USING INDEX idx_customers_city (city=?)
10 | 0      | 0       | SEARCH o USING INDEX idx_orders_customer (customer_id=?)
(2 rows)
```

Now `customers` is searched by city, and `orders` is searched per matching
customer. In a two-table nested loop like this one the lines are listed
outermost first, so the line below runs once per row the line above
produces.

```text
SEARCH customers USING INDEX idx_customers_city (city=?)   <- outer: 25 rows
SEARCH orders USING INDEX idx_orders_customer (...)        <- inner: per row
```

That is a nested loop join, and reading it as a loop is the whole trick:
**outer row count × inner cost = the work.** Which is why the planner wants
the smallest filtered set on the outside, and why SQLite reordered your
`FROM` clause without being asked. The order you wrote is a suggestion.

Do not lean too hard on the listing order, though. SQLite prints these rows
in `id` order, and on more complex plans that is not the same as loop
nesting — the `parent` column is the real structure. The dependable reading
is per table: which access method, and is there a bound search key. A
`SEARCH … (rowid=?)` must be the inner side of something, because the `?`
has to come from somewhere.

## The three things to look for

### 1. A SCAN on a big table

```sql standalone
CREATE TABLE events (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, kind TEXT NOT NULL) STRICT;
INSERT INTO events (id, user_id, kind)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 2000)
SELECT i, (i % 200) + 1, 'click' FROM n;
ANALYZE;

EXPLAIN QUERY PLAN SELECT * FROM events WHERE user_id = 42;
```

```output
id | parent | notused | detail
---+--------+---------+------------
2  | 0      | 0       | SCAN events
(1 row)
```

2000 rows read to return about 10. The fix is an index, and the plan is how
you know you need one.

### 2. A temporary sort

```sql standalone
CREATE TABLE events (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, at TEXT NOT NULL) STRICT;
CREATE INDEX idx_events_user ON events(user_id);
INSERT INTO events (id, user_id, at)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 2000)
SELECT i, (i % 200) + 1, '2026-' || printf('%02d', (i % 12) + 1) || '-01' FROM n;
ANALYZE;

EXPLAIN QUERY PLAN
SELECT * FROM events WHERE user_id = 42 ORDER BY at DESC LIMIT 10;
```

```output
id | parent | notused | detail
---+--------+---------+------------------------------------------------------
5  | 0      | 0       | SEARCH events USING INDEX idx_events_user (user_id=?)
21 | 0      | 0       | USE TEMP B-TREE FOR ORDER BY
(2 rows)
```

`USE TEMP B-TREE FOR ORDER BY` means every matching row was fetched and then
sorted, so `LIMIT 10` saved nothing. The index on `(user_id, at)` removes it —
that is the progression the indexes page walks through.

### 3. An estimate that is wrong

This is the one that needs `EXPLAIN ANALYZE` rather than `EXPLAIN`, because
an estimate cannot tell you it is wrong.

```text
PostgreSQL   EXPLAIN (ANALYZE, BUFFERS) SELECT ...
MySQL 8.0.18+ EXPLAIN ANALYZE SELECT ...
SQL Server   SET STATISTICS IO, TIME ON   (or the actual execution plan)
SQLite       .eqp full in the CLI, or compare with a COUNT
```

What you are looking for in PostgreSQL output is the gap between the two
numbers it prints per node:

```text
Seq Scan on orders  (cost=0.00..18.50 rows=1 width=16)
                    (actual time=0.015..2.104 rows=48219 loops=1)
                                            ^^^^^^^^^^^
     estimated 1 row, got 48219. Everything above this node
     was planned for the wrong size.
```

An estimate off by four orders of magnitude is the signature of stale
statistics, a correlated predicate the planner assumes is independent, or an
expression it cannot reason about. Fixing the estimate usually fixes the plan
without touching the query.

SQLite has no `EXPLAIN ANALYZE`, so the equivalent is to check the real
cardinality by hand:

```sql standalone
CREATE TABLE orders (id INTEGER PRIMARY KEY, status TEXT NOT NULL) STRICT;
INSERT INTO orders (id, status)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 1000)
SELECT i, CASE WHEN i % 100 = 0 THEN 'cancelled' ELSE 'shipped' END FROM n;
ANALYZE;

SELECT status, COUNT(*) AS actual_rows FROM orders GROUP BY status;
SELECT stat AS what_the_planner_believes FROM sqlite_stat1 WHERE tbl = 'orders';
```

```output
status    | actual_rows
----------+------------
cancelled | 10
shipped   | 990
(2 rows)

what_the_planner_believes
-------------------------
1000
(1 row)
```

The planner has one number for the whole table and no index on `status` at
all. Knowing what it does and does not know is most of the skill.

## EXPLAIN does not run the query

```sql standalone
CREATE TABLE t (id INTEGER PRIMARY KEY, n INTEGER NOT NULL) STRICT;
INSERT INTO t VALUES (1, 1), (2, 2);

EXPLAIN QUERY PLAN DELETE FROM t;

SELECT COUNT(*) AS rows_still_here FROM t;
```

```output
id | parent | notused | detail
---+--------+---------+-------
(0 rows)

rows_still_here
---------------
2
(1 row)
```

Both rows survived. `EXPLAIN` plans and returns, which makes it safe to run
against a `DELETE` or `UPDATE` you are nervous about — and is exactly why it
cannot tell you how long the statement would take.

`EXPLAIN ANALYZE` **does** run it, including the writes. On PostgreSQL the
standard safety is to wrap it in a transaction and roll back.

## A worked example

```sql standalone
CREATE TABLE posts (
    id        INTEGER PRIMARY KEY,
    author_id INTEGER NOT NULL,
    status    TEXT    NOT NULL,
    published TEXT    NOT NULL,
    title     TEXT    NOT NULL
) STRICT;

CREATE TABLE authors (id INTEGER PRIMARY KEY, name TEXT NOT NULL) STRICT;

INSERT INTO authors (id, name)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 50)
SELECT i, 'Author ' || i FROM n;

INSERT INTO posts (id, author_id, status, published, title)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 1000)
SELECT i, (i % 50) + 1,
       CASE WHEN i % 10 = 0 THEN 'draft' ELSE 'published' END,
       '2026-' || printf('%02d', (i % 12) + 1) || '-01',
       'Post ' || i
FROM n;

ANALYZE;

EXPLAIN QUERY PLAN
SELECT p.title, a.name
FROM posts AS p
JOIN authors AS a ON a.id = p.author_id
WHERE p.status = 'published' AND p.author_id = 7
ORDER BY p.published DESC
LIMIT 20;
```

```output
id | parent | notused | detail
---+--------+---------+---------------------------------------------
5  | 0      | 0       | SEARCH a USING INTEGER PRIMARY KEY (rowid=?)
9  | 0      | 0       | SCAN p
26 | 0      | 0       | USE TEMP B-TREE FOR ORDER BY
(3 rows)
```

Two problems: `posts` is scanned despite `WHERE p.author_id = 7`, and the
`ORDER BY` built a temporary B-tree. The author lookup is by primary key and
is as cheap as a lookup gets, so it is not one of the problems.

```sql standalone
CREATE TABLE posts (
    id INTEGER PRIMARY KEY, author_id INTEGER NOT NULL, status TEXT NOT NULL,
    published TEXT NOT NULL, title TEXT NOT NULL
) STRICT;
CREATE TABLE authors (id INTEGER PRIMARY KEY, name TEXT NOT NULL) STRICT;

CREATE INDEX idx_posts_author_status_published
    ON posts(author_id, status, published);

INSERT INTO authors (id, name)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 50)
SELECT i, 'Author ' || i FROM n;
INSERT INTO posts (id, author_id, status, published, title)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 1000)
SELECT i, (i % 50) + 1,
       CASE WHEN i % 10 = 0 THEN 'draft' ELSE 'published' END,
       '2026-' || printf('%02d', (i % 12) + 1) || '-01', 'Post ' || i FROM n;
ANALYZE;

EXPLAIN QUERY PLAN
SELECT p.title, a.name
FROM posts AS p
JOIN authors AS a ON a.id = p.author_id
WHERE p.status = 'published' AND p.author_id = 7
ORDER BY p.published DESC
LIMIT 20;
```

```output
id | parent | notused | detail
---+--------+---------+----------------------------------------------------------------------------------
6  | 0      | 0       | SEARCH a USING INTEGER PRIMARY KEY (rowid=?)
10 | 0      | 0       | SEARCH p USING INDEX idx_posts_author_status_published (author_id=? AND status=?)
(2 rows)
```

The scan is gone and the sort is gone. The index is on
`(author_id, status, published)` — two equality columns then the sort column,
which is the shape that lets one index do both jobs: find the matching rows,
and hand them back already in `published` order.

The author lookup remains, and should.

## Why it works

A query says *what*; the planner decides *how*. Between them sits a cost
model, and every plan you read is the cheapest option it could find under
that model.

The model is built on estimated row counts. For each step the planner asks
how many rows come out, because that number is what the next step is charged
for — and in a nested loop it is a multiplier. That is why a bad estimate
early in a plan is so much worse than a bad estimate late: everything above
it was costed against a number that was never true.

Reading a plan is therefore reading a chain of multiplications. `SCAN` costs
the table's row count. `SEARCH` costs a tree descent per outer row. A temp
B-tree costs a sort of everything that reached it. The plan is slow where one
of those numbers is large, and your job is to find which one — not to
recognise a plan shape as good or bad in the abstract.

This is also why `EXPLAIN` and `EXPLAIN ANALYZE` answer different questions.
`EXPLAIN` tells you what the planner believes. `EXPLAIN ANALYZE` tells you
what happened. When a query is slow for a reason you cannot see, the gap
between those two is almost always where the reason is — and no amount of
staring at the estimated plan reveals it, because the estimated plan is the
thing that is wrong.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Reading the plan as a sequence of steps | It is a tree of nested loops | Read it inside-out |
| Treating every `SCAN` as a bug | A scan of a small table is correct | Compare rows scanned with rows returned |
| Trusting the estimate | Estimates can be far out | `EXPLAIN ANALYZE`, and compare estimated to actual |
| Tuning without statistics | Conclusions based on nothing | Run `ANALYZE` first |
| Assuming your `FROM` order is the join order | The planner reorders freely | Read the plan |
| `EXPLAIN ANALYZE` on a write in production | It performs the write | Wrap in a transaction, roll back |

## Practice

<details><summary>Diagnose a slow dashboard query from its plan alone, then prove the fix.</summary>

The query, and the schema it runs against:

```sql standalone
CREATE TABLE users (
    id      INTEGER PRIMARY KEY,
    country TEXT    NOT NULL,
    plan    TEXT    NOT NULL
) STRICT;

CREATE TABLE sessions (
    id         INTEGER PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id),
    started_at TEXT    NOT NULL,
    seconds    INTEGER NOT NULL
) STRICT;

INSERT INTO users (id, country, plan)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 200)
SELECT i, CASE i % 4 WHEN 0 THEN 'NG' WHEN 1 THEN 'JP' WHEN 2 THEN 'IT' ELSE 'GH' END,
       CASE WHEN i % 10 = 0 THEN 'pro' ELSE 'free' END
FROM n;

INSERT INTO sessions (id, user_id, started_at, seconds)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 3000)
SELECT i, (i % 200) + 1,
       '2026-' || printf('%02d', (i % 12) + 1) || '-15', (i % 600) + 30
FROM n;

ANALYZE;

EXPLAIN QUERY PLAN
SELECT u.country, COUNT(*) AS sessions, SUM(s.seconds) AS total_seconds
FROM sessions AS s
JOIN users    AS u ON u.id = s.user_id
WHERE s.started_at >= '2026-06-01'
GROUP BY u.country
ORDER BY total_seconds DESC;
```

```output
id | parent | notused | detail
---+--------+---------+---------------------------------------------
8  | 0      | 0       | SCAN s
12 | 0      | 0       | SEARCH u USING INTEGER PRIMARY KEY (rowid=?)
15 | 0      | 0       | USE TEMP B-TREE FOR GROUP BY
55 | 0      | 0       | USE TEMP B-TREE FOR ORDER BY
(4 rows)
```

Read it as a cost chain:

```text
SCAN sessions                      3000 rows read, filter applied after
SEARCH users (rowid=?)             one lookup per surviving session
USE TEMP B-TREE FOR GROUP BY       grouped by building a temporary index
USE TEMP B-TREE FOR ORDER BY       and then sorted
```

Two temporary B-trees and a full scan. The `ORDER BY` is on an aggregate, so
that sort is unavoidable — you cannot index the result of `SUM`. The scan is
not.

```sql standalone
CREATE TABLE users (id INTEGER PRIMARY KEY, country TEXT NOT NULL, plan TEXT NOT NULL) STRICT;
CREATE TABLE sessions (
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
    started_at TEXT NOT NULL, seconds INTEGER NOT NULL
) STRICT;

CREATE INDEX idx_sessions_started ON sessions(started_at, user_id, seconds);

INSERT INTO users (id, country, plan)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 200)
SELECT i, CASE i % 4 WHEN 0 THEN 'NG' WHEN 1 THEN 'JP' WHEN 2 THEN 'IT' ELSE 'GH' END,
       CASE WHEN i % 10 = 0 THEN 'pro' ELSE 'free' END FROM n;
INSERT INTO sessions (id, user_id, started_at, seconds)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 3000)
SELECT i, (i % 200) + 1, '2026-' || printf('%02d', (i % 12) + 1) || '-15',
       (i % 600) + 30 FROM n;
ANALYZE;

EXPLAIN QUERY PLAN
SELECT u.country, COUNT(*) AS sessions, SUM(s.seconds) AS total_seconds
FROM sessions AS s
JOIN users    AS u ON u.id = s.user_id
WHERE s.started_at >= '2026-06-01'
GROUP BY u.country
ORDER BY total_seconds DESC;
```

```output
id | parent | notused | detail
---+--------+---------+------------------------------------------------------------------
8  | 0      | 0       | SEARCH s USING COVERING INDEX idx_sessions_started (started_at>?)
11 | 0      | 0       | SEARCH u USING INTEGER PRIMARY KEY (rowid=?)
14 | 0      | 0       | USE TEMP B-TREE FOR GROUP BY
54 | 0      | 0       | USE TEMP B-TREE FOR ORDER BY
(4 rows)
```

The scan became a `SEARCH` on a **covering** index: the date range is found
by descending the index, and `user_id` and `seconds` are read from the index
entries, so `sessions` itself is never touched.

The two temp B-trees remain, and that is the correct answer rather than a
remaining defect — grouping by a column of the *other* table and sorting by
an aggregate are both things no index on `sessions` can satisfy.

That distinction is the point of learning to read plans: it tells you which
costs are yours to remove and which are inherent to the question you asked.

</details>

:::keypoints
- The plan is a tree of nested loops; the deepest node runs most often.
- A `SCAN` is not automatically wrong — judge it against the table size and match rate.
- The gap between estimated and actual rows is the most useful number in a plan.
- The planner ignores your `FROM` order and decides the join order itself.
- `EXPLAIN ANALYZE` really runs the statement, writes included.
:::
