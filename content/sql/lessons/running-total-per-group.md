---
title: Running total per group
description: Cumulative sums that restart for each group, the frame clause that makes them correct, and the tie bug that makes a running total jump.
kind: lesson
track: sql
block: J · Interview queries
order: 64
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: Use SUM(value) OVER (PARTITION BY group ORDER BY sort_key) — the PARTITION BY restarts the total for each group and the ORDER BY makes it cumulative. Add a unique tie-break so equal sort keys do not share a total.
faq:
  - question: Why does my running total jump several rows at once?
    answer: Because rows that tie on the ORDER BY share a frame. The default frame is RANGE, which includes every peer, so tied rows all show the total through the end of the tie.
  - question: What is the difference between ROWS and RANGE?
    answer: ROWS counts physical rows, so each row gets its own cumulative value. RANGE counts logical peers, so tied rows get an identical value. ROWS is almost always what you want.
  - question: Do I need PARTITION BY and ORDER BY both?
    answer: Yes, for a per-group running total. Without PARTITION BY the total runs across all groups; without ORDER BY it is the group's grand total on every row.
  - question: Can I do this without window functions?
    answer: With a correlated subquery or a self join summing every earlier row. Both are quadratic and were the only option before SQL:2003.
---

A running total is the "hello world" of window functions, and the per-group
version is what interviewers actually ask for.

This page uses the [sample database](/sql/the-sample-database/).

```sql
SELECT o.customer_id, o.id AS order_id, o.ordered_on,
       SUM(oi.quantity * oi.unit_price) AS order_total
FROM orders           AS o
JOIN order_items      AS oi ON oi.order_id = o.id
GROUP BY o.customer_id, o.id, o.ordered_on
ORDER BY o.customer_id, o.ordered_on;
```

```output
customer_id | order_id | ordered_on | order_total
------------+----------+------------+------------
1           | 101      | 2024-03-01 | 411.0
1           | 102      | 2024-04-17 | 28.0
1           | 109      | 2024-09-28 | 315.25
2           | 103      | 2024-04-20 | 480.0
2           | 112      | 2024-12-15 | 248.0
3           | 104      | 2024-05-05 | 166.0
3           | 105      | 2024-05-06 | 240.0
3           | 106      | 2024-07-14 | 470.5
4           | 107      | 2024-07-30 | 136.5
5           | 108      | 2024-09-02 | 110.0
7           | 110      | 2024-10-11 | 112.0
7           | 111      | 2024-12-01 | 320.0
(12 rows)
```

That is the input: one row per order, with a total. The question is the
cumulative spend per customer over time.

A running total **per group** needs all three parts:

| Part | Without it |
| --- | --- |
| `PARTITION BY group` | The total runs across group boundaries |
| `ORDER BY time` | You get the grand total on every row |
| A unique tie-break in the `ORDER BY` | Tied rows share a total, and it appears to jump |

:::syntax
```sql
SUM(amount) OVER (
    PARTITION BY customer_id
    ORDER BY day, id
    ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
)
```
:::

## The answer

```sql
WITH order_totals AS (
    SELECT o.customer_id, o.id AS order_id, o.ordered_on,
           SUM(oi.quantity * oi.unit_price) AS order_total
    FROM orders      AS o
    JOIN order_items AS oi ON oi.order_id = o.id
    GROUP BY o.customer_id, o.id, o.ordered_on
)
SELECT customer_id, order_id, ordered_on, order_total,
       SUM(order_total) OVER (
           PARTITION BY customer_id
           ORDER BY ordered_on, order_id
       ) AS running_total
FROM order_totals
ORDER BY customer_id, ordered_on, order_id;
```

```output
customer_id | order_id | ordered_on | order_total | running_total
------------+----------+------------+-------------+--------------
1           | 101      | 2024-03-01 | 411.0       | 411.0
1           | 102      | 2024-04-17 | 28.0        | 439.0
1           | 109      | 2024-09-28 | 315.25      | 754.25
2           | 103      | 2024-04-20 | 480.0       | 480.0
2           | 112      | 2024-12-15 | 248.0       | 728.0
3           | 104      | 2024-05-05 | 166.0       | 166.0
3           | 105      | 2024-05-06 | 240.0       | 406.0
3           | 106      | 2024-07-14 | 470.5       | 876.5
4           | 107      | 2024-07-30 | 136.5       | 136.5
5           | 108      | 2024-09-02 | 110.0       | 110.0
7           | 110      | 2024-10-11 | 112.0       | 112.0
7           | 111      | 2024-12-01 | 320.0       | 432.0
(12 rows)
```

