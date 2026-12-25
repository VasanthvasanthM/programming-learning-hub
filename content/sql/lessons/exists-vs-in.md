---
title: EXISTS vs IN
description: Two ways to test membership, the null asymmetry that makes one of them dangerous, what the plans look like, and a rule that fits in one line.
kind: lesson
track: sql
block: E · Subqueries and CTEs
order: 30
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-21
answer: For the positive test they are equivalent and plan the same. For the negative test they are not — NOT IN returns nothing when the subquery contains a null, and NOT EXISTS is unaffected. Default to EXISTS.
faq:
  - question: Is EXISTS faster than IN?
    answer: Not reliably. Both are rewritten into semijoins by modern planners. EXISTS can stop at the first match, which matters when a subquery would otherwise build a large list.
  - question: Does SELECT 1 versus SELECT * matter inside EXISTS?
    answer: No. The column list is never evaluated, so both are identical. SELECT 1 is the convention because it says so.
  - question: When is IN clearly better?
    answer: With a literal list you wrote yourself — status IN ('shipped', 'pending') — where there is no subquery and no null to worry about.
  - question: Can EXISTS test more than one column?
    answer: Yes, with extra conditions in its WHERE. IN needs row values for that, which SQL Server does not support.
---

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

Identical. For the **positive** test, pick whichever reads better — and `IN`
usually does.

| | `IN` | `EXISTS` |
| --- | --- | --- |
| Tests | Membership in a value list | Whether a correlated query finds a row |
| Columns | One (unless row values) | **Any number** |
| Nulls in the positive test | Harmless | Harmless |
| Nulls in the **negative** test | `NOT IN` returns **nothing** | `NOT EXISTS` is safe |
| Performance | Both become semijoins — check the plan | Same |

:::warning
The asymmetry is the whole lesson: `IN` and `EXISTS` behave alike, but `NOT IN`
and `NOT EXISTS` do not. The null has to be in the **subquery** to trigger it.
:::

## The negative test is not symmetric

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

Six against zero, on the same data and the same question.

One null `manager_id` is enough. `id NOT IN (…)` expands to a chain of
`id <> …` joined by `AND`, and `id <> NULL` is unknown, so the chain can
never be true. `NOT EXISTS` asks a yes-or-no question about whether a row
exists and has no third answer to be poisoned by.

**This is the whole reason to prefer `EXISTS`.** Not speed — correctness, on
a failure mode that produces an empty result rather than an error.

## The null has to be in the SUBQUERY

```sql
SELECT COUNT(*) AS customers_without_orders
FROM customers
WHERE id NOT IN (SELECT customer_id FROM orders);
```

```output
customers_without_orders
------------------------
2
(1 row)
```

That works, because `orders.customer_id` is declared `NOT NULL`. `NOT IN` is
safe exactly when you can prove the subquery produces no nulls — and that
proof stops holding the day somebody makes the column nullable, with no
query change to review.

```sql
SELECT COUNT(*) AS still_correct
FROM customers AS c
WHERE NOT EXISTS (SELECT 1 FROM orders AS o WHERE o.customer_id = c.id);
```

```output
still_correct
-------------
2
(1 row)
```

`NOT EXISTS` needs no such proof and cannot be invalidated by a schema
change.

## Fixing NOT IN, if you must

