---
title: Percentage of total
description: Each row's share of the whole with a window function, the integer-division trap that returns all zeros, and why the percentages must be checked to sum to 100.
kind: lesson
track: sql
block: J · Interview queries
order: 73
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: Divide each value by SUM(value) OVER () — a window function with an empty OVER gives the grand total on every row. Multiply by 100.0, not 100, or integer division truncates every share to zero.
faq:
  - question: Why are all my percentages 0?
    answer: Integer division. 5 / 100 is 0 when both sides are integers. Multiply by 100.0 first, or cast one operand to a floating-point or decimal type.
  - question: What does an empty OVER () mean?
    answer: One window containing every row of the result, so the aggregate is the grand total and it is attached to every row. That is exactly what a share-of-total needs.
  - question: How do I get a share within a group instead?
    answer: Add PARTITION BY to the window. The denominator then becomes the group's total, and the percentages sum to 100 within each group.
  - question: Why do my percentages not add up to 100?
    answer: Rounding is not distributive, so correctly rounded shares often total 99.9 or 100.1. A WHERE clause that filters the numerator but not the denominator causes a larger gap.
---

A one-line question with two traps, both of which produce output that looks
fine.

This page uses the [sample database](/sql/the-sample-database/).

```sql
SELECT p.category, SUM(oi.quantity) AS units
FROM order_items AS oi
JOIN products    AS p ON p.id = oi.product_id
GROUP BY p.category
ORDER BY units DESC;
```

```output
category    | units
------------+------
Peripherals | 12
Furniture   | 8
Displays    | 7
(3 rows)
```

The question: what share of total units does each category represent?

:::syntax
```sql
100.0 * amount / SUM(amount) OVER ()                      -- share of everything
100.0 * amount / SUM(amount) OVER (PARTITION BY region)   -- share within a group
```

An **empty** `OVER ()` gives the grand total on every row.
:::

:::warning
`100 *` does integer division and gives truncated or all-zero percentages. Write
`100.0`.
:::

| Want | Denominator |
| --- | --- |
| Share of everything | `SUM(x) OVER ()` |
| Share within a group | `SUM(x) OVER (PARTITION BY g)` |
| Share of the filtered set | A window — it sees post-`WHERE` rows |

## Trap 1: integer division

```sql
SELECT p.category,
       SUM(oi.quantity) AS units,
       SUM(oi.quantity) / SUM(SUM(oi.quantity)) OVER ()       AS looks_broken,
       100 * SUM(oi.quantity) / SUM(SUM(oi.quantity)) OVER () AS still_broken
FROM order_items AS oi
JOIN products    AS p ON p.id = oi.product_id
GROUP BY p.category
ORDER BY units DESC;
```

```output
category    | units | looks_broken | still_broken
------------+-------+--------------+-------------
Peripherals | 12    | 0            | 44
Furniture   | 8     | 0            | 29
Displays    | 7     | 0            | 25
(3 rows)
```

The first column is all zeros and the second is nearly right but truncated.
Both operands are integers, so `/` is integer division: `12 / 27` is 0, and
`100 * 12 / 27` is 44 rather than 44.4.

**This is the most common bug in the whole question**, because a column of
zeros looks like a data problem rather than an arithmetic one.

## The answer

```sql
SELECT p.category,
       SUM(oi.quantity) AS units,
       SUM(SUM(oi.quantity)) OVER () AS all_units,
       ROUND(100.0 * SUM(oi.quantity) / SUM(SUM(oi.quantity)) OVER (), 1) AS pct
FROM order_items AS oi
JOIN products    AS p ON p.id = oi.product_id
GROUP BY p.category
ORDER BY pct DESC;
```

```output
category    | units | all_units | pct
------------+-------+-----------+-----
Peripherals | 12    | 27        | 44.4
Furniture   | 8     | 27        | 29.6
Displays    | 7     | 27        | 25.9
(3 rows)
```

`100.0` rather than `100` forces floating-point division, and the rest is
arithmetic.

Two pieces are doing the work:

```text
SUM(SUM(x)) OVER ()   the grand total, available on every row
100.0 * ...           floating-point, so the division does not truncate
```

That nested `SUM(SUM(...))` reads oddly and is exactly right. The inner `SUM`
is the aggregate that `GROUP BY` computes per category; the outer one is a
window over those grouped rows. Window functions run **after** `GROUP BY`, so
their input is the four category rows rather than the raw order items.

## Checking that it adds up

```sql
WITH shares AS (
    SELECT p.category,
           ROUND(100.0 * SUM(oi.quantity) / SUM(SUM(oi.quantity)) OVER (), 1) AS pct
    FROM order_items AS oi
    JOIN products    AS p ON p.id = oi.product_id
    GROUP BY p.category
)
SELECT SUM(pct) AS total_pct, COUNT(*) AS rows FROM shares;
```

```output
total_pct | rows
----------+-----
99.9      | 3
(1 row)
```

**99.9, not 100** — on the real data, on the first try.

44.4 + 29.6 + 25.9 = 99.9. Each share is correctly rounded and the total is a
tenth short, because rounding is not distributive: `ROUND(a) + ROUND(b)` is
not `ROUND(a + b)`.

