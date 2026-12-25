---
title: IN and NOT IN
description: Matching against a list or a subquery, why NOT IN returns nothing when a null is involved, and when EXISTS is the safer choice.
kind: lesson
track: sql
block: B · Filtering
order: 9
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-20
answer: IN tests whether a value matches anything in a list or subquery. NOT IN has a trap — if the list contains a single null, the result is empty, because "not equal to an unknown" can never be proven true.
faq:
  - question: Is IN faster than a chain of ORs?
    answer: They are usually planned identically. IN is shorter and easier to read, which is the real reason to prefer it.
  - question: Why does my NOT IN subquery return nothing?
    answer: Because the subquery produced a null. Add a WHERE col IS NOT NULL to the subquery, or use NOT EXISTS, which does not have the problem.
  - question: Is there a limit on how many values IN can take?
    answer: Yes, and it differs: SQLite defaults to around 32,000 terms, Oracle allows 1,000. Past a few hundred, join against a temporary table instead.
  - question: Does IN work with more than one column?
    answer: In SQLite, PostgreSQL and MySQL yes, using row values — WHERE (a, b) IN (SELECT x, y FROM t). SQL Server does not support it.
---

```sql
SELECT name, department
FROM employees
WHERE department IN ('Sales', 'Support')
ORDER BY department, name;
```

```output
name        | department
------------+-----------
Ines Costa  | Sales
Jon Alvarez | Sales
Paul Mensah | Sales
Leo Fischer | Support
Nia Mwangi  | Support
(5 rows)
```

`IN` is shorthand for a chain of `OR`s:

```sql
SELECT name, department
FROM employees
WHERE department = 'Sales' OR department = 'Support'
ORDER BY department, name;
```

```output
name        | department
------------+-----------
Ines Costa  | Sales
Jon Alvarez | Sales
Paul Mensah | Sales
Leo Fischer | Support
Nia Mwangi  | Support
(5 rows)
```

Identical. On three values `IN` is easier to read; on thirty it is the only
readable option.

:::syntax
```sql
WHERE column IN (1, 2, 3)
WHERE column IN (SELECT id FROM other)    -- exactly ONE column
```
:::

:::warning
**The most expensive null bug in SQL:** `NOT IN` against a subquery that can
return a null gives **zero rows** — no error, and the query looks right.

Because `x NOT IN (1, NULL)` means `x <> 1 AND x <> NULL`, and that second test
is `UNKNOWN`, so no row ever passes.
:::

| Instead of | Use |
| --- | --- |
| `NOT IN (SELECT nullable ...)` | `NOT EXISTS (...)` |
| | or `WHERE col IS NOT NULL` inside the subquery |
| A list of hundreds of literals | A table, and a join |

## IN with a subquery

```sql
SELECT name
FROM customers
WHERE id IN (SELECT customer_id FROM orders WHERE status = 'shipped')
ORDER BY name;
```

```output
name
-----------
Ana Silva
Lin Wei
Ravi Kumar
Sam Okafor
Yuki Tanaka
(5 rows)
```

The subquery produces a set of ids, and `IN` tests membership. This is one of
the most useful shapes in SQL: *the rows in this table that are mentioned by
that table*.

## NOT IN, and the trap

```sql
SELECT name
FROM customers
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

Two customers with no orders. That works because `orders.customer_id` is
declared `NOT NULL`.

Now the same shape against a column that **can** be null:

```sql
SELECT name
FROM employees
WHERE id NOT IN (SELECT manager_id FROM employees)
ORDER BY name;
```

```output
name
----
(0 rows)
```

**Zero rows.** There are certainly employees who manage nobody — Ines, Jon,
Arjun, Sara, Tariq and Leo all do — and the query found none of them.

The cause is Dana Reed's null `manager_id`. The list is
`(NULL, 1, 2, 2, 5, 5, 5, 1, 9)`, and `id NOT IN (...)` expands to:

```text
id <> NULL AND id <> 1 AND id <> 2 AND ...
```

`id <> NULL` is **unknown**, never true. One unknown in a chain of `AND`s
makes the whole chain unknown or false — never true — so no row can pass. The
query is not wrong, it is answering honestly: it cannot prove any employee is
absent from a list containing an unknown value.

## Three fixes

```sql
SELECT name
FROM employees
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