```sql
SELECT name FROM employees
WHERE id NOT IN (SELECT manager_id FROM employees WHERE manager_id IS NOT NULL)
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

Correct, and it depends on a reader noticing the guard. Every future edit to
that subquery has to preserve it.

## The plans

```sql
EXPLAIN QUERY PLAN
SELECT name FROM customers AS c
WHERE EXISTS (SELECT 1 FROM orders AS o WHERE o.customer_id = c.id);
```

```output
id | parent | notused | detail
---+--------+---------+-----------------------------
2  | 0      | 0       | SCAN c
5  | 0      | 0       | CORRELATED SCALAR SUBQUERY 1
9  | 5      | 0       | SCAN o
(3 rows)
```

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

Different strategies for the same question. `EXISTS` ran as a correlated
subquery; `IN` built a list once. Neither is universally better, and both are
far from "run the subquery per row and compare".

On a large subquery the difference can matter in either direction: `IN` pays
to materialise the whole list, `EXISTS` pays per outer row but stops at the
first match. Measure rather than assume.

## EXISTS can test several columns

```sql
SELECT o.id, o.status
FROM orders AS o
WHERE EXISTS (
    SELECT 1 FROM order_items AS oi
    WHERE oi.order_id = o.id
      AND oi.quantity >= 3
)
ORDER BY o.id;
```

```output
id  | status
----+--------
107 | shipped
110 | shipped
(2 rows)
```

The condition lives in the subquery's `WHERE`, so any number of columns and
any complexity is available. `IN` compares one value — or a row value, which
SQLite, PostgreSQL and MySQL support and SQL Server does not.

## Where IN is simply right

```sql
SELECT id, status FROM orders
WHERE status IN ('pending', 'cancelled')
ORDER BY id;
```

```output
id  | status
----+----------
103 | cancelled
105 | pending
108 | pending
111 | cancelled
(4 rows)
```

A literal list has no subquery, no null risk and no correlation. `IN` is
shorter and clearer than three `OR`s or an `EXISTS`, and this is most of its
real-world use.

## Why it works

Both forms express a **semijoin**: return each left row that has at least one
partner, without duplicating it and without taking columns from the right.
That is why the positive forms are interchangeable, and why planners
implement either as a hash probe, an index lookup or a sorted merge
depending on cost.

The asymmetry appears in the negative case because the two are negations of
**different** things.

`NOT EXISTS` negates an existence test: *there is no matching row*. That is a
two-valued proposition — a row either exists or it does not — so three-valued
logic never enters.

`NOT IN` negates a comparison chain: *this value differs from every element*.
That is a conjunction of comparisons, and a comparison with null yields
unknown, and a conjunction containing unknown can never be true. The result
is not a bug in `NOT IN`; it is the honest answer to a question that cannot
be settled — SQL genuinely cannot prove your value is absent from a set
containing an unknown.

The practical conclusion is that `NOT EXISTS` asks the question you actually
meant, and `NOT IN` asks a subtly different one that happens to agree
whenever no nulls are present.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `NOT IN` with a nullable subquery | Empty result, no error | `NOT EXISTS` |
| Assuming `EXISTS` is always faster | Both become semijoins | Check the plan |
| `COUNT(*) > 0` instead of `EXISTS` | Counts every match when one would do | `EXISTS` |
| `IN` for a multi-column match | Needs row values, unsupported on SQL Server | `EXISTS` |
| `DISTINCT` inside an `EXISTS` subquery | Pointless work — the column list is never evaluated | `SELECT 1` |

## The rule

```text
literal list you wrote          ->  IN
positive membership test        ->  IN or EXISTS, whichever reads better
NEGATIVE membership test        ->  NOT EXISTS, always
multi-column condition          ->  EXISTS
need columns from the other table -> a JOIN, not either of these
```

## Practice

<details><summary>Which customers have never ordered anything from the Displays category?</summary>

```sql
SELECT c.name
FROM customers AS c
WHERE NOT EXISTS (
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
-------------
Mia Johansson
Omar Haddad
Sam Okafor
Tom Becker
Yuki Tanaka
(5 rows)
```

Five customers, including the two with no orders at all — which is correct
and worth checking, because a reader could reasonably expect them either way.
`NOT EXISTS` includes them because no matching row exists for them, which is
the question as asked.

</details>

:::keypoints
- For the positive test, `IN` and `EXISTS` are equivalent — pick what reads better.
- For the negative test they are **not**: use `NOT EXISTS`, always.
- `EXISTS` can match on several columns; `IN` needs row values for that.
- The subquery's column list is never evaluated, so `SELECT 1` is conventional.
- Neither is inherently faster; the plan decides.
:::
