---
title: Running totals and the frame clause
description: Why adding ORDER BY to a window makes it cumulative, what ROWS BETWEEN controls, the ROWS/RANGE difference that ties expose, and moving averages.
kind: lesson
track: sql
block: F · Window functions
order: 38
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-21
answer: Adding ORDER BY to a window changes its default frame from the whole partition to everything up to the current row, which is what makes SUM cumulative. The frame clause lets you say exactly which rows are visible.
faq:
  - question: Why is my SUM OVER (ORDER BY ...) not the total?
    answer: Because ORDER BY changes the default frame to RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW. Remove the ORDER BY, or add an explicit frame covering the whole partition.
  - question: What is the difference between ROWS and RANGE?
    answer: ROWS counts physical rows; RANGE includes every row with the same ORDER BY value as the current one. With ties they give different answers, and RANGE is the default.
  - question: How do I write a moving average?
    answer: ROWS BETWEEN n PRECEDING AND CURRENT ROW, with AVG. The frame is what makes it moving rather than cumulative.
  - question: Do LAG and LEAD respect the frame?
    answer: No. They navigate by position within the whole partition and ignore the frame entirely.
---

```sql
SELECT
    ordered_on,
    id AS order_id,
    SUM(id) OVER ()                            AS grand_total,
    SUM(id) OVER (ORDER BY ordered_on, id)     AS running_total
FROM orders
ORDER BY ordered_on, id
LIMIT 5;
```

```output
ordered_on | order_id | grand_total | running_total
-----------+----------+-------------+--------------
2024-03-01 | 101      | 1278        | 101
2024-04-17 | 102      | 1278        | 203
2024-04-20 | 103      | 1278        | 306
2024-05-05 | 104      | 1278        | 410
2024-05-06 | 105      | 1278        | 515
(5 rows)
```

Same function, same column, two very different numbers. The only difference
is `ORDER BY` inside the `OVER`.

**That is the rule people meet by accident:** adding an ordering to a window
silently changes its frame from *the whole partition* to *everything up to
and including this row*.

:::syntax
```sql
SUM(amount) OVER (
    ORDER BY day
    ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
)
```
:::

| Written | Gives |
| --- | --- |
| `SUM(x) OVER ()` | The **grand** total on every row |
| `SUM(x) OVER (ORDER BY t)` | A **running** total — `ORDER BY` makes the frame cumulative |

| Frame | Means |
| --- | --- |
| `ROWS` | A count of rows — what you almost always want |
| `RANGE` | Rows with equal `ORDER BY` values share a total |
| `UNBOUNDED PRECEDING` | The start of the **partition**, not the table |

:::warning
With ties, the implicit `RANGE` frame lumps peers together and the total appears
to jump. Write `ROWS` explicitly.
:::

## The default frames

```text
OVER (PARTITION BY x)
    -> frame is the ENTIRE partition

OVER (PARTITION BY x ORDER BY y)
    -> frame is RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
    -> i.e. cumulative
```

```sql
SELECT
    name,
    salary,
    SUM(salary) OVER (ORDER BY salary)                                               AS implicit,
    SUM(salary) OVER (ORDER BY salary RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS explicit,
    SUM(salary) OVER (ORDER BY salary ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS whole_partition
FROM employees
ORDER BY salary
LIMIT 5;
```

```output
name        | salary | implicit | explicit | whole_partition
------------+--------+----------+----------+----------------
Nia Mwangi  | 67000  | 134000   | 134000   | 1104000
Leo Fischer | 67000  | 134000   | 134000   | 1104000
Ines Costa  | 92000  | 318000   | 318000   | 1104000
Jon Alvarez | 92000  | 318000   | 318000   | 1104000
Tariq Aziz  | 98000  | 416000   | 416000   | 1104000
(5 rows)
```

The first two columns are identical — the second is simply the first written
out. The third restores the grand total by naming a frame that covers
everything.

## A real running total

