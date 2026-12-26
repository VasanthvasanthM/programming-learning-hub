---
title: Month-over-month growth
description: Reporting revenue growth from an orders table, why a missing month breaks LAG, and the division that returns nothing instead of infinity when a month was zero.
kind: lesson
track: sql
block: J · Interview queries
order: 65
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-26
answer: Aggregate to one row per month, then use LAG over that result to read the previous month. Generate the full month spine first, because LAG reads the previous row and a month with no sales produces no row at all.
faq:
  - question: Why does LAG give the wrong previous month?
    answer: Because LAG reads the previous row, not the previous month. If a month had no sales it has no row, and LAG silently reaches back to the month before it.
  - question: How do I handle a previous month of zero?
    answer: Growth from zero is undefined, not infinite. Guard the division with NULLIF so it returns NULL, and show the absolute change beside the percentage.
  - question: Should I use LAG or a self join?
    answer: LAG on the aggregated result. A self join on month minus one needs the month arithmetic written out and still breaks on missing months.
  - question: Why is my first month's growth null?
    answer: There is no previous month to compare against. That null is correct, and filling it with 0 claims no growth where the answer is unknown.
---

**Difficulty: Medium** · Needs: `LAG`, a month spine, a division guard

The board pack wants revenue by month with growth against the month before.
The orders table has a month with no sales in it, which is where the obvious
query goes wrong.

## The problem

| Rule | Why it is there |
| --- | --- |
| One row per calendar month | Including months with no sales |
| Compare against the previous month | Not against the previous row |
| Growth from zero is undefined | Not infinite, and not 100% |
| The first month has no growth figure | `NULL`, not zero |

## The data

```sql setup
CREATE TABLE sale (
    id      INTEGER PRIMARY KEY,
    sold_on TEXT NOT NULL,
    amount  REAL NOT NULL
) STRICT;

INSERT INTO sale (id, sold_on, amount) VALUES
    (1,  '2026-01-08', 1200.00), (2,  '2026-01-19',  800.00),
    (3,  '2026-02-03', 1500.00), (4,  '2026-02-21',  900.00),
    (5,  '2026-02-27',  600.00),
    -- March: nothing at all
    (6,  '2026-04-04', 2000.00), (7,  '2026-04-18',  400.00),
    (8,  '2026-05-09', 2600.00),
    (9,  '2026-06-02', 1300.00), (10, '2026-06-14',  700.00),
    (11, '2026-06-29',  500.00);
```

```sql
SELECT strftime('%Y-%m', sold_on) AS month,
       COUNT(*) AS orders,
       ROUND(SUM(amount), 2) AS revenue
FROM sale
GROUP BY strftime('%Y-%m', sold_on)
ORDER BY month;
```

```output
month   | orders | revenue
--------+--------+--------
2026-01 | 2      | 2000.0
2026-02 | 3      | 3000.0
2026-04 | 2      | 2400.0
2026-05 | 1      | 2600.0
2026-06 | 3      | 2500.0
(5 rows)
```

Five rows for six months. March has no sales, so `GROUP BY` produces no row
for it — and that absence is the problem, not the zero.

:::syntax
```sql
SELECT month, revenue,
       LAG(revenue) OVER (ORDER BY month) AS previous,
       ROUND(100.0 * (revenue - LAG(revenue) OVER (ORDER BY month))
             / NULLIF(LAG(revenue) OVER (ORDER BY month), 0), 1) AS growth_pct
FROM monthly;
```

"Read the previous row, guard the division."
:::

## The trap: LAG over a gappy result

```sql
WITH monthly AS (
    SELECT strftime('%Y-%m', sold_on) AS month, SUM(amount) AS revenue
    FROM sale GROUP BY strftime('%Y-%m', sold_on)
)
SELECT month, ROUND(revenue, 2) AS revenue,
       ROUND(LAG(revenue) OVER (ORDER BY month), 2) AS previous_month,
       ROUND(100.0 * (revenue - LAG(revenue) OVER (ORDER BY month))
             / LAG(revenue) OVER (ORDER BY month), 1) AS growth_pct
FROM monthly
ORDER BY month;
```

