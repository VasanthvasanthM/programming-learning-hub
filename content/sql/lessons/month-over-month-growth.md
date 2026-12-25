---
title: Month-over-month growth
description: Comparing each month to the one before with LAG, why missing months break the comparison, and how a calendar table fixes it.
kind: lesson
track: sql
block: J · Interview queries
order: 65
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: Aggregate by month, then use LAG(total) OVER (ORDER BY month) to get the previous row's value and compute the change. The catch is that LAG returns the previous row present, not the previous calendar month.
faq:
  - question: Why is my growth percentage wrong for some months?
    answer: Almost always because a month with no rows is missing from the result, so LAG compares against two months ago while labelling it as last month. Generate the month list first.
  - question: How do I avoid dividing by zero?
    answer: Guard it. Use NULLIF(previous, 0) so the division yields NULL rather than an error, and decide what an increase from zero should display as.
  - question: Should the first month show 0% or NULL?
    answer: NULL. There is no previous month, so the growth is unknown rather than zero — and showing 0% implies flat, which is a different claim.
  - question: Can I use a self join instead of LAG?
    answer: Yes, joining the monthly totals to themselves on a month offset. It works and is more code, and it has the same missing-month problem.
---

The standard time-series interview question. The `LAG` is easy; the gap in
the data is the test.

This page uses the [sample database](/sql/the-sample-database/).

```sql
SELECT strftime('%Y-%m', o.ordered_on) AS month,
       COUNT(DISTINCT o.id)            AS orders,
       ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue
FROM orders      AS o
JOIN order_items AS oi ON oi.order_id = o.id
GROUP BY strftime('%Y-%m', o.ordered_on)
ORDER BY month;
```

```output
month   | orders | revenue
--------+--------+--------
2024-03 | 1      | 411.0
2024-04 | 2      | 508.0
2024-05 | 2      | 406.0
2024-07 | 2      | 607.0
2024-09 | 2      | 425.25
2024-10 | 1      | 112.0
2024-12 | 2      | 568.0
(7 rows)
```

Look carefully at the months present. **2024-06, 2024-08 and 2024-11 are
missing** — no orders were placed, so `GROUP BY` produced no row. That
absence is the whole problem.

:::syntax
```sql
WITH monthly AS (
    SELECT month, SUM(amount) AS total FROM sales GROUP BY month
)
SELECT month, total,
       LAG(total) OVER (ORDER BY month) AS prev,
       100.0 * (total - LAG(total) OVER (ORDER BY month))
             / NULLIF(LAG(total) OVER (ORDER BY month), 0) AS pct
FROM monthly;
```
:::

:::warning
`LAG` returns the previous **row**, not the previous **month**. On sparse data —
a month with no sales — it silently compares against whatever row came before and
labels it as last month. Join against a generated month series first.
:::

| Case | Honest answer |
| --- | --- |
| The first period | `NULL` — there is no previous value |
| Previous total is zero | `NULL` — growth from zero is undefined |
| A month with no orders | `0` revenue |
| A month with no **data** | `NULL`, not `0` |

## The naive answer

```sql
WITH monthly AS (
    SELECT strftime('%Y-%m', o.ordered_on) AS month,
           ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue
    FROM orders      AS o
    JOIN order_items AS oi ON oi.order_id = o.id
    GROUP BY strftime('%Y-%m', o.ordered_on)
)
SELECT month, revenue,
       LAG(revenue) OVER (ORDER BY month) AS previous_month,
       ROUND(revenue - LAG(revenue) OVER (ORDER BY month), 2) AS change,
       ROUND(100.0 * (revenue - LAG(revenue) OVER (ORDER BY month))
             / LAG(revenue) OVER (ORDER BY month), 1) AS pct_change
FROM monthly
ORDER BY month;
```