Each customer's total restarts from zero, which is what `PARTITION BY` is
for.

```text
PARTITION BY customer_id   restart the total for each customer
ORDER BY ordered_on        make it cumulative rather than a grand total
         order_id          a tie-break, so same-day orders are deterministic
```

Drop the `ORDER BY` and the window has no notion of "so far":

```sql
WITH order_totals AS (
    SELECT o.customer_id, o.id AS order_id,
           SUM(oi.quantity * oi.unit_price) AS order_total
    FROM orders AS o JOIN order_items AS oi ON oi.order_id = o.id
    GROUP BY o.customer_id, o.id
)
SELECT customer_id, order_id, order_total,
       SUM(order_total) OVER (PARTITION BY customer_id) AS not_a_running_total
FROM order_totals
WHERE customer_id = 1
ORDER BY order_id;
```

```output
customer_id | order_id | order_total | not_a_running_total
------------+----------+-------------+--------------------
1           | 101      | 411.0       | 754.25
1           | 102      | 28.0        | 754.25
1           | 109      | 315.25      | 754.25
(3 rows)
```

Every row shows the customer's grand total. **`ORDER BY` inside `OVER` is
what makes a window cumulative** — without it the frame is the whole
partition.

## The tie bug

This is the part that separates a memorised answer from an understood one.

```sql
WITH daily(day, amount) AS (
    VALUES ('2026-01-01', 10), ('2026-01-02', 20), ('2026-01-02', 30),
           ('2026-01-03', 40)
)
SELECT day, amount,
       SUM(amount) OVER (ORDER BY day) AS default_range,
       SUM(amount) OVER (ORDER BY day ROWS UNBOUNDED PRECEDING) AS explicit_rows
FROM daily
ORDER BY day, amount;
```

```output
day        | amount | default_range | explicit_rows
-----------+--------+---------------+--------------
2026-01-01 | 10     | 10            | 10
2026-01-02 | 20     | 60            | 30
2026-01-02 | 30     | 60            | 60
2026-01-03 | 40     | 100           | 100
(4 rows)
```

Two rows share `2026-01-02`, and the two columns disagree about them. The
default frame is `RANGE UNBOUNDED PRECEDING`, which includes **every peer**
with the same `ORDER BY` value — so both tied rows report the total through
the end of the tie. `ROWS` counts physical rows instead.

```text
RANGE   frame covers all rows with an equal ORDER BY value (peers)
ROWS    frame covers physical rows up to and including this one
```

Neither is wrong; they answer different questions. But "running total" almost
always means the `ROWS` answer, and the `RANGE` default is why a cumulative
column sometimes appears to jump.

Two fixes, and the second is better:

```sql
WITH daily(day, amount) AS (
    VALUES ('2026-01-01', 10), ('2026-01-02', 20), ('2026-01-02', 30),
           ('2026-01-03', 40)
)
SELECT day, amount,
       SUM(amount) OVER (ORDER BY day ROWS UNBOUNDED PRECEDING) AS with_rows,
       SUM(amount) OVER (ORDER BY day, amount) AS with_tiebreak
FROM daily
ORDER BY day, amount;
```

```output
day        | amount | with_rows | with_tiebreak
-----------+--------+-----------+--------------
2026-01-01 | 10     | 10        | 10
2026-01-02 | 20     | 30        | 30
2026-01-02 | 30     | 60        | 60
2026-01-03 | 40     | 100       | 100
(4 rows)
```

`ROWS` forces per-row accumulation. Adding a tie-break to the `ORDER BY`
removes the ties entirely, so `RANGE` and `ROWS` coincide — and that is the
better fix, because it also makes the row *order* deterministic rather than
just the total.

## The pre-window version