```output
month   | revenue | previous_month | growth_pct
--------+---------+----------------+-----------
2026-01 | 2000.0  | NULL           | NULL
2026-02 | 3000.0  | 2000.0         | 50.0
2026-04 | 2400.0  | 3000.0         | -20.0
2026-05 | 2600.0  | 2400.0         | 8.3
2026-06 | 2500.0  | 2600.0         | -3.8
(5 rows)
```

April's "previous month" is February. March is missing from the result, so
`LAG` reached past it to the row before. The −20% is a real comparison between
February and April, labelled as if the two were consecutive.

`LAG` reads the previous **row**. Nothing in it knows what a month is.

:::warning
Any `LAG` or `LEAD` over a time series assumes the series has no holes.
Aggregating to months does not guarantee that; it guarantees a row for every
month that had data.
:::

## Building the spine

The fix is to produce the months first and join the data onto them. A
recursive CTE generates the range:

```sql
WITH RECURSIVE bounds AS (
    SELECT strftime('%Y-%m-01', MIN(sold_on)) AS first_month,
           strftime('%Y-%m-01', MAX(sold_on)) AS last_month
    FROM sale
),
spine AS (
    SELECT first_month AS month_start, last_month FROM bounds
    UNION ALL
    SELECT date(month_start, '+1 month'), last_month
    FROM spine
    WHERE month_start < last_month
)
SELECT strftime('%Y-%m', month_start) AS month FROM spine ORDER BY month;
```

```output
month
-------
2026-01
2026-02
2026-03
2026-04
2026-05
2026-06
(6 rows)
```

Six months, including March. `date(month_start, '+1 month')` is SQLite's
month arithmetic, and it is the right tool here because it handles the
year boundary and the varying month lengths itself.

:::note
Anchoring on the first of the month matters. Starting from `2026-01-31` and
adding a month gives `2026-03-03`, because February has no 31st and SQLite
normalises the overflow forward. `%Y-%m-01` removes the hazard.
:::

## The answer

```sql
WITH RECURSIVE bounds AS (
    SELECT strftime('%Y-%m-01', MIN(sold_on)) AS first_month,
           strftime('%Y-%m-01', MAX(sold_on)) AS last_month
    FROM sale
),
spine AS (
    SELECT first_month AS month_start, last_month FROM bounds
    UNION ALL
    SELECT date(month_start, '+1 month'), last_month
    FROM spine WHERE month_start < last_month
),
monthly AS (
    SELECT strftime('%Y-%m', s.month_start) AS month,
           COALESCE(SUM(sa.amount), 0)      AS revenue,
           COUNT(sa.id)                     AS orders
    FROM spine AS s
    LEFT JOIN sale AS sa
      ON strftime('%Y-%m', sa.sold_on) = strftime('%Y-%m', s.month_start)
    GROUP BY strftime('%Y-%m', s.month_start)
)
SELECT month, orders, ROUND(revenue, 2) AS revenue,
       ROUND(LAG(revenue) OVER (ORDER BY month), 2) AS previous_month,
       ROUND(revenue - LAG(revenue) OVER (ORDER BY month), 2) AS change,
       ROUND(100.0 * (revenue - LAG(revenue) OVER (ORDER BY month))
             / NULLIF(LAG(revenue) OVER (ORDER BY month), 0), 1) AS growth_pct
FROM monthly
ORDER BY month;
```

```output
month   | orders | revenue | previous_month | change  | growth_pct
--------+--------+---------+----------------+---------+-----------
2026-01 | 2      | 2000.0  | NULL           | NULL    | NULL
2026-02 | 3      | 3000.0  | 2000.0         | 1000.0  | 50.0
2026-03 | 0      | 0.0     | 3000.0         | -3000.0 | -100.0
2026-04 | 2      | 2400.0  | 0.0            | 2400.0  | NULL
2026-05 | 1      | 2600.0  | 2400.0         | 200.0   | 8.3
2026-06 | 3      | 2500.0  | 2600.0         | -100.0  | -3.8
(6 rows)
```

Six rows. Read the three interesting ones:

- **March** is present with zero revenue and zero orders, and −100% growth.
  It was a real month in which nothing sold.
- **April** compares against March, as it should, and its `growth_pct` is
  `NULL` — growth from zero has no percentage.
- **January** has `NULL` throughout, because there is no month before it.

