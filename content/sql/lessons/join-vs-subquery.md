---
title: Join vs subquery
description: Four ways to ask the same question, which the planner treats identically, which duplicates rows, and the one case where a subquery is genuinely faster.
kind: lesson
track: sql
block: D · Joins
order: 26
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-21
answer: A join and an IN subquery usually produce the same plan, so choose on readability. The real difference is duplicates — a join multiplies rows when the other side matches more than once, and EXISTS never does.
faq:
  - question: Which is faster?
    answer: Usually neither. Modern planners rewrite IN and EXISTS subqueries into joins and pick the same strategy. Measure before rewriting for speed.
  - question: When is a join wrong?
    answer: When you only want to test that a match exists. A join to a one-to-many table duplicates the left rows; EXISTS stops at the first match and cannot.
  - question: Is a correlated subquery always slow?
    answer: No, but it can be. It runs conceptually once per outer row; planners often decorrelate it into a join, and when they cannot, it is linear in the outer table.
  - question: What about a subquery in SELECT?
    answer: Fine for one scalar value per row, and a common cause of slow queries when it is doing work a join could do once.
---

Four ways to ask *which customers have placed an order*.

```sql
SELECT DISTINCT c.name
FROM customers AS c
JOIN orders    AS o ON o.customer_id = c.id
ORDER BY c.name;
```

```output
name
-------------
Ana Silva
Lin Wei
Mia Johansson
Ravi Kumar
Sam Okafor
Yuki Tanaka
(6 rows)
```

```sql
SELECT name FROM customers
WHERE id IN (SELECT customer_id FROM orders)
ORDER BY name;
```

```output
name
-------------
Ana Silva
Lin Wei
Mia Johansson
Ravi Kumar
Sam Okafor
Yuki Tanaka
(6 rows)
```

```sql
SELECT name FROM customers AS c
WHERE EXISTS (SELECT 1 FROM orders AS o WHERE o.customer_id = c.id)
ORDER BY name;
```

```output
name
-------------
Ana Silva
Lin Wei
Mia Johansson
Ravi Kumar
Sam Okafor
Yuki Tanaka
(6 rows)
```

```sql
SELECT c.name
FROM customers AS c
WHERE (SELECT COUNT(*) FROM orders AS o WHERE o.customer_id = c.id) > 0
ORDER BY c.name;
```

```output
name
-------------
Ana Silva
Lin Wei
Mia Johansson
Ravi Kumar
Sam Okafor
Yuki Tanaka
(6 rows)
```

Same six customers. The differences are in what happens when you change the
question slightly.

**Which to reach for**

| The question | Use |
| --- | --- |
| "Does a related row exist?" | `EXISTS` |
| "Does **no** related row exist?" | `NOT EXISTS` |
| "I need columns from the other table" | A **join** |
| "One value per outer row" | A scalar subquery, or a join to an aggregate |
| "An aggregate of the other table" | Aggregate first, then join |

:::tip
Needing `DISTINCT` to repair a join is the tell: the question was existence, and
`EXISTS` was the right tool.
:::

## The join needs DISTINCT, and that is the tell

```sql
SELECT c.name
FROM customers AS c
JOIN orders    AS o ON o.customer_id = c.id
ORDER BY c.name;
```

```output
name
-------------
Ana Silva
Ana Silva
Ana Silva
Lin Wei
Lin Wei
Lin Wei
Mia Johansson
Ravi Kumar
Ravi Kumar
Sam Okafor
Yuki Tanaka
Yuki Tanaka
(12 rows)
```

Twelve rows for six customers, because the join produces one row per order.
The `DISTINCT` in the first query was not decoration — it was repairing
damage the join caused.

`EXISTS` has no such problem. It is a **test**, not a combination: it asks
whether at least one matching row exists and stops there. No row is ever
duplicated, so no `DISTINCT` is needed and none can be forgotten.

That is the strongest practical argument for `EXISTS` over a join when you
are only checking for existence.

## What the planner actually does

```sql
EXPLAIN QUERY PLAN
SELECT name FROM customers WHERE id IN (SELECT customer_id FROM orders);
```

```output
id | parent | notused | detail
---+--------+---------+-----------------------------------------------------
2  | 0      | 0       | SEARCH customers USING INTEGER PRIMARY KEY (rowid=?)
6  | 0      | 0       | LIST SUBQUERY 1
8  | 6      | 0       | SCAN orders
(3 rows)
```

```sql
EXPLAIN QUERY PLAN
SELECT DISTINCT c.name FROM customers AS c JOIN orders AS o ON o.customer_id = c.id;
```

