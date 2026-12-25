---
title: GROUP BY — one row per group
description: How grouping partitions rows, why every selected column must be grouped or aggregated, what SQLite lets you get away with, and how nulls group.
kind: lesson
track: sql
block: C · Aggregation
order: 15
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-20
answer: GROUP BY splits rows into groups that share a value and produces one row per group. Every column in SELECT must either appear in GROUP BY or be inside an aggregate, because anything else has many values and one slot to put them in.
faq:
  - question: Why must every column be grouped or aggregated?
    answer: Because the result has one row per group. A column that is neither has several different values in that group and no rule for choosing one.
  - question: Why does SQLite allow it anyway?
    answer: SQLite and older MySQL pick an arbitrary row's value. It is an extension, the choice is not defined, and PostgreSQL and SQL Server reject the query outright.
  - question: Do nulls form their own group?
    answer: Yes. All null values group together into a single group, even though NULL = NULL is unknown. GROUP BY uses "not distinct from", not equality.
  - question: Can I group by an expression?
    answer: Yes. GROUP BY LENGTH(name) or GROUP BY a column alias both work in most databases; repeat the expression if you need portability to SQL Server.
---

```sql
SELECT department, COUNT(*) AS people
FROM employees
GROUP BY department
ORDER BY department;
```

```output
department  | people
------------+-------
Engineering | 4
Executive   | 1
Sales       | 3
Support     | 2
(4 rows)
```

Ten rows went in, four came out — one per distinct department.

:::syntax
```sql
SELECT key_column, COUNT(*)
FROM table
GROUP BY key_column;
```
:::

**The rule:** every column in `SELECT` must either be **grouped by** or
**aggregated**. Nothing else is meaningful, because the group is many rows.

| Detail | Behaviour |
| --- | --- |
| Nulls | Form **one** group together |
| A group with no rows | Does not exist — it cannot be returned |
| Grouping by the primary key | Lets you select the other columns safely |
| `COUNT(*)` after a `LEFT JOIN` | Gives **1** for unmatched rows, not 0 |

## What grouping actually does

Think of it as two steps. First the rows are partitioned:

```text
Engineering   Mei Chen, Arjun Nair, Sara Lindqvist, Tariq Aziz
Executive     Dana Reed
Sales         Paul Mensah, Ines Costa, Jon Alvarez
Support       Nia Mwangi, Leo Fischer
```

Then each partition is collapsed to a single row by the aggregates in
`SELECT`:

```sql
SELECT
    department,
    COUNT(*)            AS people,
    MIN(salary)         AS lowest,
    MAX(salary)         AS highest,
    ROUND(AVG(salary))  AS average,
    SUM(salary)         AS total
FROM employees
GROUP BY department
ORDER BY total DESC;
```

```output
department  | people | lowest | highest | average  | total
------------+--------+--------+---------+----------+-------
Engineering | 4      | 98000  | 140000  | 120250.0 | 481000
Sales       | 3      | 92000  | 120000  | 101333.0 | 304000
Executive   | 1      | 185000 | 185000  | 185000.0 | 185000
Support     | 2      | 67000  | 67000   | 67000.0  | 134000
(4 rows)
```

Each number describes its group, not the table.

## The rule: grouped or aggregated

```sql
SELECT department, name, COUNT(*) AS people
FROM employees
GROUP BY department
ORDER BY department;
```

```output
department  | name        | people
------------+-------------+-------
Engineering | Mei Chen    | 4
Executive   | Dana Reed   | 1
Sales       | Paul Mensah | 3
Support     | Nia Mwangi  | 2
(4 rows)
```

That query is **invalid SQL** and SQLite ran it anyway.

Engineering has four people, so `name` has four values and one slot. The
standard says this is an error. PostgreSQL rejects it with
`column "employees.name" must appear in the GROUP BY clause or be used in an
aggregate function`. SQL Server rejects it. MySQL rejects it too, since 5.7
turned on `ONLY_FULL_GROUP_BY` by default.

SQLite picks an arbitrary row and does not say which. The value above is not
wrong exactly — it is undefined, and it can change with the plan.

**Never rely on this.** If you want a specific row's value, say which:

```sql
SELECT
    department,
    COUNT(*)      AS people,
    MAX(salary)   AS top_salary,
    MIN(name)     AS first_name_alphabetically
FROM employees
GROUP BY department
ORDER BY department;
```

