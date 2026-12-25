---
title: Common table expressions (WITH)
description: Naming a subquery so the query reads top to bottom, chaining several, when a CTE is materialised, and why it is not automatically faster.
kind: lesson
track: sql
block: E · Subqueries and CTEs
order: 31
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-21
answer: A CTE gives a subquery a name and puts it before the query that uses it, so a nested query becomes a sequence of named steps. It is primarily a readability tool — the plan is usually the same as the equivalent subquery.
faq:
  - question: Is a CTE faster than a subquery?
    answer: Usually identical. Some databases materialise a CTE referenced several times, which helps; others inline it every time, which can be slower than writing it once.
  - question: Can a CTE reference another CTE?
    answer: Yes, any earlier one in the same WITH clause. That is what makes a chain of named steps possible.
  - question: Is a CTE a temporary table?
    answer: No. It exists only for the duration of the statement, has no index, and is not written to disk unless the planner chooses to materialise it.
  - question: Can I use a CTE with INSERT, UPDATE or DELETE?
    answer: Yes in PostgreSQL, SQLite and SQL Server — the WITH clause goes before the statement. MySQL supports it for UPDATE and DELETE from version 8.
---

```sql
WITH order_totals AS (
    SELECT order_id, SUM(quantity * unit_price) AS total
    FROM order_items
    GROUP BY order_id
)
SELECT o.id, c.name AS customer, ROUND(ot.total, 2) AS total
FROM orders        AS o
JOIN customers     AS c  ON c.id = o.customer_id
JOIN order_totals  AS ot ON ot.order_id = o.id
WHERE ot.total > 300
ORDER BY ot.total DESC;
```

```output
id  | customer    | total
----+-------------+-------
103 | Ravi Kumar  | 480.0
106 | Lin Wei     | 470.5
101 | Ana Silva   | 411.0
111 | Yuki Tanaka | 320.0
109 | Ana Silva   | 315.25
(5 rows)
```

`WITH name AS (query)` defines a named result the main query can use as if it
were a table. The definition comes **first**, so the query reads in the order
it happens.

:::syntax
```sql
WITH step_one AS (
    SELECT ...
),
step_two AS (
    SELECT ... FROM step_one      -- can reference earlier steps
)
SELECT ... FROM step_two;
```
:::

| Fact | Consequence |
| --- | --- |
| A CTE names a step | Long queries become readable top to bottom |
| Scope is **earlier steps only** | You cannot reference one defined below |
| It has **no index** | Joining a big CTE on an unindexed column is a scan |
| Usually the same plan as a subquery | It is for readability, not speed |

## The same thing without one

```sql
SELECT o.id, c.name AS customer, ROUND(ot.total, 2) AS total
FROM orders    AS o
JOIN customers AS c ON c.id = o.customer_id
JOIN (
    SELECT order_id, SUM(quantity * unit_price) AS total
    FROM order_items
    GROUP BY order_id
) AS ot ON ot.order_id = o.id
WHERE ot.total > 300
ORDER BY ot.total DESC;
```

```output
id  | customer    | total
----+-------------+-------
103 | Ravi Kumar  | 480.0
106 | Lin Wei     | 470.5
101 | Ana Silva   | 411.0
111 | Yuki Tanaka | 320.0
109 | Ana Silva   | 315.25
(5 rows)
```

Identical result and, on most databases, an identical plan. The difference is
that a reader meets the derived table in the middle of the `FROM` clause and
has to hold it in their head while the rest of the join is described.

With three such subqueries, the CTE version stays readable and the nested one
does not.

## Chaining

```sql
WITH shipped AS (
    SELECT id, customer_id FROM orders WHERE status = 'shipped'
),
shipped_lines AS (
    SELECT s.customer_id, oi.quantity * oi.unit_price AS line_total
    FROM shipped          AS s
    JOIN order_items      AS oi ON oi.order_id = s.id
),
per_customer AS (
    SELECT customer_id, ROUND(SUM(line_total), 2) AS revenue, COUNT(*) AS lines
    FROM shipped_lines
    GROUP BY customer_id
)
SELECT c.name, pc.revenue, pc.lines
FROM per_customer AS pc
JOIN customers    AS c ON c.id = pc.customer_id
ORDER BY pc.revenue DESC;
```

