---
title: UPSERT — insert or update
description: ON CONFLICT DO UPDATE, the excluded row, why the conflict target matters, the dialect table, and why check-then-insert is a race condition.
kind: lesson
track: sql
block: G · Changing data
order: 43
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-21
answer: An upsert inserts a row, or updates the existing one when a unique constraint would be violated. SQLite and PostgreSQL spell it INSERT ... ON CONFLICT DO UPDATE; MySQL uses ON DUPLICATE KEY UPDATE; SQL Server uses MERGE.
faq:
  - question: Why not just SELECT first and then INSERT or UPDATE?
    answer: Because another connection can insert the same row between your SELECT and your INSERT. An upsert is one statement, so the database resolves the conflict atomically.
  - question: What is the excluded row?
    answer: The row your INSERT tried to add. In the DO UPDATE clause, excluded.col is the value you proposed and col is the value already stored, so you can combine them.
  - question: Do I need a unique constraint?
    answer: Yes. ON CONFLICT fires on a constraint violation, so without a UNIQUE or PRIMARY KEY on the conflict target there is nothing to conflict with and the row is simply inserted again.
  - question: Is INSERT OR REPLACE the same thing?
    answer: No, and it is the most common upsert bug. INSERT OR REPLACE deletes the old row and inserts a new one, which resets unlisted columns to their defaults and fires ON DELETE CASCADE.
---

Insert a row if it is new, update it if it already exists. The naive version
of that sentence is a race condition, and every database has a one-statement
answer.

Every example on this page runs against **a fresh copy** of the table below.

```sql setup
CREATE TABLE page_views (
    path       TEXT    PRIMARY KEY,
    views      INTEGER NOT NULL DEFAULT 0,
    last_seen  TEXT    NOT NULL DEFAULT '2026-01-01',
    first_seen TEXT    NOT NULL DEFAULT '2026-01-01'
);

INSERT INTO page_views (path, views, last_seen, first_seen) VALUES
    ('/sql/joins',   120, '2026-12-19', '2026-03-01'),
    ('/sql/indexes',  80, '2026-12-20', '2026-05-14');
```

:::syntax
```sql
INSERT INTO t (id, views) VALUES (1, 1)
ON CONFLICT (id) DO UPDATE
SET views = t.views + excluded.views;   -- excluded = the row you tried to insert
```
:::

:::warning
`SELECT` then `INSERT`/`UPDATE` is a **race condition** that only shows under
load. An upsert is one atomic statement, which is the whole point.
:::

| | |
| --- | --- |
| `excluded.col` | The value you tried to insert |
| `t.col` | The value already stored |
| The conflict target | **Must** have a unique constraint, or the clause never fires |
| `INSERT OR REPLACE` | **Not** an upsert — it deletes and reinserts |

## The problem

```sql
SELECT views FROM page_views WHERE path = '/sql/joins';
```

```output
views
-----
120
(1 row)
```

The obvious code is: run that query, and if it returns a row `UPDATE`,
otherwise `INSERT`. Two statements, and between them another connection can
insert `/sql/joins` — so your `INSERT` fails with a constraint violation, or
your `UPDATE` overwrites work you never saw.

Wrapping both in a transaction does not fix it on its own, because at the
usual isolation level a read does not block somebody else's write. What fixes
it is making the decision the database's job.

## ON CONFLICT DO UPDATE

```sql
INSERT INTO page_views (path, views, last_seen)
VALUES ('/sql/joins', 1, '2026-12-21')
ON CONFLICT (path) DO UPDATE
SET views     = page_views.views + 1,
    last_seen = excluded.last_seen;

SELECT path, views, last_seen, first_seen FROM page_views ORDER BY path;
```

```output
path         | views | last_seen  | first_seen
-------------+-------+------------+-----------
/sql/indexes | 80    | 2026-12-20 | 2026-05-14
/sql/joins   | 121   | 2026-12-21 | 2026-03-01
(2 rows)
```

