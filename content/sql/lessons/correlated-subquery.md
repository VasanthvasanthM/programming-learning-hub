---
title: Correlated subqueries
description: A subquery that references the outer row, how to spot one in a query plan, the per-row cost, and the three patterns worth knowing it for.
kind: lesson
track: sql
block: E · Subqueries and CTEs
order: 29
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-21
answer: A correlated subquery mentions a column from the outer query, so it asks a different question for every outer row. That makes it expressive and potentially linear in the outer table — the plan tells you which.
faq:
  - question: How do I tell if a subquery is correlated?
    answer: Look for a reference to an outer table inside it. If removing the outer query would leave an unrunnable fragment, it is correlated.
  - question: Is it always slow?
    answer: No. Planners often decorrelate it into a join. When they cannot — because of LIMIT, a window function or an unusual shape — it runs once per outer row.
  - question: How do I rewrite one as a join?
    answer: Aggregate the inner query by the correlating column into a derived table or CTE, then join that. The per-row work becomes one pass.
  - question: What is it genuinely best at?
    answer: Row-by-row questions a join cannot express directly — the latest related row, a running comparison against the row's own group, and existence tests.
---

```sql
SELECT
    name,
    department,
    salary,
    (SELECT ROUND(AVG(salary))
     FROM employees AS peers
     WHERE peers.department = e.department) AS department_average
FROM employees AS e
ORDER BY department, salary DESC;
```

```output
name           | department  | salary | department_average
---------------+-------------+--------+-------------------
Mei Chen       | Engineering | 140000 | 120250.0
Sara Lindqvist | Engineering | 128000 | 120250.0
Arjun Nair     | Engineering | 115000 | 120250.0
Tariq Aziz     | Engineering | 98000  | 120250.0
Dana Reed      | Executive   | 185000 | 185000.0
Paul Mensah    | Sales       | 120000 | 101333.0
Ines Costa     | Sales       | 92000  | 101333.0
Jon Alvarez    | Sales       | 92000  | 101333.0
Nia Mwangi     | Support     | 67000  | 67000.0
Leo Fischer    | Support     | 67000  | 67000.0
(10 rows)
```

The subquery mentions `e.department` — a column of the **outer** row. It
cannot run on its own, and it produces a different answer for each row.

That is the whole definition: a subquery is correlated when it references the
query containing it.

A subquery is **correlated** when it references a column from the outer query.
That makes it run once per outer row, conceptually.

| How to spot one | |
| --- | --- |
| In the SQL | The subquery names an outer alias |
| In the plan | A `CORRELATED SCALAR SUBQUERY`, or a repeated scan |

**The three patterns**

