---
title: Keep the latest row per key
description: Collapsing a change log to its current state, the tie-break that makes it deterministic, and why MAX of the timestamp is not enough on its own.
kind: lesson
track: sql
block: J · Interview queries
order: 78
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: Number each key's rows with ROW_NUMBER() OVER (PARTITION BY key ORDER BY updated_at DESC, id DESC) and keep row 1. The second ORDER BY term matters — without it, two rows with the same timestamp make the winner arbitrary.
faq:
  - question: Why not just GROUP BY key and take MAX(updated_at)?
    answer: That gives the latest timestamp, not the latest row. You then need to join back to recover the other columns, and the join can match two rows if the timestamp is not unique.
  - question: What if two rows share the newest timestamp?
    answer: Add a unique tie-break such as the primary key. Without one the query is non-deterministic and the "current" row can change between runs.
  - question: Is this the same as deleting duplicates?
    answer: The selection logic is identical. The difference is whether you report the survivors or delete the others — see the delete-duplicates page.
  - question: Does DISTINCT ON work?
    answer: On PostgreSQL, yes, and it is the neatest spelling. It is PostgreSQL-only, so the window form is what ports.
---

A change log, an event stream, a nightly import that appends rather than
updates — all of them need collapsing to "the current state of each thing".

```sql setup
CREATE TABLE price_changes (
    id         INTEGER PRIMARY KEY,
    sku        TEXT    NOT NULL,
    price_cents INTEGER NOT NULL,
    changed_at TEXT    NOT NULL,
    changed_by TEXT    NOT NULL
) STRICT;

INSERT INTO price_changes (id, sku, price_cents, changed_at, changed_by) VALUES
    (1, 'LAMP',  2000, '2026-01-10T09:00:00Z', 'import'),
    (2, 'LAMP',  2200, '2026-03-04T11:30:00Z', 'ada'),
    (3, 'LAMP',  2450, '2026-06-20T16:45:00Z', 'bruno'),
    (4, 'MOUSE', 1800, '2026-02-02T08:15:00Z', 'import'),
    -- Two changes at the same instant: a batch job and a manual edit
    (5, 'MOUSE', 1900, '2026-05-11T12:00:00Z', 'import'),
    (6, 'MOUSE', 1750, '2026-05-11T12:00:00Z', 'chen'),
    (7, 'DESK',   9900, '2026-04-01T10:00:00Z', 'import');
```

```sql
SELECT id, sku, price_cents, changed_at, changed_by
FROM price_changes ORDER BY sku, changed_at, id;
```

```output
id | sku   | price_cents | changed_at           | changed_by
---+-------+-------------+----------------------+-----------
7  | DESK  | 9900        | 2026-04-01T10:00:00Z | import
1  | LAMP  | 2000        | 2026-01-10T09:00:00Z | import
2  | LAMP  | 2200        | 2026-03-04T11:30:00Z | ada
3  | LAMP  | 2450        | 2026-06-20T16:45:00Z | bruno
4  | MOUSE | 1800        | 2026-02-02T08:15:00Z | import
5  | MOUSE | 1900        | 2026-05-11T12:00:00Z | import
6  | MOUSE | 1750        | 2026-05-11T12:00:00Z | chen
(7 rows)
```

**Rows 5 and 6 share a timestamp**, which is the case that decides whether
your query is deterministic. Real systems produce these constantly — a batch
job and a user edit landing in the same second.

:::syntax
```sql
WITH ranked AS (
    SELECT *, ROW_NUMBER() OVER (
        PARTITION BY key ORDER BY updated_at DESC, id DESC
    ) AS rn
    FROM t
)
SELECT * FROM ranked WHERE rn = 1;
```
:::

:::warning
The **second** `ORDER BY` term is not decoration. Timestamps repeat — batch jobs
and manual edits collide routinely — and without a unique tie-break the winner
varies between runs.
:::

| Approach | Problem |
| --- | --- |
| `ROW_NUMBER ... = 1` | None — the portable answer |
| `MAX(ts)` joined back | Returns **two** rows when the timestamp repeats |
| `GROUP BY key` with bare columns | Rejected on PostgreSQL, arbitrary on MySQL |
| `DISTINCT ON` | PostgreSQL only |

