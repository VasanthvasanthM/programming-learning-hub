---
title: LEFT JOIN
description: Keeping every row of the left table whether or not it matches, why a filter in WHERE silently turns it back into an inner join, and the anti-join pattern.
kind: lesson
track: sql
block: D · Joins
order: 21
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-21
answer: A LEFT JOIN keeps every row of the left table and fills the right side with nulls where nothing matched. Putting a condition on the right table in WHERE removes those null rows and turns it back into an inner join.
faq:
  - question: What is the difference between ON and WHERE here?
    answer: Everything. ON decides which rows pair up; WHERE filters the result afterwards. A condition on the right table in WHERE deletes the unmatched rows the LEFT JOIN just preserved.
  - question: Why does COUNT(*) give 1 for rows with no match?
    answer: Because the unmatched row still exists, with nulls on the right. COUNT(*) counts it. COUNT(right_table.column) counts nulls as nothing, which is what you want.
  - question: Is LEFT JOIN slower than INNER JOIN?
    answer: Usually slightly, because the planner has fewer choices — it cannot drop the left table or reorder freely. The difference is rarely the problem.
  - question: What is an anti-join?
    answer: A LEFT JOIN followed by WHERE right.key IS NULL, which returns exactly the rows with no match. It is the standard way to find orphans.
---

```sql
SELECT
    c.name,
    o.id AS order_id
FROM customers AS c
LEFT JOIN orders AS o ON o.customer_id = c.id
ORDER BY c.id, o.id;
```

```output
name          | order_id
--------------+---------
Ana Silva     | 101
Ana Silva     | 102
Ana Silva     | 109
Ravi Kumar    | 103
Ravi Kumar    | 112
Lin Wei       | 104
Lin Wei       | 105
Lin Wei       | 106
Sam Okafor    | 107
Mia Johansson | 108
Tom Becker    | NULL
Yuki Tanaka   | 110
Yuki Tanaka   | 111
Omar Haddad   | NULL
(14 rows)
```

Fourteen rows: twelve orders plus **two customers with none**. Tom Becker and
Omar Haddad appear with `NULL` where an order would be.

An inner join would have dropped them silently. That difference is the whole
reason this join type exists.

:::syntax
```sql
FROM a
LEFT JOIN b ON a.id = b.a_id
```

Every row of `a` survives. Where `b` has no match, its columns come back `NULL`.
:::

:::warning
**The mistake that catches everyone:** a condition on the right table in `WHERE`
turns a `LEFT JOIN` back into an inner join, because `NULL = 'x'` is never true.
Put it in the `ON` clause instead.
:::

| After a left join | Use |
| --- | --- |
| Counting matches | `COUNT(b.id)`, **not** `COUNT(*)` |
| Summing matches | `COALESCE(SUM(b.amount), 0)` |
| Finding rows with **no** match | `WHERE b.id IS NULL` — the anti-join |

## The shape

```text
LEFT JOIN  =  INNER JOIN
           +  every unmatched left row, with nulls on the right
```

```sql setup
CREATE TABLE left_side  (id INTEGER, label TEXT);
CREATE TABLE right_side (id INTEGER, label TEXT);
INSERT INTO left_side  (id, label) VALUES (1, 'only left'), (2, 'both'), (3, 'both');
INSERT INTO right_side (id, label) VALUES (2, 'both'), (3, 'both'), (4, 'only right');
```

```sql
SELECT l.id AS left_id, r.id AS right_id, r.label AS right_label
FROM left_side AS l
LEFT JOIN right_side AS r ON r.id = l.id
ORDER BY l.id;
```

```output
left_id | right_id | right_label
--------+----------+------------
1       | NULL     | NULL
2       | 2        | both
3       | 3        | both
(3 rows)
```

Row `1` had no partner and survives with nulls. Row `4`, which exists only on
the right, does **not** appear — a left join preserves the left table only.

## The mistake: a filter in WHERE

This is the most common outer-join bug, and it is worth seeing twice.

```sql
SELECT c.name, o.id AS order_id, o.status
FROM customers AS c
LEFT JOIN orders AS o ON o.customer_id = c.id
WHERE o.status = 'shipped'
ORDER BY c.id, o.id;
```

```output
name        | order_id | status
------------+----------+--------
Ana Silva   | 101      | shipped
Ana Silva   | 102      | shipped
Ana Silva   | 109      | shipped
Ravi Kumar  | 112      | shipped
Lin Wei     | 104      | shipped
Lin Wei     | 106      | shipped
Sam Okafor  | 107      | shipped
Yuki Tanaka | 110      | shipped
(8 rows)
```