The `change` column carries the information the percentage cannot. April's
revenue rose by 2400 from a base of zero, and that is a number worth printing
next to a blank.

## Why NULLIF rather than a CASE

```sql
SELECT 100.0 * (2400 - 0) / 0                  AS plain_division,
       100.0 * (2400 - 0) / NULLIF(0, 0)       AS with_nullif,
       2400 / 0                                AS integer_division;
```

```output
plain_division | with_nullif | integer_division
---------------+-------------+-----------------
NULL           | NULL        | NULL
(1 row)
```

SQLite returns `NULL` for division by zero rather than raising an error. So
the guard is not preventing a crash — it is making the `NULL` deliberate
rather than a coincidence of this engine.

| Engine | `x / 0` |
| --- | --- |
| SQLite | `NULL` |
| PostgreSQL | error: division by zero |
| MySQL | `NULL`, with a warning |

A query that relies on SQLite's behaviour works here and raises an exception
the day it runs against PostgreSQL. `NULLIF(denominator, 0)` gives the same
answer everywhere.

## Year-over-year, from the same shape

```sql
WITH RECURSIVE bounds AS (
    SELECT strftime('%Y-%m-01', MIN(sold_on)) AS first_month,
           strftime('%Y-%m-01', MAX(sold_on)) AS last_month FROM sale
),
spine AS (
    SELECT first_month AS month_start, last_month FROM bounds
    UNION ALL
    SELECT date(month_start, '+1 month'), last_month
    FROM spine WHERE month_start < last_month
),
monthly AS (
    SELECT strftime('%Y-%m', s.month_start) AS month,
           COALESCE(SUM(sa.amount), 0) AS revenue
    FROM spine AS s
    LEFT JOIN sale AS sa
      ON strftime('%Y-%m', sa.sold_on) = strftime('%Y-%m', s.month_start)
    GROUP BY strftime('%Y-%m', s.month_start)
)
SELECT month, ROUND(revenue, 2) AS revenue,
       ROUND(LAG(revenue, 1) OVER (ORDER BY month), 2)  AS prev_month,
       ROUND(LAG(revenue, 3) OVER (ORDER BY month), 2)  AS three_months_ago,
       ROUND(AVG(revenue) OVER (ORDER BY month
             ROWS BETWEEN 2 PRECEDING AND CURRENT ROW), 2) AS rolling_3mo_avg
FROM monthly
ORDER BY month;
```

```output
month   | revenue | prev_month | three_months_ago | rolling_3mo_avg
--------+---------+------------+------------------+----------------
2026-01 | 2000.0  | NULL       | NULL             | 2000.0
2026-02 | 3000.0  | 2000.0     | NULL             | 2500.0
2026-03 | 0.0     | 3000.0     | NULL             | 1666.67
2026-04 | 2400.0  | 0.0        | 2000.0           | 1800.0
2026-05 | 2600.0  | 2400.0     | 3000.0           | 1666.67
2026-06 | 2500.0  | 2600.0     | 0.0              | 2500.0
(6 rows)
```

`LAG(revenue, 3)` is the same function with an offset. Year-over-year is
`LAG(revenue, 12)`, and it only works because the spine guarantees twelve
rows between any month and the same month a year earlier.

The rolling average smooths the March hole rather than removing it. Its first
two values average over fewer than three months, because the frame is clipped
at the start of the partition — which is correct and worth noticing before
somebody reads January's figure as a three-month average.

## Why it works

Two separate ideas, and most broken versions of this query have the second
one and not the first.

**A time series needs a spine.** `GROUP BY month` answers "what are the
monthly totals of the rows I have". A report asks "what are the monthly
totals", which includes months with no rows. Those are different questions,
and only one of them can be answered by grouping.

```text
GROUP BY only:   Jan  Feb  ---  Apr  May  Jun
spine + LEFT JOIN: Jan  Feb  Mar  Apr  May  Jun
                             └── 0, not absent
```

**`LAG` is positional, not temporal.** It reads *n* rows back in the window's
ordering, with no notion of what the ordering column means. Over a complete
spine, one row back is one month back. Over a gappy result it is whatever
happens to be there.

That is why the order of operations is fixed:

```text
1. generate every month in range
2. LEFT JOIN the data onto it
3. aggregate, with COALESCE for the empty months
4. LAG over the complete series
```