```sql
SELECT e.name
FROM employees AS e
WHERE NOT EXISTS (SELECT 1 FROM employees AS m WHERE m.manager_id = e.id)
ORDER BY e.name;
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
SELECT e.name
FROM employees AS e
LEFT JOIN employees AS m ON m.manager_id = e.id
WHERE m.id IS NULL
ORDER BY e.name;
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

All three give the same six people.

`NOT EXISTS` is the one to reach for. It has no null problem at all — it asks
whether a matching row exists, which is a yes-or-no question with no third
answer — and it can stop at the first match instead of building the whole
list.

**The habit worth forming: use `NOT EXISTS` instead of `NOT IN` with a
subquery.** `NOT IN` with a literal list you wrote yourself is fine, because
you know there is no null in it.

## IN does not have the problem

```sql
SELECT name
FROM employees
WHERE id IN (SELECT manager_id FROM employees)
ORDER BY name;
```

```output
name
-----------
Dana Reed
Mei Chen
Nia Mwangi
Paul Mensah
(4 rows)
```

`IN` only needs **one** true to succeed, so an unknown among the comparisons
does not block it. The asymmetry is the whole reason `NOT IN` surprises people
while `IN` does not.

## Row values

```sql
SELECT order_id, product_id, quantity
FROM order_items
WHERE (order_id, product_id) IN ((101, 1), (104, 3), (112, 4))
ORDER BY order_id;
```

```output
order_id | product_id | quantity
---------+------------+---------
101      | 1          | 1
104      | 3          | 1
112      | 4          | 1
(3 rows)
```

Matching on two columns at once. Supported by SQLite, PostgreSQL and MySQL;
SQL Server needs an `EXISTS` or a join instead.

## Why it works

`IN` and `NOT IN` are defined as expansions into `OR` and `AND` chains, and
every surprise follows directly from that definition plus three-valued logic.

`x IN (a, b, c)` becomes `x = a OR x = b OR x = c`. With `OR`, one **true**
wins regardless of any unknowns, so a null in the list is harmless unless
nothing else matches.

`x NOT IN (a, b, c)` becomes `x <> a AND x <> b AND x <> c`. With `AND`, one
**unknown** is fatal: the best the chain can produce is unknown, and `WHERE`
discards unknown. A single null in the list empties the entire result.

That is why the two operators behave so differently, and why `NOT EXISTS` —
which is a genuine two-valued test rather than a chain of comparisons — side-
steps the problem instead of working around it.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `NOT IN` against a nullable column | Zero rows, no error, query looks correct | `NOT EXISTS`, or exclude nulls in the subquery |
| A very long literal list | Planners handle it badly, and databases have limits | Put the values in a table and join |
| `IN` with a multi-column subquery | It must return exactly one column | One column, or row values |
| Assuming `IN` is slower than a join | Planners usually rewrite it into one | Measure before rewriting |

## Practice

<details><summary>Which products have never been ordered?</summary>

```sql
SELECT p.name
FROM products AS p
WHERE NOT EXISTS (SELECT 1 FROM order_items AS oi WHERE oi.product_id = p.id)
ORDER BY p.name;
```

```output
name
----
(0 rows)
```

No rows — every product in this catalogue has been ordered at least once.
`NOT EXISTS` was the right choice even though `order_items.product_id` is
`NOT NULL` and `NOT IN` would also have worked: the habit costs nothing and
survives the day somebody makes that column nullable.

</details>

:::keypoints
- `IN` is shorthand for a chain of `OR` equality tests.
- `NOT IN` with any null in the list matches **nothing** — the classic silent bug.
- `NOT EXISTS` is the null-safe replacement.
- `IN` itself does not have the problem; only the negation does.
- A subquery for `IN` must return exactly one column.
:::