Tom Becker and Omar Haddad are gone. So is Mia Johansson, whose only order is
pending.

The `LEFT JOIN` did its job and produced rows with `o.status = NULL` for the
customers with no orders. Then `WHERE o.status = 'shipped'` tested those nulls,
got **unknown**, and discarded them. The query is now an inner join wearing a
`LEFT JOIN` keyword.

Put the condition in `ON` instead:

```sql
SELECT c.name, o.id AS order_id, o.status
FROM customers AS c
LEFT JOIN orders AS o ON o.customer_id = c.id AND o.status = 'shipped'
ORDER BY c.id, o.id;
```

```output
name          | order_id | status
--------------+----------+--------
Ana Silva     | 101      | shipped
Ana Silva     | 102      | shipped
Ana Silva     | 109      | shipped
Ravi Kumar    | 112      | shipped
Lin Wei       | 104      | shipped
Lin Wei       | 106      | shipped
Sam Okafor    | 107      | shipped
Mia Johansson | NULL     | NULL
Tom Becker    | NULL     | NULL
Yuki Tanaka   | 110      | shipped
Omar Haddad   | NULL     | NULL
(11 rows)
```

Every customer is back. The condition now decides **which rows pair up**
rather than which survive, so a customer with no shipped order gets a null
row instead of disappearing.

**The rule: a condition on the right table belongs in `ON`. A condition on
the left table belongs in `WHERE`.**

```sql
SELECT c.name, o.id AS order_id
FROM customers AS c
LEFT JOIN orders AS o ON o.customer_id = c.id
WHERE c.country IS NOT NULL
ORDER BY c.id, o.id
LIMIT 5;
```

```output
name       | order_id
-----------+---------
Ana Silva  | 101
Ana Silva  | 102
Ana Silva  | 109
Ravi Kumar | 103
Ravi Kumar | 112
(5 rows)
```

That `WHERE` is fine — it filters the **left** table, so it removes customers
rather than breaking the preservation.

## Counting after a LEFT JOIN

```sql
SELECT
    c.name,
    COUNT(*)    AS wrong,
    COUNT(o.id) AS right
FROM customers AS c
LEFT JOIN orders AS o ON o.customer_id = c.id
GROUP BY c.id, c.name
ORDER BY right, c.name;
```

```output
name          | wrong | right
--------------+-------+------
Omar Haddad   | 1     | 0
Tom Becker    | 1     | 0
Mia Johansson | 1     | 1
Sam Okafor    | 1     | 1
Ravi Kumar    | 2     | 2
Yuki Tanaka   | 2     | 2
Ana Silva     | 3     | 3
Lin Wei       | 3     | 3
(8 rows)
```

Tom Becker has **one row** in the join — himself, with nulls — so `COUNT(*)`
says `1` and `COUNT(o.id)` says `0`.

`COUNT(*)` counts rows; `COUNT(column)` skips nulls. After a left join you
almost always want the second. The same applies to `SUM`:

```sql
SELECT
    c.name,
    COALESCE(SUM(oi.quantity * oi.unit_price), 0) AS revenue
FROM customers    AS c
LEFT JOIN orders  AS o  ON o.customer_id = c.id
LEFT JOIN order_items AS oi ON oi.order_id = o.id
GROUP BY c.id, c.name
ORDER BY revenue DESC, c.name;
```

```output
name          | revenue
--------------+--------
Lin Wei       | 876.5
Ana Silva     | 754.25
Ravi Kumar    | 728.0
Yuki Tanaka   | 432.0
Sam Okafor    | 136.5
Mia Johansson | 110.0
Omar Haddad   | 0
Tom Becker    | 0
(8 rows)
```

`SUM` of nothing is null, so the `COALESCE` turns a customer with no orders
into `0` rather than a blank.

## The anti-join

```sql
SELECT c.id, c.name
FROM customers AS c
LEFT JOIN orders AS o ON o.customer_id = c.id
WHERE o.id IS NULL
ORDER BY c.id;
```

```output
id | name
---+------------
6  | Tom Becker
8  | Omar Haddad
(2 rows)
```

A deliberate use of the thing that breaks the previous example. `o.id IS NULL`
can only be true for a row that found no match, so the query returns exactly
the customers with no orders.

This is the standard way to find orphans, and it is worth recognising
instantly. Test a column that is **`NOT NULL` in the right table** — `o.id`,
the primary key — or the test is ambiguous between "no match" and "matched a
row whose value is null".

Three ways to write the same question:

```sql
SELECT name FROM customers AS c
WHERE NOT EXISTS (SELECT 1 FROM orders AS o WHERE o.customer_id = c.id)
ORDER BY name;
```

```output
name
-----------
Omar Haddad
Tom Becker
(2 rows)
```

```sql
SELECT name FROM customers
WHERE id NOT IN (SELECT customer_id FROM orders)
ORDER BY name;
```

```output
name
-----------
Omar Haddad
Tom Becker
(2 rows)
```

All three agree here. `NOT EXISTS` is the safest — the `NOT IN` version would
return nothing if `customer_id` were nullable, as the `IN` page shows.

## Chained left joins

```sql
SELECT
    c.name,
    o.id        AS order_id,
    p.name      AS product
FROM customers        AS c
LEFT JOIN orders      AS o  ON o.customer_id = c.id
LEFT JOIN order_items AS oi ON oi.order_id = o.id
LEFT JOIN products    AS p  ON p.id = oi.product_id
WHERE c.id IN (1, 6)
ORDER BY c.id, o.id, p.name;
```

```output
name       | order_id | product
-----------+----------+--------------
Ana Silva  | 101      | Desk lamp
Ana Silva  | 101      | Standing desk
Ana Silva  | 102      | Mouse
Ana Silva  | 109      | Monitor 27in
Ana Silva  | 109      | Monitor arm
Tom Becker | NULL     | NULL
(6 rows)
```

Once a chain starts with `LEFT JOIN`, **every later join must be `LEFT` too**.
An inner join further down would discard the null-padded rows the first one
created, undoing it from the far end — the same bug as the `WHERE` version,
harder to spot.

## Why it works

An inner join is a cross product filtered by `ON`. An outer join is that,
**plus a repair step**: any left row that produced no surviving pair is added
back once, with nulls in every right-hand column.

That two-step definition explains the `ON` / `WHERE` asymmetry exactly.
`ON` runs during the filtering step, so it changes which pairs survive and
therefore which left rows need repairing. `WHERE` runs **after** the repair,
on the finished result, so it can delete the repaired rows — and a condition
mentioning a right-hand column will, because those columns are null and every
comparison with null is unknown.

It also explains why the join is asymmetric when an inner join is not.
Swapping the tables of an inner join gives the same pairs; swapping them here
changes which side gets repaired, which is a different result. That is why
`LEFT` and `RIGHT` are different keywords rather than a matter of table order.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A right-table condition in `WHERE` | Silently becomes an inner join | Move it into `ON` |
| `COUNT(*)` after a left join | Unmatched rows count as 1 | `COUNT(b.id)` |
| `SUM` without `COALESCE` | `NULL` instead of `0` for empty groups | `COALESCE(SUM(x), 0)` |
| An inner join later in the chain | Undoes the preservation | Keep the chain all-left |
| Testing a nullable column for the anti-join | Misses real matches | Test the right table's **primary key** |

## Practice

<details><summary>Every product with its total shipped units, including products that have never shipped.</summary>

```sql
SELECT
    p.name,
    COALESCE(SUM(oi.quantity), 0) AS shipped_units
FROM products         AS p
LEFT JOIN order_items AS oi ON oi.product_id = p.id
LEFT JOIN orders      AS o  ON o.id = oi.order_id AND o.status = 'shipped'
GROUP BY p.id, p.name
ORDER BY shipped_units DESC, p.name;
```

```output
name            | shipped_units
----------------+--------------
Mouse           | 8
Desk lamp       | 5
Mechanical keys | 4
Monitor 27in    | 4
Monitor arm     | 3
Standing desk   | 3
(6 rows)
```

The status test is in the second `ON`, not in `WHERE`. Moving it to `WHERE`
would drop every product whose only orders were cancelled — and since
`SUM(oi.quantity)` sums the lines that survived, a product appearing with
`0` is a genuine finding rather than a missing row.

Note the subtlety in the result: a line can survive the first join and lose
its order in the second, so its quantity is still counted. Fixing that needs
the quantity to be conditional too — `SUM(CASE WHEN o.id IS NOT NULL THEN
oi.quantity ELSE 0 END)` — which is the kind of thing that only becomes
visible when you check the numbers against the data by hand.

</details>

:::keypoints
- A `LEFT JOIN` keeps every left row, filling the right side with nulls.
- A right-table filter in `WHERE` cancels that — it belongs in `ON`.
- `COUNT(*)` counts unmatched rows as one; count the joined key instead.
- `WHERE right.pk IS NULL` is the anti-join: rows with no match at all.
- One inner join later in a chain undoes every left join before it.
:::
