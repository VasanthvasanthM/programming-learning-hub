---
title: Pivot rows into columns
description: Turning rows into columns with conditional aggregation, why the column list must be known in advance, and how to unpivot back the other way.
kind: lesson
track: sql
block: J · Interview queries
order: 68
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: Use one aggregate per output column wrapped in a CASE — SUM(CASE WHEN month = 'Jan' THEN amount END). The column names must be written into the query, because a result's shape is fixed before any row is read.
faq:
  - question: Why can SQL not pivot a dynamic list of values?
    answer: Because the number and names of columns are part of the statement, settled at parse time. Producing columns from data requires generating the SQL first, in the application or a stored procedure.
  - question: Should I use MAX or SUM inside the CASE?
    answer: SUM when the cell is an additive total. MAX when each cell holds at most one row's value — it ignores the NULLs from non-matching rows and returns the single real one.
  - question: Why do my pivoted cells show NULL rather than 0?
    answer: Because CASE with no ELSE yields NULL and the aggregate skips NULLs. Add ELSE 0, or COALESCE the result, once you have decided which the report should show.
  - question: How do I go the other way, columns into rows?
    answer: UNION ALL one SELECT per column, or a cross join against a list of column names. Postgres has unnest and SQL Server has UNPIVOT.
---

Pivoting is the most-requested reporting shape and the one SQL is worst at,
for a reason worth understanding rather than working around.

```sql setup
CREATE TABLE sales (
    id       INTEGER PRIMARY KEY,
    region   TEXT    NOT NULL,
    quarter  TEXT    NOT NULL,
    amount   INTEGER NOT NULL
) STRICT;

INSERT INTO sales (id, region, quarter, amount) VALUES
    (1,  'EMEA', 'Q1', 1200), (2,  'EMEA', 'Q2', 1500),
    (3,  'EMEA', 'Q3',  900), (4,  'EMEA', 'Q4', 2100),
    (5,  'APAC', 'Q1',  800), (6,  'APAC', 'Q2',  950),
    (7,  'APAC', 'Q4', 1100),
    (8,  'AMER', 'Q1', 2000), (9,  'AMER', 'Q1',  500),
    (10, 'AMER', 'Q3', 1750);
```

```sql
SELECT region, quarter, amount FROM sales ORDER BY region, quarter, id;
```

```output
region | quarter | amount
-------+---------+-------
AMER   | Q1      | 2000
AMER   | Q1      | 500
AMER   | Q3      | 1750
APAC   | Q1      | 800
APAC   | Q2      | 950
APAC   | Q4      | 1100
EMEA   | Q1      | 1200
EMEA   | Q2      | 1500
EMEA   | Q3      | 900
EMEA   | Q4      | 2100
(10 rows)
```

Two things planted here on purpose: **APAC has no Q3**, and **AMER has two Q1
rows**. Both are what separate a correct pivot from a plausible one.

:::syntax
```sql
SELECT region,
       SUM(CASE WHEN quarter = 'Q1' THEN amount END) AS q1,
       SUM(CASE WHEN quarter = 'Q2' THEN amount END) AS q2
FROM sales
GROUP BY region;
```

One aggregate per output column, each wrapped in a `CASE`.
:::

:::warning
The column names must be **written into the query**. SQL's result shape is fixed
at parse time, so columns cannot be generated from the data — build the
statement in your application if the set varies.
:::

| Aggregate | Use when |
| --- | --- |
| `SUM(CASE ...)` | A cell can hold several rows |
| `MAX(CASE ...)` | A cell holds **at most one** row |

## The answer

```sql
SELECT region,
       SUM(CASE WHEN quarter = 'Q1' THEN amount END) AS q1,
       SUM(CASE WHEN quarter = 'Q2' THEN amount END) AS q2,
       SUM(CASE WHEN quarter = 'Q3' THEN amount END) AS q3,
       SUM(CASE WHEN quarter = 'Q4' THEN amount END) AS q4,
       SUM(amount)                                   AS total
FROM sales
GROUP BY region
ORDER BY region;
```

```output
region | q1   | q2   | q3   | q4   | total
-------+------+------+------+------+------
AMER   | 2500 | NULL | 1750 | NULL | 4250
APAC   | 800  | 950  | NULL | 1100 | 2850
EMEA   | 1200 | 1500 | 900  | 2100 | 5700
(3 rows)
```

One aggregate per output column, each looking at only the rows that belong in
it. The `CASE` returns `NULL` for every row that does not match, and `SUM`
ignores `NULL`s — so each column sums exactly its own quarter.

