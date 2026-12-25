---
title: ORDER BY — putting rows in order
description: Sorting by one column or several, ascending and descending, where nulls land, and why a sort without a tie-breaker is not repeatable.
kind: lesson
track: sql
block: A · Getting started
order: 4
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-20
answer: ORDER BY is the only thing that gives rows an order. Without it a result has none, and with it the order is still undefined between rows that tie — so add a tie-breaker whenever the order must be repeatable.
faq:
  - question: Is ascending the default?
    answer: Yes. ASC is implied; DESC reverses it. Each column in the list gets its own direction.
  - question: Where do nulls sort?
    answer: It differs. SQLite and MySQL put them first ascending; PostgreSQL and Oracle put them last. Use NULLS FIRST or NULLS LAST where supported, or sort on an expression.
  - question: Can I sort by a column I did not select?
    answer: Yes, in a plain query. Not reliably once SELECT DISTINCT or a UNION is involved, because the value may no longer exist in the result.
  - question: Why do the same rows come back in a different order each run?
    answer: Because they tie on everything you sorted by. The database is free to break ties however is cheapest, and that can change.
---

```sql
SELECT name, price FROM products ORDER BY price;
```

```output
name            | price
----------------+------
Mouse           | 28.0
Desk lamp       | 45.5
Monitor arm     | 75.25
Mechanical keys | 110.0
Monitor 27in    | 240.0
Standing desk   | 320.0
(6 rows)
```

Cheapest first. `ORDER BY` runs near the end of the query, after the rows have
been chosen, so it sorts the result rather than the table.

:::syntax
```sql
SELECT columns FROM table
ORDER BY column1 ASC, column2 DESC;
```

Direction is **per column**. The default is `ASC`.
:::

| Fact | Consequence |
| --- | --- |
| Ties are not ordered | The "top 3" can change between runs |
| Null placement varies by database | Be explicit — `NULLS LAST` where supported |
| Text sorts by collation | `'10' < '9'` is true for text |
| `ORDER BY` runs after `SELECT` | So a `SELECT` alias **can** be used here |

## Direction, per column

```sql
SELECT name, salary FROM employees ORDER BY salary DESC LIMIT 4;
```

```output
name           | salary
---------------+-------
Dana Reed      | 185000
Mei Chen       | 140000
Sara Lindqvist | 128000
Paul Mensah    | 120000
(4 rows)
```

```sql
SELECT name, department, salary
FROM employees
ORDER BY department ASC, salary DESC;
```

```output
name           | department  | salary
---------------+-------------+-------
Mei Chen       | Engineering | 140000
Sara Lindqvist | Engineering | 128000
Arjun Nair     | Engineering | 115000
Tariq Aziz     | Engineering | 98000
Dana Reed      | Executive   | 185000
Paul Mensah    | Sales       | 120000
Ines Costa     | Sales       | 92000
Jon Alvarez    | Sales       | 92000
Nia Mwangi     | Support     | 67000
Leo Fischer    | Support     | 67000
(10 rows)
```

Each column carries its own direction. That query reads *group by department
alphabetically, and inside each department put the highest earner first* —
except it is not a group at all, just a sort with two keys.

## Ties are not ordered

This is the part that bites.

```sql
SELECT name, salary FROM employees WHERE salary = 92000 ORDER BY salary;
```

```output
name        | salary
------------+-------
Ines Costa  | 92000
Jon Alvarez | 92000
(2 rows)
```

Two employees earn exactly 92000. `ORDER BY salary` says nothing about which
comes first, and the database may return them either way — today, or after an
index is added, or on a different server.

Add a tie-breaker and the result becomes repeatable:

```sql
SELECT name, salary
FROM employees
WHERE salary IN (92000, 67000)
ORDER BY salary DESC, name ASC;
```

```output
name        | salary
------------+-------
Ines Costa  | 92000
Jon Alvarez | 92000
Leo Fischer | 67000
Nia Mwangi  | 67000
(4 rows)
```

**Any query with `LIMIT` needs a total order.** Without one, "the top 3" is
not a well-defined set of rows, and page 2 of a paginated list can repeat a
row from page 1.

## Sorting text

```sql
SELECT name FROM customers ORDER BY name LIMIT 4;
```

```output
name
-------------
Ana Silva
Lin Wei
Mia Johansson
Omar Haddad
(4 rows)
```

Text sorts by character code, which puts every uppercase letter before every
lowercase one in ASCII:

```sql
SELECT value FROM (SELECT 'banana' AS value UNION ALL SELECT 'Cherry' UNION ALL SELECT 'apple')
ORDER BY value;
```

```output
value
------
Cherry
apple
banana
(3 rows)
```

`Cherry` first is correct by code point — capital `C` is 67, lowercase `a` is
97 — and wrong by every human expectation for a list of fruit. Sort
case-insensitively when the list is for a person to read:

