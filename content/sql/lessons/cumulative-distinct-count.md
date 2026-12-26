---
title: Cumulative distinct count
description: Counting how many customers a shop has ever served by each month, why COUNT(DISTINCT) cannot be a running total, and the first-seen trick that replaces it.
kind: lesson
track: sql
block: J · Interview queries
order: 76
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-26
answer: Reduce each customer to the month they first appeared, count those first appearances per month, then take a running SUM of the counts. COUNT(DISTINCT ...) cannot be used as a window function, and summing per-month distinct counts double-counts returning customers.
faq:
  - question: Why can I not write COUNT(DISTINCT x) OVER (ORDER BY month)?
    answer: Because the standard does not define DISTINCT inside a window aggregate, and most engines including SQLite and PostgreSQL reject it outright.
  - question: Why not sum the monthly distinct counts?
    answer: Because a customer active in two months is counted in both. The sum answers "how many customer-months" rather than "how many customers".
  - question: What does the first-seen trick do?
    answer: It makes each customer appear exactly once, in the month they first arrived. Those rows are disjoint, so they can be added up without double-counting.
  - question: Does this work for a rolling window rather than a cumulative total?
    answer: No. First-seen only counts arrivals, so it cannot forget anybody. A rolling distinct count needs a self join or one query per window.
---

**Difficulty: Medium** · Needs: a running `SUM`, a first-seen aggregate

The shop wants one number on the dashboard. How many different customers has
it served to date, by month? Not how many orders — how many people.

## The problem

| Rule | Why it is there |
| --- | --- |
| Count distinct customers, cumulatively | The total ever served, not this month's |
| A returning customer is not a new one | They are already in the total |
| The count never goes down | Nobody can be un-served |
| One row per month | Including months with no new customers |

## The data

This page uses the [sample database](/sql/the-sample-database/).

```sql
SELECT strftime('%Y-%m', ordered_on) AS month,
       COUNT(*)                      AS orders,
       COUNT(DISTINCT customer_id)   AS distinct_customers,
       group_concat(DISTINCT customer_id) AS who
FROM orders
GROUP BY strftime('%Y-%m', ordered_on)
ORDER BY month;
```

```output
month   | orders | distinct_customers | who
--------+--------+--------------------+----
2024-03 | 1      | 1                  | 1
2024-04 | 2      | 2                  | 1,2
2024-05 | 2      | 1                  | 3
2024-07 | 2      | 2                  | 3,4
2024-09 | 2      | 2                  | 5,1
2024-10 | 1      | 1                  | 7
2024-12 | 2      | 2                  | 7,2
(7 rows)
```

Customer 1 appears in March, April and September. Customer 3 appears twice in
May and again in July. Those repeats are what make this hard.

:::syntax
```sql
SELECT month, SUM(new_customers) OVER (ORDER BY month) AS customers_to_date
FROM (
    SELECT strftime('%Y-%m', MIN(ordered_on)) AS month, COUNT(*) AS new_customers
    FROM (SELECT customer_id, MIN(ordered_on) AS ordered_on FROM orders GROUP BY customer_id)
    GROUP BY 1
);
```

"Count first appearances, then add them up."
:::

## What does not work

```sql
SELECT strftime('%Y-%m', ordered_on) AS month,
       COUNT(DISTINCT customer_id) OVER (ORDER BY strftime('%Y-%m', ordered_on))
         AS customers_to_date
FROM orders;
```

```output
Error: DISTINCT is not supported for window functions
```

`DISTINCT` is not allowed inside a window aggregate. The standard does not
define it, and SQLite, PostgreSQL and MySQL all reject it. This is one of the
few cases where the obvious expression is simply unavailable.

The usual next attempt is to sum the monthly counts:

```sql
WITH monthly AS (
    SELECT strftime('%Y-%m', ordered_on) AS month,
           COUNT(DISTINCT customer_id) AS distinct_this_month
    FROM orders
    GROUP BY strftime('%Y-%m', ordered_on)
)
SELECT month, distinct_this_month,
       SUM(distinct_this_month) OVER (ORDER BY month) AS looks_cumulative
FROM monthly
ORDER BY month;
```

```output
month   | distinct_this_month | looks_cumulative
--------+---------------------+-----------------
2024-03 | 1                   | 1
2024-04 | 2                   | 3
2024-05 | 1                   | 4
2024-07 | 2                   | 6
2024-09 | 2                   | 8
2024-10 | 1                   | 9
2024-12 | 2                   | 11
(7 rows)
```

It runs, it rises, and it is wrong. Six customers have ever ordered, and the
last row claims eleven.

Customer 1 is counted in March, April and September; customer 3 in May and
July. Each distinct count is correct inside its own month, and adding them
counts those people repeatedly.

:::warning
Distinct counts do not add up. `COUNT(DISTINCT x)` over two groups equals the
sum of the two counts only when the groups share no values. A time series of
customer activity guarantees the opposite.
:::

## The answer

```sql
WITH first_order AS (
    SELECT customer_id, MIN(ordered_on) AS first_ordered_on
    FROM orders
    GROUP BY customer_id
),
arrivals AS (
    SELECT strftime('%Y-%m', first_ordered_on) AS month,
           COUNT(*) AS new_customers
    FROM first_order
    GROUP BY strftime('%Y-%m', first_ordered_on)
)
SELECT month, new_customers,
       SUM(new_customers) OVER (ORDER BY month) AS customers_to_date
FROM arrivals
ORDER BY month;
```

```output
month   | new_customers | customers_to_date
--------+---------------+------------------
2024-03 | 1             | 1
2024-04 | 1             | 2
2024-05 | 1             | 3
2024-07 | 1             | 4
2024-09 | 1             | 5
2024-10 | 1             | 6
(6 rows)
```

Six customers, counted once each, in the month they first ordered. The
running total ends at six, which is the number of distinct customers in the
orders table.

The insight is in the first CTE. Reducing each customer to their **first**
order makes the rows disjoint: every customer belongs to exactly one month,
so the counts can be added without overlap. A cumulative distinct count is a
cumulative count of arrivals.

```sql
SELECT COUNT(DISTINCT customer_id) AS distinct_customers_overall FROM orders;
```

```output
distinct_customers_overall
--------------------------
6
(1 row)
```

Six, matching the last row of the running total. That check is worth running
every time: the final cumulative value must equal the overall distinct count,
and any difference means the arrivals were not disjoint.

## With the months that had no arrivals

The arrivals table skips months where nobody new appeared. For a dashboard
that is usually wrong — a flat line is information.

```sql
WITH RECURSIVE bounds AS (
    SELECT strftime('%Y-%m-01', MIN(ordered_on)) AS first_month,
           strftime('%Y-%m-01', MAX(ordered_on)) AS last_month FROM orders
),
spine AS (
    SELECT first_month AS month_start, last_month FROM bounds
    UNION ALL
    SELECT date(month_start, '+1 month'), last_month
    FROM spine WHERE month_start < last_month
),
first_order AS (
    SELECT customer_id, MIN(ordered_on) AS first_ordered_on
    FROM orders GROUP BY customer_id
),
arrivals AS (
    SELECT strftime('%Y-%m', sp.month_start) AS month,
           COUNT(fo.customer_id) AS new_customers
    FROM spine AS sp
    LEFT JOIN first_order AS fo
      ON strftime('%Y-%m', fo.first_ordered_on) = strftime('%Y-%m', sp.month_start)
    GROUP BY strftime('%Y-%m', sp.month_start)
)
SELECT month, new_customers,
       SUM(new_customers) OVER (ORDER BY month) AS customers_to_date
FROM arrivals
ORDER BY month;
```

