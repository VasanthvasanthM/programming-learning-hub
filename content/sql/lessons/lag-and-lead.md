---
title: LAG and LEAD
description: Reading the previous and next row without a self join, computing differences and gaps, and the default argument that saves a COALESCE.
kind: lesson
track: sql
block: F · Window functions
order: 37
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-21
answer: LAG reads a column from an earlier row in the window and LEAD from a later one. They turn row-to-row comparisons — differences, gaps, change detection — into one pass with no self join.
faq:
  - question: What do they return at the edges?
    answer: Null — there is no row before the first or after the last. Pass a third argument as the default if you want something else.
  - question: Can I look back more than one row?
    answer: Yes. The second argument is the offset, so LAG(x, 3) reads three rows back. It defaults to 1.
  - question: Do they need an ORDER BY?
    answer: Yes, inside OVER. "Previous" has no meaning without an order, and most databases reject the function without one.
  - question: How is this different from a self join?
    answer: Same answer, one pass instead of a join plus a correlated subquery to find the neighbouring row. Window functions largely replaced that pattern.
---

```sql
SELECT
    ordered_on,
    id AS order_id,
    LAG(ordered_on)  OVER (ORDER BY ordered_on, id) AS previous_order,
    LEAD(ordered_on) OVER (ORDER BY ordered_on, id) AS next_order
FROM orders
ORDER BY ordered_on, id
LIMIT 5;
```

```output
ordered_on | order_id | previous_order | next_order
-----------+----------+----------------+-----------
2024-03-01 | 101      | NULL           | 2024-04-17
2024-04-17 | 102      | 2024-03-01     | 2024-04-20
2024-04-20 | 103      | 2024-04-17     | 2024-05-05
2024-05-05 | 104      | 2024-04-20     | 2024-05-06
2024-05-06 | 105      | 2024-05-05     | 2024-07-14
(5 rows)
```

Each row can see its neighbours. The first row's `previous_order` is null,
because there is nothing before it.

:::syntax
```sql
LAG(column, 1, default)  OVER (PARTITION BY g ORDER BY t)   -- the previous row
LEAD(column, 1, default) OVER (PARTITION BY g ORDER BY t)   -- the next row
```
:::

| Function | Gives |
| --- | --- |
| `LAG(x)` | `x` from the previous row — `NULL` on the first |
| `LEAD(x)` | `x` from the next row — `NULL` on the last |
| `FIRST_VALUE(x)` | The first in the frame |
| `LAST_VALUE(x)` | The last in the frame — **needs an explicit frame** |

:::warning
`LAG` compares **adjacent rows**, not adjacent periods. A missing month is
invisible to it.
:::

## Differences between rows

```sql
SELECT
    ordered_on,
    id AS order_id,
    LAG(ordered_on) OVER (ORDER BY ordered_on, id) AS previous,
    CAST(julianday(ordered_on) - julianday(LAG(ordered_on) OVER (ORDER BY ordered_on, id)) AS INTEGER) AS days_since_previous
FROM orders
ORDER BY ordered_on, id;
```

```output
ordered_on | order_id | previous   | days_since_previous
-----------+----------+------------+--------------------
2024-03-01 | 101      | NULL       | NULL
2024-04-17 | 102      | 2024-03-01 | 47
2024-04-20 | 103      | 2024-04-17 | 3
2024-05-05 | 104      | 2024-04-20 | 15
2024-05-06 | 105      | 2024-05-05 | 1
2024-07-14 | 106      | 2024-05-06 | 69
2024-07-30 | 107      | 2024-07-14 | 16
2024-09-02 | 108      | 2024-07-30 | 34
2024-09-28 | 109      | 2024-09-02 | 26
2024-10-11 | 110      | 2024-09-28 | 13
2024-12-01 | 111      | 2024-10-11 | 51
2024-12-15 | 112      | 2024-12-01 | 14
(12 rows)
```

The gap between consecutive orders, computed in one pass. Without `LAG` this
needs a self join to the row with the greatest smaller date — the awkward
query on the self-join page.

## Per customer

