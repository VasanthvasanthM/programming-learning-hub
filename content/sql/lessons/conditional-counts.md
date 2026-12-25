---
title: Counting with conditions
description: Several counts in one pass with CASE or FILTER, why COUNT ignores nulls, and the pivot that turns rows into columns without special syntax.
kind: lesson
track: sql
block: C · Aggregation
order: 18
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-20
answer: Put a condition inside the aggregate rather than in WHERE, and you can count several different things in one pass over the table. COUNT ignores nulls, which is what makes COUNT(CASE WHEN ... THEN 1 END) work without an ELSE.
faq:
  - question: Why no ELSE in COUNT(CASE WHEN ...)?
    answer: Because a missing ELSE yields null and COUNT skips nulls. With SUM you need ELSE 0, because SUM of nulls is null rather than zero.
  - question: What is the FILTER clause?
    answer: Standard SQL for the same thing — COUNT(*) FILTER (WHERE condition). SQLite 3.30+ and PostgreSQL support it; MySQL and SQL Server do not.
  - question: Is one pass actually faster?
    answer: Yes, materially. Five conditional aggregates read the table once; five separate queries read it five times, and each one pays the same scan or index cost.
  - question: How do I get a percentage?
    answer: Divide the conditional count by COUNT(*) and multiply by 100.0 — the decimal point matters, or integer division rounds it to zero.
---

```sql
SELECT
    COUNT(*)                                              AS total,
    SUM(CASE WHEN status = 'shipped'   THEN 1 ELSE 0 END) AS shipped,
    SUM(CASE WHEN status = 'pending'   THEN 1 ELSE 0 END) AS pending,
    SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled
FROM orders;
```

```output
total | shipped | pending | cancelled
------+---------+---------+----------
12    | 8       | 2       | 2
(1 row)
```

One pass over the table, four numbers. The alternative is four queries, or a
`GROUP BY` that gives the answers as rows when you wanted columns.

:::syntax
```sql
SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END)   -- needs ELSE 0
COUNT(CASE WHEN status = 'paid' THEN 1 END)        -- must NOT have ELSE
COUNT(*) FILTER (WHERE status = 'paid')            -- PostgreSQL, SQLite 3.30+
```
:::

| Form | `ELSE 0`? | Why |
| --- | --- | --- |
| `SUM(CASE ...)` | **Required** | Without it, an all-null group gives `NULL`, not `0` |
| `COUNT(CASE ...)` | **Must not** | `COUNT` ignores nulls; `ELSE 0` makes every row count |
| `FILTER (WHERE ...)` | — | Clearest, but not on MySQL or SQL Server |

:::tip
The point: one pass over the table counts several different things, instead of
one query per condition.
:::

## Three spellings of the same idea

```sql
SELECT
    SUM(CASE WHEN status = 'shipped' THEN 1 ELSE 0 END) AS with_sum,
    COUNT(CASE WHEN status = 'shipped' THEN 1 END)      AS with_count,
    COUNT(*) FILTER (WHERE status = 'shipped')          AS with_filter
FROM orders;
```

```output
with_sum | with_count | with_filter
---------+------------+------------
8        | 8          | 8
(1 row)
```

- **`SUM(CASE … THEN 1 ELSE 0 END)`** works everywhere. The `ELSE 0` is
  required: `SUM` of all nulls is null, not zero.
- **`COUNT(CASE … THEN 1 END)`** works everywhere and needs **no** `ELSE`,
  because unmatched rows become null and `COUNT` skips nulls. Shorter, and
  the one place where omitting `ELSE` is deliberate.
- **`COUNT(*) FILTER (WHERE …)`** is the standard spelling and the clearest.
  SQLite 3.30 and later and PostgreSQL support it; MySQL and SQL Server do
  not.

## Why the ELSE matters for SUM

```sql
SELECT
    SUM(CASE WHEN status = 'shipped' THEN 1 ELSE 0 END) AS correct,
    SUM(CASE WHEN status = 'shipped' THEN 1 END)        AS also_correct,
    SUM(CASE WHEN status = 'nonsense' THEN 1 END)       AS all_null,
    SUM(CASE WHEN status = 'nonsense' THEN 1 ELSE 0 END) AS zero
FROM orders;
```

```output
correct | also_correct | all_null | zero
--------+--------------+----------+-----
8       | 8            | NULL     | 0
(1 row)
```