```sql
WITH daily AS (
    SELECT
        o.ordered_on,
        SUM(oi.quantity * oi.unit_price) AS revenue
    FROM orders      AS o
    JOIN order_items AS oi ON oi.order_id = o.id
    WHERE o.status = 'shipped'
    GROUP BY o.ordered_on
)
SELECT
    ordered_on,
    ROUND(revenue, 2)                                      AS revenue,
    ROUND(SUM(revenue) OVER (ORDER BY ordered_on), 2)      AS cumulative
FROM daily
ORDER BY ordered_on;
```

```output
ordered_on | revenue | cumulative
-----------+---------+-----------
2024-03-01 | 411.0   | 411.0
2024-04-17 | 28.0    | 439.0
2024-05-05 | 166.0   | 605.0
2024-07-14 | 470.5   | 1075.5
2024-07-30 | 136.5   | 1212.0
2024-09-28 | 315.25  | 1527.25
2024-10-11 | 112.0   | 1639.25
2024-12-15 | 248.0   | 1887.25
(8 rows)
```

Revenue to date, one row per day. The last cumulative value is the total.

## ROWS versus RANGE, where ties live

This is the difference that matters, and it only shows up when the `ORDER BY`
has ties.

```sql
SELECT
    name,
    salary,
    SUM(salary) OVER (ORDER BY salary ROWS  BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS by_rows,
    SUM(salary) OVER (ORDER BY salary RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS by_range
FROM employees
ORDER BY salary, id;
```

```output
name           | salary | by_rows | by_range
---------------+--------+---------+---------
Nia Mwangi     | 67000  | 67000   | 134000
Leo Fischer    | 67000  | 134000  | 134000
Ines Costa     | 92000  | 226000  | 318000
Jon Alvarez    | 92000  | 318000  | 318000
Tariq Aziz     | 98000  | 416000  | 416000
Arjun Nair     | 115000 | 531000  | 531000
Paul Mensah    | 120000 | 651000  | 651000
Sara Lindqvist | 128000 | 779000  | 779000
Mei Chen       | 140000 | 919000  | 919000
Dana Reed      | 185000 | 1104000 | 1104000
(10 rows)
```

Look at the two 67,000 rows. `ROWS` counts physical rows, so the first gets
67,000 and the second 134,000. `RANGE` includes **every row with the same
ordering value**, so both get 134,000 — the pair is treated as one step.

`RANGE` is the default. That means a "running total" over a column with
duplicate values jumps in blocks rather than row by row, which is correct for
a cumulative-by-value reading and surprising if you expected one row at a
time.

**Use `ROWS` when you mean rows.** It is also faster, and it is what nearly
everyone intends.

## Moving averages

```sql
WITH daily AS (
    SELECT o.ordered_on, SUM(oi.quantity * oi.unit_price) AS revenue
    FROM orders      AS o
    JOIN order_items AS oi ON oi.order_id = o.id
    GROUP BY o.ordered_on
)
SELECT
    ordered_on,
    ROUND(revenue, 2) AS revenue,
    ROUND(SUM(revenue) OVER (ORDER BY ordered_on ROWS BETWEEN 2 PRECEDING AND CURRENT ROW), 2) AS last_three_total,
    ROUND(AVG(revenue) OVER (ORDER BY ordered_on ROWS BETWEEN 2 PRECEDING AND CURRENT ROW), 2) AS moving_avg_3
FROM daily
ORDER BY ordered_on;
```

```output
ordered_on | revenue | last_three_total | moving_avg_3
-----------+---------+------------------+-------------
2024-03-01 | 411.0   | 411.0            | 411.0
2024-04-17 | 28.0    | 439.0            | 219.5
2024-04-20 | 480.0   | 919.0            | 306.33
2024-05-05 | 166.0   | 674.0            | 224.67
2024-05-06 | 240.0   | 886.0            | 295.33
2024-07-14 | 470.5   | 876.5            | 292.17
2024-07-30 | 136.5   | 847.0            | 282.33
2024-09-02 | 110.0   | 717.0            | 239.0
2024-09-28 | 315.25  | 561.75           | 187.25
2024-10-11 | 112.0   | 537.25           | 179.08
2024-12-01 | 320.0   | 747.25           | 249.08
2024-12-15 | 248.0   | 680.0            | 226.67
(12 rows)
```