```sql
SELECT
    c.name,
    o.ordered_on,
    LAG(o.ordered_on) OVER (PARTITION BY o.customer_id ORDER BY o.ordered_on, o.id) AS their_previous,
    CAST(julianday(o.ordered_on)
         - julianday(LAG(o.ordered_on) OVER (PARTITION BY o.customer_id ORDER BY o.ordered_on, o.id))
         AS INTEGER) AS days_between
FROM orders    AS o
JOIN customers AS c ON c.id = o.customer_id
ORDER BY c.name, o.ordered_on;
```

```output
name          | ordered_on | their_previous | days_between
--------------+------------+----------------+-------------
Ana Silva     | 2024-03-01 | NULL           | NULL
Ana Silva     | 2024-04-17 | 2024-03-01     | 47
Ana Silva     | 2024-09-28 | 2024-04-17     | 164
Lin Wei       | 2024-05-05 | NULL           | NULL
Lin Wei       | 2024-05-06 | 2024-05-05     | 1
Lin Wei       | 2024-07-14 | 2024-05-06     | 69
Mia Johansson | 2024-09-02 | NULL           | NULL
Ravi Kumar    | 2024-04-20 | NULL           | NULL
Ravi Kumar    | 2024-12-15 | 2024-04-20     | 239
Sam Okafor    | 2024-07-30 | NULL           | NULL
Yuki Tanaka   | 2024-10-11 | NULL           | NULL
Yuki Tanaka   | 2024-12-01 | 2024-10-11     | 51
(12 rows)
```

`PARTITION BY` restarts the lookback per customer, so each customer's first
order has a null — not the previous customer's last order. **Forgetting the
partition here is the classic bug**: the numbers all look plausible and the
first row of every group is wrong.

## The default argument

```sql
SELECT
    name,
    salary,
    LAG(salary)           OVER (ORDER BY salary DESC, id) AS higher_salary,
    LAG(salary, 1, 0)     OVER (ORDER BY salary DESC, id) AS higher_or_zero,
    LAG(salary, 2)        OVER (ORDER BY salary DESC, id) AS two_rows_up
FROM employees
ORDER BY salary DESC, id
LIMIT 5;
```

```output
name           | salary | higher_salary | higher_or_zero | two_rows_up
---------------+--------+---------------+----------------+------------
Dana Reed      | 185000 | NULL          | 0              | NULL
Mei Chen       | 140000 | 185000        | 185000         | NULL
Sara Lindqvist | 128000 | 140000        | 140000         | 185000
Paul Mensah    | 120000 | 128000        | 128000         | 140000
Arjun Nair     | 115000 | 120000        | 120000         | 128000
(5 rows)
```

Three arguments: the column, how far back, and what to return when there is
no such row. `LAG(salary, 1, 0)` saves a `COALESCE` and makes the intent
explicit.

The second argument is an offset, so `LAG(salary, 2)` reaches two rows back.

## Change detection

```sql setup
CREATE TABLE readings (
    taken_at TEXT    NOT NULL,
    state    TEXT    NOT NULL
);
INSERT INTO readings (taken_at, state) VALUES
    ('2024-01-01', 'ok'),
    ('2024-01-02', 'ok'),
    ('2024-01-03', 'degraded'),
    ('2024-01-04', 'degraded'),
    ('2024-01-05', 'ok'),
    ('2024-01-06', 'down');
```

```sql
SELECT
    taken_at,
    state,
    LAG(state) OVER (ORDER BY taken_at) AS previous_state,
    CASE
        WHEN LAG(state) OVER (ORDER BY taken_at) IS NULL THEN 'first reading'
        WHEN LAG(state) OVER (ORDER BY taken_at) <> state THEN 'CHANGED'
        ELSE 'same'
    END AS transition
FROM readings
ORDER BY taken_at;
```

```output
taken_at   | state    | previous_state | transition
-----------+----------+----------------+--------------
2024-01-01 | ok       | NULL           | first reading
2024-01-02 | ok       | ok             | same
2024-01-03 | degraded | ok             | CHANGED
2024-01-04 | degraded | degraded       | same
2024-01-05 | ok       | degraded       | CHANGED
2024-01-06 | down     | ok             | CHANGED
(6 rows)
```