Read the two planted cases:

```text
APAC Q3    NULL — no row existed, and NULL is the honest answer
AMER Q1    2500 — the two rows were SUMMED, which is why SUM not MAX
```

## SUM or MAX inside the CASE

```sql
SELECT region,
       SUM(CASE WHEN quarter = 'Q1' THEN amount END) AS q1_sum,
       MAX(CASE WHEN quarter = 'Q1' THEN amount END) AS q1_max,
       COUNT(CASE WHEN quarter = 'Q1' THEN 1 END)    AS q1_rows
FROM sales
GROUP BY region
ORDER BY region;
```

```output
region | q1_sum | q1_max | q1_rows
-------+--------+--------+--------
AMER   | 2500   | 2000   | 2
APAC   | 800    | 800    | 1
EMEA   | 1200   | 1200   | 1
(3 rows)
```

For AMER the two differ: `SUM` gives 2500 and `MAX` gives 2000. Neither is
wrong in general — they answer different questions — but one of them is wrong
for your report.

```text
SUM(CASE ...)    the cell is a total of everything matching
MAX(CASE ...)    the cell holds one value; MAX picks it out of the NULLs
COUNT(CASE ...)  how many rows landed in this cell — the check worth adding
```

`MAX` is the right choice when the source guarantees one row per cell, and
the `COUNT` column is how you find out whether that guarantee holds. Here it
does not, which a `MAX`-based pivot would have hidden.

## NULL or zero

```sql
SELECT region,
       COALESCE(SUM(CASE WHEN quarter = 'Q3' THEN amount END), 0) AS q3_zero,
       SUM(CASE WHEN quarter = 'Q3' THEN amount ELSE 0 END)       AS q3_else_zero,
       SUM(CASE WHEN quarter = 'Q3' THEN amount END)              AS q3_null
FROM sales
GROUP BY region
ORDER BY region;
```

```output
region | q3_zero | q3_else_zero | q3_null
-------+---------+--------------+--------
AMER   | 1750    | 1750         | 1750
APAC   | 0       | 0            | NULL
EMEA   | 900     | 900          | 900
(3 rows)
```

Three spellings, two answers. `COALESCE` and `ELSE 0` both give APAC a zero;
leaving it `NULL` says "no data".

That is a reporting decision rather than a SQL one, and it matters: zero sales
in Q3 and no Q3 figures yet are different facts, and a dashboard that renders
both as `0` cannot distinguish a bad quarter from a missing feed.

## Pivoting a count instead of a sum

```sql
SELECT region,
       COUNT(CASE WHEN quarter = 'Q1' THEN 1 END) AS q1,
       COUNT(CASE WHEN quarter = 'Q2' THEN 1 END) AS q2,
       COUNT(CASE WHEN quarter = 'Q3' THEN 1 END) AS q3,
       COUNT(CASE WHEN quarter = 'Q4' THEN 1 END) AS q4,
       COUNT(*)                                   AS total_rows
FROM sales
GROUP BY region
ORDER BY region;
```

```output
region | q1 | q2 | q3 | q4 | total_rows
-------+----+----+----+----+-----------
AMER   | 2  | 0  | 1  | 0  | 3
APAC   | 1  | 1  | 0  | 1  | 3
EMEA   | 1  | 1  | 1  | 1  | 4
(3 rows)
```

`COUNT(CASE …)` counts the non-null results, so a cell with no matching rows
is `0` rather than `NULL` — counts behave differently from sums here, and
that asymmetry catches people. `COUNT` of nothing is zero; `SUM` of nothing
is `NULL`.

`SUM(quarter = 'Q1')` also works on SQLite and MySQL, where a boolean is 1 or
0, and is not portable to PostgreSQL. `COUNT(CASE …)` works everywhere.

## The column list cannot come from the data

This is the limitation, and the interview question behind the question.

```sql
SELECT DISTINCT quarter FROM sales ORDER BY quarter;
```

```output
quarter
-------
Q1
Q2
Q3
Q4
(4 rows)
```

Four quarters in the data, and nothing in SQL can turn those four values into
four columns. A statement's result shape — how many columns, with what names
and types — is fixed when the statement is prepared, **before a single row is
read**. Columns cannot depend on data the query has not looked at yet.

So a dynamic pivot is always two steps:

```text
1. Query the distinct values.
2. Build the SQL text with one CASE per value, then run it.

The generation happens in the application, or in a stored procedure that
assembles a string and EXECUTEs it. There is no pure-SQL version.
```