`/sql/joins` existed, so the insert became an update: views went to 121,
`last_seen` took the new value, and `first_seen` was left alone because the
`SET` clause never mentioned it.

The same statement against a path that does not exist:

```sql
INSERT INTO page_views (path, views, last_seen)
VALUES ('/sql/window-functions', 1, '2026-12-21')
ON CONFLICT (path) DO UPDATE
SET views     = page_views.views + 1,
    last_seen = excluded.last_seen;

SELECT path, views, last_seen, first_seen FROM page_views ORDER BY path;
```

```output
path                  | views | last_seen  | first_seen
----------------------+-------+------------+-----------
/sql/indexes          | 80    | 2026-12-20 | 2026-05-14
/sql/joins            | 120   | 2026-12-19 | 2026-03-01
/sql/window-functions | 1     | 2026-12-21 | 2026-01-01
(3 rows)
```

No conflict, so it inserted — and `first_seen` came from the column default,
because the insert branch runs the defaults and the update branch does not.

One statement, two behaviours, no window between them for anybody else to
act.

## excluded is the row you proposed

This is the part worth getting exactly right.

Keep the stored value and take only the new timestamp:

```sql
INSERT INTO page_views (path, views, last_seen)
VALUES ('/sql/indexes', 7, '2026-12-21')
ON CONFLICT (path) DO UPDATE
SET views     = page_views.views,
    last_seen = excluded.last_seen
RETURNING path, views, last_seen;
```

```output
path         | views | last_seen
-------------+-------+-----------
/sql/indexes | 80    | 2026-12-21
(1 row)
```

Take the proposed value instead, changing one word:

```sql
INSERT INTO page_views (path, views, last_seen)
VALUES ('/sql/indexes', 7, '2026-12-21')
ON CONFLICT (path) DO UPDATE
SET views     = excluded.views,
    last_seen = excluded.last_seen
RETURNING path, views, last_seen;
```

```output
path         | views | last_seen
-------------+-------+-----------
/sql/indexes | 7     | 2026-12-21
(1 row)
```

Two names for two rows:

```text
page_views.views   the value already in the table    80
excluded.views     the value this INSERT proposed     7
```

Both are only in scope inside the `DO UPDATE` clause. `RETURNING` runs after
the conflict is resolved, when there is one row again, so `excluded.views`
there is an error rather than a value:

```sql
INSERT INTO page_views (path, views) VALUES ('/sql/indexes', 7)
ON CONFLICT (path) DO UPDATE SET views = excluded.views
RETURNING path, excluded.views;
```

```output
Error: no such column: excluded.views
```

Which means you can express any combination you like:

```sql
INSERT INTO page_views (path, views, last_seen) VALUES
    ('/sql/indexes', 7,  '2026-12-21'),
    ('/sql/ctes',    3,  '2026-12-21')
ON CONFLICT (path) DO UPDATE
SET views     = page_views.views + excluded.views,
    last_seen = MAX(page_views.last_seen, excluded.last_seen);

SELECT path, views, last_seen FROM page_views ORDER BY path;
```

```output
path         | views | last_seen
-------------+-------+-----------
/sql/ctes    | 3     | 2026-12-21
/sql/indexes | 87    | 2026-12-21
/sql/joins   | 120   | 2026-12-19
(3 rows)
```

`/sql/indexes` accumulated to 87 and `/sql/ctes` was inserted at 3 — one
statement handling both cases across several rows, which is how a real
batched counter update is written.

PostgreSQL spells `excluded` the same way. MySQL uses `VALUES(col)` in older
versions and a row alias in 8.0.19+.

## DO NOTHING

```sql
INSERT INTO page_views (path, views) VALUES ('/sql/joins', 999)
ON CONFLICT (path) DO NOTHING;

SELECT path, views FROM page_views ORDER BY path;
```

```output
path         | views
-------------+------
/sql/indexes | 80
/sql/joins   | 120
(2 rows)
```

The conflicting row was left exactly as it was, and no error was raised. This
is the "insert if absent" primitive — useful for seeding reference data, and
for inserts where a duplicate genuinely is a no-op.