The third column is the trap. With no matching rows and no `ELSE`, every
value is null, and `SUM` of nothing is **null** rather than `0`. A dashboard
showing a blank where it should show a zero usually traces back to exactly
this.

## Counting more than rows

The condition does not have to produce `1`:

```sql
SELECT
    COUNT(*)                                                    AS lines,
    SUM(quantity)                                               AS all_units,
    SUM(CASE WHEN unit_price >= 100 THEN quantity ELSE 0 END)   AS premium_units,
    ROUND(SUM(CASE WHEN unit_price >= 100 THEN quantity * unit_price ELSE 0 END), 2) AS premium_revenue
FROM order_items;
```

```output
lines | all_units | premium_units | premium_revenue
------+-----------+---------------+----------------
17    | 27        | 11            | 2360.0
(1 row)
```

Any expression can go in the `THEN`. That is what makes this a general tool
rather than a counting trick.

## Per group

```sql
SELECT
    c.name,
    COUNT(*)                                                AS orders,
    SUM(CASE WHEN o.status = 'shipped'   THEN 1 ELSE 0 END) AS shipped,
    SUM(CASE WHEN o.status = 'pending'   THEN 1 ELSE 0 END) AS pending,
    SUM(CASE WHEN o.status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled
FROM customers AS c
JOIN orders    AS o ON o.customer_id = c.id
GROUP BY c.id, c.name
ORDER BY orders DESC, c.name;
```

```output
name          | orders | shipped | pending | cancelled
--------------+--------+---------+---------+----------
Ana Silva     | 3      | 3       | 0       | 0
Lin Wei       | 3      | 2       | 1       | 0
Ravi Kumar    | 2      | 1       | 0       | 1
Yuki Tanaka   | 2      | 1       | 0       | 1
Mia Johansson | 1      | 0       | 1       | 0
Sam Okafor    | 1      | 1       | 0       | 0
(6 rows)
```

This is the shape most reporting queries end up in: one row per entity, one
column per status, computed in a single pass.

## Percentages

```sql
SELECT
    c.name,
    COUNT(*)                                                AS orders,
    SUM(CASE WHEN o.status = 'shipped' THEN 1 ELSE 0 END)   AS shipped,
    ROUND(
        100.0 * SUM(CASE WHEN o.status = 'shipped' THEN 1 ELSE 0 END) / COUNT(*),
        1
    )                                                       AS shipped_pct
FROM customers AS c
JOIN orders    AS o ON o.customer_id = c.id
GROUP BY c.id, c.name
HAVING COUNT(*) > 1
ORDER BY shipped_pct DESC, c.name;
```

```output
name        | orders | shipped | shipped_pct
------------+--------+---------+------------
Ana Silva   | 3      | 3       | 100.0
Lin Wei     | 3      | 2       | 66.7
Ravi Kumar  | 2      | 1       | 50.0
Yuki Tanaka | 2      | 1       | 50.0
(4 rows)
```

`100.0` rather than `100`. Written as an integer, SQLite would divide
integers and every percentage below 100 would come out as `0`.

## Pivoting

```sql
SELECT
    p.category,
    SUM(CASE WHEN o.status = 'shipped'   THEN oi.quantity ELSE 0 END) AS shipped,
    SUM(CASE WHEN o.status = 'pending'   THEN oi.quantity ELSE 0 END) AS pending,
    SUM(CASE WHEN o.status = 'cancelled' THEN oi.quantity ELSE 0 END) AS cancelled,
    SUM(oi.quantity)                                                  AS total
FROM order_items AS oi
JOIN orders      AS o ON o.id = oi.order_id
JOIN products    AS p ON p.id = oi.product_id
GROUP BY p.category
ORDER BY p.category;
```

```output
category    | shipped | pending | cancelled | total
------------+---------+---------+-----------+------
Displays    | 4       | 1       | 2         | 7
Furniture   | 7       | 0       | 1         | 8
Peripherals | 11      | 1       | 0         | 12
(3 rows)
```

Categories down the side, statuses across the top. Compare with the
`GROUP BY` version, which answers the same question as a list:

```sql
SELECT p.category, o.status, SUM(oi.quantity) AS units
FROM order_items AS oi
JOIN orders      AS o ON o.id = oi.order_id
JOIN products    AS p ON p.id = oi.product_id
GROUP BY p.category, o.status
ORDER BY p.category, o.status;
```