```output
month   | revenue | previous_month | change  | pct_change
--------+---------+----------------+---------+-----------
2024-03 | 411.0   | NULL           | NULL    | NULL
2024-04 | 508.0   | 411.0          | 97.0    | 23.6
2024-05 | 406.0   | 508.0          | -102.0  | -20.1
2024-07 | 607.0   | 406.0          | 201.0   | 49.5
2024-09 | 425.25  | 607.0          | -181.75 | -29.9
2024-10 | 112.0   | 425.25         | -313.25 | -73.7
2024-12 | 568.0   | 112.0          | 456.0   | 407.1
(7 rows)
```

Every number in that table is arithmetically correct and the **labels are
lies**. The row for 2024-07 reports `previous_month` as May's revenue,
because June has no row and `LAG` returns the previous *row*, not the
previous *month*.

```text
LAG gives you   the row before this one in the ORDER BY
you asked for   the month before this one in the calendar

Those are the same thing only when every month is present.
```

An interviewer who gives you sparse data is testing exactly this, and
"the data has gaps" is the answer they want to hear before any SQL.

## Fix: generate the months

```sql
WITH RECURSIVE months(month) AS (
    SELECT '2024-01'
    UNION ALL
    SELECT strftime('%Y-%m', date(month || '-01', '+1 month'))
    FROM months WHERE month < '2024-12'
),
monthly AS (
    SELECT strftime('%Y-%m', o.ordered_on) AS month,
           ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue
    FROM orders      AS o
    JOIN order_items AS oi ON oi.order_id = o.id
    GROUP BY strftime('%Y-%m', o.ordered_on)
)
SELECT m.month,
       COALESCE(a.revenue, 0) AS revenue
FROM months       AS m
LEFT JOIN monthly AS a ON a.month = m.month
ORDER BY m.month;
```

```output
month   | revenue
--------+--------
2024-01 | 0
2024-02 | 0
2024-03 | 411.0
2024-04 | 508.0
2024-05 | 406.0
2024-06 | 0
2024-07 | 607.0
2024-08 | 0
2024-09 | 425.25
2024-10 | 112.0
2024-11 | 0
2024-12 | 568.0
(12 rows)
```

Twelve rows, with the empty months showing zero. The recursive CTE is
generating a **calendar**, which is the piece the raw data cannot supply —
absence of rows is not representable as a row unless you create it.

Now the comparison is honest:

```sql
WITH RECURSIVE months(month) AS (
    SELECT '2024-01'
    UNION ALL
    SELECT strftime('%Y-%m', date(month || '-01', '+1 month'))
    FROM months WHERE month < '2024-12'
),
monthly AS (
    SELECT strftime('%Y-%m', o.ordered_on) AS month,
           ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue
    FROM orders      AS o
    JOIN order_items AS oi ON oi.order_id = o.id
    GROUP BY strftime('%Y-%m', o.ordered_on)
),
filled AS (
    SELECT m.month, COALESCE(a.revenue, 0) AS revenue
    FROM months AS m LEFT JOIN monthly AS a ON a.month = m.month
)
SELECT month, revenue,
       LAG(revenue) OVER (ORDER BY month) AS previous_month,
       ROUND(revenue - LAG(revenue) OVER (ORDER BY month), 2) AS change,
       ROUND(100.0 * (revenue - LAG(revenue) OVER (ORDER BY month))
             / NULLIF(LAG(revenue) OVER (ORDER BY month), 0), 1) AS pct_change
FROM filled
ORDER BY month;
```

```output
month   | revenue | previous_month | change  | pct_change
--------+---------+----------------+---------+-----------
2024-01 | 0       | NULL           | NULL    | NULL
2024-02 | 0       | 0              | 0.0     | NULL
2024-03 | 411.0   | 0              | 411.0   | NULL
2024-04 | 508.0   | 411.0          | 97.0    | 23.6
2024-05 | 406.0   | 508.0          | -102.0  | -20.1
2024-06 | 0       | 406.0          | -406.0  | -100.0
2024-07 | 607.0   | 0              | 607.0   | NULL
2024-08 | 0       | 607.0          | -607.0  | -100.0
2024-09 | 425.25  | 0              | 425.25  | NULL
2024-10 | 112.0   | 425.25         | -313.25 | -73.7
2024-11 | 0       | 112.0          | -112.0  | -100.0
2024-12 | 568.0   | 0              | 568.0   | NULL
(12 rows)
```