It is also the difference between `DO NOTHING` and `INSERT OR IGNORE`:
`DO NOTHING` is scoped to the conflict target you named, while `OR IGNORE`
swallows every constraint failure on the statement, including the typo you
would rather hear about.

## The conflict target is not optional

```sql
CREATE TABLE tags (
    id    INTEGER PRIMARY KEY,
    label TEXT    NOT NULL,
    uses  INTEGER NOT NULL DEFAULT 0
);

INSERT INTO tags (id, label, uses) VALUES (1, 'sql', 5);

INSERT INTO tags (id, label, uses) VALUES (2, 'sql', 1)
ON CONFLICT (label) DO UPDATE SET uses = tags.uses + 1;

SELECT id, label, uses FROM tags ORDER BY id;
```

```output
Error: ON CONFLICT clause does not match any PRIMARY KEY or UNIQUE constraint

id | label | uses
---+-------+-----
1  | sql   | 5
(1 row)
```

Refused before anything ran. `label` has no unique constraint, so there is
no index for the conflict to be detected on, and SQLite will not pretend
otherwise — PostgreSQL rejects the same statement for the same reason.

This is the friendly failure. You get told at prepare time, on the first run,
rather than discovering months later that the clause never fired.

Add the constraint and it works:

```sql
CREATE TABLE tags (
    id    INTEGER PRIMARY KEY,
    label TEXT    NOT NULL UNIQUE,
    uses  INTEGER NOT NULL DEFAULT 0
);

INSERT INTO tags (id, label, uses) VALUES (1, 'sql', 5);

INSERT INTO tags (id, label, uses) VALUES (2, 'sql', 1)
ON CONFLICT (label) DO UPDATE SET uses = tags.uses + 1;

SELECT id, label, uses FROM tags ORDER BY id;
```

```output
id | label | uses
---+-------+-----
1  | sql   | 6
(1 row)
```

One row, `uses` incremented, and the id stayed `1` — the row was updated, not
replaced.

**An upsert is only as reliable as the constraint behind it.** SQLite and
PostgreSQL protect you by refusing an unbacked conflict target, but two
common cases get no such warning:

- MySQL's `ON DUPLICATE KEY UPDATE` names no target at all, so it fires on
  whichever unique constraint happens to be violated.
- Dropping the clause and writing a plain `INSERT` is always accepted, and
  duplicates then accumulate in silence.

The constraint is the mechanism, not a safety net around it.

## Not INSERT OR REPLACE

```sql
CREATE TABLE profiles (
    user_id  INTEGER PRIMARY KEY,
    email    TEXT NOT NULL,
    bio      TEXT,
    timezone TEXT NOT NULL DEFAULT 'UTC'
);

INSERT INTO profiles (user_id, email, bio, timezone)
VALUES (1, 'ada@example.com', 'Database person', 'Europe/Lisbon');

INSERT OR REPLACE INTO profiles (user_id, email)
VALUES (1, 'ada@newmail.com');

SELECT user_id, email, bio, timezone FROM profiles;
```

```output
user_id | email           | bio  | timezone
--------+-----------------+------+---------
1       | ada@newmail.com | NULL | UTC
(1 row)
```

The bio is gone and the timezone is back to `UTC`. `INSERT OR REPLACE` is a
**delete followed by an insert**: the old row ceases to exist, so every
column you did not list reverts to its default.

Worse, the delete is a real delete. `ON DELETE CASCADE` fires, triggers fire,
and rows in other tables disappear because you updated an email address.

The upsert does what was meant:

```sql
CREATE TABLE profiles (
    user_id  INTEGER PRIMARY KEY,
    email    TEXT NOT NULL,
    bio      TEXT,
    timezone TEXT NOT NULL DEFAULT 'UTC'
);

INSERT INTO profiles (user_id, email, bio, timezone)
VALUES (1, 'ada@example.com', 'Database person', 'Europe/Lisbon');

INSERT INTO profiles (user_id, email)
VALUES (1, 'ada@newmail.com')
ON CONFLICT (user_id) DO UPDATE SET email = excluded.email;

SELECT user_id, email, bio, timezone FROM profiles;
```