```output
month   | new_customers | customers_to_date
--------+---------------+------------------
2024-03 | 1             | 1
2024-04 | 1             | 2
2024-05 | 1             | 3
2024-06 | 0             | 3
2024-07 | 1             | 4
2024-08 | 0             | 4
2024-09 | 1             | 5
2024-10 | 1             | 6
2024-11 | 0             | 6
2024-12 | 0             | 6
(10 rows)
```

Ten rows now, and the cumulative column holds steady through the months with
no new customers rather than skipping them. June, August, November and
December are flat, which is the shape a growth chart needs.

`COUNT(fo.customer_id)` rather than `COUNT(*)`, for the usual reason. After
the `LEFT JOIN` a month with no arrivals still has one row, and `COUNT(*)`
would read it as one new customer.

## Why it works

The obstacle is that `COUNT(DISTINCT …)` is not **decomposable**. Most
aggregates are. A total over a union of groups is the sum of the totals, so
`SUM` can be computed incrementally and works as a running window.

```text
SUM:              SUM(A ∪ B)   = SUM(A) + SUM(B)           ✓ decomposable
COUNT(*):         COUNT(A ∪ B) = COUNT(A) + COUNT(B)       ✓
COUNT(DISTINCT):  |A ∪ B|      ≠ |A| + |B|  when A ∩ B ≠ ∅ ✗
```

That is not an implementation limitation. A running distinct count has to
remember every value it has seen, where a running sum needs one number. That
is why the standard does not define it and no engine offers it.

The trick sidesteps the problem rather than solving it. Instead of asking
"how many distinct customers up to month *m*", it asks "how many customers
arrived in each month", and those sets **are** disjoint by construction. A
customer has exactly one first order, so no customer is in two arrival months,
and the counts become addable.

```text
monthly distinct:   Mar{1}  Apr{1}  May{3,3}  Jul{3}  …   overlapping
arrivals:           Mar{1}  Apr{2}  May{3}    Jul{4}  …   disjoint
                    └─ addable, because nobody appears twice
```

The restriction is real and worth knowing. This works for a **cumulative**
count, where nobody ever leaves the set. A rolling twelve-month distinct count
cannot use it, because customers have to drop out of the window as it moves,
and arrivals contain no information about departures.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `COUNT(DISTINCT x) OVER (…)` | Rejected by the engine | Count arrivals, then `SUM` |
| Summing monthly distinct counts | Returning customers counted again each month | First-seen per customer |
| `MAX(ordered_on)` for the arrival month | Counts each customer in their last month instead | `MIN` |
| `COUNT(*)` after the spine `LEFT JOIN` | Empty months report one new customer | `COUNT(child.key)` |
| Applying it to a rolling window | Arrivals never expire, so the window never shrinks | A self join per window |
| Not checking the final value | A non-disjoint arrival set is silently wrong | Compare with the overall distinct count |

## Practice

<details><summary><strong>Medium.</strong> Split the monthly figure into new and returning customers, so the dashboard shows where the activity came from.</summary>

Each month's active customers are either arriving or returning, and the
first-order table already says which.

```sql
WITH first_order AS (
    SELECT customer_id, MIN(ordered_on) AS first_ordered_on
    FROM orders GROUP BY customer_id
),
tagged AS (
    SELECT DISTINCT
           strftime('%Y-%m', o.ordered_on) AS month,
           o.customer_id,
           CASE WHEN strftime('%Y-%m', o.ordered_on)
                   = strftime('%Y-%m', fo.first_ordered_on)
                THEN 'new' ELSE 'returning' END AS kind
    FROM orders AS o
    JOIN first_order AS fo ON fo.customer_id = o.customer_id
)
SELECT month,
       COUNT(*) FILTER (WHERE kind = 'new')       AS new_customers,
       COUNT(*) FILTER (WHERE kind = 'returning') AS returning_customers,
       COUNT(*)                                   AS active_customers,
       SUM(COUNT(*) FILTER (WHERE kind = 'new')) OVER (ORDER BY month)
         AS customers_to_date
FROM tagged
GROUP BY month
ORDER BY month;
```