```sql
WITH order_totals AS (
    SELECT o.customer_id, o.id AS order_id, o.ordered_on,
           SUM(oi.quantity * oi.unit_price) AS order_total
    FROM orders AS o JOIN order_items AS oi ON oi.order_id = o.id
    GROUP BY o.customer_id, o.id, o.ordered_on
)
SELECT a.customer_id, a.order_id, a.order_total,
       (SELECT SUM(b.order_total) FROM order_totals AS b
        WHERE b.customer_id = a.customer_id
          AND (b.ordered_on, b.order_id) <= (a.ordered_on, a.order_id)
       ) AS running_total
FROM order_totals AS a
WHERE a.customer_id = 1
ORDER BY a.ordered_on, a.order_id;
```

```output
customer_id | order_id | order_total | running_total
------------+----------+-------------+--------------
1           | 101      | 411.0       | 411.0
1           | 102      | 28.0        | 439.0
1           | 109      | 315.25      | 754.25
(3 rows)
```

Same answer, and note the row-value comparison `(b.ordered_on, b.order_id) <=
(a.ordered_on, a.order_id)` — the clean way to express "at or before this
point" on a composite ordering, supported by SQLite and PostgreSQL.

The cost is quadratic: each row sums all preceding rows, so a partition of n
rows does roughly n²/2 work. On 10 orders that is nothing; on 100,000 it is
the difference between a query and an outage.

## Variations

```sql
WITH order_totals AS (
    SELECT o.customer_id, o.id AS order_id, o.ordered_on,
           SUM(oi.quantity * oi.unit_price) AS order_total
    FROM orders AS o JOIN order_items AS oi ON oi.order_id = o.id
    GROUP BY o.customer_id, o.id, o.ordered_on
)
SELECT customer_id, order_id, ordered_on, order_total,
       SUM(order_total)       OVER w AS running_total,
       COUNT(*)               OVER w AS orders_so_far,
       ROUND(AVG(order_total) OVER w, 2) AS running_average,
       MAX(order_total)       OVER w AS biggest_so_far
FROM order_totals
WINDOW w AS (PARTITION BY customer_id ORDER BY ordered_on, order_id)
ORDER BY customer_id, ordered_on, order_id;
```

```output
customer_id | order_id | ordered_on | order_total | running_total | orders_so_far | running_average | biggest_so_far
------------+----------+------------+-------------+---------------+---------------+-----------------+---------------
1           | 101      | 2024-03-01 | 411.0       | 411.0         | 1             | 411.0           | 411.0
1           | 102      | 2024-04-17 | 28.0        | 439.0         | 2             | 219.5           | 411.0
1           | 109      | 2024-09-28 | 315.25      | 754.25        | 3             | 251.42          | 411.0
2           | 103      | 2024-04-20 | 480.0       | 480.0         | 1             | 480.0           | 480.0
2           | 112      | 2024-12-15 | 248.0       | 728.0         | 2             | 364.0           | 480.0
3           | 104      | 2024-05-05 | 166.0       | 166.0         | 1             | 166.0           | 166.0
3           | 105      | 2024-05-06 | 240.0       | 406.0         | 2             | 203.0           | 240.0
3           | 106      | 2024-07-14 | 470.5       | 876.5         | 3             | 292.17          | 470.5
4           | 107      | 2024-07-30 | 136.5       | 136.5         | 1             | 136.5           | 136.5
5           | 108      | 2024-09-02 | 110.0       | 110.0         | 1             | 110.0           | 110.0
7           | 110      | 2024-10-11 | 112.0       | 112.0         | 1             | 112.0           | 112.0
7           | 111      | 2024-12-01 | 320.0       | 432.0         | 2             | 216.0           | 320.0
(12 rows)
```

One `WINDOW` clause named once and reused four times. Every aggregate works
as a window function, so "running count", "running average" and "maximum so
far" are the same query with a different function name — which is the real
reason this pattern is worth knowing.

## Why it works

An aggregate asks "what is the total of these rows?" A window function asks
the same question once per row, about a **frame** of rows defined relative to
the current one. A running total is simply the frame "everything from the
start of the partition to here".

That is why the three clauses do what they do:

```text
PARTITION BY   where the frame resets
ORDER BY       which direction "so far" means
frame clause   where the frame starts and stops
```

Omitting the frame clause does not mean "no frame" — it means the default,
`RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`. And `RANGE` is defined
in terms of *values* rather than *positions*, so "current row" expands to
include every row with the same `ORDER BY` value. That single definition
explains the entire tie bug: the frame is doing exactly what the standard
says, and the standard's default is not the one most people mean.