Finding the moments something changed, rather than listing every reading.
Filtering to `transition = 'CHANGED'` gives a state-change log from a raw
sample — a very common reporting need.

## Month-over-month growth

```sql
WITH monthly AS (
    SELECT
        SUBSTR(ordered_on, 1, 7) AS month,
        COUNT(*)                 AS orders
    FROM orders
    GROUP BY SUBSTR(ordered_on, 1, 7)
)
SELECT
    month,
    orders,
    LAG(orders) OVER (ORDER BY month) AS previous_month,
    orders - LAG(orders) OVER (ORDER BY month) AS change,
    ROUND(
        100.0 * (orders - LAG(orders) OVER (ORDER BY month))
        / LAG(orders) OVER (ORDER BY month),
        1
    ) AS pct_change
FROM monthly
ORDER BY month;
```

```output
month   | orders | previous_month | change | pct_change
--------+--------+----------------+--------+-----------
2024-03 | 1      | NULL           | NULL   | NULL
2024-04 | 2      | 1              | 1      | 100.0
2024-05 | 2      | 2              | 0      | 0.0
2024-07 | 2      | 2              | 0      | 0.0
2024-09 | 2      | 2              | 0      | 0.0
2024-10 | 1      | 2              | -1     | -50.0
2024-12 | 2      | 1              | 1      | 100.0
(7 rows)
```

A window function applied to the output of a `GROUP BY` — aggregate first,
then compare the aggregated rows to each other. This is the shape of almost
every growth report.

Note the gaps: this only covers months that **have** orders, so "previous
month" sometimes means two months earlier. Fixing that needs a generated
calendar, as on the recursive-CTE page.

## LEAD for the other direction

```sql
SELECT
    taken_at,
    state,
    LEAD(state)    OVER (ORDER BY taken_at) AS next_state,
    LEAD(taken_at) OVER (ORDER BY taken_at) AS next_reading,
    CASE WHEN LEAD(state) OVER (ORDER BY taken_at) IS NULL THEN 'last' ELSE 'has a successor' END AS position
FROM readings
ORDER BY taken_at;
```

```output
taken_at   | state    | next_state | next_reading | position
-----------+----------+------------+--------------+----------------
2024-01-01 | ok       | ok         | 2024-01-02   | has a successor
2024-01-02 | ok       | degraded   | 2024-01-03   | has a successor
2024-01-03 | degraded | degraded   | 2024-01-04   | has a successor
2024-01-04 | degraded | ok         | 2024-01-05   | has a successor
2024-01-05 | ok       | down       | 2024-01-06   | has a successor
2024-01-06 | down     | NULL       | NULL         | last
(6 rows)
```

`LEAD` is `LAG` facing forward. It is what you want for *how long until the
next event*, which is the same arithmetic in the other direction:

```sql
SELECT
    taken_at,
    state,
    CAST(julianday(LEAD(taken_at) OVER (ORDER BY taken_at)) - julianday(taken_at) AS INTEGER) AS days_in_this_state
FROM readings
ORDER BY taken_at;
```

```output
taken_at   | state    | days_in_this_state
-----------+----------+-------------------
2024-01-01 | ok       | 1
2024-01-02 | ok       | 1
2024-01-03 | degraded | 1
2024-01-04 | degraded | 1
2024-01-05 | ok       | 1
2024-01-06 | down     | NULL
(6 rows)
```

## FIRST_VALUE and LAST_VALUE

```sql
SELECT
    department,
    name,
    salary,
    FIRST_VALUE(name) OVER (PARTITION BY department ORDER BY salary DESC, id) AS top_earner,
    LAST_VALUE(name)  OVER (
        PARTITION BY department ORDER BY salary DESC, id
        ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING
    ) AS lowest_earner
FROM employees
ORDER BY department, salary DESC;
```

