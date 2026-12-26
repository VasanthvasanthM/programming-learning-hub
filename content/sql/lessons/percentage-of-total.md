---
title: Percentage of total
description: Reporting each category's share of revenue, the integer division that silently returns zero, and why the percentages stop adding to 100 once a filter arrives.
kind: lesson
track: sql
block: J · Interview queries
order: 73
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-26
answer: Divide each group's total by SUM(total) OVER () from the same query, which gives the grand total on every row without a second pass. Multiply by 100.0 rather than 100 so the division is not integer division, and decide whether the denominator includes filtered-out rows.
faq:
  - question: Why do all my percentages come out as 0?
    answer: Integer division. In SQLite, PostgreSQL and MySQL, an integer divided by a larger integer is 0, so 100 * (3 / 12) is 0. Write 100.0 or cast one side.
  - question: What is the difference between SUM(x) OVER () and a subquery total?
    answer: Usually nothing in the result, but the window version reads the data once and automatically respects the query's own WHERE clause, where a subquery repeats it or omits it.
  - question: Why do my percentages not add up to 100?
    answer: Either rounding, or a denominator that includes rows the numerator excluded. Check the total by summing the percentage column.
  - question: How do I get a percentage within each group as well as overall?
    answer: Two windows on the same row — SUM(x) OVER (PARTITION BY group) for the group total and SUM(x) OVER () for the grand total.
---

**Difficulty: Easy** · Tables: `order_items`, `products` · Needs: `SUM() OVER ()`

Finance wants revenue by product category with each one's share of the total.
It is two lines of SQL and three ways to get a wrong number.

## The problem

| Rule | Why it is there |
| --- | --- |
| Each category's share of the whole | A share needs a denominator |
| The shares must add to 100 | Or the denominator is not what you think |
| Read the data once | A second pass can disagree with the first |
| Say what the denominator includes | Cancelled orders are in the table |

## The data

This page uses the [sample database](/sql/the-sample-database/).

```sql
SELECT p.category,
       COUNT(*) AS lines,
       SUM(oi.quantity) AS units,
       ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue
FROM order_items AS oi
JOIN products AS p ON p.id = oi.product_id
GROUP BY p.category
ORDER BY revenue DESC;
```

```output
category    | lines | units | revenue
------------+-------+-------+--------
Furniture   | 5     | 8     | 1187.5
Displays    | 5     | 7     | 1185.75
Peripherals | 7     | 12    | 664.0
(3 rows)
```

Three categories. The question is what fraction of the total each one is.

:::syntax
```sql
SELECT category,
       revenue,
       ROUND(100.0 * revenue / SUM(revenue) OVER (), 1) AS pct_of_total
FROM category_revenue;
```

"Divide by the sum over an empty window."
:::

## The trap: integer division

```sql
SELECT p.category,
       SUM(oi.quantity) AS units,
       100 * SUM(oi.quantity) / (SELECT SUM(quantity) FROM order_items) AS pct_wrong,
       SUM(oi.quantity) / (SELECT SUM(quantity) FROM order_items) AS fraction_wrong
FROM order_items AS oi
JOIN products AS p ON p.id = oi.product_id
GROUP BY p.category
ORDER BY p.category;
```

```output
category    | units | pct_wrong | fraction_wrong
------------+-------+-----------+---------------
Displays    | 7     | 25        | 0
Furniture   | 8     | 29        | 0
Peripherals | 12    | 44        | 0
(3 rows)
```

The `fraction_wrong` column is 0 for every category. `quantity` is an
integer, the total is an integer, and integer division truncates toward zero —
so any fraction below one becomes 0.

`pct_wrong` survives only because the `100 *` happens **before** the division.
Had it been written `SUM(...) / total * 100` the result would be zero
everywhere.

```sql
SELECT 100 * 7 / 26      AS multiply_first,
       7 / 26 * 100      AS divide_first,
       100.0 * 7 / 26    AS with_a_decimal,
       7 * 1.0 / 26      AS cast_by_multiplying;
```

```output
multiply_first | divide_first | with_a_decimal     | cast_by_multiplying
---------------+--------------+--------------------+--------------------
26             | 0            | 26.923076923076923 | 0.2692307692307692
(1 row)
```