Now `previous_month` means the previous month. Note three things in that
output:

```text
2024-01   previous_month is NULL — there is no earlier month, so growth
          is unknown rather than 0%
2024-06   revenue 0, and the drop from May is -100%
2024-07   pct_change is NULL, because the previous month was 0 and
          NULLIF turned the division into NULL rather than an error
```

That last one is the reason for `NULLIF`. Growth from zero is not a
percentage — it is undefined, and representing it as `NULL` is more honest
than any number you could put there.

## Avoiding the repeated LAG

Writing `LAG(revenue) OVER (ORDER BY month)` four times works and is hard to
read. A CTE fixes it:

```sql
WITH RECURSIVE months(month) AS (
    SELECT '2024-01'
    UNION ALL
    SELECT strftime('%Y-%m', date(month || '-01', '+1 month'))
    FROM months WHERE month < '2024-12'
),
monthly AS (
    SELECT strftime('%Y-%m', o.ordered_on) AS month,
           ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue
    FROM orders AS o JOIN order_items AS oi ON oi.order_id = o.id
    GROUP BY strftime('%Y-%m', o.ordered_on)
),
filled AS (
    SELECT m.month, COALESCE(a.revenue, 0) AS revenue
    FROM months AS m LEFT JOIN monthly AS a ON a.month = m.month
),
compared AS (
    SELECT month, revenue, LAG(revenue) OVER (ORDER BY month) AS previous
    FROM filled
)
SELECT month, revenue, previous,
       ROUND(revenue - previous, 2) AS change,
       ROUND(100.0 * (revenue - previous) / NULLIF(previous, 0), 1) AS pct_change
FROM compared
ORDER BY month;
```

```output
month   | revenue | previous | change  | pct_change
--------+---------+----------+---------+-----------
2024-01 | 0       | NULL     | NULL    | NULL
2024-02 | 0       | 0        | 0.0     | NULL
2024-03 | 411.0   | 0        | 411.0   | NULL
2024-04 | 508.0   | 411.0    | 97.0    | 23.6
2024-05 | 406.0   | 508.0    | -102.0  | -20.1
2024-06 | 0       | 406.0    | -406.0  | -100.0
2024-07 | 607.0   | 0        | 607.0   | NULL
2024-08 | 0       | 607.0    | -607.0  | -100.0
2024-09 | 425.25  | 0        | 425.25  | NULL
2024-10 | 112.0   | 425.25   | -313.25 | -73.7
2024-11 | 0       | 112.0    | -112.0  | -100.0
2024-12 | 568.0   | 0        | 568.0   | NULL
(12 rows)
```

Identical output, one `LAG`. **Compute the lagged value once in a CTE and
derive from it** — the arithmetic then reads as arithmetic rather than as
four copies of a window specification.

## The self-join alternative

```sql
WITH monthly AS (
    SELECT strftime('%Y-%m', o.ordered_on) AS month,
           ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue
    FROM orders AS o JOIN order_items AS oi ON oi.order_id = o.id
    GROUP BY strftime('%Y-%m', o.ordered_on)
)
SELECT a.month, a.revenue, b.revenue AS previous_month
FROM monthly AS a
LEFT JOIN monthly AS b
       ON b.month = strftime('%Y-%m', date(a.month || '-01', '-1 month'))
ORDER BY a.month;
```

