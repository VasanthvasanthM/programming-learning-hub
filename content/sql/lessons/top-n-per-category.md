---
title: Top N per category
description: Returning the best few rows from every group, why LIMIT cannot do it, and the lateral-join alternative that stops early instead of ranking everything.
kind: lesson
track: sql
block: J · Interview queries
order: 77
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: Rank within each group with ROW_NUMBER() OVER (PARTITION BY category ORDER BY metric DESC) and keep rows numbered N or below. LIMIT applies to the whole result, so it cannot take N from each group.
faq:
  - question: Why can I not just use LIMIT?
    answer: LIMIT truncates the final result, not each group. Ten categories with LIMIT 3 gives you three rows in total, almost certainly all from the same category.
  - question: ROW_NUMBER, RANK or DENSE_RANK?
    answer: ROW_NUMBER for exactly N rows per group, RANK to include ties beyond N. The question "top 3" is ambiguous, and the function you pick is the answer.
  - question: Is there a faster way for large tables?
    answer: A lateral join — LATERAL on PostgreSQL, CROSS APPLY on SQL Server — runs a LIMIT N query per group and stops early, instead of ranking every row.
  - question: What if a category has fewer than N rows?
    answer: You get what it has. If every category must show N rows including blanks, generate the N slots and LEFT JOIN into them.
---

The single most useful reporting query there is, and the one where `LIMIT`
visibly does the wrong thing.

This page uses the [sample database](/sql/the-sample-database/).

```sql
SELECT p.category, p.name, SUM(oi.quantity) AS units
FROM order_items AS oi
JOIN products    AS p ON p.id = oi.product_id
GROUP BY p.category, p.name
ORDER BY p.category, units DESC;
```

```output
category    | name            | units
------------+-----------------+------
Displays    | Monitor 27in    | 4
Displays    | Monitor arm     | 3
Furniture   | Desk lamp       | 5
Furniture   | Standing desk   | 3
Peripherals | Mouse           | 8
Peripherals | Mechanical keys | 4
(6 rows)
```

Three categories with two products each. The question: the top 2 products per
category — or the top 1, where the difference is visible.

## Why LIMIT cannot do it

```sql
SELECT p.category, p.name, SUM(oi.quantity) AS units
FROM order_items AS oi
JOIN products    AS p ON p.id = oi.product_id
GROUP BY p.category, p.name
ORDER BY units DESC
LIMIT 1;
```

```output
category    | name  | units
------------+-------+------
Peripherals | Mouse | 8
(1 row)
```

One row in total, from one category. `LIMIT` applies to the **final result
set**, after everything else, so it cannot know about groups at all.

That is not a deficiency to work around — `LIMIT` is a presentation
instruction, applied last by definition. "N per group" is a filtering
question, and filtering happens earlier.

## The answer

```sql
SELECT category, name, units
FROM (
    SELECT p.category, p.name, SUM(oi.quantity) AS units,
           ROW_NUMBER() OVER (PARTITION BY p.category
                              ORDER BY SUM(oi.quantity) DESC, p.name) AS rn
    FROM order_items AS oi
    JOIN products    AS p ON p.id = oi.product_id
    GROUP BY p.category, p.name
)
WHERE rn = 1
ORDER BY category;
```

```output
category    | name         | units
------------+--------------+------
Displays    | Monitor 27in | 4
Furniture   | Desk lamp    | 5
Peripherals | Mouse        | 8
(3 rows)
```

One row per category, the best in each. Changing `rn = 1` to `rn <= 2` gives
the top two; the number is a parameter rather than part of the structure.

Two details:

```text
ORDER BY SUM(...) DESC   you can order a window by an aggregate, because
                         windows run after GROUP BY
                , p.name a tie-break, so the winner is deterministic
```

The filter has to live **outside** the subquery. Window functions are not
available in `WHERE`, because `WHERE` runs before they are computed — which is
the reason this query always has two levels.

## ROW_NUMBER or RANK

```sql
WITH totals AS (
    SELECT p.category, p.name, SUM(oi.quantity) AS units
    FROM order_items AS oi
    JOIN products    AS p ON p.id = oi.product_id
    GROUP BY p.category, p.name
)
SELECT category, name, units,
       ROW_NUMBER() OVER (PARTITION BY category ORDER BY units DESC, name) AS rn,
       RANK()       OVER (PARTITION BY category ORDER BY units DESC)       AS rnk
FROM totals
ORDER BY category, rn;
```

```output
category    | name            | units | rn | rnk
------------+-----------------+-------+----+----
Displays    | Monitor 27in    | 4     | 1  | 1
Displays    | Monitor arm     | 3     | 2  | 2
Furniture   | Desk lamp       | 5     | 1  | 1
Furniture   | Standing desk   | 3     | 2  | 2
Peripherals | Mouse           | 8     | 1  | 1
Peripherals | Mechanical keys | 4     | 2  | 2
(6 rows)
```