```sql
SELECT value FROM (SELECT 'banana' AS value UNION ALL SELECT 'Cherry' UNION ALL SELECT 'apple')
ORDER BY LOWER(value);
```

```output
value
------
apple
banana
Cherry
(3 rows)
```

PostgreSQL and MySQL offer collations that handle this properly, including
accented characters, which `LOWER` does not.

## Where nulls go

```sql
SELECT name, country FROM customers ORDER BY country LIMIT 4;
```

```output
name        | country
------------+--------
Tom Becker  | NULL
Omar Haddad | Egypt
Ravi Kumar  | India
Yuki Tanaka | Japan
(4 rows)
```

SQLite sorts nulls **first** ascending. PostgreSQL and Oracle sort them
**last**. MySQL sorts them first. That is a real portability problem, and the
fix is to say what you mean:

```sql
SELECT name, country
FROM customers
ORDER BY (country IS NULL), country
LIMIT 4;
```

```output
name        | country
------------+--------
Omar Haddad | Egypt
Ravi Kumar  | India
Yuki Tanaka | Japan
Sam Okafor  | Nigeria
(4 rows)
```

`country IS NULL` is 0 for a real value and 1 for a null, so sorting by it
ascending puts the nulls last on any database. PostgreSQL also accepts
`ORDER BY country NULLS LAST`, which is clearer where it is available.

## Sorting by something computed

```sql
SELECT name, price, ROUND(price * 1.2, 2) AS with_tax
FROM products
ORDER BY with_tax DESC
LIMIT 3;
```

```output
name            | price | with_tax
----------------+-------+---------
Standing desk   | 320.0 | 384.0
Monitor 27in    | 240.0 | 288.0
Mechanical keys | 110.0 | 132.0
(3 rows)
```

`ORDER BY` runs after `SELECT`, so it can use an alias — one of the few
places that works. You can also sort by an expression that is not selected at
all:

```sql
SELECT name FROM products ORDER BY LENGTH(name) DESC, name LIMIT 3;
```

```output
name
---------------
Mechanical keys
Standing desk
Monitor 27in
(3 rows)
```

## Why it works

A table is a set, and a set has no order. `ORDER BY` is the operation that
turns a set into a sequence, which is why it is the second-to-last thing a
query does — after `FROM`, `WHERE`, `GROUP BY`, `HAVING` and `SELECT` have
all finished deciding *which* rows exist, and just before `LIMIT` decides how
many to keep.

That position explains two things people find surprising. `ORDER BY` can use
a `SELECT` alias because `SELECT` has already run. And `LIMIT` without
`ORDER BY` is meaningless, because there is no order for "the first ten" to
refer to.

The tie behaviour follows from the same place. Sorting is defined on the keys
you give, and rows with equal keys are interchangeable as far as the
definition goes — so the database uses whatever order falls out of the
algorithm it chose. A sort that happens to be stable today is an accident of
that algorithm, not a promise.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `LIMIT` without a total order | The "top 3" changes between runs when rows tie | Add a unique column as the last sort key |
| Assuming null placement | It differs by database | Make it explicit |
| Sorting numbers stored as text | `'10' < '9'` is true | Store numbers as numbers, or cast |
| Sorting a huge result to show ten rows | The database sorts everything | An index on the sort column lets it stop early |

## Practice

<details><summary>List every employee by department, highest paid first, with ties broken by who was hired earlier.</summary>

```sql
SELECT department, name, salary, hired_on
FROM employees
ORDER BY department, salary DESC, hired_on, id;
```

```output
department  | name           | salary | hired_on
------------+----------------+--------+-----------
Engineering | Mei Chen       | 140000 | 2020-08-24
Engineering | Sara Lindqvist | 128000 | 2022-04-25
Engineering | Arjun Nair     | 115000 | 2021-11-08
Engineering | Tariq Aziz     | 98000  | 2023-09-18
Executive   | Dana Reed      | 185000 | 2019-01-07
Sales       | Paul Mensah    | 120000 | 2020-03-16
Sales       | Ines Costa     | 92000  | 2021-06-01
Sales       | Jon Alvarez    | 92000  | 2022-02-14
Support     | Nia Mwangi     | 67000  | 2023-01-30
Support     | Leo Fischer    | 67000  | 2024-05-13
(10 rows)
```

Four sort keys, and the last one is the primary key. That final key is what
makes the order **total** — with it, there is exactly one correct answer and
the query returns the same rows in the same order every time.

</details>

:::keypoints
- Without `ORDER BY` there is no order, however stable the output looks today.
- Direction is per column: `ORDER BY a, b DESC` sorts `a` ascending.
- Ties are unordered, so `LIMIT` needs a unique final sort key to be reproducible.
- Null placement is database-specific — say where you want them.
- `ORDER BY` can use a `SELECT` alias, because it runs after `SELECT`.
:::