```output
department  | people | top_salary | first_name_alphabetically
------------+--------+------------+--------------------------
Engineering | 4      | 140000     | Arjun Nair
Executive   | 1      | 185000     | Dana Reed
Sales       | 3      | 120000     | Ines Costa
Support     | 2      | 67000      | Leo Fischer
(4 rows)
```

`MIN(name)` is a real choice with a stated rule. Getting *the name of the
person with the highest salary* needs a window function, which is block F.

## Grouping by several columns

```sql
SELECT
    o.status,
    p.category,
    COUNT(*)                            AS lines,
    SUM(oi.quantity)                    AS units
FROM order_items AS oi
JOIN orders   AS o ON o.id = oi.order_id
JOIN products AS p ON p.id = oi.product_id
GROUP BY o.status, p.category
ORDER BY o.status, p.category;
```

```output
status    | category    | lines | units
----------+-------------+-------+------
cancelled | Displays    | 1     | 2
cancelled | Furniture   | 1     | 1
pending   | Displays    | 1     | 1
pending   | Peripherals | 1     | 1
shipped   | Displays    | 3     | 4
shipped   | Furniture   | 4     | 7
shipped   | Peripherals | 6     | 11
(7 rows)
```

Grouping by two columns makes one group per **combination** that actually
occurs. Combinations with no rows do not appear — there is no group for
`cancelled` + a category nobody cancelled, and no way to make one appear
without a different technique.

## Nulls form one group

```sql
SELECT
    COALESCE(country, '(no country)') AS country,
    COUNT(*) AS customers
FROM customers
GROUP BY country
ORDER BY customers DESC, country;
```

```output
country      | customers
-------------+----------
(no country) | 1
Egypt        | 1
India        | 1
Japan        | 1
Nigeria      | 1
Portugal     | 1
Singapore    | 1
Sweden       | 1
(8 rows)
```

Tom Becker's null became its own group of one. `GROUP BY` treats all nulls as
the same group, which is the opposite of how `=` treats them and the same as
`DISTINCT`.

With more than one null row they collapse together:

```sql
SELECT
    manager_id,
    COUNT(*) AS reports
FROM employees
GROUP BY manager_id
ORDER BY (manager_id IS NULL), manager_id;
```

```output
manager_id | reports
-----------+--------
1          | 3
2          | 2
5          | 3
9          | 1
NULL       | 1
(5 rows)
```

## Grouping by an expression

```sql
SELECT
    SUBSTR(ordered_on, 1, 7) AS month,
    COUNT(*)                 AS orders
FROM orders
GROUP BY SUBSTR(ordered_on, 1, 7)
ORDER BY month;
```

```output
month   | orders
--------+-------
2024-03 | 1
2024-04 | 2
2024-05 | 2
2024-07 | 2
2024-09 | 2
2024-10 | 1
2024-12 | 2
(7 rows)
```

Monthly totals from a date stored as text, by grouping on the first seven
characters. In PostgreSQL this would be `DATE_TRUNC('month', ordered_on)`;
in MySQL, `DATE_FORMAT(ordered_on, '%Y-%m')`.

Most databases let you group by the alias instead:

```sql
SELECT
    SUBSTR(ordered_on, 1, 7) AS month,
    COUNT(*)                 AS orders
FROM orders
GROUP BY month
ORDER BY month;
```

```output
month   | orders
--------+-------
2024-03 | 1
2024-04 | 2
2024-05 | 2
2024-07 | 2
2024-09 | 2
2024-10 | 1
2024-12 | 2
(7 rows)
```

That works in SQLite, PostgreSQL and MySQL. SQL Server requires the full
expression, so repeating it is the portable choice.

## Counting things that are not there

```sql
SELECT
    c.name,
    COUNT(o.id) AS orders
FROM customers AS c
LEFT JOIN orders AS o ON o.customer_id = c.id
GROUP BY c.id, c.name
ORDER BY orders, c.name;
```

```output
name          | orders
--------------+-------
Omar Haddad   | 0
Tom Becker    | 0
Mia Johansson | 1
Sam Okafor    | 1
Ravi Kumar    | 2
Yuki Tanaka   | 2
Ana Silva     | 3
Lin Wei       | 3
(8 rows)
```

