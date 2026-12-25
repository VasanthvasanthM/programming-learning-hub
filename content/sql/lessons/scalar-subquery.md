---
title: Scalar subqueries
description: A query used as a single value, where it is allowed, what happens when it returns more than one row, and the cost of running one per row.
kind: lesson
track: sql
block: E · Subqueries and CTEs
order: 27
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-21
answer: A scalar subquery returns exactly one row and one column, so it can be used anywhere a single value is allowed. Return more than one row and most databases raise an error — SQLite quietly takes the first, which is worse.
faq:
  - question: What happens if it returns no rows?
    answer: It evaluates to null. That is usually right, and it means any arithmetic using it becomes null too, so wrap it in COALESCE when a number is required.
  - question: What if it returns more than one row?
    answer: PostgreSQL and SQL Server raise an error. SQLite takes the first row with no warning, which can produce a silently wrong answer.
  - question: Can a scalar subquery go in WHERE?
    answer: Yes, on either side of a comparison. WHERE salary > (SELECT AVG(salary) FROM employees) is the classic form.
  - question: Is it slow?
    answer: In SELECT it runs once per output row unless the planner can decorrelate it. For one or two columns that is fine; for many, a join or a CTE does the work once.
---

```sql
SELECT
    name,
    salary,
    (SELECT ROUND(AVG(salary)) FROM employees) AS company_average
FROM employees
ORDER BY salary DESC
LIMIT 4;
```

```output
name           | salary | company_average
---------------+--------+----------------
Dana Reed      | 185000 | 110400.0
Mei Chen       | 140000 | 110400.0
Sara Lindqvist | 128000 | 110400.0
Paul Mensah    | 120000 | 110400.0
(4 rows)
```

The subquery returns one row with one column, so it can sit in the select
list like any other value. The same number appears on every row because the
subquery does not depend on the row.

A **scalar subquery** returns exactly one row and one column, so it can be used
anywhere a single value is allowed — in `SELECT`, in `WHERE`, inside a `CASE`.

| Rows returned | Result |
| --- | --- |
| Exactly one | That value |
| **None** | `NULL` — and the null then spreads |
| More than one | An **error** in most databases; SQLite silently takes the first |

:::warning
Only an aggregate or a primary-key lookup **guarantees** one row. SQLite will
not warn you when a subquery returns more.
:::

## Where a single value is allowed

```sql
SELECT name, salary
FROM employees
WHERE salary > (SELECT AVG(salary) FROM employees)
ORDER BY salary DESC;
```

```output
name           | salary
---------------+-------
Dana Reed      | 185000
Mei Chen       | 140000
Sara Lindqvist | 128000
Paul Mensah    | 120000
Arjun Nair     | 115000
(5 rows)
```

```sql
SELECT name, salary
FROM employees
ORDER BY ABS(salary - (SELECT AVG(salary) FROM employees))
LIMIT 3;
```

```output
name        | salary
------------+-------
Arjun Nair  | 115000
Paul Mensah | 120000
Tariq Aziz  | 98000
(3 rows)
```

`SELECT`, `WHERE`, `ORDER BY`, `HAVING`, inside a `CASE` — anywhere a literal
would be legal, a scalar subquery is legal.

Note the second query: the employees **closest to the average**, which needs
the average available as a value rather than as a group.

## No rows means null

```sql
SELECT
    (SELECT MAX(salary) FROM employees WHERE department = 'Engineering') AS engineering,
    (SELECT MAX(salary) FROM employees WHERE department = 'Marketing')   AS marketing,
    (SELECT MAX(salary) FROM employees WHERE department = 'Marketing') + 1000 AS unguarded,
    COALESCE((SELECT MAX(salary) FROM employees WHERE department = 'Marketing'), 0) AS guarded;
```

```output
engineering | marketing | unguarded | guarded
------------+-----------+-----------+--------
140000      | NULL      | NULL      | 0
(1 row)
```

There is no Marketing department, so that subquery produced **null** rather
than an error or a zero — and the arithmetic in the third column became null
with it.

## More than one row: a real hazard

```sql
SELECT
    name,
    (SELECT salary FROM employees WHERE department = 'Sales') AS sales_salary
FROM employees
WHERE id = 1;
```

```output
name      | sales_salary
----------+-------------
Dana Reed | 120000
(1 row)
```

Three people work in Sales, so that subquery returns three rows. **SQLite
took the first one and said nothing.**

PostgreSQL raises `more than one row returned by a subquery used as an
expression`. SQL Server raises `Subquery returned more than 1 value`. Both
are doing you a favour: the query as written has no single correct answer,
and SQLite's silence means a wrong number reaches the report.

Make the subquery provably single-valued — an aggregate, or a key lookup:

```sql
SELECT
    name,
    (SELECT MAX(salary) FROM employees WHERE department = 'Sales') AS top_sales_salary,
    (SELECT name FROM employees WHERE id = 1)                      AS by_primary_key
FROM employees
WHERE id = 2;
```

```output
name        | top_sales_salary | by_primary_key
------------+------------------+---------------
Paul Mensah | 120000           | Dana Reed
(1 row)
```

An aggregate always returns exactly one row. A lookup by primary key returns
at most one. Anything else needs checking.

## Correlated: one value per row

```sql
SELECT
    c.name,
    (SELECT COUNT(*)        FROM orders AS o WHERE o.customer_id = c.id) AS orders,
    (SELECT MAX(ordered_on) FROM orders AS o WHERE o.customer_id = c.id) AS last_order
FROM customers AS c
ORDER BY orders DESC, c.name;
```