Step 4 is the only one most people write. It is also the only one that cannot
be checked by looking at the output — April's growth figure was wrong by
−16.7 percentage points and looked entirely reasonable.

The third idea is smaller and still worth having: the difference between zero
and nothing. March sold nothing, which is a measurement of zero. April's
growth over March is undefined, which is a different kind of absence. A report
that prints 0% for the first and −100% or ∞ for the second has lost both
distinctions, and `COALESCE(…, 0)` on the revenue with `NULLIF(…, 0)` on the
denominator is how each gets what it needs.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `LAG` over a `GROUP BY` result | A missing month makes every later comparison wrong | Generate the month spine first |
| Dividing by the previous month unguarded | Works in SQLite, errors in PostgreSQL | `NULLIF(previous, 0)` |
| `COALESCE(growth_pct, 0)` | Claims no growth where growth is undefined | Leave the `NULL`, show the change |
| Adding a month to the 31st | February overflows into March | Anchor on `%Y-%m-01` |
| `LAG(revenue, 12)` on a gappy series | Reads twelve rows back, not twelve months | Same spine |
| Reporting only the percentage | Growth from a tiny base reads as a trend | Show the absolute change too |
| Expecting a full window at the series start | A rolling three-month average over one month is one month | Note it, or filter it |

## Practice

<details><summary><strong>Medium.</strong> The board also wants the cumulative total and each month's share of the year, on the same row.</summary>

Three scopes on one row: the month, the running total, and the whole. All
three are windows over the same ordered series.

```sql
WITH RECURSIVE bounds AS (
    SELECT strftime('%Y-%m-01', MIN(sold_on)) AS first_month,
           strftime('%Y-%m-01', MAX(sold_on)) AS last_month FROM sale
),
spine AS (
    SELECT first_month AS month_start, last_month FROM bounds
    UNION ALL
    SELECT date(month_start, '+1 month'), last_month
    FROM spine WHERE month_start < last_month
),
monthly AS (
    SELECT strftime('%Y-%m', s.month_start) AS month,
           COALESCE(SUM(sa.amount), 0) AS revenue
    FROM spine AS s
    LEFT JOIN sale AS sa
      ON strftime('%Y-%m', sa.sold_on) = strftime('%Y-%m', s.month_start)
    GROUP BY strftime('%Y-%m', s.month_start)
)
SELECT month,
       ROUND(revenue, 2) AS revenue,
       ROUND(SUM(revenue) OVER (ORDER BY month), 2) AS cumulative,
       ROUND(SUM(revenue) OVER (), 2) AS year_total,
       ROUND(100.0 * revenue / SUM(revenue) OVER (), 1) AS pct_of_year,
       ROUND(100.0 * SUM(revenue) OVER (ORDER BY month) / SUM(revenue) OVER (), 1)
         AS pct_of_year_to_date
FROM monthly
ORDER BY month;
```

```output
month   | revenue | cumulative | year_total | pct_of_year | pct_of_year_to_date
--------+---------+------------+------------+-------------+--------------------
2026-01 | 2000.0  | 2000.0     | 12500.0    | 16.0        | 16.0
2026-02 | 3000.0  | 5000.0     | 12500.0    | 24.0        | 40.0
2026-03 | 0.0     | 5000.0     | 12500.0    | 0.0         | 40.0
2026-04 | 2400.0  | 7400.0     | 12500.0    | 19.2        | 59.2
2026-05 | 2600.0  | 10000.0    | 12500.0    | 20.8        | 80.0
2026-06 | 2500.0  | 12500.0    | 12500.0    | 20.0        | 100.0
(6 rows)
```

`SUM(revenue) OVER (ORDER BY month)` is a running total and
`SUM(revenue) OVER ()` is the grand total, and the only difference between
them is the `ORDER BY`. Adding one to a window turns it from "the whole
partition" into "everything up to this row".

That single difference is the most useful thing to remember about window
frames. The same `SUM` gives a total or a running total depending on whether
the window is ordered, and nothing else in the syntax changes.

`pct_of_year_to_date` reaches 100% on the last row, which is the arithmetic
check — the cumulative total must finish at the grand total.

</details>