```output
id | parent | notused | detail
---+--------+---------+---------------------------------------------
4  | 0      | 0       | SCAN o
6  | 0      | 0       | SEARCH c USING INTEGER PRIMARY KEY (rowid=?)
15 | 0      | 0       | USE TEMP B-TREE FOR DISTINCT
(3 rows)
```

Read the `detail` column of each, because they say something more specific
than the usual advice does.

The `IN` version shows `LIST SUBQUERY 1` with a single `SCAN orders` beneath
it. The subquery was evaluated **once**, into a list, and `customers` was
then searched by primary key. It was not re-run per row.

The join version scans `orders`, searches `customers` by primary key — and
then adds `USE TEMP B-TREE FOR DISTINCT`, a whole extra sorting structure
built solely to remove the duplicates the join created.

So on this query the subquery is doing *less* work than the join, which is
the opposite of the folklore. "Joins are faster than subqueries" was true of
planners decades ago and is not a rule you can apply today for `IN` and
`EXISTS`. Read the plan instead; it is one line to ask for.

## Where they genuinely differ: aggregates

```sql
SELECT
    c.name,
    COUNT(o.id) AS orders
FROM customers AS c
LEFT JOIN orders AS o ON o.customer_id = c.id
GROUP BY c.id, c.name
ORDER BY orders DESC, c.name;
```

```output
name          | orders
--------------+-------
Ana Silva     | 3
Lin Wei       | 3
Ravi Kumar    | 2
Yuki Tanaka   | 2
Mia Johansson | 1
Sam Okafor    | 1
Omar Haddad   | 0
Tom Becker    | 0
(8 rows)
```

```sql
SELECT
    c.name,
    (SELECT COUNT(*) FROM orders AS o WHERE o.customer_id = c.id) AS orders
FROM customers AS c
ORDER BY orders DESC, c.name;
```

```output
name          | orders
--------------+-------
Ana Silva     | 3
Lin Wei       | 3
Ravi Kumar    | 2
Yuki Tanaka   | 2
Mia Johansson | 1
Sam Okafor    | 1
Omar Haddad   | 0
Tom Becker    | 0
(8 rows)
```

Identical results, and the second needs no `GROUP BY` at all.

The scalar-subquery form is often clearer when you want **several unrelated
counts**, because each one is independent:

```sql
SELECT
    c.name,
    (SELECT COUNT(*) FROM orders AS o WHERE o.customer_id = c.id) AS orders,
    (SELECT COUNT(*) FROM orders AS o WHERE o.customer_id = c.id AND o.status = 'cancelled') AS cancelled,
    (SELECT MAX(o.ordered_on) FROM orders AS o WHERE o.customer_id = c.id) AS last_order
FROM customers AS c
ORDER BY orders DESC, c.name;
```

```output
name          | orders | cancelled | last_order
--------------+--------+-----------+-----------
Ana Silva     | 3      | 0         | 2024-09-28
Lin Wei       | 3      | 0         | 2024-07-14
Ravi Kumar    | 2      | 1         | 2024-12-15
Yuki Tanaka   | 2      | 1         | 2024-12-01
Mia Johansson | 1      | 0         | 2024-09-02
Sam Okafor    | 1      | 0         | 2024-07-30
Omar Haddad   | 0      | 0         | NULL
Tom Becker    | 0      | 0         | NULL
(8 rows)
```

Doing that with joins means either three left joins with careful conditional
aggregates, or the fan-out trap from the previous page. Here each subquery
answers its own question and nothing can multiply.

The cost is that each one is a separate lookup per row. On eight customers
that is nothing; on eight million, three subqueries is three times the work
of one well-written grouped join.

## The one case where a join is clearly right

When you need **columns from both tables**, a join is the only sensible
answer.

```sql
SELECT
    o.id        AS order_id,
    o.ordered_on,
    c.name      AS customer,
    c.country
FROM orders    AS o
JOIN customers AS c ON c.id = o.customer_id
WHERE o.status = 'pending'
ORDER BY o.id;
```

```output
order_id | ordered_on | customer      | country
---------+------------+---------------+----------
105      | 2024-05-06 | Lin Wei       | Singapore
108      | 2024-09-02 | Mia Johansson | Sweden
(2 rows)
```

A subquery returns values, not rows of another table. Fetching four columns
from `customers` would mean four scalar subqueries, each repeating the same
lookup.

**The rule: joining to get columns, `EXISTS` to test a condition.**

## NOT EXISTS beats NOT IN