```output
name          | orders | last_order
--------------+--------+-----------
Ana Silva     | 3      | 2024-09-28
Lin Wei       | 3      | 2024-07-14
Ravi Kumar    | 2      | 2024-12-15
Yuki Tanaka   | 2      | 2024-12-01
Mia Johansson | 1      | 2024-09-02
Sam Okafor    | 1      | 2024-07-30
Omar Haddad   | 0      | NULL
Tom Becker    | 0      | NULL
(8 rows)
```

Now the subqueries reference `c.id` from the outer query, so each row gets
its own answer. That is a **correlated** subquery, and it has its own page
next.

The convenience is real: no `GROUP BY`, no join, and customers with no orders
appear with `0` and `NULL` without any outer-join care.

## The cost

```sql
EXPLAIN QUERY PLAN
SELECT
    c.name,
    (SELECT COUNT(*) FROM orders AS o WHERE o.customer_id = c.id) AS orders
FROM customers AS c;
```

```output
id | parent | notused | detail
---+--------+---------+-----------------------------
2  | 0      | 0       | SCAN c
6  | 0      | 0       | CORRELATED SCALAR SUBQUERY 1
11 | 6      | 0       | SCAN o
(3 rows)
```

`CORRELATED SCALAR SUBQUERY` in the plan means it is evaluated per row of
`customers`. Eight rows, eight scans of `orders`.

On this data that is instant. With a million customers and no index on
`orders.customer_id` it is a million table scans, and the query never
finishes. The grouped-join form does one pass:

```sql
EXPLAIN QUERY PLAN
SELECT c.name, COUNT(o.id) AS orders
FROM customers AS c
LEFT JOIN orders AS o ON o.customer_id = c.id
GROUP BY c.id, c.name;
```

```output
id | parent | notused | detail
---+--------+---------+------------------------------------------------------------------
7  | 0      | 0       | SCAN c
11 | 0      | 0       | BLOOM FILTER ON o (customer_id=?)
20 | 0      | 0       | SEARCH o USING AUTOMATIC COVERING INDEX (customer_id=?) LEFT-JOIN
(3 rows)
```

**Two or three scalar subqueries on a small result: fine and clearer. Many
subqueries, or a large outer table: use a join or a CTE.**

## In a CASE

```sql
SELECT
    name,
    salary,
    CASE
        WHEN salary > (SELECT AVG(salary) FROM employees) THEN 'above average'
        WHEN salary = (SELECT AVG(salary) FROM employees) THEN 'exactly average'
        ELSE 'below average'
    END AS standing
FROM employees
ORDER BY salary DESC
LIMIT 5;
```

```output
name           | salary | standing
---------------+--------+--------------
Dana Reed      | 185000 | above average
Mei Chen       | 140000 | above average
Sara Lindqvist | 128000 | above average
Paul Mensah    | 120000 | above average
Arjun Nair     | 115000 | above average
(5 rows)
```

That repeats the same subquery twice, which a CTE would compute once —
another reason block E ends where it does.

## Why it works

SQL distinguishes three things a subquery can produce, and the rules follow
from which one you asked for.

A **scalar** subquery produces one value. It is legal wherever a value is
legal, because by the time the expression is evaluated it has collapsed to a
single datum — the parser does not care that it came from a query.

A **row** subquery produces one row of several columns, usable with row-value
comparisons. A **table** subquery produces many rows, usable in `FROM`, `IN`
or `EXISTS`.

Using a table subquery where a scalar was expected is a type error, which is
why the standard requires a diagnostic and why PostgreSQL and SQL Server
raise one. SQLite's permissiveness here is the same design philosophy that
lets it accept an ungrouped column in `GROUP BY`: it prefers to answer rather
than refuse. That is convenient while exploring and dangerous in anything
that ships.

The per-row cost comes from correlation rather than from subqueries as such.
An uncorrelated subquery references nothing from the outer query, so the
planner evaluates it once and reuses the value. A correlated one changes with
each outer row, so it must either be re-evaluated or **decorrelated** —
rewritten into a join — and whether a planner can do that depends on the
shape of the subquery.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Assuming a subquery returns one row | Error elsewhere; SQLite silently takes the first | Use an aggregate or a key lookup |
| Forgetting `COALESCE` on a nullable scalar | No rows gives null, which spreads through arithmetic | `COALESCE(..., 0)` |
| Repeating the same subquery | Computed more than once | Compute it once in a CTE |
| Many correlated scalars over a large table | One scan per row, per subquery | One join does the work once |
| Using one in `WHERE` when you need columns | A subquery returns a value, not a row to select from | A join |

## Practice

<details><summary>Show each product with its price, the average price, and how far above or below average it is.</summary>

```sql
SELECT
    name,
    price,
    ROUND((SELECT AVG(price) FROM products), 2)         AS average,
    ROUND(price - (SELECT AVG(price) FROM products), 2) AS difference
FROM products
ORDER BY difference DESC;
```

```output
name            | price | average | difference
----------------+-------+---------+-----------
Standing desk   | 320.0 | 136.46  | 183.54
Monitor 27in    | 240.0 | 136.46  | 103.54
Mechanical keys | 110.0 | 136.46  | -26.46
Monitor arm     | 75.25 | 136.46  | -61.21
Desk lamp       | 45.5  | 136.46  | -90.96
Mouse           | 28.0  | 136.46  | -108.46
(6 rows)
```

The subquery is uncorrelated — it does not mention the outer row — so the
planner evaluates it once even though it is written twice. That is the case
where repeating a subquery costs nothing but readability, and a CTE would
still read better.

</details>

:::keypoints
- A scalar subquery stands in for a single value, wherever one is allowed.
- No rows means `NULL`, not zero — wrap it in `COALESCE` when it feeds arithmetic.
- More than one row is an error in most databases and silent in SQLite.
- Only an aggregate or a key lookup guarantees exactly one row.
- Repeated or many correlated scalars should become a CTE or a join.
:::