```output
user_id | email           | bio             | timezone
--------+-----------------+-----------------+--------------
1       | ada@newmail.com | Database person | Europe/Lisbon
(1 row)
```

The email changed and nothing else did, because `DO UPDATE` updates the row
that is already there.

## Conditional upsert

```sql
INSERT INTO page_views (path, views, last_seen)
VALUES ('/sql/joins', 1, '2026-12-01')
ON CONFLICT (path) DO UPDATE
SET last_seen = excluded.last_seen
WHERE excluded.last_seen > page_views.last_seen;

SELECT path, views, last_seen FROM page_views ORDER BY path;
```

```output
path         | views | last_seen
-------------+-------+-----------
/sql/indexes | 80    | 2026-12-20
/sql/joins   | 120   | 2026-12-19
(2 rows)
```

The stored `last_seen` is `2026-12-19` and the proposed one is `2026-12-01`,
so the `WHERE` on the `DO UPDATE` clause suppressed the update and the row
kept its later timestamp.

That trailing `WHERE` is how you write "only overwrite with newer data" —
exactly what an out-of-order event stream needs, and much harder to get right
in application code.

## The dialects

```text
SQLite 3.24+    INSERT ... ON CONFLICT (col) DO UPDATE SET c = excluded.c
PostgreSQL 9.5+ INSERT ... ON CONFLICT (col) DO UPDATE SET c = excluded.c
MySQL           INSERT ... ON DUPLICATE KEY UPDATE c = VALUES(c)
MySQL 8.0.19+   INSERT ... AS new ON DUPLICATE KEY UPDATE c = new.c
SQL Server      MERGE INTO t USING (...) AS src ON ... WHEN MATCHED ...
Oracle          MERGE INTO t USING (...) src ON ... WHEN MATCHED ...
```

Two differences worth knowing rather than discovering:

MySQL has **no conflict target**. `ON DUPLICATE KEY UPDATE` fires on any
unique constraint, so a table with two unique columns gives you no way to say
which one you meant.

`MERGE` is a general multi-branch statement, not an upsert — it can insert,
update and delete in one pass. It is also notoriously easy to get wrong under
concurrency, and SQL Server users have historically preferred an explicit
transaction for simple upserts.

## Why it works

The naive version fails because it asks a question and then acts on the
answer. Between the question and the action, the answer can change — and no
amount of care in your code can close a gap that exists in the database.

An upsert closes it by never asking. The statement declares an intent — this
row should exist with these values — and the database discovers the conflict
while holding the index latch that makes the discovery meaningful. Detection
and resolution happen inside a single atomic operation, so there is no
in-between state for another connection to occupy.

That is also why a unique constraint is mandatory rather than advisory. The
conflict is detected by an **index**: the insert walks down to the leaf where
the key belongs, finds a key already there, and that physical fact is the
conflict. No index, no leaf collision, no conflict to handle.

The two-row model follows from the same mechanism. At the moment of conflict
the database is holding both the row it found and the row you asked for, so
exposing them as `page_views` and `excluded` costs nothing and lets you write
any merge rule you want — overwrite, accumulate, or keep the newer of the
two.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `SELECT` then `INSERT`/`UPDATE` | A race condition that appears under load | One `ON CONFLICT` statement |
| `INSERT OR REPLACE` as an upsert | Deletes and reinserts, so unlisted columns revert and `ON DELETE CASCADE` fires | `ON CONFLICT DO UPDATE` |
| No unique constraint on the conflict target | The clause never fires and duplicates accumulate silently | Add the constraint |
| `views = views + 1` meaning `excluded.views` | The unqualified name is the **stored** row | Qualify both sides |
| Assuming MySQL can target one constraint | It cannot | Know your engine |
| Expecting column defaults on the update branch | Defaults apply to the insert branch only | Set them explicitly |

## Practice