The deeper point is that a running total was always expressible — the
correlated subquery proves it. What window functions changed is the
**complexity**: the database sorts the partition once and sweeps through it
accumulating, which is O(n log n) instead of O(n²). The feature is not new
expressive power; it is the same answer at a cost you can afford.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| No `ORDER BY` in the window | The grand total on every row | Add it |
| No `PARTITION BY` | The total runs across group boundaries | Partition |
| The default frame with a non-unique `ORDER BY` | Tied rows share a total, so the column jumps | `ROWS BETWEEN ...` |
| No tie-break | Both the totals and the row order are unspecified | Add a unique column |
| `WHERE running_total > x` | Not available in `WHERE` | Wrap in a CTE and filter outside |
| A correlated subquery on a large partition | Quadratic — and fine in testing | The window function |

## Practice

<details><summary>Show each customer's cumulative spend, their running order count, and the point at which they passed 500.</summary>

```sql
WITH order_totals AS (
    SELECT o.customer_id, o.id AS order_id, o.ordered_on,
           ROUND(SUM(oi.quantity * oi.unit_price), 2) AS order_total
    FROM orders      AS o
    JOIN order_items AS oi ON oi.order_id = o.id
    GROUP BY o.customer_id, o.id, o.ordered_on
),
running AS (
    SELECT customer_id, order_id, ordered_on, order_total,
           ROUND(SUM(order_total) OVER w, 2) AS running_total,
           COUNT(*) OVER w                   AS orders_so_far
    FROM order_totals
    WINDOW w AS (PARTITION BY customer_id ORDER BY ordered_on, order_id)
)
SELECT c.name AS customer, r.ordered_on, r.order_total, r.running_total,
       r.orders_so_far,
       CASE WHEN r.running_total >= 500
                 AND r.running_total - r.order_total < 500
            THEN 'crossed 500 here' END AS milestone
FROM running   AS r
JOIN customers AS c ON c.id = r.customer_id
ORDER BY c.name, r.ordered_on, r.order_id;
```

```output
customer      | ordered_on | order_total | running_total | orders_so_far | milestone
--------------+------------+-------------+---------------+---------------+-----------------
Ana Silva     | 2024-03-01 | 411.0       | 411.0         | 1             | NULL
Ana Silva     | 2024-04-17 | 28.0        | 439.0         | 2             | NULL
Ana Silva     | 2024-09-28 | 315.25      | 754.25        | 3             | crossed 500 here
Lin Wei       | 2024-05-05 | 166.0       | 166.0         | 1             | NULL
Lin Wei       | 2024-05-06 | 240.0       | 406.0         | 2             | NULL
Lin Wei       | 2024-07-14 | 470.5       | 876.5         | 3             | crossed 500 here
Mia Johansson | 2024-09-02 | 110.0       | 110.0         | 1             | NULL
Ravi Kumar    | 2024-04-20 | 480.0       | 480.0         | 1             | NULL
Ravi Kumar    | 2024-12-15 | 248.0       | 728.0         | 2             | crossed 500 here
Sam Okafor    | 2024-07-30 | 136.5       | 136.5         | 1             | NULL
Yuki Tanaka   | 2024-10-11 | 112.0       | 112.0         | 1             | NULL
Yuki Tanaka   | 2024-12-01 | 320.0       | 432.0         | 2             | NULL
(12 rows)
```

The `milestone` column is the part worth studying. It marks the row where the
total *crossed* the threshold, by testing two things at once:

```text
running_total >= 500                    we are at or past the line now
running_total - order_total < 500       we were not before this order
```

Subtracting the current row's value reconstructs the previous running total,
which avoids needing `LAG` — though `LAG(running_total) OVER w` would say the
same thing and read better. Both are correct; the subtraction is useful when
the window is already defined and you want one fewer function.

Only the crossing row is marked, not every row above 500. That distinction —
"when did this happen" versus "when was this true" — is what the question is
testing, and it is the same shape as the
[gaps and islands](/sql/gaps-and-islands/) problem.

</details>

:::keypoints
- Partition, order, and frame: a per-group running total needs all three.
- Missing `PARTITION BY` leaks the total across groups; missing `ORDER BY` gives the grand total.
- A unique tie-break keeps both the order and the totals reproducible.
- Filter on the result by wrapping the query — never in `WHERE`.
- The correlated-subquery version is quadratic and looks fine until the data grows.
:::