`ROWS BETWEEN 2 PRECEDING AND CURRENT ROW` is a three-row window that slides
down the table, so each row averages itself and the two before it.

Look at the first two rows. They average over **one** and **two** values
rather than three, because fewer exist yet — which is why the opening points
of a moving average swing further than the rest, and why charts usually drop
the first n − 1 points rather than show them.

## The frame vocabulary

```text
ROWS | RANGE  BETWEEN  <start>  AND  <end>

    UNBOUNDED PRECEDING     the start of the partition
    n PRECEDING             n rows (ROWS) or values (RANGE) back
    CURRENT ROW             this row
    n FOLLOWING             n forward
    UNBOUNDED FOLLOWING     the end of the partition
```

```sql
SELECT
    name,
    salary,
    SUM(salary) OVER (ORDER BY salary ROWS BETWEEN 1 PRECEDING AND 1 FOLLOWING) AS neighbours,
    SUM(salary) OVER (ORDER BY salary ROWS BETWEEN CURRENT ROW AND UNBOUNDED FOLLOWING) AS this_and_after
FROM employees
ORDER BY salary
LIMIT 5;
```

```output
name        | salary | neighbours | this_and_after
------------+--------+------------+---------------
Nia Mwangi  | 67000  | 134000     | 1104000
Leo Fischer | 67000  | 226000     | 1037000
Ines Costa  | 92000  | 251000     | 970000
Jon Alvarez | 92000  | 282000     | 878000
Tariq Aziz  | 98000  | 305000     | 786000
(5 rows)
```

A frame can look forward as well as back. `CURRENT ROW AND UNBOUNDED
FOLLOWING` is a reverse running total — useful for "how much is still
outstanding".

## Percent of running total

```sql
WITH daily AS (
    SELECT o.ordered_on, SUM(oi.quantity * oi.unit_price) AS revenue
    FROM orders      AS o
    JOIN order_items AS oi ON oi.order_id = o.id
    WHERE o.status = 'shipped'
    GROUP BY o.ordered_on
)
SELECT
    ordered_on,
    ROUND(revenue, 2) AS revenue,
    ROUND(SUM(revenue) OVER (ORDER BY ordered_on ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW), 2) AS cumulative,
    ROUND(
        100.0 * SUM(revenue) OVER (ORDER BY ordered_on ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)
        / SUM(revenue) OVER (),
        1
    ) AS pct_of_total
FROM daily
ORDER BY ordered_on;
```

```output
ordered_on | revenue | cumulative | pct_of_total
-----------+---------+------------+-------------
2024-03-01 | 411.0   | 411.0      | 21.8
2024-04-17 | 28.0    | 439.0      | 23.3
2024-05-05 | 166.0   | 605.0      | 32.1
2024-07-14 | 470.5   | 1075.5     | 57.0
2024-07-30 | 136.5   | 1212.0     | 64.2
2024-09-28 | 315.25  | 1527.25    | 80.9
2024-10-11 | 112.0   | 1639.25    | 86.9
2024-12-15 | 248.0   | 1887.25    | 100.0
(8 rows)
```

Two windows with different frames in one expression: a cumulative sum over
the ordered frame, divided by a grand total over the unordered one. The last
row is 100%.

## Resetting per group

```sql
SELECT
    department,
    name,
    salary,
    SUM(salary) OVER (
        PARTITION BY department
        ORDER BY salary DESC, id
        ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
    ) AS running_in_dept,
    SUM(salary) OVER (PARTITION BY department) AS dept_total
FROM employees
ORDER BY department, salary DESC;
```

```output
department  | name           | salary | running_in_dept | dept_total
------------+----------------+--------+-----------------+-----------
Engineering | Mei Chen       | 140000 | 140000          | 481000
Engineering | Sara Lindqvist | 128000 | 268000          | 481000
Engineering | Arjun Nair     | 115000 | 383000          | 481000
Engineering | Tariq Aziz     | 98000  | 481000          | 481000
Executive   | Dana Reed      | 185000 | 185000          | 185000
Sales       | Paul Mensah    | 120000 | 120000          | 304000
Sales       | Ines Costa     | 92000  | 212000          | 304000
Sales       | Jon Alvarez    | 92000  | 304000          | 304000
Support     | Nia Mwangi     | 67000  | 67000           | 134000
Support     | Leo Fischer    | 67000  | 134000          | 134000
(10 rows)
```