```output
month   | revenue | previous_month
--------+---------+---------------
2024-03 | 411.0   | NULL
2024-04 | 508.0   | 411.0
2024-05 | 406.0   | 508.0
2024-07 | 607.0   | NULL
2024-09 | 425.25  | NULL
2024-10 | 112.0   | 425.25
2024-12 | 568.0   | NULL
(7 rows)
```

This one is interesting: it joins on the **calculated previous month** rather
than on row position, so it is immune to the gap problem even without a
calendar. July correctly shows `NULL` for June rather than May's figure.

The trade is that it still cannot produce a *row* for June — only a correct
absence of a previous value. For a report that must show every month you
still need the generated calendar; for a report of months that exist, this
join is arguably the more honest shape.

## Year-over-year is the same query

```sql
WITH monthly AS (
    SELECT strftime('%Y-%m', o.ordered_on) AS month,
           ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue
    FROM orders AS o JOIN order_items AS oi ON oi.order_id = o.id
    GROUP BY strftime('%Y-%m', o.ordered_on)
)
SELECT month, revenue,
       LAG(revenue, 1) OVER (ORDER BY month) AS one_row_back,
       LAG(revenue, 2) OVER (ORDER BY month) AS two_rows_back
FROM monthly
ORDER BY month;
```

```output
month   | revenue | one_row_back | two_rows_back
--------+---------+--------------+--------------
2024-03 | 411.0   | NULL         | NULL
2024-04 | 508.0   | 411.0        | NULL
2024-05 | 406.0   | 508.0        | 411.0
2024-07 | 607.0   | 406.0        | 508.0
2024-09 | 425.25  | 607.0        | 406.0
2024-10 | 112.0   | 425.25       | 607.0
2024-12 | 568.0   | 112.0        | 425.25
(7 rows)
```

`LAG` takes an offset, so "compared with 12 months ago" is `LAG(revenue, 12)`
— **provided every month is present**. On sparse data the offset counts rows,
so the same gap bug returns twelve times as subtly. With a calendar in place
it is correct and trivial.

## Why it works

`LAG` is positional. It is defined as "the value from the row N positions
earlier in this window's ordering", and that definition contains no notion of
what the ordering *means*. Months, days, ids, names — the function cannot
tell them apart, so it cannot know that a month is missing.

That is the whole lesson of this question, and it generalises well beyond
`LAG`: **a window function sees the rows you give it, not the rows that ought
to exist.** `GROUP BY` can only emit a group for data that is present, so
every "per period" report built directly on raw data silently omits the
periods where nothing happened — and then every positional comparison across
those periods is misaligned.

The calendar table is the fix because it converts absence into presence. Once
every month exists as a row, position and calendar coincide, and `LAG`'s
definition becomes the one you meant. This is why production data warehouses
all have a date dimension: not for convenience, but because the alternative
is a class of quietly wrong reports.

`NULLIF` addresses a different failure in the same spirit. Division by zero
is an error in PostgreSQL and SQL Server, and returns `NULL` in SQLite and
MySQL — so the engines disagree about an input your data will eventually
contain. Writing the guard makes the behaviour yours rather than the
engine's.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `LAG` over sparse months | Compares against the previous row present and calls it last month | Join a generated month series |
| Showing `0%` for the first period | There is no previous value | `NULL` |
| Dividing without `NULLIF` | An error on two engines, a silent `NULL` on two others | `NULLIF(prev, 0)` |
| `COALESCE(revenue, 0)` without asking | No orders is genuinely zero; no **data** is not | Decide per column |
| Repeating the `LAG` in four places | Four chances to differ | One CTE, one `LAG` |
| `LAG(x, 12)` for year-over-year on sparse data | Twelve rows back is not twelve months back | Generate the series |

## Practice

<details><summary>Show monthly revenue, the change from the previous month, the three-month moving average, and flag the best month of the year.</summary>

