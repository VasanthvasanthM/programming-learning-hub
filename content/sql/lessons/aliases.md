---
title: Aliases — naming columns and tables
description: Renaming columns with AS, giving tables short names, where an alias can and cannot be used, and why the rules differ between clauses.
kind: lesson
track: sql
block: A · Getting started
order: 7
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-20
answer: An alias renames a column or a table for the duration of one query. Column aliases work in ORDER BY but not in WHERE, because WHERE runs before SELECT — and that single fact explains most alias errors.
faq:
  - question: Is the AS keyword required?
    answer: No, for either kind. But leaving it out of a column list makes a missing comma look deliberate, so write it for columns at least.
  - question: Why can I use an alias in ORDER BY but not WHERE?
    answer: Because of evaluation order. WHERE runs before SELECT creates the alias; ORDER BY runs after. GROUP BY and HAVING fall in between and differ by database.
  - question: Do I have to alias a table?
    answer: Only when the same table appears twice, or when a subquery requires a name. Otherwise it is for readability, and short aliases on a long query help a great deal.
  - question: Can an alias contain a space?
    answer: Yes, if you quote it — "total sales" with double quotes in standard SQL. It is rarely worth it; every later reference has to be quoted too.
---

```sql
SELECT
    name        AS product,
    price       AS list_price,
    price * 0.8 AS sale_price
FROM products
ORDER BY sale_price DESC
LIMIT 3;
```

```output
product         | list_price | sale_price
----------------+------------+-----------
Standing desk   | 320.0      | 256.0
Monitor 27in    | 240.0      | 192.0
Mechanical keys | 110.0      | 88.0
(3 rows)
```

An alias is a name that exists for the length of one query. It renames
nothing in the database.

**Two kinds of alias**

| Kind | Written | Purpose |
| --- | --- | --- |
| Column | `price * 0.8 AS sale` | Names a computed column |
| Table | `FROM customers AS c` | Shortens a qualified name |

**Where a column alias works**

| Clause | Alias usable | Why |
| --- | --- | --- |
| `WHERE` | **No** | Runs before `SELECT` |
| `GROUP BY` | Sometimes | Dialect-dependent |
| `HAVING` | Sometimes | Dialect-dependent |
| `ORDER BY` | **Yes** | Runs after `SELECT` |

:::warning
SQLite lets you use a column alias in `WHERE`; PostgreSQL, MySQL and SQL Server
do not. So the mistake survives local testing and fails in production.
:::

## Two kinds

**Column aliases** rename what comes back:

```sql
SELECT name AS employee, salary AS annual_pay
FROM employees
ORDER BY salary DESC
LIMIT 2;
```

```output
employee  | annual_pay
----------+-----------
Dana Reed | 185000
Mei Chen  | 140000
(2 rows)
```

**Table aliases** shorten what you refer to:

```sql
SELECT c.name, o.id, o.ordered_on
FROM customers AS c
JOIN orders AS o ON o.customer_id = c.id
WHERE c.country = 'Portugal'
ORDER BY o.id;
```

```output
name      | id  | ordered_on
----------+-----+-----------
Ana Silva | 101 | 2024-03-01
Ana Silva | 102 | 2024-04-17
Ana Silva | 109 | 2024-09-28
(3 rows)
```

Without aliases that query reads
`customers.name, orders.id … ON orders.customer_id = customers.id`. With four
tables it becomes unreadable, which is why nearly all real SQL uses them.

## Where an alias works, and where it does not

```sql
SELECT name, price * 0.8 AS sale_price
FROM products
ORDER BY sale_price DESC
LIMIT 2;
```

```output
name          | sale_price
--------------+-----------
Standing desk | 256.0
Monitor 27in  | 192.0
(2 rows)
```

That works everywhere. This next one works **here and almost nowhere else**:

```sql
SELECT name, price * 0.8 AS sale_price
FROM products
WHERE sale_price > 100;
```

```output
name          | sale_price
--------------+-----------
Standing desk | 256.0
Monitor 27in  | 192.0
(2 rows)
```

Two rows came back, and that is the trap.

By the standard, `WHERE` is evaluated **before** `SELECT`, so `sale_price`
does not exist yet and the query should fail. PostgreSQL rejects it with
`column "sale_price" does not exist`; SQL Server rejects it; MySQL rejects it.

**SQLite accepts it as an extension.** So does nothing else you are likely to
deploy on — which makes this one of the few places where testing against
SQLite will actively mislead you. A query developed here can fail the moment
it reaches the real database.

Write the portable form, which repeats the expression:

```sql
SELECT name, price * 0.8 AS sale_price
FROM products
WHERE price * 0.8 > 100
ORDER BY sale_price DESC;
```

```output
name          | sale_price
--------------+-----------
Standing desk | 256.0
Monitor 27in  | 192.0
(2 rows)
```

Or to compute it once in a subquery and filter outside:

```sql
SELECT name, sale_price
FROM (SELECT name, price * 0.8 AS sale_price FROM products)
WHERE sale_price > 100
ORDER BY sale_price DESC;
```

```output
name          | sale_price
--------------+-----------
Standing desk | 256.0
Monitor 27in  | 192.0
(2 rows)
```