The two columns agree everywhere, because no category has a tie — every
product sold a different number of units from its sibling. That is the case
where the choice does not matter, and it is worth seeing before the case where
it does:

```sql
WITH tied(category, name, units) AS (
    VALUES ('Displays', 'Monitor 27in', 7),
           ('Displays', 'Monitor arm',  7),
           ('Displays', 'Stand',        2)
)
SELECT category, name, units,
       ROW_NUMBER() OVER (PARTITION BY category ORDER BY units DESC, name) AS rn,
       RANK()       OVER (PARTITION BY category ORDER BY units DESC)       AS rnk
FROM tied
ORDER BY rn;
```

```output
category | name         | units | rn | rnk
---------+--------------+-------+----+----
Displays | Monitor 27in | 7     | 1  | 1
Displays | Monitor arm  | 7     | 2  | 1
Displays | Stand        | 2     | 3  | 3
(3 rows)
```

Now they diverge. Both monitors sold 7, so `RANK` gives them both 1 while
`ROW_NUMBER` gives 1 and 2. Filtering on `rn = 1` returns one product;
filtering on `rnk = 1` returns both.

```text
"the top product"          ROW_NUMBER = 1  — exactly one row, tie broken
"the top-selling products" RANK = 1        — every product that tied
```

Neither is wrong, and a report that silently picks one of two equal products
without saying so is. The [ranking with ties](/sql/rank-with-ties/) page covers
the three functions in full.

## Padding out short categories

If every category must show N rows even when it has fewer:

```sql
WITH totals AS (
    SELECT p.category, p.name, SUM(oi.quantity) AS units
    FROM order_items AS oi
    JOIN products    AS p ON p.id = oi.product_id
    GROUP BY p.category, p.name
),
ranked AS (
    SELECT category, name, units,
           ROW_NUMBER() OVER (PARTITION BY category ORDER BY units DESC, name) AS rn
    FROM totals
),
slots(n) AS (VALUES (1), (2), (3)),
cats AS (SELECT DISTINCT category FROM totals)
SELECT c.category, s.n AS position,
       COALESCE(r.name, '—') AS product,
       r.units
FROM cats AS c
CROSS JOIN slots AS s
LEFT JOIN ranked AS r ON r.category = c.category AND r.rn = s.n
ORDER BY c.category, s.n;
```

```output
category    | position | product         | units
------------+----------+-----------------+------
Displays    | 1        | Monitor 27in    | 4
Displays    | 2        | Monitor arm     | 3
Displays    | 3        | —               | NULL
Furniture   | 1        | Desk lamp       | 5
Furniture   | 2        | Standing desk   | 3
Furniture   | 3        | —               | NULL
Peripherals | 1        | Mouse           | 8
Peripherals | 2        | Mechanical keys | 4
Peripherals | 3        | —               | NULL
(9 rows)
```

Nine rows for three categories, with the third slot empty in each because no
category has three products. The shape is the same one the
[Nth-highest](/sql/nth-highest-salary/) page uses: generate the full grid of
groups and positions, then `LEFT JOIN` the data into it.

## The lateral join, where you have it

```text
PostgreSQL   SELECT c.category, t.*
             FROM categories AS c
             CROSS JOIN LATERAL (
                 SELECT name, units FROM product_totals AS p
                 WHERE p.category = c.category
                 ORDER BY units DESC LIMIT 3
             ) AS t;

SQL Server   CROSS APPLY (SELECT TOP 3 ...) AS t
Oracle       CROSS APPLY, or LATERAL
MySQL 8+     LATERAL
SQLite       no lateral joins — use the window-function form
```

A lateral join runs the inner query **once per group**, with `LIMIT` applied
inside — so it stops after N rows per category rather than ranking every row
and discarding most of them.

```text
window function   rank all n rows, keep the top N per group
lateral join      fetch N rows per group, stop early

With an index on (category, metric DESC), the lateral form reads
groups x N rows. The window form reads all n.
```

On a table of millions with a few hundred categories, that difference is
large. On anything smaller the window version is simpler and portable, which
is why it is the answer to give first.

## Top N by a different measure

The pattern is indifferent to what "top" means:

```sql
WITH totals AS (
    SELECT p.category, p.name,
           SUM(oi.quantity)                           AS units,
           ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue
    FROM order_items AS oi
    JOIN products    AS p ON p.id = oi.product_id
    GROUP BY p.category, p.name
)
SELECT category, name, units, revenue,
       ROW_NUMBER() OVER (PARTITION BY category ORDER BY units   DESC, name) AS by_units,
       ROW_NUMBER() OVER (PARTITION BY category ORDER BY revenue DESC, name) AS by_revenue
FROM totals
ORDER BY category, by_revenue;
```