| Pattern | Better written as |
| --- | --- |
| [The latest related row](#pattern-1-the-latest-related-row) | A window function |
| [Comparing a row to its group](#pattern-2-comparing-a-row-to-its-group) | A window function |
| [Existence](#pattern-3-existence) | `EXISTS` — already optimal |

## Spotting one

```sql
SELECT name FROM employees
WHERE salary > (SELECT AVG(salary) FROM employees);
```

```output
name
--------------
Dana Reed
Paul Mensah
Mei Chen
Arjun Nair
Sara Lindqvist
(5 rows)
```

Uncorrelated. The inner query is a complete, runnable statement; the planner
evaluates it once.

```sql
SELECT name FROM employees AS e
WHERE salary > (SELECT AVG(salary) FROM employees AS p WHERE p.department = e.department)
ORDER BY name;
```

```output
name
--------------
Mei Chen
Paul Mensah
Sara Lindqvist
(3 rows)
```

Correlated, and a different question: *above the average of your own
department* rather than *above the company average*. Five people beat the
company average; only three beat their own department's.

The two who drop out are worth naming. **Arjun Nair** earns 115,000 — above
the company's 110,400 and below Engineering's 120,250, because he sits in
the best-paid team. And **Dana Reed**, the highest earner in the company, is
excluded because she is the only person in Executive: her salary *is* her
department's average, and the test is strictly greater than.

The test is mechanical: cut the subquery out and try to run it. If it fails
because a name is undefined, it was correlated.

## The plan says so

```sql
EXPLAIN QUERY PLAN
SELECT name,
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

`CORRELATED SCALAR SUBQUERY` is SQLite telling you it will run that per row.
Compare with the uncorrelated version:

```sql
EXPLAIN QUERY PLAN
SELECT name, (SELECT COUNT(*) FROM orders) AS all_orders
FROM customers;
```

```output
id | parent | notused | detail
---+--------+---------+------------------
2  | 0      | 0       | SCAN customers
7  | 0      | 0       | SCALAR SUBQUERY 1
13 | 7      | 0       | SCAN orders
(3 rows)
```

`SCALAR SUBQUERY` with no `CORRELATED` — computed once and reused.

## Pattern 1 · the latest related row

This is the one correlated subqueries are genuinely best at.

```sql
SELECT
    c.name,
    (SELECT o.ordered_on
     FROM orders AS o
     WHERE o.customer_id = c.id
     ORDER BY o.ordered_on DESC, o.id DESC
     LIMIT 1) AS last_order_date,
    (SELECT o.status
     FROM orders AS o
     WHERE o.customer_id = c.id
     ORDER BY o.ordered_on DESC, o.id DESC
     LIMIT 1) AS last_order_status
FROM customers AS c
ORDER BY c.name;
```

```output
name          | last_order_date | last_order_status
--------------+-----------------+------------------
Ana Silva     | 2024-09-28      | shipped
Lin Wei       | 2024-07-14      | shipped
Mia Johansson | 2024-09-02      | pending
Omar Haddad   | NULL            | NULL
Ravi Kumar    | 2024-12-15      | shipped
Sam Okafor    | 2024-07-30      | shipped
Tom Becker    | NULL            | NULL
Yuki Tanaka   | 2024-12-01      | cancelled
(8 rows)
```

A plain `MAX(ordered_on)` gives the date but not the **status of that row**.
Getting both from a join needs either a window function or a self join
against the maximum — the correlated form says what it means directly.

Note the cost: two subqueries, each doing the same sort. A window function
does it once:

```sql
SELECT name, ordered_on AS last_order_date, status AS last_order_status
FROM (
    SELECT
        c.name,
        o.ordered_on,
        o.status,
        ROW_NUMBER() OVER (PARTITION BY c.id ORDER BY o.ordered_on DESC, o.id DESC) AS rn
    FROM customers AS c
    LEFT JOIN orders AS o ON o.customer_id = c.id
)
WHERE rn = 1
ORDER BY name;
```

```output
name          | last_order_date | last_order_status
--------------+-----------------+------------------
Ana Silva     | 2024-09-28      | shipped
Lin Wei       | 2024-07-14      | shipped
Mia Johansson | 2024-09-02      | pending
Omar Haddad   | NULL            | NULL
Ravi Kumar    | 2024-12-15      | shipped
Sam Okafor    | 2024-07-30      | shipped
Tom Becker    | NULL            | NULL
Yuki Tanaka   | 2024-12-01      | cancelled
(8 rows)
```

Same answer, one pass. Block F is about those.

## Pattern 2 · comparing a row to its group

```sql
SELECT
    e.name,
    e.department,
    e.salary,
    (SELECT MAX(p.salary) FROM employees AS p WHERE p.department = e.department) AS department_top,
    e.salary = (SELECT MAX(p.salary) FROM employees AS p WHERE p.department = e.department) AS is_top
FROM employees AS e
ORDER BY e.department, e.salary DESC;
```

```output
name           | department  | salary | department_top | is_top
---------------+-------------+--------+----------------+-------
Mei Chen       | Engineering | 140000 | 140000         | 1
Sara Lindqvist | Engineering | 128000 | 140000         | 0
Arjun Nair     | Engineering | 115000 | 140000         | 0
Tariq Aziz     | Engineering | 98000  | 140000         | 0
Dana Reed      | Executive   | 185000 | 185000         | 1
Paul Mensah    | Sales       | 120000 | 120000         | 1
Ines Costa     | Sales       | 92000  | 120000         | 0
Jon Alvarez    | Sales       | 92000  | 120000         | 0
Nia Mwangi     | Support     | 67000  | 67000          | 1
Leo Fischer    | Support     | 67000  | 67000          | 1
(10 rows)
```

*Is this person the highest paid in their department?* The row needs a fact
about its own group, which is exactly what correlation provides.

## Pattern 3 · existence

```sql
SELECT p.name
FROM products AS p
WHERE NOT EXISTS (
    SELECT 1 FROM order_items AS oi
    JOIN orders AS o ON o.id = oi.order_id
    WHERE oi.product_id = p.id
      AND o.status = 'cancelled'
)
ORDER BY p.name;
```

```output
name
---------------
Desk lamp
Mechanical keys
Monitor arm
Mouse
(4 rows)
```

Products never involved in a cancellation. `EXISTS` is always correlated —
that is what makes it a test about the outer row — and it is the cheapest
kind, because it can stop at the first match.

## Rewriting one as a join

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

```sql
WITH order_counts AS (
    SELECT customer_id, COUNT(*) AS orders
    FROM orders
    GROUP BY customer_id
)
SELECT
    c.name,
    COALESCE(oc.orders, 0) AS orders
FROM customers AS c
LEFT JOIN order_counts AS oc ON oc.customer_id = c.id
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

Identical results. The second aggregates `orders` **once**, then joins —
linear in `orders` rather than linear in `customers × orders`.

The rewrite is mechanical:

```text
1. take the inner query
2. GROUP BY the correlating column instead of filtering on it
3. put it in a CTE
4. LEFT JOIN it back, and COALESCE the aggregate
```

The `COALESCE` matters: the correlated `COUNT(*)` returned `0` for customers
with no orders, and the left join returns null, so without it the two forms
would disagree on exactly the rows that are easiest to overlook.

## Why it works

An uncorrelated subquery is a constant expression. The planner hoists it out,
evaluates it once, and substitutes the value — the same thing a compiler does
with a loop-invariant.

A correlated subquery cannot be hoisted, because its value depends on the
row. Logically it is a nested loop: for each outer row, run the inner query.
That is why the cost is the product of the two table sizes unless something
breaks it up.

What usually breaks it up is **decorrelation** — the planner recognises the
shape and rewrites it as a join or a grouped aggregate, exactly as the manual
rewrite above does. That is why a correlated `EXISTS` is normally as fast as
the equivalent semijoin, and why "correlated subqueries are slow" is not
reliably true.

What defeats decorrelation is anything that makes the inner query's answer
depend on *more* than a simple grouping: `LIMIT`, `ORDER BY … LIMIT 1`, a
window function, a non-equality correlation. Pattern 1 above is precisely
that shape, which is why it is both the most useful correlated pattern and
the most expensive one.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Not realising a subquery is correlated | Unexplained slowness | Read the plan — it says so |
| Several correlated subqueries doing the same scan | The same work, repeated | One window function, or a CTE |
| Forgetting `COALESCE` when rewriting to a join | A correlated `COUNT(*)` gives 0; a left join gives `NULL` | `COALESCE(..., 0)` |
| Correlating on a column with no index | One full scan per outer row | Index it |
| A correlated `COUNT(*) > 0` | Reads every match | `EXISTS` stops at the first |

## Practice

<details><summary>List every order with the customer's total number of orders alongside it.</summary>

```sql
SELECT
    o.id        AS order_id,
    c.name      AS customer,
    o.status,
    (SELECT COUNT(*) FROM orders AS t WHERE t.customer_id = o.customer_id) AS customers_total_orders
FROM orders    AS o
JOIN customers AS c ON c.id = o.customer_id
ORDER BY customers_total_orders DESC, o.id;
```

```output
order_id | customer      | status    | customers_total_orders
---------+---------------+-----------+-----------------------
101      | Ana Silva     | shipped   | 3
102      | Ana Silva     | shipped   | 3
104      | Lin Wei       | shipped   | 3
105      | Lin Wei       | pending   | 3
106      | Lin Wei       | shipped   | 3
109      | Ana Silva     | shipped   | 3
103      | Ravi Kumar    | cancelled | 2
110      | Yuki Tanaka   | shipped   | 2
111      | Yuki Tanaka   | cancelled | 2
112      | Ravi Kumar    | shipped   | 2
107      | Sam Okafor    | shipped   | 1
108      | Mia Johansson | pending   | 1
(12 rows)
```

The subquery correlates on `o.customer_id` — a column of the outer row — so
each order carries its own customer's total. A window function
(`COUNT(*) OVER (PARTITION BY o.customer_id)`) does the same thing in one
pass, and that is the next block.

</details>

:::keypoints
- A correlated subquery references the outer row, so it is evaluated per row.
- The query plan names it; unexplained slowness usually traces back to one.
- "Latest related row" and "compare to the group" are window-function jobs.
- Rewriting to a left join changes `0` into `NULL` — add `COALESCE`.
- For existence, `EXISTS` beats `COUNT(*) > 0` because it stops at the first match.
:::