Same three numbers, three different answers, decided by where the decimal
point is.

:::warning
`100 *` first is a workaround, not a fix. It truncates each percentage to a
whole number, so the column no longer adds to 100 and nobody can see why.
Write `100.0`.
:::

## The answer

```sql
WITH category_revenue AS (
    SELECT p.category,
           SUM(oi.quantity * oi.unit_price) AS revenue
    FROM order_items AS oi
    JOIN products AS p ON p.id = oi.product_id
    GROUP BY p.category
)
SELECT category,
       ROUND(revenue, 2) AS revenue,
       ROUND(SUM(revenue) OVER (), 2) AS total_revenue,
       ROUND(100.0 * revenue / SUM(revenue) OVER (), 1) AS pct_of_total
FROM category_revenue
ORDER BY pct_of_total DESC;
```

```output
category    | revenue | total_revenue | pct_of_total
------------+---------+---------------+-------------
Furniture   | 1187.5  | 3037.25       | 39.1
Displays    | 1185.75 | 3037.25       | 39.0
Peripherals | 664.0   | 3037.25       | 21.9
(3 rows)
```

`SUM(revenue) OVER ()` is the grand total, placed on every row. An empty
`OVER ()` means "the whole result set, unordered and unpartitioned", so there
is nothing to configure and nothing to get wrong.

Checking that the column adds up:

```sql
WITH category_revenue AS (
    SELECT p.category, SUM(oi.quantity * oi.unit_price) AS revenue
    FROM order_items AS oi JOIN products AS p ON p.id = oi.product_id
    GROUP BY p.category
),
shares AS (
    SELECT 100.0 * revenue / SUM(revenue) OVER ()           AS pct,
           ROUND(100.0 * revenue / SUM(revenue) OVER (), 1) AS pct_rounded,
           100 * revenue / SUM(revenue) OVER ()             AS pct_int_literal
    FROM category_revenue
)
SELECT ROUND(SUM(pct), 6)             AS unrounded_sum,
       ROUND(SUM(pct_rounded), 6)     AS rounded_sum,
       ROUND(SUM(pct_int_literal), 6) AS int_literal_sum
FROM shares;
```

```output
unrounded_sum | rounded_sum | int_literal_sum
--------------+-------------+----------------
100.0         | 100.0       | 100.0
(1 row)
```

All three add to exactly 100, which is two pieces of luck and one real
guarantee.

The unrounded column is the guarantee: a set of values divided by their own
sum always totals 1. The rounded column balancing is luck. 39.1, 39.0 and 21.9 happen to land on
100.0, and with more categories they would not. The rule is that a rounded set has no obligation to sum to its
rounded total, so a report must choose which column is authoritative.

`int_literal_sum` agreeing is the other piece of luck, and the more
instructive one. `revenue` is `REAL`, so `100 * revenue` is already real and
nothing truncates. Had the measure been `units`, an `INTEGER`, it would
truncate — as the trap above did, where 25, 29 and 44 add to 98.

Note also that the aggregate and the window had to be split across two levels.
A window function cannot be an argument to an aggregate. SQLite rejects
`SUM(x / SUM(x) OVER ())` outright: the window runs after aggregation, so it
cannot feed back into it.

## The window against the subquery

```sql
WITH category_revenue AS (
    SELECT p.category, SUM(oi.quantity * oi.unit_price) AS revenue
    FROM order_items AS oi JOIN products AS p ON p.id = oi.product_id
    GROUP BY p.category
)
SELECT category,
       ROUND(100.0 * revenue / SUM(revenue) OVER (), 1) AS pct_window,
       ROUND(100.0 * revenue / (SELECT SUM(revenue) FROM category_revenue), 1)
         AS pct_subquery
FROM category_revenue
ORDER BY category;
```

```output
category    | pct_window | pct_subquery
------------+------------+-------------
Displays    | 39.0       | 39.0
Furniture   | 39.1       | 39.1
Peripherals | 21.9       | 21.9
(3 rows)
```

Identical here, and they stop being identical the moment a filter appears:

```sql
WITH category_revenue AS (
    SELECT p.category, SUM(oi.quantity * oi.unit_price) AS revenue
    FROM order_items AS oi JOIN products AS p ON p.id = oi.product_id
    GROUP BY p.category
)
SELECT category,
       ROUND(100.0 * revenue / SUM(revenue) OVER (), 1) AS pct_of_shown,
       ROUND(100.0 * revenue / (SELECT SUM(revenue) FROM category_revenue), 1)
         AS pct_of_everything
FROM category_revenue
WHERE category <> 'Displays'
ORDER BY category;
```

```output
category    | pct_of_shown | pct_of_everything
------------+--------------+------------------
Furniture   | 64.1         | 39.1
Peripherals | 35.9         | 21.9
(2 rows)
```

Two different denominators on one row, and both are defensible. The window
divides by the total of what survived the `WHERE`. The subquery divides by the
total of everything.

| | Denominator | Shares add to |
| --- | --- | --- |
| `SUM(x) OVER ()` | The rows in the result | 100 |
| Correlated subquery | Whatever the subquery selects | Whatever it adds to |

The window version is the safer default precisely because it cannot drift. A
subquery repeats the filtering logic, and a filter added to one and not the
other is a silent mismatch.

:::tip
When the denominator genuinely should include excluded rows — "this quarter
as a share of the year" — the subquery is the right tool. Say so in the column
name: `pct_of_year` is a column somebody can check.
:::

## Share within a group, and overall

```sql
SELECT p.category, p.name,
       ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue,
       ROUND(100.0 * SUM(oi.quantity * oi.unit_price)
             / SUM(SUM(oi.quantity * oi.unit_price)) OVER (PARTITION BY p.category), 1)
         AS pct_of_category,
       ROUND(100.0 * SUM(oi.quantity * oi.unit_price)
             / SUM(SUM(oi.quantity * oi.unit_price)) OVER (), 1)
         AS pct_of_total
FROM order_items AS oi
JOIN products AS p ON p.id = oi.product_id
GROUP BY p.category, p.name
ORDER BY p.category, revenue DESC;
```

```output
category    | name            | revenue | pct_of_category | pct_of_total
------------+-----------------+---------+-----------------+-------------
Displays    | Monitor 27in    | 960.0   | 81.0            | 31.6
Displays    | Monitor arm     | 225.75  | 19.0            | 7.4
Furniture   | Standing desk   | 960.0   | 80.8            | 31.6
Furniture   | Desk lamp       | 227.5   | 19.2            | 7.5
Peripherals | Mechanical keys | 440.0   | 66.3            | 14.5
Peripherals | Mouse           | 224.0   | 33.7            | 7.4
(6 rows)
```

Two denominators, two columns, one pass. Within Furniture the standing desk
is the bulk of it; across the whole catalogue it is a smaller share.

`SUM(SUM(...)) OVER (...)` is the part that looks wrong and is not. The inner
`SUM` is the aggregate that `GROUP BY` computes per product. The outer `SUM`
is a window function running over those already-aggregated rows.

Window functions are evaluated after `GROUP BY`, so the window sees group rows
rather than source rows. Nesting the two is how a group total and a grand
total appear side by side.

```sql
SELECT p.category, p.name,
       SUM(oi.quantity) AS units,
       SUM(SUM(oi.quantity)) OVER (PARTITION BY p.category) AS category_units,
       SUM(SUM(oi.quantity)) OVER () AS all_units
FROM order_items AS oi
JOIN products AS p ON p.id = oi.product_id
GROUP BY p.category, p.name
ORDER BY p.category, p.name;
```

```output
category    | name            | units | category_units | all_units
------------+-----------------+-------+----------------+----------
Displays    | Monitor 27in    | 4     | 7              | 27
Displays    | Monitor arm     | 3     | 7              | 27
Furniture   | Desk lamp       | 5     | 8              | 27
Furniture   | Standing desk   | 3     | 8              | 27
Peripherals | Mechanical keys | 4     | 12             | 27
Peripherals | Mouse           | 8     | 12             | 27
(6 rows)
```

The same shape with the rounding stripped out, so the three levels are
visible: the row, its category, and everything.

## Why it works

A percentage needs two numbers at different scopes on the same row: this
group's value, and the total. `GROUP BY` can only produce the first, because
it collapses each group independently and no group can see another.