The inner query finishes before the outer one starts, so by the time the
outer `WHERE` runs the column genuinely exists. A common table expression
does the same thing more readably, and gets its own page.

## The clause-by-clause rule

```text
FROM      table aliases are created here
WHERE     NOT available by the standard  (SQLite allows it; nothing else does)
GROUP BY  MySQL, PostgreSQL and SQLite allow it; SQL Server does not
HAVING    same as GROUP BY
SELECT    column aliases are created here
ORDER BY  available, everywhere
```

SQLite is the most permissive of the four and will accept an alias in
`WHERE`, `GROUP BY` and `HAVING`. Every one of those is a query that breaks
when it moves to another database, and it breaks at deploy time rather than
while you are writing it.

The portable habit is one line: **use a column alias in `ORDER BY` and
nowhere else.**

## Table aliases are mandatory sometimes

When one table appears twice, there is no other way to tell the two apart:

```sql
SELECT e.name AS employee, m.name AS manager
FROM employees AS e
LEFT JOIN employees AS m ON m.id = e.manager_id
ORDER BY e.id
LIMIT 4;
```

```output
employee    | manager
------------+------------
Dana Reed   | NULL
Paul Mensah | Dana Reed
Ines Costa  | Paul Mensah
Jon Alvarez | Paul Mensah
(4 rows)
```

`e` and `m` are the same table. Without the aliases `employees.id` would be
ambiguous and the query would not parse. This is a self join, and it has a
page of its own.

A derived table also needs a name in most databases:

```sql
SELECT department, headcount
FROM (SELECT department, COUNT(*) AS headcount FROM employees GROUP BY department) AS counts
WHERE headcount > 2
ORDER BY department;
```

```output
department  | headcount
------------+----------
Engineering | 4
Sales       | 3
(2 rows)
```

SQLite will accept that subquery without `AS counts`; PostgreSQL and MySQL
will not. Name it and the query is portable.

## Aliases with awkward names

```sql
SELECT name AS "Product Name", price AS "Price (USD)"
FROM products
ORDER BY price
LIMIT 2;
```

```output
Product Name | Price (USD)
-------------+------------
Mouse        | 28.0
Desk lamp    | 45.5
(2 rows)
```

Double quotes are the standard way to quote an identifier, and they work in
SQLite, PostgreSQL and Oracle. MySQL uses backticks unless `ANSI_QUOTES` is
set; SQL Server uses square brackets.

Useful for a report heading, awkward everywhere else — every later reference
has to repeat the quotes. Prefer `snake_case` aliases and format the heading
in whatever displays the result.

## Why it works

An alias is a name introduced into a **scope**, and the scope is the query.
Everything confusing about aliases follows from when each clause is evaluated
relative to the clause that creates the name.

Table aliases come from `FROM`, which runs first, so they are available
everywhere — including in `WHERE`, which is why `WHERE c.country = 'Portugal'`
works above. Column aliases come from `SELECT`, which runs late, so only
`ORDER BY` can see them.

The databases that allow an alias in `GROUP BY` are not evaluating it out of
order. They are performing a textual substitution before planning, as a
convenience. That is why support varies — it is an extension, not a
consequence of the model, and the model is what is portable.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A column alias in `WHERE` | Works in SQLite, fails elsewhere | Repeat the expression, or wrap the query |
| Omitting `AS` and losing a comma | `SELECT name price` is one column called `price` | Always write `AS` |
| Aliasing a table then using its real name | `FROM customers AS c WHERE customers.id = 1` is an error | Use the alias everywhere |
| Single quotes for an alias | `AS 'total'` is a string literal in standard SQL | Double quotes, or none |
| One-letter aliases on a long query | `a`, `b`, `c` cost the reader everything | `c` for customers is fine; `c` for the third table is not |

## Practice

<details><summary>List each order with the customer's name and the order's age in days as of the first of January 2025, newest first, showing the three most recent.</summary>

```sql
SELECT
    o.id                                                AS order_id,
    c.name                                              AS customer,
    o.ordered_on                                        AS placed,
    CAST(julianday('2025-01-01') - julianday(o.ordered_on) AS INTEGER) AS days_ago
FROM orders   AS o
JOIN customers AS c ON c.id = o.customer_id
ORDER BY o.ordered_on DESC, o.id DESC
LIMIT 3;
```

```output
order_id | customer    | placed     | days_ago
---------+-------------+------------+---------
112      | Ravi Kumar  | 2024-12-15 | 17
111      | Yuki Tanaka | 2024-12-01 | 31
110      | Yuki Tanaka | 2024-10-11 | 82
(3 rows)
```

Four aliases doing four different jobs: two tables shortened, two columns
renamed, and one computed column given a name it could not otherwise have.
`julianday` is SQLite's date arithmetic; PostgreSQL would write
`DATE '2025-01-01' - o.ordered_on` and MySQL `DATEDIFF('2025-01-01', o.ordered_on)`.

</details>

:::keypoints
- A column alias names a result column; a table alias shortens qualified names.
- `WHERE` cannot see a column alias, because it runs before `SELECT`.
- `ORDER BY` can, because it runs after.
- Once a table has an alias, its original name stops being valid.
- Always write `AS` — it turns a missing comma into a visible mistake.
:::