```text
SQL Server   PIVOT (…FOR quarter IN ([Q1],[Q2],…)) — still a literal list
Oracle       PIVOT (…FOR quarter IN (…)), plus PIVOT XML for dynamic
PostgreSQL   crosstab() from the tablefunc extension — column list required
MySQL        no PIVOT at all; conditional aggregation is the idiom
SQLite       no PIVOT at all; conditional aggregation is the idiom
```

Every one of those still needs the values written down. `PIVOT` is sugar over
conditional aggregation, not an escape from the constraint.

## Unpivot: columns back into rows

```sql
WITH wide AS (
    SELECT region,
           SUM(CASE WHEN quarter = 'Q1' THEN amount END) AS q1,
           SUM(CASE WHEN quarter = 'Q2' THEN amount END) AS q2,
           SUM(CASE WHEN quarter = 'Q3' THEN amount END) AS q3,
           SUM(CASE WHEN quarter = 'Q4' THEN amount END) AS q4
    FROM sales GROUP BY region
)
SELECT region, 'Q1' AS quarter, q1 AS amount FROM wide WHERE q1 IS NOT NULL
UNION ALL SELECT region, 'Q2', q2 FROM wide WHERE q2 IS NOT NULL
UNION ALL SELECT region, 'Q3', q3 FROM wide WHERE q3 IS NOT NULL
UNION ALL SELECT region, 'Q4', q4 FROM wide WHERE q4 IS NOT NULL
ORDER BY region, quarter;
```

```output
region | quarter | amount
-------+---------+-------
AMER   | Q1      | 2500
AMER   | Q3      | 1750
APAC   | Q1      | 800
APAC   | Q2      | 950
APAC   | Q4      | 1100
EMEA   | Q1      | 1200
EMEA   | Q2      | 1500
EMEA   | Q3      | 900
EMEA   | Q4      | 2100
(9 rows)
```

Nine rows back from four columns — one fewer than the ten we started with,
because AMER's two Q1 rows were summed into one cell on the way out and
cannot be recovered. **A pivot loses information**, which is worth knowing
before anybody treats the wide table as the source of truth.

The tidier unpivot, using a cross join against the column names:

```sql
WITH wide AS (
    SELECT region,
           SUM(CASE WHEN quarter = 'Q1' THEN amount END) AS q1,
           SUM(CASE WHEN quarter = 'Q2' THEN amount END) AS q2,
           SUM(CASE WHEN quarter = 'Q3' THEN amount END) AS q3,
           SUM(CASE WHEN quarter = 'Q4' THEN amount END) AS q4
    FROM sales GROUP BY region
),
cols(quarter) AS (VALUES ('Q1'), ('Q2'), ('Q3'), ('Q4'))
SELECT w.region, c.quarter,
       CASE c.quarter WHEN 'Q1' THEN w.q1 WHEN 'Q2' THEN w.q2
                      WHEN 'Q3' THEN w.q3 WHEN 'Q4' THEN w.q4 END AS amount
FROM wide AS w
CROSS JOIN cols AS c
ORDER BY w.region, c.quarter;
```

```output
region | quarter | amount
-------+---------+-------
AMER   | Q1      | 2500
AMER   | Q2      | NULL
AMER   | Q3      | 1750
AMER   | Q4      | NULL
APAC   | Q1      | 800
APAC   | Q2      | 950
APAC   | Q3      | NULL
APAC   | Q4      | 1100
EMEA   | Q1      | 1200
EMEA   | Q2      | 1500
EMEA   | Q3      | 900
EMEA   | Q4      | 2100
(12 rows)
```

Twelve rows — every region against every quarter, including the `NULL` for
APAC Q3. This form keeps the empty cells, which is usually what you want when
unpivoting for a chart, and it scales to many columns without one `UNION ALL`
per column.

## Why it works

Conditional aggregation works because `CASE` turns a **row filter** into a
**value**, and aggregates skip `NULL`s.

Normally you choose which rows an aggregate sees with `WHERE`, and that choice
applies to the whole query — one filter, one answer. A `CASE` moves the filter
inside the aggregate's argument, so each aggregate in the `SELECT` list gets
its own private set of rows while all of them share one `GROUP BY`. Four
different filters, four columns, one pass.

That is the entire trick, and it explains the `SUM`-versus-`COUNT`
asymmetry too. Both ignore `NULL`, but `SUM` of an empty set is `NULL` while
`COUNT` of an empty set is `0` — because a sum of no numbers is undefined and
a count of no rows is a perfectly good zero.