```output
name        | revenue | lines
------------+---------+------
Ana Silva   | 754.25  | 5
Lin Wei     | 636.5   | 4
Ravi Kumar  | 248.0   | 2
Sam Okafor  | 136.5   | 1
Yuki Tanaka | 112.0   | 1
(5 rows)
```

Each CTE may reference any CTE defined **before** it. The query becomes four
named steps — filter, expand, aggregate, label — each of which can be read
and checked on its own.

That is the real argument for CTEs. The nested equivalent is the same logic
written inside-out.

## Debugging a step

```sql
WITH shipped AS (
    SELECT id, customer_id FROM orders WHERE status = 'shipped'
),
shipped_lines AS (
    SELECT s.customer_id, oi.quantity * oi.unit_price AS line_total
    FROM shipped     AS s
    JOIN order_items AS oi ON oi.order_id = s.id
)
SELECT * FROM shipped_lines ORDER BY customer_id, line_total DESC LIMIT 5;
```

```output
customer_id | line_total
------------+-----------
1           | 320.0
1           | 240.0
1           | 91.0
1           | 75.25
1           | 28.0
(5 rows)
```

Change the final `SELECT` to read any intermediate step. With nested
subqueries you have to cut the fragment out and rebuild a query around it;
here it is a one-line edit, and the step you are inspecting is the same text
the full query runs.

## Referencing one twice

```sql
WITH department_stats AS (
    SELECT department, COUNT(*) AS people, ROUND(AVG(salary)) AS avg_salary
    FROM employees
    GROUP BY department
)
SELECT
    big.department   AS larger_department,
    big.people,
    small.department AS smaller_department,
    small.people     AS smaller_people
FROM department_stats AS big
JOIN department_stats AS small ON small.people < big.people
ORDER BY big.people DESC, small.people DESC;
```

```output
larger_department | people | smaller_department | smaller_people
------------------+--------+--------------------+---------------
Engineering       | 4      | Sales              | 3
Engineering       | 4      | Support            | 2
Engineering       | 4      | Executive          | 1
Sales             | 3      | Support            | 2
Sales             | 3      | Executive          | 1
Support           | 2      | Executive          | 1
(6 rows)
```

One definition, used twice under different aliases. Writing it as a subquery
would mean repeating the whole aggregate — and then keeping the two copies in
step forever.

## Materialised or not

```sql
EXPLAIN QUERY PLAN
WITH t AS (SELECT customer_id, COUNT(*) AS n FROM orders GROUP BY customer_id)
SELECT c.name, t.n FROM customers AS c JOIN t ON t.customer_id = c.id;
```

```output
id | parent | notused | detail
---+--------+---------+---------------------------------------------
2  | 0      | 0       | CO-ROUTINE t
8  | 2      | 0       | SCAN orders
10 | 2      | 0       | USE TEMP B-TREE FOR GROUP BY
45 | 0      | 0       | SCAN t
48 | 0      | 0       | SEARCH c USING INTEGER PRIMARY KEY (rowid=?)
(5 rows)
```

```sql
EXPLAIN QUERY PLAN
SELECT c.name, t.n
FROM customers AS c
JOIN (SELECT customer_id, COUNT(*) AS n FROM orders GROUP BY customer_id) AS t
  ON t.customer_id = c.id;
```

```output
id | parent | notused | detail
---+--------+---------+---------------------------------------------
2  | 0      | 0       | CO-ROUTINE t
8  | 2      | 0       | SCAN orders
10 | 2      | 0       | USE TEMP B-TREE FOR GROUP BY
45 | 0      | 0       | SCAN t
48 | 0      | 0       | SEARCH c USING INTEGER PRIMARY KEY (rowid=?)
(5 rows)
```

The same plan. SQLite treats the CTE as a view to be inlined, exactly like
the derived table.

Databases differ here, and it is one of the few places a CTE is more than
cosmetic:

| Database | Default |
| --- | --- |
| PostgreSQL 12+ | inlined, unless referenced twice or marked `MATERIALIZED` |
| PostgreSQL 11 and earlier | **always materialised** — an optimisation fence |
| SQLite | inlined; `MATERIALIZED` / `NOT MATERIALIZED` hints available |
| MySQL 8 | inlined where possible |
| SQL Server | always inlined |

PostgreSQL's old behaviour is why some older advice says CTEs are slow: the
planner could not push a filter through them. That stopped being true in
version 12.

## CTEs with INSERT, UPDATE and DELETE

```sql setup
CREATE TABLE audit_log (note TEXT NOT NULL);
```

```sql
WITH big_orders AS (
    SELECT order_id FROM order_items
    GROUP BY order_id
    HAVING SUM(quantity * unit_price) > 400
)
INSERT INTO audit_log (note)
SELECT 'large order: ' || order_id FROM big_orders;
```

```output

```

```sql
SELECT note FROM audit_log ORDER BY note;
```

```output
note
----
(0 rows)
```

No output from the `INSERT` itself — it returns no rows — so the following
`SELECT` shows what it did. That is the pattern for every statement that
changes data, and block G is about those.

## Why it works

A CTE is a **named subquery scoped to one statement**. It is not a table, not
a view and not a temporary object: nothing is created, nothing persists, and
no index exists on it.

Because of that, the planner is free to treat `WITH t AS (…) SELECT … FROM t`
exactly as it would treat the same query with `t` substituted inline — and
most do. The query is rewritten before planning, so the optimiser sees one
flat statement and can push filters down into the CTE, reorder joins across
it, and use indexes on the underlying tables.

Materialisation is the alternative: compute the CTE once into a temporary
result and join against that. It wins when a CTE is referenced several times
or when the computation is expensive and the filter cannot be pushed down. It
loses when inlining would have let an index do the work — a materialised CTE
has no indexes, so every access to it is a scan.

The practical consequence is that a CTE is a **readability** decision rather
than a performance one, with two exceptions: PostgreSQL before version 12,
where it was an optimisation fence, and any database where you reference the
same CTE several times and want the work done once.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting a CTE to be faster | Usually the same plan | Measure; use it for readability |
| Expecting it to have an index | It does not | A temp table, if the size demands it |
| Referencing a CTE defined later | Not in scope | Reorder, unless it is recursive |
| Leaving unused `WITH` steps | Planners drop them; readers do not | Delete them |
| A CTE plus a self join | Often a window function in disguise | Use the window function |

## Practice

<details><summary>Which customers spent more than the average customer, on shipped orders only?</summary>

```sql
WITH customer_revenue AS (
    SELECT o.customer_id, SUM(oi.quantity * oi.unit_price) AS revenue
    FROM orders      AS o
    JOIN order_items AS oi ON oi.order_id = o.id
    WHERE o.status = 'shipped'
    GROUP BY o.customer_id
),
average AS (
    SELECT AVG(revenue) AS mean_revenue FROM customer_revenue
)
SELECT
    c.name,
    ROUND(cr.revenue, 2)        AS revenue,
    ROUND(a.mean_revenue, 2)    AS average_revenue
FROM customer_revenue AS cr
CROSS JOIN average    AS a
JOIN customers        AS c ON c.id = cr.customer_id
WHERE cr.revenue > a.mean_revenue
ORDER BY cr.revenue DESC;
```

```output
name      | revenue | average_revenue
----------+---------+----------------
Ana Silva | 754.25  | 377.45
Lin Wei   | 636.5   | 377.45
(2 rows)
```

Two steps and a `CROSS JOIN` to a one-row CTE, which is how you bring a
single scalar into every row without repeating the subquery. The average is
over **customers who shipped something**, not over all eight — a distinction
the CTE makes visible in a way a buried subquery would not.

</details>

:::keypoints
- A CTE names a step so a long query reads top to bottom.
- Each step can see the ones **above** it, not below.
- Comment out the final `SELECT` and select a step instead — that is how you debug one.
- A CTE has no indexes, so a large one joined on an unindexed column scans.
- It is a readability tool; expect the same plan as the equivalent subquery.
:::