**Run this check on every percentage column you ship.** A report that silently
fails to add up is worse than one that rounds visibly, and nothing in the
query announces the discrepancy.

```sql
WITH thirds(name, n) AS (VALUES ('A', 1), ('B', 1), ('C', 1)),
shares AS (
    SELECT name, ROUND(100.0 * n / SUM(n) OVER (), 1) AS pct FROM thirds
)
SELECT GROUP_CONCAT(pct, ' + ') AS parts, SUM(pct) AS total FROM shares;
```

```output
parts              | total
-------------------+------------------
33.3 + 33.3 + 33.3 | 99.89999999999999
(1 row)
```

The cleanest case of the same thing: three equal shares of 33.3.

Note the total — `99.89999999999999` rather than `99.9`. That is binary
floating point on top of the rounding error, and it is why a percentage column
should be compared with a tolerance rather than tested for equality to 100.

There is no arithmetic fix; the shares genuinely are recurring. The options
are to show more decimal places, to state the rounding, or to assign the
remainder to the largest row deliberately.

## Share within a group

```sql
SELECT o.customer_id,
       p.category,
       SUM(oi.quantity) AS units,
       ROUND(100.0 * SUM(oi.quantity)
             / SUM(SUM(oi.quantity)) OVER (PARTITION BY o.customer_id), 1) AS pct_of_customer
FROM order_items AS oi
JOIN orders      AS o ON o.id = oi.order_id
JOIN products    AS p ON p.id = oi.product_id
GROUP BY o.customer_id, p.category
ORDER BY o.customer_id, pct_of_customer DESC;
```

```output
customer_id | category    | units | pct_of_customer
------------+-------------+-------+----------------
1           | Furniture   | 3     | 50.0
1           | Displays    | 2     | 33.3
1           | Peripherals | 1     | 16.7
2           | Peripherals | 3     | 60.0
2           | Displays    | 2     | 40.0
3           | Displays    | 3     | 42.9
3           | Peripherals | 3     | 42.9
3           | Furniture   | 1     | 14.3
4           | Furniture   | 3     | 100.0
5           | Peripherals | 1     | 100.0
7           | Peripherals | 4     | 80.0
7           | Furniture   | 1     | 20.0
(12 rows)
```

Adding `PARTITION BY` changes the denominator from the grand total to each
customer's total, so the percentages sum to 100 **per customer** rather than
overall. Customer 4 shows 100.0 on a single row, which is correct — they
bought from one category only.

## Both at once

```sql
SELECT o.customer_id,
       p.category,
       SUM(oi.quantity) AS units,
       ROUND(100.0 * SUM(oi.quantity)
             / SUM(SUM(oi.quantity)) OVER (PARTITION BY o.customer_id), 1) AS pct_of_customer,
       ROUND(100.0 * SUM(oi.quantity)
             / SUM(SUM(oi.quantity)) OVER (), 1) AS pct_of_everything
FROM order_items AS oi
JOIN orders      AS o ON o.id = oi.order_id
JOIN products    AS p ON p.id = oi.product_id
GROUP BY o.customer_id, p.category
ORDER BY pct_of_everything DESC
LIMIT 8;
```

```output
customer_id | category    | units | pct_of_customer | pct_of_everything
------------+-------------+-------+-----------------+------------------
7           | Peripherals | 4     | 80.0            | 14.8
1           | Furniture   | 3     | 50.0            | 11.1
2           | Peripherals | 3     | 60.0            | 11.1
3           | Displays    | 3     | 42.9            | 11.1
3           | Peripherals | 3     | 42.9            | 11.1
4           | Furniture   | 3     | 100.0           | 11.1
1           | Displays    | 2     | 33.3            | 7.4
2           | Displays    | 2     | 40.0            | 7.4
(8 rows)
```

Two denominators in one query, because each window is specified
independently. This is the shape a dashboard actually wants — "this is 40% of
what the customer bought and 3% of everything we sold" — and it needs no
subquery at all.

## The pre-window version

```sql
SELECT p.category,
       SUM(oi.quantity) AS units,
       ROUND(100.0 * SUM(oi.quantity)
             / (SELECT SUM(quantity) FROM order_items), 1) AS pct
FROM order_items AS oi
JOIN products    AS p ON p.id = oi.product_id
GROUP BY p.category
ORDER BY pct DESC;
```

```output
category    | units | pct
------------+-------+-----
Peripherals | 12    | 44.4
Furniture   | 8     | 29.6
Displays    | 7     | 25.9
(3 rows)
```

A scalar subquery for the denominator, which works everywhere including
MySQL 5.7 and older SQL Server.

It has one real hazard, and it is subtle: **the subquery does not inherit the
outer query's filters.** Add a `WHERE` to the main query and the denominator
silently stays the unfiltered total:

```sql
SELECT p.category,
       SUM(oi.quantity) AS units,
       ROUND(100.0 * SUM(oi.quantity)
             / (SELECT SUM(quantity) FROM order_items), 1) AS wrong_pct,
       ROUND(100.0 * SUM(oi.quantity) / SUM(SUM(oi.quantity)) OVER (), 1) AS right_pct
FROM order_items AS oi
JOIN orders      AS o ON o.id = oi.order_id
JOIN products    AS p ON p.id = oi.product_id
WHERE o.status = 'shipped'
GROUP BY p.category
ORDER BY units DESC;
```