The window function closes the gap. It runs **after** aggregation, over the
rows `GROUP BY` produced, so an empty `OVER ()` spans every one of them:

```text
order_items ──GROUP BY──▶  Furniture  1002.50  ┐
                           Displays    870.75  ├─ SUM(...) OVER () = 2451.25
                           Periph…     578.00  ┘
```

That is also the answer to "why not a subquery". The subquery works, and it
reads the data a second time under its own `FROM` and `WHERE` rather than the
outer query's. The two can agree today and diverge on the next edit.

The integer division trap is a separate idea and a more common failure. SQL
divides integers as integers, so the operand types decide the answer:

```text
7 / 26        → 0        both integers, truncated
7 / 26.0      → 0.269…   one operand is real
100 * 7 / 26  → 26       multiplication first, then truncation
100.0 * 7 / 26 → 26.9…   real throughout
```

Writing `100.0` rather than `100` is the whole fix. It works because the
multiplication happens first and makes the numerator real. The habit worth
building is to put the decimal on the literal, rather than relying on operator
precedence.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `100 * x / total` with integers | Every percentage truncated to a whole number | `100.0 * x / total` |
| `x / total * 100` with integers | Every percentage is 0 | Same |
| A subquery denominator plus a `WHERE` | The shares no longer add to 100 and nothing says why | `SUM(x) OVER ()` |
| `SUM(x) OVER ()` expected to ignore the `WHERE` | It does not; it sums what the query returned | Subquery, named clearly |
| Forgetting `SUM(SUM(x))` after a `GROUP BY` | Syntax error, or the window reads source rows | Nest the aggregate inside the window |
| Dividing by a total that can be zero | `NULL` in SQLite, an error in PostgreSQL | `NULLIF(total, 0)` |
| Assuming rounded percentages add to 100 | They often do not | Check, and say which column is authoritative |

## Practice

<details><summary><strong>Medium.</strong> Cancelled orders are in the table. Report each category's share of shipped revenue, with its share of all revenue beside it.</summary>

Two denominators again, but this time one of them deliberately includes rows
the other excludes. A `FILTER` keeps both in one pass.

```sql
SELECT p.category,
       ROUND(SUM(oi.quantity * oi.unit_price), 2) AS all_revenue,
       ROUND(SUM(oi.quantity * oi.unit_price) FILTER (WHERE o.status = 'shipped'), 2)
         AS shipped_revenue,
       ROUND(100.0 * SUM(oi.quantity * oi.unit_price) FILTER (WHERE o.status = 'shipped')
             / SUM(SUM(oi.quantity * oi.unit_price) FILTER (WHERE o.status = 'shipped'))
               OVER (), 1) AS pct_of_shipped,
       ROUND(100.0 * SUM(oi.quantity * oi.unit_price)
             / SUM(SUM(oi.quantity * oi.unit_price)) OVER (), 1) AS pct_of_all
FROM order_items AS oi
JOIN products AS p ON p.id = oi.product_id
JOIN orders   AS o ON o.id = oi.order_id
GROUP BY p.category
ORDER BY pct_of_shipped DESC;
```

```output
category    | all_revenue | shipped_revenue | pct_of_shipped | pct_of_all
------------+-------------+-----------------+----------------+-----------
Furniture   | 1187.5      | 867.5           | 46.0           | 39.1
Peripherals | 664.0       | 554.0           | 29.4           | 21.9
Displays    | 1185.75     | 465.75          | 24.7           | 39.0
(3 rows)
```

The two percentage columns differ, and the difference is the cancellations.
Each column adds to 100 against its own denominator, which is why both are
honest and why both need their names.

`FILTER (WHERE …)` restricts one aggregate without restricting the query. A
`WHERE o.status = 'shipped'` in the main query would have removed the
cancelled rows entirely, and `pct_of_all` would be a second copy of
`pct_of_shipped`. MySQL has no `FILTER`; write
`SUM(CASE WHEN o.status = 'shipped' THEN … END)` there.

Note that the filtered aggregate is nested inside the window in the same way
the unfiltered one is. The window sums whatever the aggregate produced,
filtered or not.

</details>

<details><summary><strong>Hard.</strong> Finance wants the Pareto view: categories sorted by revenue, with a running share, so they can see how few categories make up 80% of it.</summary>