```output
category    | name            | units | revenue | by_units | by_revenue
------------+-----------------+-------+---------+----------+-----------
Displays    | Monitor 27in    | 4     | 960.0   | 1        | 1
Displays    | Monitor arm     | 3     | 225.75  | 2        | 2
Furniture   | Standing desk   | 3     | 960.0   | 2        | 1
Furniture   | Desk lamp       | 5     | 227.5   | 1        | 2
Peripherals | Mechanical keys | 4     | 440.0   | 2        | 1
Peripherals | Mouse           | 8     | 224.0   | 1        | 2
(6 rows)
```

Two rankings side by side, and in Displays they disagree — the product that
sold more units earned less revenue. **Which metric defines "top" is a
business question**, and putting both in one result is often the most useful
answer.

## Why it works

`LIMIT` and `ROW_NUMBER` operate at different points in the pipeline, and
that is the whole explanation.

```text
FROM / JOIN
WHERE          window functions not yet computed
GROUP BY
HAVING
WINDOW         ROW_NUMBER evaluated here, per partition
SELECT
ORDER BY
LIMIT          applied to the finished result
```

`LIMIT` is last, so it sees one undifferentiated result set and can only
truncate it. `ROW_NUMBER` is evaluated per partition before the result is
assembled, so it can label each row with its position *within its group* —
and a label can be filtered on, which is what makes N-per-group expressible at
all.

The need for two query levels follows from the same ordering. `WHERE` runs
before window functions exist, so filtering on `rn` inside the same `SELECT`
is not merely disallowed by convention — the value does not yet exist. The
subquery or CTE creates a point in the pipeline where it does.

The lateral join is a genuinely different strategy rather than a syntactic
variant. Instead of computing positions for every row and discarding most of
them, it treats each group as a separate small query with its own `LIMIT`.
That turns the cost from "proportional to the table" into "proportional to
groups × N", which is why it wins when the table is large and N is small — and
why its absence from SQLite is worth knowing before porting a query onto it.

## Common mistakes

**`LIMIT` instead of a window function.** Truncates the whole result, not each
group.

**Filtering on `rn` in the same `SELECT` that computes it.** The value does
not exist in `WHERE`.

**`ROW_NUMBER` with no tie-break.** The winner among equals is arbitrary and
can change.

**`RANK` when exactly N rows are required.** Ties push the count above N.

**Assuming short categories will be padded.** They return what they have.

**Porting a `CROSS APPLY` query to SQLite.** No lateral joins; rewrite as a
window function.

## Practice

<details><summary>Show the top 2 products per category by revenue, with each one's share of its category and the runner-up gap.</summary>

```sql
WITH totals AS (
    SELECT p.category, p.name,
           SUM(oi.quantity)                           AS units,
           ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue
    FROM order_items AS oi
    JOIN products    AS p ON p.id = oi.product_id
    GROUP BY p.category, p.name
),
ranked AS (
    SELECT category, name, units, revenue,
           ROW_NUMBER() OVER (PARTITION BY category ORDER BY revenue DESC, name) AS rn,
           SUM(revenue) OVER (PARTITION BY category) AS category_revenue,
           LEAD(revenue) OVER (PARTITION BY category ORDER BY revenue DESC, name) AS next_best
    FROM totals
)
SELECT category, rn AS position, name, units, revenue,
       ROUND(100.0 * revenue / category_revenue, 1) AS pct_of_category,
       ROUND(revenue - next_best, 2) AS lead_over_next
FROM ranked
WHERE rn <= 2
ORDER BY category, rn;
```

```output
category    | position | name            | units | revenue | pct_of_category | lead_over_next
------------+----------+-----------------+-------+---------+-----------------+---------------
Displays    | 1        | Monitor 27in    | 4     | 960.0   | 81.0            | 734.25
Displays    | 2        | Monitor arm     | 3     | 225.75  | 19.0            | NULL
Furniture   | 1        | Standing desk   | 3     | 960.0   | 80.8            | 732.5
Furniture   | 2        | Desk lamp       | 5     | 227.5   | 19.2            | NULL
Peripherals | 1        | Mechanical keys | 4     | 440.0   | 66.3            | 216.0
Peripherals | 2        | Mouse           | 8     | 224.0   | 33.7            | NULL
(6 rows)
```

Six rows — two per category — each with its share and the gap to whatever came
next.

Three windows in one CTE, each answering a different question about the same
partition:

```text
ROW_NUMBER   position within the category
SUM OVER     the category total, for the share calculation
LEAD         the next product's revenue, for the gap
```

The `LEAD` is the detail that justifies computing all rows before filtering.
It looks at the row *after* the current one in revenue order — so for the
second-placed product it reports the third-placed one's revenue, a row the
`WHERE rn <= 2` then removes. Filtering first and computing `LEAD` afterwards
would give `NULL` there instead, because the third row would no longer exist
to look at.

That is the same ordering lesson as the
[gaps and islands](/sql/gaps-and-islands/) practice: **compute relationships
on the full set, then filter.** Here it means the runner-up gap is measured
against reality rather than against the truncated report — and in each
category the second product's `lead_over_next` is `NULL` only because these
categories genuinely have no third product.

</details>
