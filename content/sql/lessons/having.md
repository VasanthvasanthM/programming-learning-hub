---
title: HAVING — filtering groups
description: Filtering on an aggregate after grouping, why it cannot be done in WHERE, and the one case where HAVING works without a GROUP BY at all.
kind: lesson
track: sql
block: C · Aggregation
order: 16
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-20
answer: HAVING filters groups after they have been formed and aggregated, which is why it can test COUNT and SUM. WHERE filters rows before grouping and cannot see an aggregate at all.
faq:
  - question: Can HAVING reference a column that is not aggregated?
    answer: Only if that column is in the GROUP BY. Anything else has many values per group, exactly as in SELECT.
  - question: Can I use HAVING without GROUP BY?
    answer: Yes. With no GROUP BY the whole table is one group, so HAVING tests that single group and the query returns either one row or none.
  - question: Can I use a SELECT alias in HAVING?
    answer: In SQLite, MySQL and PostgreSQL usually yes; in SQL Server no. Repeat the aggregate expression if the query has to be portable.
  - question: Is HAVING slower than WHERE?
    answer: Only because it filters later, so more rows are grouped first. Push any condition that does not need an aggregate into WHERE.
---

```sql
SELECT department, COUNT(*) AS people
FROM employees
GROUP BY department
HAVING COUNT(*) > 2
ORDER BY people DESC;
```

```output
department  | people
------------+-------
Engineering | 4
Sales       | 3
(2 rows)
```

Four departments went into the grouping and two came out. `HAVING` tested
each group's `COUNT(*)` and discarded the ones that failed.

`HAVING` filters **groups**; `WHERE` filters **rows**. That is the whole
distinction.

| Clause | Runs | Can see |
| --- | --- | --- |
| `WHERE` | Before grouping | Columns, **not** aggregates |
| `GROUP BY` | — | — |
| `HAVING` | After grouping | Aggregates **and** columns |

:::warning
`HAVING COUNT(*) = 0` can never return anything. A group with no rows does not
exist, so there is nothing to filter. Use a `LEFT JOIN` and test for null.
:::

## Why WHERE cannot do this

```sql
SELECT department, COUNT(*) AS people
FROM employees
WHERE COUNT(*) > 2
GROUP BY department;
```

```output
Error: misuse of aggregate: COUNT()
```

The error is the explanation. When `WHERE` runs, the rows have not been
grouped yet — there is no group, so there is no count. `HAVING` runs after
`GROUP BY`, when each group exists and its aggregates have been computed.

```text
FROM      the rows
WHERE     filter ROWS            <- no aggregates available
GROUP BY  form the groups
HAVING    filter GROUPS          <- aggregates available
SELECT    compute the output
ORDER BY  sort
LIMIT     cut
```

## Both in one query

```sql
SELECT
    c.name,
    COUNT(*)                                   AS shipped_orders,
    ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue
FROM customers  AS c
JOIN orders     AS o  ON o.customer_id = c.id
JOIN order_items AS oi ON oi.order_id = o.id
WHERE o.status = 'shipped'
GROUP BY c.id, c.name
HAVING SUM(oi.quantity * oi.unit_price) > 300
ORDER BY revenue DESC;
```

```output
name      | shipped_orders | revenue
----------+----------------+--------
Ana Silva | 5              | 754.25
Lin Wei   | 4              | 636.5
(2 rows)
```

Two filters doing different jobs. `WHERE o.status = 'shipped'` removes rows
**before** grouping, so cancelled orders never reach the totals.
`HAVING SUM(...) > 300` removes customers **after** the totals exist.

Swapping them is not possible: the status test needs a row and the revenue
test needs a group.

## HAVING with no GROUP BY

```sql
SELECT COUNT(*) AS cancelled
FROM orders
WHERE status = 'cancelled'
HAVING COUNT(*) > 1;
```

```output
cancelled
---------
2
(1 row)
```

```sql
SELECT COUNT(*) AS cancelled
FROM orders
WHERE status = 'cancelled'
HAVING COUNT(*) > 10;
```

```output
cancelled
---------
(0 rows)
```

With no `GROUP BY` the whole table is a single group, so `HAVING` tests that
one group and the query returns either one row or none. The second query
returned **zero rows** — not a row containing zero.

That is occasionally useful as an existence check: *return a row only if
there are more than ten cancellations*.

## HAVING on a column, not an aggregate

```sql
SELECT department, COUNT(*) AS people
FROM employees
GROUP BY department
HAVING department <> 'Executive'
ORDER BY department;
```

```output
department  | people
------------+-------
Engineering | 4
Sales       | 3
Support     | 2
(3 rows)
```

Legal, because `department` is in the `GROUP BY`, and **wrong** as a habit.
It groups all four departments and then throws one away. Put it in `WHERE`
and the work is never done:

```sql
SELECT department, COUNT(*) AS people
FROM employees
WHERE department <> 'Executive'
GROUP BY department
ORDER BY department;
```