```sql
SELECT name FROM employees AS e
WHERE NOT EXISTS (SELECT 1 FROM employees AS m WHERE m.manager_id = e.id)
ORDER BY name;
```

```output
name
--------------
Arjun Nair
Ines Costa
Jon Alvarez
Leo Fischer
Sara Lindqvist
Tariq Aziz
(6 rows)
```

```sql
SELECT name FROM employees
WHERE id NOT IN (SELECT manager_id FROM employees)
ORDER BY name;
```

```output
name
----
(0 rows)
```

Six against zero. The `NOT IN` version is defeated by the single null
`manager_id`, as the `IN` page showed.

This asymmetry is the strongest reason to default to `EXISTS`: it is immune
to a class of bug that `NOT IN` walks straight into, and it costs nothing.

## A subquery in FROM

```sql
SELECT
    busy.name,
    busy.orders
FROM (
    SELECT c.name, COUNT(*) AS orders
    FROM customers AS c
    JOIN orders    AS o ON o.customer_id = c.id
    GROUP BY c.id, c.name
) AS busy
WHERE busy.orders >= 2
ORDER BY busy.orders DESC, busy.name;
```

```output
name        | orders
------------+-------
Ana Silva   | 3
Lin Wei     | 3
Ravi Kumar  | 2
Yuki Tanaka | 2
(4 rows)
```

A derived table: a query used where a table would be. It is how you filter on
an aggregate without `HAVING`, and how you control the order operations
happen in.

A CTE says the same thing more readably, and block E is about those:

```sql
WITH busy AS (
    SELECT c.name, COUNT(*) AS orders
    FROM customers AS c
    JOIN orders    AS o ON o.customer_id = c.id
    GROUP BY c.id, c.name
)
SELECT name, orders FROM busy WHERE orders >= 2 ORDER BY orders DESC, name;
```

```output
name        | orders
------------+-------
Ana Silva   | 3
Lin Wei     | 3
Ravi Kumar  | 2
Yuki Tanaka | 2
(4 rows)
```

## Why it works

A join and an `IN` subquery are different *syntax* for closely related
relational operations, and a planner works on the operations rather than the
syntax.

`x IN (SELECT y FROM t)` is a **semijoin**: return each left row that has at
least one partner, without duplicating it and without taking any columns from
the right side. `EXISTS` is the same operation written another way. A planner
recognises both, and can implement a semijoin as a join followed by
de-duplication, or as a hash probe that stops at the first match — whichever
is cheaper.

An explicit `JOIN` asks for something strictly larger: the full set of pairs,
with columns from both sides. The duplicates are not a flaw in the
translation, they are what you asked for. Adding `DISTINCT` tells the planner
to throw them away again, which is why the join-plus-`DISTINCT` form is the
one most likely to do extra work.

So the choice is about **what you want back**, not about speed:

```text
need columns from both tables      -> JOIN
need to test that a match exists   -> EXISTS
need one computed value per row    -> scalar subquery
need to filter on an aggregate     -> GROUP BY + HAVING, or a CTE
```

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `DISTINCT` to repair a join | Hides that the question was existence | `EXISTS` |
| `NOT IN` with a nullable subquery | Returns nothing | `NOT EXISTS` |
| Assuming subqueries are slower | Planners usually rewrite them into joins | Check the plan before rewriting |
| A scalar subquery per row doing joinable work | Fine for a few, expensive for many rows | One join |
| Repeating the same subquery | The same work, several times | Compute it once in a CTE |

## Practice

<details><summary>Which customers have ordered something from the Displays category?</summary>

```sql
SELECT c.name
FROM customers AS c
WHERE EXISTS (
    SELECT 1
    FROM orders      AS o
    JOIN order_items AS oi ON oi.order_id = o.id
    JOIN products    AS p  ON p.id = oi.product_id
    WHERE o.customer_id = c.id
      AND p.category = 'Displays'
)
ORDER BY c.name;
```

```output
name
----------
Ana Silva
Lin Wei
Ravi Kumar
(3 rows)
```

`EXISTS` with a three-table subquery inside it. The join version would need
`DISTINCT`, because a customer who bought two displays would otherwise appear
twice — and the `DISTINCT` would then have to de-duplicate a result that the
join went to the trouble of producing.

</details>

:::keypoints
- A join multiplies rows; `EXISTS` filters them — that is the real difference.
- If you need the other table's **columns**, only a join will do.
- `DISTINCT` after a join usually means `EXISTS` was wanted.
- `NOT EXISTS` is the only null-safe negative test.
- Planners rewrite between these forms, so read the plan before rewriting for speed.
:::