Tom Becker and Omar Haddad have **zero** orders, and they appear — because
the `LEFT JOIN` kept them and `COUNT(o.id)` counted their single null row as
nothing.

`COUNT(*)` would have given them `1`:

```sql
SELECT
    c.name,
    COUNT(*)    AS wrong_count,
    COUNT(o.id) AS right_count
FROM customers AS c
LEFT JOIN orders AS o ON o.customer_id = c.id
WHERE c.id IN (6, 8)
GROUP BY c.id, c.name
ORDER BY c.name;
```

```output
name        | wrong_count | right_count
------------+-------------+------------
Omar Haddad | 1           | 0
Tom Becker  | 1           | 0
(2 rows)
```

This is the single most common `GROUP BY` bug: **after a `LEFT JOIN`, count
the joined table's column, never `*`.**

## Grouping by the primary key

Notice `GROUP BY c.id, c.name` above rather than `GROUP BY c.name`. Two
reasons, and both matter:

```sql
SELECT c.id, c.name, COUNT(o.id) AS orders
FROM customers AS c
LEFT JOIN orders AS o ON o.customer_id = c.id
GROUP BY c.id
ORDER BY c.id
LIMIT 3;
```

```output
id | name       | orders
---+------------+-------
1  | Ana Silva  | 3
2  | Ravi Kumar | 2
3  | Lin Wei    | 3
(3 rows)
```

Two customers could share a name; grouping by name alone would merge them.
And once `id` is in the `GROUP BY`, PostgreSQL knows `name` is functionally
dependent on it and allows `name` in `SELECT` without listing it — a rare
case where the standard relaxes the rule because the key makes the value
unambiguous.

## Why it works

`GROUP BY` changes what a row **means**. Before it, a row is a record; after
it, a row is a set of records summarised.

That is why the column rule is not pedantry. The output row for Engineering
stands for four input rows. `COUNT(*)` has an answer for that set, and so
does `MAX(salary)`. `name` does not — there are four names and one column, so
the query has not said what it wants. A database that rejects the query is
telling you the question is incomplete; one that answers it is guessing.

It also explains the pipeline position. `GROUP BY` runs after `FROM` and
`WHERE` — so `WHERE` filters the rows going in — and before `HAVING` and
`SELECT`, which is why `HAVING` can test an aggregate and `WHERE` cannot, and
why `SELECT` sees groups rather than rows.

The null rule comes from the same place: grouping is about partitioning a
set, not comparing values, so the question is "are these the same bucket"
rather than "are these equal". All the unknowns go in one bucket.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Selecting an ungrouped, unaggregated column | Invalid everywhere except SQLite and old MySQL — and undefined where allowed | Group it, or aggregate it |
| `COUNT(*)` after a `LEFT JOIN` | Unmatched rows count as 1 | `COUNT(joined.id)` |
| Grouping by a name instead of a key | Merges two different people who share one | Group by the key |
| Expecting absent combinations to appear | A group exists only if a row exists | Generate the combinations and `LEFT JOIN` |
| Filtering an aggregate in `WHERE` | Not available there | `HAVING` |

## Practice

<details><summary>Revenue per product category, counting only shipped orders, biggest first.</summary>

```sql
SELECT
    p.category,
    COUNT(DISTINCT o.id)                      AS orders,
    SUM(oi.quantity)                          AS units,
    ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue
FROM order_items AS oi
JOIN orders   AS o ON o.id = oi.order_id
JOIN products AS p ON p.id = oi.product_id
WHERE o.status = 'shipped'
GROUP BY p.category
ORDER BY revenue DESC;
```

```output
category    | orders | units | revenue
------------+--------+-------+--------
Furniture   | 3      | 7     | 867.5
Peripherals | 4      | 11    | 554.0
Displays    | 2      | 4     | 465.75
(3 rows)
```

`COUNT(DISTINCT o.id)` rather than `COUNT(*)`, because an order with two
lines in the same category would otherwise be counted twice. The moment a
join multiplies rows, every `COUNT` in the query needs re-reading.

</details>

:::keypoints
- `GROUP BY` collapses many rows into one per distinct key.
- Every selected column must be grouped or aggregated — there is no third option.
- All nulls form a single group.
- A group only exists if at least one row produced it, so zero-counts never appear.
- After a `LEFT JOIN`, count the joined column rather than `*`.
:::