```output
category    | units | wrong_pct | right_pct
------------+-------+-----------+----------
Peripherals | 11    | 40.7      | 50.0
Furniture   | 7     | 25.9      | 31.8
Displays    | 4     | 14.8      | 18.2
(3 rows)
```

The subquery column sums to less than 100 because its denominator counts
cancelled and pending orders that the `WHERE` clause excluded from the
numerator. The window version is filtered consistently, because it operates on
the query's own result.

That is the strongest argument for the window form: **the denominator is
automatically whatever the query is about.**

## Why it works

`SUM(x) OVER ()` is an aggregate with a window containing every row — so it
computes the grand total and attaches it to each row rather than collapsing
them. That is the one capability a plain `GROUP BY` cannot provide: a value
about the whole, available next to a value about the part.

Before window functions the only ways to get that were a scalar subquery or a
join to a one-row aggregate, and both re-state the filtering separately from
the main query. The window version cannot drift out of step, because there is
only one `FROM` and one `WHERE`.

The integer-division trap is not about SQL so much as about types. `/` on two
integers is integer division in SQLite, PostgreSQL, SQL Server and Oracle —
MySQL is the exception and returns a decimal. Writing `100.0` promotes the
expression to floating point before the division happens, which is why the
literal's decimal point is load-bearing rather than decorative.

And the sum-to-100 check matters because rounding is not distributive.
`ROUND(a) + ROUND(b)` is not `ROUND(a + b)`, so a set of correctly rounded
shares can legitimately miss the total. No amount of care in the query fixes
that; it is a property of rounding, and the only honest responses are to show
the discrepancy or to decide where the remainder goes.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `100 *` instead of `100.0 *` | Truncated or all-zero percentages | `100.0` |
| `SUM(x) / COUNT(*)` | That is an average, not a share | Divide by `SUM(x) OVER ()` |
| A scalar-subquery denominator under a `WHERE` | Numerator filtered, denominator not | A window function |
| Forgetting `PARTITION BY` for a within-group share | Gives share of everything | Partition |
| Assuming rounded shares sum to 100 | They often do not | Check, and decide how to present it |
| `SUM(SUM(x))` without realising why it nests | Inner = the group aggregate, outer = the window over groups | Read it twice |

## Practice

<details><summary>Produce a category report with units, revenue, each one's share, and a running cumulative share.</summary>

```sql
WITH totals AS (
    SELECT p.category,
           SUM(oi.quantity)                           AS units,
           ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue
    FROM order_items AS oi
    JOIN products    AS p ON p.id = oi.product_id
    GROUP BY p.category
)
SELECT category,
       units,
       revenue,
       ROUND(100.0 * units   / SUM(units)   OVER (), 1) AS pct_units,
       ROUND(100.0 * revenue / SUM(revenue) OVER (), 1) AS pct_revenue,
       ROUND(100.0 * SUM(revenue) OVER (ORDER BY revenue DESC
                                        ROWS UNBOUNDED PRECEDING)
             / SUM(revenue) OVER (), 1) AS cumulative_pct_revenue
FROM totals
ORDER BY revenue DESC;
```

```output
category    | units | revenue | pct_units | pct_revenue | cumulative_pct_revenue
------------+-------+---------+-----------+-------------+-----------------------
Furniture   | 8     | 1187.5  | 29.6      | 39.1        | 39.1
Displays    | 7     | 1185.75 | 25.9      | 39.0        | 78.1
Peripherals | 12    | 664.0   | 44.4      | 21.9        | 100.0
(3 rows)
```

Three categories, two different share measures, and a cumulative column — the
shape of a Pareto report.

The cumulative column is the one worth studying. It has **two windows with
different specifications in one expression**:

```text
SUM(revenue) OVER (ORDER BY revenue DESC ROWS UNBOUNDED PRECEDING)
    the running total, biggest first

SUM(revenue) OVER ()
    the grand total, unordered

Their ratio is "what share of revenue do the top N categories account for",
which is exactly the question a Pareto chart answers.
```

`ROWS UNBOUNDED PRECEDING` rather than the default frame, for the reason the
[running total](/sql/running-total-per-group/) page covers: with ties on
`revenue` the default `RANGE` frame would include every tied row, making the
cumulative column jump.

Note that `pct_units` and `pct_revenue` disagree about which category leads.
Peripherals move the most units while Furniture earns the most revenue — a
difference that only appears because both shares are in the same table, and
the kind of finding that makes a share-of-total column worth adding at all.

</details>

:::keypoints
- `SUM(x) OVER ()` is the grand total, available on every row.
- Multiply by `100.0`; integer division is the usual cause of zero percentages.
- A window denominator respects the same `WHERE` as the numerator — a subquery may not.
- `PARTITION BY` switches between share-of-group and share-of-everything.
- After `GROUP BY`, a window over the groups is how you get the share of a total.
:::