```output
month   | new_customers | returning_customers | active_customers | customers_to_date
--------+---------------+---------------------+------------------+------------------
2024-03 | 1             | 0                   | 1                | 1
2024-04 | 1             | 1                   | 2                | 2
2024-05 | 1             | 0                   | 1                | 3
2024-07 | 1             | 1                   | 2                | 4
2024-09 | 1             | 1                   | 2                | 5
2024-10 | 1             | 0                   | 1                | 6
2024-12 | 0             | 2                   | 2                | 6
(7 rows)
```

The cumulative column counts only the `new` rows, which is why it still ends
at six while `active_customers` moves up and down.

`SUM(COUNT(*) FILTER (…)) OVER (ORDER BY month)` is a window function wrapped
around an aggregate. That is legal and reads badly: the `COUNT` runs first,
collapsing each month to one row, and the `SUM` window then runs over those
rows. Splitting it into a CTE is usually kinder to the next reader.

`SELECT DISTINCT` in `tagged` is doing the same job it did before. Customer 3
ordered twice in May, and without it that month would report two active
customers who are the same person.

</details>

<details><summary><strong>Hard.</strong> The dashboard also wants a rolling figure: distinct customers active in each month and the two before it. Show why the arrivals trick cannot produce it.</summary>

A rolling distinct count has to forget people, and arrivals record only
appearances. So the window has to be built by joining each month to the months
it covers, and the distinct count computed inside that.

```sql
WITH months AS (
    SELECT DISTINCT strftime('%Y-%m', ordered_on) AS month FROM orders
),
windowed AS (
    SELECT m.month,
           o.customer_id
    FROM months AS m
    JOIN orders AS o
      ON strftime('%Y-%m', o.ordered_on) <= m.month
     AND strftime('%Y-%m', o.ordered_on) >
         strftime('%Y-%m', date(m.month || '-01', '-3 months'))
)
SELECT month,
       COUNT(DISTINCT customer_id) AS active_last_3_months
FROM windowed
GROUP BY month
ORDER BY month;
```

```output
month   | active_last_3_months
--------+---------------------
2024-03 | 1
2024-04 | 2
2024-05 | 3
2024-07 | 2
2024-09 | 4
2024-10 | 3
2024-12 | 2
(7 rows)
```

The join replaces the window. Each month is paired with every order in its
three-month span, and `COUNT(DISTINCT …)` runs as an ordinary aggregate over
that set. That is allowed, because it is no longer a window function.

The figure rises and falls, which is the whole difference from the cumulative
count. A customer who ordered in March is inside April's window and outside
July's, and no amount of first-seen bookkeeping can express that.

The cost is the join. A cumulative count reads each order once. This reads
each order once per month whose window contains it, so a three-month window
triples the work.

Over years of orders with a twelve-month window, that becomes the dominant
cost. The usual answer is to stop asking SQL for exact distinctness. An
approximate counter such as HyperLogLog is mergeable, which is precisely the
property `COUNT(DISTINCT …)` lacks.

`date(m.month || '-01', '-3 months')` builds a date from the month string so
the arithmetic can be done. The `|| '-01'` is ugly because the month is text
rather than a date. It is the same tax paid on every page that groups by a
formatted month.

</details>

:::keypoints
- `COUNT(DISTINCT x)` is not available as a window function in any major engine.
- Distinct counts do not add: summing monthly counts double-counts returning customers.
- Reduce each entity to its **first** appearance; those rows are disjoint and so are addable.
- Check that the final cumulative value equals the overall distinct count.
- The trick works for cumulative counts only, because arrivals never expire.
- A rolling distinct count needs a join per window, and costs accordingly.
:::