<details><summary>Maintain a per-category sales rollup that can be re-run on new data without double counting.</summary>

```sql setup
CREATE TABLE category_sales (
    category    TEXT PRIMARY KEY,
    units       INTEGER NOT NULL DEFAULT 0,
    revenue     REAL    NOT NULL DEFAULT 0,
    runs        INTEGER NOT NULL DEFAULT 0
);
```

The accumulating version, run twice:

```sql
INSERT INTO category_sales (category, units, revenue, runs)
SELECT p.category,
       SUM(oi.quantity),
       ROUND(SUM(oi.quantity * oi.unit_price), 2),
       1
FROM order_items AS oi
JOIN products    AS p ON p.id = oi.product_id
GROUP BY p.category
ON CONFLICT (category) DO UPDATE
SET units   = category_sales.units   + excluded.units,
    revenue = ROUND(category_sales.revenue + excluded.revenue, 2),
    runs    = category_sales.runs + 1;

INSERT INTO category_sales (category, units, revenue, runs)
SELECT p.category,
       SUM(oi.quantity),
       ROUND(SUM(oi.quantity * oi.unit_price), 2),
       1
FROM order_items AS oi
JOIN products    AS p ON p.id = oi.product_id
GROUP BY p.category
ON CONFLICT (category) DO UPDATE
SET units   = category_sales.units   + excluded.units,
    revenue = ROUND(category_sales.revenue + excluded.revenue, 2),
    runs    = category_sales.runs + 1;

SELECT category, units, revenue, runs FROM category_sales ORDER BY category;
```

```output
category    | units | revenue | runs
------------+-------+---------+-----
Displays    | 14    | 2371.5  | 2
Furniture   | 16    | 2375.0  | 2
Peripherals | 24    | 1328.0  | 2
(3 rows)
```

`runs` is `2`, and so are the figures — doubled. The first pass took the
insert branch, the second took `+ excluded.units` and added the same numbers
again. That is correct behaviour for an *accumulator* fed new rows each time,
and a data-corruption bug for a job that might be retried.

Change the update branch to assign rather than add:

```sql
INSERT INTO category_sales (category, units, revenue, runs)
SELECT p.category,
       SUM(oi.quantity),
       ROUND(SUM(oi.quantity * oi.unit_price), 2),
       1
FROM order_items AS oi
JOIN products    AS p ON p.id = oi.product_id
GROUP BY p.category
ON CONFLICT (category) DO UPDATE
SET units   = excluded.units,
    revenue = excluded.revenue,
    runs    = category_sales.runs + 1;

INSERT INTO category_sales (category, units, revenue, runs)
SELECT p.category,
       SUM(oi.quantity),
       ROUND(SUM(oi.quantity * oi.unit_price), 2),
       1
FROM order_items AS oi
JOIN products    AS p ON p.id = oi.product_id
GROUP BY p.category
ON CONFLICT (category) DO UPDATE
SET units   = excluded.units,
    revenue = excluded.revenue,
    runs    = category_sales.runs + 1;

SELECT category, units, revenue, runs FROM category_sales ORDER BY category;
```

```output
category    | units | revenue | runs
------------+-------+---------+-----
Displays    | 7     | 1185.75 | 2
Furniture   | 8     | 1187.5  | 2
Peripherals | 12    | 664.0   | 2
(3 rows)
```

Two runs, and the totals are what a single run produced. `runs` still counts
`2`, so you can see the job executed twice while the measurements did not
move.

The choice between `+ excluded.x` and `= excluded.x` is the whole difference
between an accumulator and a snapshot, and it is the one line of an upsert
that a retry, a replayed queue message or a cron overlap will find.

</details>

:::keypoints
- An upsert is one atomic statement — that is what makes it safe under concurrency.
- `excluded` is the row you tried to insert; the table name is the stored row.
- The conflict target needs a unique constraint, or nothing ever conflicts.
- `INSERT OR REPLACE` deletes and reinserts: unlisted columns revert and cascades fire.
- Defaults apply only on the insert branch.
:::