```output
department  | name           | salary | top_earner  | lowest_earner
------------+----------------+--------+-------------+--------------
Engineering | Mei Chen       | 140000 | Mei Chen    | Tariq Aziz
Engineering | Sara Lindqvist | 128000 | Mei Chen    | Tariq Aziz
Engineering | Arjun Nair     | 115000 | Mei Chen    | Tariq Aziz
Engineering | Tariq Aziz     | 98000  | Mei Chen    | Tariq Aziz
Executive   | Dana Reed      | 185000 | Dana Reed   | Dana Reed
Sales       | Paul Mensah    | 120000 | Paul Mensah | Jon Alvarez
Sales       | Ines Costa     | 92000  | Paul Mensah | Jon Alvarez
Sales       | Jon Alvarez    | 92000  | Paul Mensah | Jon Alvarez
Support     | Nia Mwangi     | 67000  | Nia Mwangi  | Leo Fischer
Support     | Leo Fischer    | 67000  | Nia Mwangi  | Leo Fischer
(10 rows)
```

`FIRST_VALUE` works as expected. `LAST_VALUE` needs that explicit frame, and
this is the most common window-function surprise after the running total:
with `ORDER BY` the default frame ends at the **current row**, so
`LAST_VALUE` without a frame returns the current row's own value, not the
partition's last.

The frame clause is the subject of the next page.

## Why it works

`LAG` and `LEAD` are **offset functions**: they do not compute anything over
a set, they read a value from a specific other row, located by counting
positions in the window's ordering.

That is why they require an `ORDER BY` — "one row back" is meaningless
without one — and why they ignore the frame entirely. A frame restricts which
rows an aggregate sees; `LAG` navigates by position within the whole
partition, so narrowing the frame does not hide the neighbour.

The nulls at the edges are not a special case either. The function asks for
the row at position *n − 1*; when no such row exists the result is the
default, and the default's default is null. Supplying a third argument simply
replaces it.

The reason these replaced self joins is mechanical. A self join to "the
previous row" needs a correlated subquery to identify which row that is —
the maximum date less than this one — which is a per-row search. An offset
function gets it by arithmetic on an ordering the database already
established, so the whole thing is one ordered pass.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Forgetting `PARTITION BY` | The first row of each group reads the previous group's last row | Partition |
| No `ORDER BY` inside `OVER` | Meaningless, and usually an error | Add one |
| Dividing by a `LAG` without guarding | The first row's lag is null; a zero previous value divides by zero | `NULLIF`, and handle the null |
| `LAST_VALUE` without an explicit frame | Returns the current row | `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING` |
| Assuming consecutive rows mean consecutive periods | Gaps are invisible | Join against a generated calendar |

## Practice

<details><summary>For each customer, how many days passed between their first and second order?</summary>

```sql
WITH numbered AS (
    SELECT
        customer_id,
        ordered_on,
        ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY ordered_on, id) AS n,
        LEAD(ordered_on) OVER (PARTITION BY customer_id ORDER BY ordered_on, id) AS next_order
    FROM orders
)
SELECT
    c.name,
    n.ordered_on AS first_order,
    n.next_order AS second_order,
    CAST(julianday(n.next_order) - julianday(n.ordered_on) AS INTEGER) AS days_to_second
FROM numbered  AS n
JOIN customers AS c ON c.id = n.customer_id
WHERE n.n = 1
ORDER BY days_to_second;
```

```output
name          | first_order | second_order | days_to_second
--------------+-------------+--------------+---------------
Sam Okafor    | 2024-07-30  | NULL         | NULL
Mia Johansson | 2024-09-02  | NULL         | NULL
Lin Wei       | 2024-05-05  | 2024-05-06   | 1
Ana Silva     | 2024-03-01  | 2024-04-17   | 47
Yuki Tanaka   | 2024-10-11  | 2024-12-01   | 51
Ravi Kumar    | 2024-04-20  | 2024-12-15   | 239
(6 rows)
```

`ROW_NUMBER` picks the first order and `LEAD` reads the one after it, both in
the same pass. Customers with a single order show null for `second_order` —
which is correct and worth noticing, since a report that silently dropped
them would overstate how quickly customers reorder.

</details>

:::keypoints
- `LAG` and `LEAD` read a neighbouring row without a self-join.
- Always `PARTITION BY` the group, or the calculation leaks across boundaries.
- The first `LAG` and the last `LEAD` are null — supply a default or handle it.
- `LAST_VALUE` needs an explicit frame, or it stops at the current row.
- They step by **row**, not by time: gaps in the data need a generated calendar.
:::