<details><summary><strong>Hard.</strong> March distorts everything. Report growth against the last month that actually had sales, alongside the calendar comparison, so the two can be read together.</summary>

"The previous month with sales" is not a fixed number of rows back, so `LAG`
with an offset cannot express it. It needs the non-zero months numbered among
themselves.

```sql
WITH RECURSIVE bounds AS (
    SELECT strftime('%Y-%m-01', MIN(sold_on)) AS first_month,
           strftime('%Y-%m-01', MAX(sold_on)) AS last_month FROM sale
),
spine AS (
    SELECT first_month AS month_start, last_month FROM bounds
    UNION ALL
    SELECT date(month_start, '+1 month'), last_month
    FROM spine WHERE month_start < last_month
),
monthly AS (
    SELECT strftime('%Y-%m', s.month_start) AS month,
           COALESCE(SUM(sa.amount), 0) AS revenue
    FROM spine AS s
    LEFT JOIN sale AS sa
      ON strftime('%Y-%m', sa.sold_on) = strftime('%Y-%m', s.month_start)
    GROUP BY strftime('%Y-%m', s.month_start)
),
trading AS (
    SELECT month, revenue,
           CASE WHEN revenue > 0
                THEN ROW_NUMBER() OVER (
                    PARTITION BY CASE WHEN revenue > 0 THEN 1 ELSE 0 END
                    ORDER BY month)
           END AS trading_no
    FROM monthly
),
linked AS (
    SELECT t.month, t.revenue, t.trading_no,
           p.month   AS prev_trading_month,
           p.revenue AS prev_trading_revenue
    FROM trading AS t
    LEFT JOIN trading AS p ON p.trading_no = t.trading_no - 1
)
SELECT month,
       ROUND(revenue, 2) AS revenue,
       prev_trading_month,
       ROUND(100.0 * (revenue - prev_trading_revenue)
             / NULLIF(prev_trading_revenue, 0), 1) AS growth_vs_trading,
       ROUND(100.0 * (revenue - LAG(revenue) OVER (ORDER BY month))
             / NULLIF(LAG(revenue) OVER (ORDER BY month), 0), 1) AS growth_vs_calendar
FROM linked
ORDER BY month;
```

```output
month   | revenue | prev_trading_month | growth_vs_trading | growth_vs_calendar
--------+---------+--------------------+-------------------+-------------------
2026-01 | 2000.0  | NULL               | NULL              | NULL
2026-02 | 3000.0  | 2026-01            | 50.0              | 50.0
2026-03 | 0.0     | NULL               | NULL              | -100.0
2026-04 | 2400.0  | 2026-02            | -20.0             | NULL
2026-05 | 2600.0  | 2026-04            | 8.3               | 8.3
2026-06 | 2500.0  | 2026-05            | -3.8              | -3.8
(6 rows)
```

Two columns that disagree, which is the point. April is down 20% against
February, the last month that traded, and has no calendar figure at all
because March was zero.

March is the mirror image: −100% on the calendar, and blank against trading
because a month with no sales is not given a trading number.

The `PARTITION BY CASE WHEN revenue > 0 …` numbers the trading months among
themselves, so `trading_no - 1` reaches the previous trading month however
many empty months sit between them. The outer `CASE` leaves the zero months
unnumbered, so they cannot be anybody's predecessor.

Self-joining a numbered sequence to itself at an offset is the general tool
for "the previous row matching a condition". `LAG` cannot do it, because its
offset is counted in rows rather than in matching rows, and no frame clause
changes that.

Which column belongs in the board pack is a question for the board. The
calendar figure is what a reader expects and is blank when it matters most;
the trading figure is always populated and compares months that are not
adjacent. Printing both, labelled, is the only answer that does not hide
something.

</details>

:::keypoints
- Generate the month spine, then `LEFT JOIN` the data onto it — `GROUP BY` cannot invent empty months.
- `LAG` reads the previous **row**; over a gappy series that is not the previous month.
- Guard every growth division with `NULLIF(previous, 0)`; PostgreSQL errors where SQLite returns null.
- Zero revenue and no data are different; `COALESCE` the measure, not the growth rate.
- Anchor month arithmetic on the first of the month, or the 31st overflows.
- `SUM(x) OVER ()` is the total and `SUM(x) OVER (ORDER BY …)` is the running total.
:::