## What MAX alone gives you

```sql
SELECT sku, MAX(changed_at) AS latest_change
FROM price_changes
GROUP BY sku
ORDER BY sku;
```

```output
sku   | latest_change
------+---------------------
DESK  | 2026-04-01T10:00:00Z
LAMP  | 2026-06-20T16:45:00Z
MOUSE | 2026-05-11T12:00:00Z
(3 rows)
```

The latest timestamp per SKU, and nothing else. The price — the column the
question is actually about — is gone, because `GROUP BY` collapsed the rows.

The usual next move is to join back:

```sql
SELECT p.sku, p.price_cents, p.changed_at, p.changed_by
FROM price_changes AS p
JOIN (
    SELECT sku, MAX(changed_at) AS latest FROM price_changes GROUP BY sku
) AS m ON m.sku = p.sku AND m.latest = p.changed_at
ORDER BY p.sku;
```

```output
sku   | price_cents | changed_at           | changed_by
------+-------------+----------------------+-----------
DESK  | 9900        | 2026-04-01T10:00:00Z | import
LAMP  | 2450        | 2026-06-20T16:45:00Z | bruno
MOUSE | 1900        | 2026-05-11T12:00:00Z | import
MOUSE | 1750        | 2026-05-11T12:00:00Z | chen
(4 rows)
```

**Four rows for three SKUs.** MOUSE appears twice, because two rows share the
maximum timestamp and the join matched both.

That is the flaw in the `MAX`-and-join approach: it selects on a value that is
not unique, so it cannot guarantee one row per key. On this data the duplicate
is visible; on a wider table it might be two rows differing only in a column
nobody checks.

## The answer

```sql
SELECT sku, price_cents, changed_at, changed_by
FROM (
    SELECT sku, price_cents, changed_at, changed_by,
           ROW_NUMBER() OVER (PARTITION BY sku
                              ORDER BY changed_at DESC, id DESC) AS rn
    FROM price_changes
)
WHERE rn = 1
ORDER BY sku;
```

```output
sku   | price_cents | changed_at           | changed_by
------+-------------+----------------------+-----------
DESK  | 9900        | 2026-04-01T10:00:00Z | import
LAMP  | 2450        | 2026-06-20T16:45:00Z | bruno
MOUSE | 1750        | 2026-05-11T12:00:00Z | chen
(3 rows)
```

Three rows for three SKUs, guaranteed. `ROW_NUMBER` assigns distinct numbers
by construction, so exactly one row per partition can ever be number 1 — the
uniqueness comes from the function rather than from the data.

```text
PARTITION BY sku        one answer per key
ORDER BY changed_at DESC   newest first
         id DESC           the tie-break: among equal timestamps, the
                           highest id wins, deterministically
```

MOUSE resolves to Chen's 1750 rather than the import's 1900, because id 6 is
higher than id 5. **That is a decision the query states**, and stating it is
the point — "the later-inserted row wins" is a defensible rule, while "one of
them, we are not sure which" is not.

## Without the tie-break

```sql
SELECT sku, price_cents, changed_by,
       ROW_NUMBER() OVER (PARTITION BY sku ORDER BY changed_at DESC)          AS unstable,
       ROW_NUMBER() OVER (PARTITION BY sku ORDER BY changed_at DESC, id DESC) AS stable
FROM price_changes
WHERE sku = 'MOUSE'
ORDER BY changed_at DESC, id DESC;
```

```output
sku   | price_cents | changed_by | unstable | stable
------+-------------+------------+----------+-------
MOUSE | 1750        | chen       | 1        | 1
MOUSE | 1900        | import     | 2        | 2
MOUSE | 1800        | import     | 3        | 3
(3 rows)
```

Both columns number the tied rows 1 and 2, and only the second one is
guaranteed to do it the same way next time. The engine is free to order equal
rows however it likes, and that freedom is exercised when an index is added,
when the data grows, or when the plan changes.

**A "latest row" query without a unique tie-break is a bug that passes
testing.**

## DISTINCT ON, on PostgreSQL