The dynamic-column limitation is deeper and is not an oversight. A result set
is typed: the client is told the column count, names and types when the
statement is prepared, so it can allocate buffers and bind results before
execution. Making that depend on the data would mean the shape of the answer
could not be known until after the question was answered — which breaks every
protocol, driver and type system built on top of SQL. The restriction is the
price of the result being a known shape at all, and generating the SQL text
is the only honest way around it.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `MAX(CASE ...)` when cells can hold several rows | Silently reports one value instead of the total | `SUM(CASE ...)` |
| Forgetting `GROUP BY` | One row for the whole table instead of one per region | Group by the row key |
| Treating `NULL` and `0` as interchangeable | No data and zero are different facts | Decide, and use `COALESCE` if you mean zero |
| Expecting `SUM` of no rows to be `0` | It is `NULL` | `COALESCE`, or use `COUNT` |
| Generating columns from a subquery | Impossible in pure SQL | Build the statement in code |
| `SUM(quarter = 'Q1')` | Works on SQLite and MySQL, fails on PostgreSQL | The `CASE` form |

## Practice

<details><summary>Build a region-by-quarter report with totals on both axes and a share-of-total column.</summary>

```sql
WITH grid AS (
    SELECT 0 AS sort_last, region,
           COALESCE(SUM(CASE WHEN quarter = 'Q1' THEN amount END), 0) AS q1,
           COALESCE(SUM(CASE WHEN quarter = 'Q2' THEN amount END), 0) AS q2,
           COALESCE(SUM(CASE WHEN quarter = 'Q3' THEN amount END), 0) AS q3,
           COALESCE(SUM(CASE WHEN quarter = 'Q4' THEN amount END), 0) AS q4,
           SUM(amount) AS total,
           ROUND(100.0 * SUM(amount) / (SELECT SUM(amount) FROM sales), 1) AS pct
    FROM sales
    GROUP BY region
    UNION ALL
    SELECT 1, 'ALL REGIONS',
           COALESCE(SUM(CASE WHEN quarter = 'Q1' THEN amount END), 0),
           COALESCE(SUM(CASE WHEN quarter = 'Q2' THEN amount END), 0),
           COALESCE(SUM(CASE WHEN quarter = 'Q3' THEN amount END), 0),
           COALESCE(SUM(CASE WHEN quarter = 'Q4' THEN amount END), 0),
           SUM(amount),
           100.0
    FROM sales
)
SELECT region, q1, q2, q3, q4, total, pct
FROM grid
ORDER BY sort_last, region;
```

```output
region      | q1   | q2   | q3   | q4   | total | pct
------------+------+------+------+------+-------+------
AMER        | 2500 | 0    | 1750 | 0    | 4250  | 33.2
APAC        | 800  | 950  | 0    | 1100 | 2850  | 22.3
EMEA        | 1200 | 1500 | 900  | 2100 | 5700  | 44.5
ALL REGIONS | 4500 | 2450 | 2650 | 3200 | 12800 | 100.0
(4 rows)
```

A crosstab with a total row, a total column, and percentages that sum to 100.

Three details carry it:

```text
UNION ALL with a literal label   the total row, since SQL has no ROLLUP here
sort_last 0 / 1                  pins the total row to the bottom
COALESCE(..., 0)                 empty cells render as 0 in a grid
```

The `sort_last` column exists only to be sorted by, and is projected away by
the outer `SELECT`. That indirection is needed because **`ORDER BY` on a
compound `SELECT` can only name result columns**, not expressions — writing
`ORDER BY (region = 'ALL REGIONS')` directly on the `UNION ALL` is rejected:

```text
Error: 1st ORDER BY term does not match any column in the result set
```

Wrapping the union in a CTE restores the freedom to sort by anything, because
the outer query is no longer a compound one.

PostgreSQL, Oracle and SQL Server would write the total row as
`GROUP BY ROLLUP(region)`, which is one clause instead of a second query.
SQLite and MySQL have no `ROLLUP`, so the `UNION ALL` is the idiom — and it
is worth writing out once, because it shows exactly what `ROLLUP` does.

Note the percentage on the total row is the literal `100.0` rather than a
computed value. Computing it would divide the grand total by itself, which is
correct and invites the reader to wonder whether rounding made it 99.9 — the
literal says plainly that this row is the whole.

</details>

:::keypoints
- A pivot is one conditional aggregate per output column, plus a `GROUP BY`.
- The column list is fixed at parse time and cannot come from the data.
- `SUM` when a cell covers several rows, `MAX` when it covers at most one.
- An empty cell is `NULL`, not `0` — which is usually the honest answer.
- A varying column set means generating the SQL in your application.
:::