A running share is the running total over the grand total — two windows with
the same `SUM`, differing only in whether they are ordered.

```sql
WITH category_revenue AS (
    SELECT p.category, SUM(oi.quantity * oi.unit_price) AS revenue
    FROM order_items AS oi JOIN products AS p ON p.id = oi.product_id
    GROUP BY p.category
),
ranked AS (
    SELECT category, revenue,
           ROW_NUMBER() OVER (ORDER BY revenue DESC, category) AS rank_no,
           SUM(revenue) OVER (ORDER BY revenue DESC, category) AS running_revenue,
           SUM(revenue) OVER ()                                AS total_revenue
    FROM category_revenue
)
SELECT rank_no, category,
       ROUND(revenue, 2) AS revenue,
       ROUND(100.0 * revenue / total_revenue, 1)         AS pct_of_total,
       ROUND(100.0 * running_revenue / total_revenue, 1) AS cumulative_pct,
       CASE WHEN 100.0 * running_revenue / total_revenue <= 80.0
            THEN 'in the top 80%' ELSE 'tail' END        AS pareto
FROM ranked
ORDER BY rank_no;
```

```output
rank_no | category    | revenue | pct_of_total | cumulative_pct | pareto
--------+-------------+---------+--------------+----------------+---------------
1       | Furniture   | 1187.5  | 39.1         | 39.1           | in the top 80%
2       | Displays    | 1185.75 | 39.0         | 78.1           | in the top 80%
3       | Peripherals | 664.0   | 21.9         | 100.0          | tail
(3 rows)
```

The cumulative column reaches 100 on the last row, which is the check.

The `pareto` label is where this gets interesting, and where it is slightly
wrong. The category that *crosses* 80% is labelled `tail`, even though part of
its revenue is inside the first 80%. A cumulative threshold cannot split a
row, so the boundary category is either in or out and neither answer is quite
right.

The usual convention is to include the crossing category. That means testing
the *previous* row's cumulative share rather than this one's:

```sql
WITH category_revenue AS (
    SELECT p.category, SUM(oi.quantity * oi.unit_price) AS revenue
    FROM order_items AS oi JOIN products AS p ON p.id = oi.product_id
    GROUP BY p.category
),
ranked AS (
    SELECT category, revenue,
           SUM(revenue) OVER (ORDER BY revenue DESC, category) AS running_revenue,
           SUM(revenue) OVER () AS total_revenue
    FROM category_revenue
)
SELECT category,
       ROUND(100.0 * running_revenue / total_revenue, 1) AS cumulative_pct,
       ROUND(100.0 * COALESCE(LAG(running_revenue) OVER (ORDER BY running_revenue), 0)
             / total_revenue, 1) AS previous_cumulative_pct,
       CASE WHEN COALESCE(LAG(running_revenue) OVER (ORDER BY running_revenue), 0)
                 < 0.8 * total_revenue
            THEN 'in the top 80%' ELSE 'tail' END AS pareto
FROM ranked
ORDER BY running_revenue;
```

```output
category    | cumulative_pct | previous_cumulative_pct | pareto
------------+----------------+-------------------------+---------------
Furniture   | 39.1           | 0.0                     | in the top 80%
Displays    | 78.1           | 39.1                    | in the top 80%
Peripherals | 100.0          | 78.1                    | in the top 80%
(3 rows)
```

Now the crossing category is included. The test has become "did the 80% mark
still lie ahead when this row started". `COALESCE(LAG(…), 0)` handles the
first row, whose predecessor does not exist.

Three categories is too few for a Pareto chart to say anything — the shape
only appears with dozens. The query is the same at any size, and that is the
reason to check it on data you can read by hand.

</details>

:::keypoints
- `SUM(x) OVER ()` puts the grand total on every row, in one pass.
- Write `100.0`, not `100` — integer division silently truncates to zero.
- The window divides by what the query returned; a subquery divides by whatever it selects.
- Name the column after its denominator: `pct_of_shipped` can be checked, `pct` cannot.
- `SUM(SUM(x)) OVER (…)` is correct: windows run after `GROUP BY`, over group rows.
- Unrounded shares add to 100; rounded ones often do not.
:::