```text
SELECT DISTINCT ON (sku) sku, price_cents, changed_at, changed_by
FROM price_changes
ORDER BY sku, changed_at DESC, id DESC;
```

The neatest spelling of this query, and PostgreSQL-only. The rule is that the
`DISTINCT ON` columns must lead the `ORDER BY`, and the first row of each
group wins — which makes the tie-break requirement syntactically visible, since
it goes in the same `ORDER BY`.

```text
PostgreSQL   DISTINCT ON (key) ... ORDER BY key, ts DESC
MySQL 8+     the window form
SQL Server   the window form
SQLite       the window form
Oracle       the window form
```

## The correlated form

```sql
SELECT p.sku, p.price_cents, p.changed_at, p.changed_by
FROM price_changes AS p
WHERE p.id = (
    SELECT p2.id FROM price_changes AS p2
    WHERE p2.sku = p.sku
    ORDER BY p2.changed_at DESC, p2.id DESC
    LIMIT 1
)
ORDER BY p.sku;
```

```output
sku   | price_cents | changed_at           | changed_by
------+-------------+----------------------+-----------
DESK  | 9900        | 2026-04-01T10:00:00Z | import
LAMP  | 2450        | 2026-06-20T16:45:00Z | bruno
MOUSE | 1750        | 2026-05-11T12:00:00Z | chen
(3 rows)
```

Correct, and it has one real advantage: with an index on
`(sku, changed_at DESC, id DESC)` the subquery can stop after one row per SKU
rather than ranking everything. That is the same argument as the lateral join
on the [top N per category](/sql/top-n-per-category/) page.

The cost is that it re-runs per row of the outer query, which the window form
does not.

## Current state plus history

```sql
SELECT sku, price_cents, changed_at, changed_by,
       ROW_NUMBER() OVER w AS version_from_latest,
       COUNT(*)     OVER (PARTITION BY sku) AS total_changes,
       LAG(price_cents) OVER (PARTITION BY sku ORDER BY changed_at, id)
           AS previous_price
FROM price_changes
WINDOW w AS (PARTITION BY sku ORDER BY changed_at DESC, id DESC)
ORDER BY sku, changed_at DESC, id DESC;
```

```output
sku   | price_cents | changed_at           | changed_by | version_from_latest | total_changes | previous_price
------+-------------+----------------------+------------+---------------------+---------------+---------------
DESK  | 9900        | 2026-04-01T10:00:00Z | import     | 1                   | 1             | NULL
LAMP  | 2450        | 2026-06-20T16:45:00Z | bruno      | 1                   | 3             | 2200
LAMP  | 2200        | 2026-03-04T11:30:00Z | ada        | 2                   | 3             | 2000
LAMP  | 2000        | 2026-01-10T09:00:00Z | import     | 3                   | 3             | NULL
MOUSE | 1750        | 2026-05-11T12:00:00Z | chen       | 1                   | 3             | 1900
MOUSE | 1900        | 2026-05-11T12:00:00Z | import     | 2                   | 3             | 1800
MOUSE | 1800        | 2026-02-02T08:15:00Z | import     | 3                   | 3             | NULL
(7 rows)
```

Every row kept, each labelled with how far back it is and what preceded it.
Filtering to `version_from_latest = 1` gives the current state; keeping
everything gives an audit trail with the price movement attached.

This is what makes the window form worth preferring: **the same query answers
"what is it now" and "how did it get there"**, and the second question arrives
about a week after the first.

## Why it works

"The latest row per key" is a selection problem disguised as an aggregation
problem, and that mismatch is the whole difficulty.

`MAX(changed_at)` aggregates: it reduces a group to one value, and a value
cannot carry the rest of its row. Joining back is an attempt to recover the row
from the value, and it only works if the value identifies the row uniquely —
which a timestamp does not. The duplicate MOUSE row is not a bug in the join;
it is the join correctly reporting that two rows match the criterion.

`ROW_NUMBER` selects instead of aggregating. It labels rows with their position
in an order, and position is unique by definition, so filtering to position 1
returns exactly one row per partition no matter what the data looks like. The
guarantee comes from the function's contract rather than from an assumption
about uniqueness in the timestamps.