```sql
WITH RECURSIVE months(month) AS (
    SELECT '2024-01'
    UNION ALL
    SELECT strftime('%Y-%m', date(month || '-01', '+1 month'))
    FROM months WHERE month < '2024-12'
),
monthly AS (
    SELECT strftime('%Y-%m', o.ordered_on) AS month,
           ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue
    FROM orders      AS o
    JOIN order_items AS oi ON oi.order_id = o.id
    GROUP BY strftime('%Y-%m', o.ordered_on)
),
filled AS (
    SELECT m.month, COALESCE(a.revenue, 0) AS revenue
    FROM months AS m LEFT JOIN monthly AS a ON a.month = m.month
),
analysed AS (
    SELECT month, revenue,
           LAG(revenue) OVER (ORDER BY month) AS previous,
           ROUND(AVG(revenue) OVER (ORDER BY month
                                    ROWS BETWEEN 2 PRECEDING AND CURRENT ROW), 2)
               AS moving_avg_3,
           RANK() OVER (ORDER BY revenue DESC) AS revenue_rank
    FROM filled
)
SELECT month, revenue, previous,
       ROUND(revenue - previous, 2) AS change,
       ROUND(100.0 * (revenue - previous) / NULLIF(previous, 0), 1) AS pct_change,
       moving_avg_3,
       CASE WHEN revenue_rank = 1 THEN 'best month' END AS note
FROM analysed
ORDER BY month;
```

```output
month   | revenue | previous | change  | pct_change | moving_avg_3 | note
--------+---------+----------+---------+------------+--------------+-----------
2024-01 | 0       | NULL     | NULL    | NULL       | 0.0          | NULL
2024-02 | 0       | 0        | 0.0     | NULL       | 0.0          | NULL
2024-03 | 411.0   | 0        | 411.0   | NULL       | 137.0        | NULL
2024-04 | 508.0   | 411.0    | 97.0    | 23.6       | 306.33       | NULL
2024-05 | 406.0   | 508.0    | -102.0  | -20.1      | 441.67       | NULL
2024-06 | 0       | 406.0    | -406.0  | -100.0     | 304.67       | NULL
2024-07 | 607.0   | 0        | 607.0   | NULL       | 337.67       | best month
2024-08 | 0       | 607.0    | -607.0  | -100.0     | 202.33       | NULL
2024-09 | 425.25  | 0        | 425.25  | NULL       | 344.08       | NULL
2024-10 | 112.0   | 425.25   | -313.25 | -73.7      | 179.08       | NULL
2024-11 | 0       | 112.0    | -112.0  | -100.0     | 179.08       | NULL
2024-12 | 568.0   | 0        | 568.0   | NULL       | 226.67       | NULL
(12 rows)
```

Twelve rows, one per calendar month whether or not anything happened.

The moving average is the detail worth studying. `ROWS BETWEEN 2 PRECEDING
AND CURRENT ROW` is a three-row window, and for January and February there
are not three rows yet — so those values are the average of one and two rows
respectively, not a padded or null result. That is usually right for a
dashboard and wrong for a statistical comparison; if you need a full window
only, add `AND COUNT(*) OVER (...) = 3` as a filter.

Three details that make the rest correct:

```text
calendar first            every month exists, so LAG means last month
NULLIF(previous, 0)       growth out of a zero month is NULL, not infinity
RANK over revenue DESC    the best month, computed across the filled set
```

Note that the best month is identified across the **filled** rows rather than
the original sparse ones. Both give the same answer here, since adding zeros
cannot create a new maximum — but computing it after the fill keeps every
column in the query consistent about which set of rows it is describing,
which is the kind of consistency that stops a report disagreeing with itself.

</details>

:::keypoints
- Aggregate to one row per month **first**, then `LAG` over that.
- `LAG` steps by row; without a complete series it silently compares the wrong periods.
- The first period's growth is `NULL`, not zero.
- `NULLIF(prev, 0)` keeps division by zero from ending the query.
- "No orders" and "no data" are different facts — do not flatten both to zero.
:::