`PARTITION BY` decides where the running total restarts; `UNBOUNDED
PRECEDING` means the start of the **partition**, not of the table. Each
department's last running value equals its total.

## Why it works

A window has two parts: the **partition**, which says which rows are
candidates, and the **frame**, which says which of those the function
actually sees for this row.

With no `ORDER BY` there is no meaningful notion of "up to here", so the
frame defaults to the whole partition — every row sees the same set, and the
function returns the same value for all of them.

Adding `ORDER BY` creates a position for each row, and the standard then
defaults the frame to everything from the partition's start to the current
position. That default is the entire reason `SUM(...) OVER (ORDER BY ...)` is
cumulative: nothing about `SUM` changed, only which rows it was handed.

The `ROWS`/`RANGE` distinction follows from what "current position" means.
`ROWS` treats position as an index, so the frame ends at this physical row.
`RANGE` treats position as a **value**, so the frame ends after every row
sharing this row's ordering value — the whole peer group, the same concept
that makes `RANK` repeat.

`RANGE` being the default is a standards decision, not an obvious one, and it
is why a running total over a column with duplicates moves in steps. Writing
`ROWS` explicitly is the fix and costs five characters.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting `SUM OVER (ORDER BY ...)` to be a grand total | `ORDER BY` makes it cumulative | Drop `ORDER BY`, or set the frame |
| Leaving the frame implicit with ties | `RANGE` lumps peers together | Write `ROWS BETWEEN ...` |
| `LAST_VALUE` without a frame | Ends at the current row, so it returns that row | Give it an explicit frame |
| Reading `UNBOUNDED PRECEDING` as the start of the table | It is the start of the partition | Expected — but worth knowing |
| `RANGE n PRECEDING` on a text column | Needs a numeric or date ordering | Order by something subtractable |

## Practice

<details><summary>Show cumulative revenue by month, and what share of the year each month brought in.</summary>

```sql
WITH monthly AS (
    SELECT
        SUBSTR(o.ordered_on, 1, 7)       AS month,
        SUM(oi.quantity * oi.unit_price) AS revenue
    FROM orders      AS o
    JOIN order_items AS oi ON oi.order_id = o.id
    WHERE o.status = 'shipped'
    GROUP BY SUBSTR(o.ordered_on, 1, 7)
)
SELECT
    month,
    ROUND(revenue, 2) AS revenue,
    ROUND(SUM(revenue) OVER (ORDER BY month ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW), 2) AS cumulative,
    ROUND(100.0 * revenue / SUM(revenue) OVER (), 1) AS pct_of_year
FROM monthly
ORDER BY month;
```

```output
month   | revenue | cumulative | pct_of_year
--------+---------+------------+------------
2024-03 | 411.0   | 411.0      | 21.8
2024-04 | 28.0    | 439.0      | 1.5
2024-05 | 166.0   | 605.0      | 8.8
2024-07 | 607.0   | 1212.0     | 32.2
2024-09 | 315.25  | 1527.25    | 16.7
2024-10 | 112.0   | 1639.25    | 5.9
2024-12 | 248.0   | 1887.25    | 13.1
(7 rows)
```

The percentages add to 100 and the final cumulative equals the total — two
checks worth running on any report of this shape. `ROWS` is explicit even
though months are unique here, because the day the grouping changes to
something with duplicates, the default would quietly change the answer.

</details>

:::keypoints
- `ORDER BY` inside `OVER` is what turns a total into a running total.
- The default frame is `RANGE`, which groups tied rows — write `ROWS` to avoid it.
- `UNBOUNDED PRECEDING` means the start of the partition.
- A moving average is the same shape with `ROWS BETWEEN n PRECEDING AND CURRENT ROW`.
- `LAST_VALUE` is almost always wrong without an explicit frame.
:::