```output
department  | people
------------+-------
Engineering | 4
Sales       | 3
Support     | 2
(3 rows)
```

Same answer, less work. **A condition that does not mention an aggregate
belongs in `WHERE`.**

## Several conditions

```sql
SELECT
    p.category,
    COUNT(*)          AS lines,
    SUM(oi.quantity)  AS units,
    ROUND(AVG(oi.unit_price), 2) AS average_price
FROM order_items AS oi
JOIN products    AS p ON p.id = oi.product_id
GROUP BY p.category
HAVING COUNT(*) >= 4 AND AVG(oi.unit_price) < 150
ORDER BY p.category;
```

```output
category    | lines | units | average_price
------------+-------+-------+--------------
Peripherals | 7     | 12    | 63.14
(1 row)
```

`HAVING` takes the same boolean operators as `WHERE`, including `AND`, `OR`
and the parentheses advice that goes with them.

## An aggregate you did not select

```sql
SELECT c.name
FROM customers AS c
JOIN orders    AS o ON o.customer_id = c.id
GROUP BY c.id, c.name
HAVING COUNT(*) >= 3
ORDER BY c.name;
```

```output
name
---------
Ana Silva
Lin Wei
(2 rows)
```

`COUNT(*)` appears only in `HAVING`. That is allowed — `HAVING` is evaluated
before `SELECT`, so it can use aggregates the output never shows.

## Finding duplicates

This is the single most useful `HAVING` pattern, and the reason to learn it:

```sql
SELECT salary, COUNT(*) AS people
FROM employees
GROUP BY salary
HAVING COUNT(*) > 1
ORDER BY salary DESC;
```

```output
salary | people
-------+-------
92000  | 2
67000  | 2
(2 rows)
```

Group by the thing that should be unique, keep the groups with more than one
member. It works for duplicate emails, duplicate order numbers, duplicate
anything:

```sql
SELECT order_id, product_id, COUNT(*) AS rows
FROM order_items
GROUP BY order_id, product_id
HAVING COUNT(*) > 1;
```

```output
order_id | product_id | rows
---------+------------+-----
(0 rows)
```

No rows — which is the right answer, because `(order_id, product_id)` is the
primary key of that table and the database would not have allowed a
duplicate. Running this against a table you *think* is unique is a one-line
data-quality check.

## Why it works

`HAVING` exists because filtering happens twice in a grouped query, at two
different levels of meaning.

Before grouping, a row is a record and a filter asks *should this record take
part*. After grouping, a row is a summary of many records and a filter asks
*is this summary interesting*. Those are different questions about different
things, so SQL gives them different clauses rather than overloading one.

The ordering is forced rather than chosen. An aggregate cannot be evaluated
until its group exists, and a group cannot be formed until the rows going
into it are known. So `WHERE` must come first, `GROUP BY` second, `HAVING`
third — and no amount of syntax could rearrange that.

It also explains the performance advice. Every row `WHERE` removes is a row
that is never sorted, never hashed and never added to a total. Moving a
condition from `HAVING` to `WHERE` does not change the answer when the
condition does not mention an aggregate; it only changes how much work was
wasted producing groups you then discarded.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| An aggregate in `WHERE` | It is not available there | `HAVING` |
| A plain column condition in `HAVING` | Correct, and wasteful — the rows were grouped first | `WHERE` |
| Expecting `HAVING COUNT(*) = 0` | A group with no rows does not exist | `LEFT JOIN` and test for null |
| Relying on a `SELECT` alias in `HAVING` | Works in SQLite, MySQL and PostgreSQL; not SQL Server | Repeat the expression |
| Forgetting `HAVING` sees only surviving rows | `WHERE` has already removed some | The counts describe what survived |

## Practice

<details><summary>Which customers have placed more than one order that was not cancelled?</summary>

```sql
SELECT
    c.name,
    COUNT(*) AS live_orders
FROM customers AS c
JOIN orders    AS o ON o.customer_id = c.id
WHERE o.status <> 'cancelled'
GROUP BY c.id, c.name
HAVING COUNT(*) > 1
ORDER BY live_orders DESC, c.name;
```

```output
name      | live_orders
----------+------------
Ana Silva | 3
Lin Wei   | 3
(2 rows)
```

The status test is in `WHERE` because it is about a row; the count test is in
`HAVING` because it is about a group. Put the status test in `HAVING` and
cancelled orders would be counted before being filtered, giving a different
and wrong answer.

</details>

:::keypoints
- `WHERE` filters rows before grouping; `HAVING` filters groups after.
- An aggregate can only be tested in `HAVING`.
- A plain column test belongs in `WHERE` — putting it in `HAVING` costs work.
- `HAVING COUNT(*) = 0` is unanswerable; absent groups need a `LEFT JOIN`.
- `HAVING` without `GROUP BY` treats the whole result as one group.
:::