```output
category    | status    | units
------------+-----------+------
Displays    | cancelled | 2
Displays    | pending   | 1
Displays    | shipped   | 4
Furniture   | cancelled | 1
Furniture   | shipped   | 7
Peripherals | pending   | 1
Peripherals | shipped   | 11
(7 rows)
```

Seven rows instead of three, and the combinations with no data are **absent**
rather than zero. The pivot shows them as `0`, which is usually what a report
needs — and it does so because `ELSE 0` supplies a value where no row exists.

## Counting distinct things conditionally

```sql
SELECT
    COUNT(DISTINCT o.customer_id)                                           AS customers,
    COUNT(DISTINCT CASE WHEN o.status = 'shipped' THEN o.customer_id END)   AS shipped_customers,
    COUNT(DISTINCT CASE WHEN o.status = 'cancelled' THEN o.customer_id END) AS cancelled_customers
FROM orders AS o;
```

```output
customers | shipped_customers | cancelled_customers
----------+-------------------+--------------------
6         | 5                 | 2
(1 row)
```

`DISTINCT` and `CASE` compose. Without the `CASE`, counting distinct
customers who ever cancelled would need a separate query.

## Why it works

An aggregate takes an **expression**, not a column, and evaluates it once per
row as it folds. That single fact is the whole technique.

`SUM(CASE WHEN status = 'shipped' THEN 1 ELSE 0 END)` hands `SUM` a value of
`1` or `0` per row. Adding those is counting. Hand it `quantity` instead of
`1` and it is totalling a subset. Hand it `quantity * unit_price` and it is
revenue for a subset. The aggregate never knew a condition was involved.

The one-pass property matters more than it looks. The database reads each row
once and updates every accumulator as it goes, so ten conditional aggregates
cost barely more than one — they share the scan, the join and the grouping.
Ten separate queries pay all of that ten times.

And the null asymmetry between `SUM` and `COUNT` is not an inconsistency: it
falls out of what each fold does with a null. `COUNT` skips it, so a null
means "not counted". `SUM` has nothing to add, so all-nulls means "no total
exists". Knowing which you are using decides whether you need the `ELSE`.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Omitting `ELSE 0` from a `SUM` | All-null groups return `NULL` instead of `0` | Add it |
| Adding `ELSE 0` to a `COUNT` | Every row counts, so the condition does nothing | Remove it |
| Integer division in a percentage | Truncated or all-zero results | `100.0` |
| One query per condition | Several passes over the table | One pass with conditional aggregates |
| `FILTER` in code that must run on MySQL or SQL Server | Neither supports it | The `CASE` form |

## Practice

<details><summary>For each product, how many units were shipped, how many were cancelled, and what share of its units were cancelled?</summary>

```sql
SELECT
    p.name,
    SUM(oi.quantity)                                                   AS units,
    SUM(CASE WHEN o.status = 'cancelled' THEN oi.quantity ELSE 0 END)  AS cancelled,
    ROUND(
        100.0 * SUM(CASE WHEN o.status = 'cancelled' THEN oi.quantity ELSE 0 END)
        / SUM(oi.quantity),
        1
    )                                                                  AS cancelled_pct
FROM order_items AS oi
JOIN orders      AS o ON o.id = oi.order_id
JOIN products    AS p ON p.id = oi.product_id
GROUP BY p.id, p.name
ORDER BY cancelled_pct DESC, p.name;
```

```output
name            | units | cancelled | cancelled_pct
----------------+-------+-----------+--------------
Monitor 27in    | 4     | 2         | 50.0
Standing desk   | 3     | 1         | 33.3
Desk lamp       | 5     | 0         | 0.0
Mechanical keys | 4     | 0         | 0.0
Monitor arm     | 3     | 0         | 0.0
Mouse           | 8     | 0         | 0.0
(6 rows)
```

The denominator is `SUM(oi.quantity)`, not `COUNT(*)` — the question asks
about units, not lines. Picking the wrong denominator is how a percentage
ends up plausible and wrong, and no error ever appears.

</details>

:::keypoints
- Put the condition **inside** the aggregate, not in `WHERE`, to count several things at once.
- `SUM(CASE ... ELSE 0 END)` needs the `ELSE`; `COUNT(CASE ...)` must not have one.
- `COUNT` ignoring nulls is exactly what makes the `COUNT(CASE ...)` form work.
- `FILTER (WHERE ...)` is the clearest syntax where it is supported.
- Multiply by `100.0` for percentages, or integer division truncates.
:::