The tie-break is then the price of that guarantee. `ROW_NUMBER` must produce
distinct numbers, so when the `ORDER BY` cannot distinguish two rows the engine
picks arbitrarily — and "arbitrary" in SQL means "not promised to be the same
twice". Adding the primary key makes the order total, and a total order has a
unique first element.

So the three approaches are not interchangeable styles. **One of them
guarantees a single row and the others merely usually produce one**, and the
difference only shows up on the data you did not test against.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `MAX(ts)` joined back to the table | Two rows when the timestamp repeats | `ROW_NUMBER` |
| `ROW_NUMBER` with no unique tie-break | A non-deterministic winner | Add `, id DESC` |
| `GROUP BY key` with bare columns | Rejected on PostgreSQL, arbitrary on MySQL | Rank instead |
| Assuming timestamps are unique | Batch jobs and manual edits collide | Always tie-break |
| `DISTINCT ON` in portable code | PostgreSQL only | `ROW_NUMBER` |
| Filtering `rn = 1` in the same `SELECT` | Window functions are not available in `WHERE` | Wrap in a CTE |

## Practice

<details><summary>Produce the current price list, with how many times each price changed and the previous price.</summary>

```sql
WITH versioned AS (
    SELECT sku, price_cents, changed_at, changed_by, id,
           ROW_NUMBER() OVER (PARTITION BY sku
                              ORDER BY changed_at DESC, id DESC) AS rn,
           COUNT(*) OVER (PARTITION BY sku) AS total_changes,
           LAG(price_cents) OVER (PARTITION BY sku
                                  ORDER BY changed_at DESC, id DESC) AS newer_price,
           LEAD(price_cents) OVER (PARTITION BY sku
                                   ORDER BY changed_at DESC, id DESC) AS previous_price
    FROM price_changes
)
SELECT sku,
       price_cents                              AS current_cents,
       ROUND(price_cents / 100.0, 2)            AS current_price,
       previous_price                           AS previous_cents,
       price_cents - previous_price             AS change_cents,
       total_changes,
       changed_at                               AS last_changed,
       changed_by                               AS last_changed_by
FROM versioned
WHERE rn = 1
ORDER BY sku;
```

```output
sku   | current_cents | current_price | previous_cents | change_cents | total_changes | last_changed         | last_changed_by
------+---------------+---------------+----------------+--------------+---------------+----------------------+----------------
DESK  | 9900          | 99.0          | NULL           | NULL         | 1             | 2026-04-01T10:00:00Z | import
LAMP  | 2450          | 24.5          | 2200           | 250          | 3             | 2026-06-20T16:45:00Z | bruno
MOUSE | 1750          | 17.5          | 1900           | -150         | 3             | 2026-05-11T12:00:00Z | chen
(3 rows)
```

Three SKUs, each with its current price and how it moved.

The `LEAD`/`LAG` naming is deliberately counter-intuitive here and worth
pausing on. The window is ordered **descending**, newest first — so `LEAD`
looks at the row *after* the current one in that order, which is the
*previous* change chronologically. `LAG` would look at a newer row, and on
`rn = 1` there is none.

```text
ORDER BY changed_at DESC   newest first
LEAD  -> one step further down the list -> older
LAG   -> one step back up the list      -> newer (NULL on row 1)
```

Getting that backwards is easy, and the symptom is a `previous_price` column
full of `NULL`s — which looks like missing history rather than a reversed
window.

DESK shows `NULL` for `previous_cents` and a `change_cents` of `NULL`
correctly: it has exactly one price change, so there is no previous price.
A `COALESCE(change_cents, 0)` there would claim the price had held steady,
which is a different and false statement.

</details>

:::keypoints
- `ROW_NUMBER() OVER (PARTITION BY key ORDER BY ts DESC, id DESC)` then `rn = 1`.
- The unique tie-break is required — timestamps are not unique in practice.
- `MAX(ts)` joined back silently returns duplicates when the timestamp repeats.
- Window values cannot be filtered in `WHERE`; wrap the query.
- `DISTINCT ON` is shorter and PostgreSQL-only.
:::
