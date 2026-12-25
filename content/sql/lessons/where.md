---
title: WHERE — choosing rows
description: How to keep only the rows you want, how AND and OR combine, why parentheses matter more than you expect, and where WHERE runs in a query.
kind: lesson
track: sql
block: A · Getting started
order: 3
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-20
answer: WHERE tests each row and keeps the ones where the condition is true. Rows where it is false are dropped, and so are rows where it is null — which is why a null can make a row vanish from both sides of a test.
faq:
  - question: Does AND bind tighter than OR?
    answer: Yes. a OR b AND c means a OR (b AND c). Use parentheses whenever you mix them, even when you do not have to.
  - question: Why does my NOT IN return nothing?
    answer: Almost always a null in the list. NOT IN with a null can never be true, so the result is empty. There is a page on null for this.
  - question: Can I use a SELECT alias in WHERE?
    answer: No, in most databases. WHERE runs before SELECT, so the alias does not exist yet. Repeat the expression or wrap the query.
  - question: Is WHERE case sensitive for text?
    answer: It depends on the database and the column's collation. SQLite is case sensitive for = on ASCII; MySQL usually is not; PostgreSQL is.
---

```sql
SELECT name, price FROM products WHERE price < 100 ORDER BY price;
```

```output
name        | price
------------+------
Mouse       | 28.0
Desk lamp   | 45.5
Monitor arm | 75.25
(3 rows)
```

`WHERE` is a test applied to each row independently. Rows that pass come back,
rows that fail do not, and nothing about one row affects the test on another.

:::syntax
```sql
SELECT columns FROM table
WHERE condition;
```
:::

| Operator | Means |
| --- | --- |
| `=` `<>` | Equal, not equal |
| `<` `<=` `>` `>=` | Ordering |
| `BETWEEN a AND b` | Inclusive range |
| `IN (...)` | One of a list |
| `LIKE 'a%'` | Pattern |
| `IS NULL` / `IS NOT NULL` | The **only** way to test for null |

:::warning
`AND` binds tighter than `OR`. Mixing them without parentheses quietly answers a
different question.
:::

## Comparing

```sql
SELECT name, salary
FROM employees
WHERE salary >= 120000
ORDER BY salary DESC;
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
SELECT name, department
FROM employees
WHERE department <> 'Engineering'
ORDER BY name;
```

```output
name        | department
------------+-----------
Dana Reed   | Executive
Ines Costa  | Sales
Jon Alvarez | Sales
Leo Fischer | Support
Nia Mwangi  | Support
Paul Mensah | Sales
(6 rows)
```

`<>` is the standard "not equal". `!=` works in every popular database too,
and the two mean the same thing — pick one and be consistent.

## AND, OR, and why parentheses matter

```sql
SELECT name, department, salary
FROM employees
WHERE department = 'Sales' AND salary > 100000
ORDER BY name;
```

```output
name        | department | salary
------------+------------+-------
Paul Mensah | Sales      | 120000
(1 row)
```

Now the trap. These two queries look similar and answer different questions:

```sql
SELECT name, department, salary
FROM employees
WHERE department = 'Sales' OR department = 'Support' AND salary > 100000
ORDER BY name;
```

```output
name        | department | salary
------------+------------+-------
Ines Costa  | Sales      | 92000
Jon Alvarez | Sales      | 92000
Paul Mensah | Sales      | 120000
(3 rows)
```

```sql
SELECT name, department, salary
FROM employees
WHERE (department = 'Sales' OR department = 'Support') AND salary > 100000
ORDER BY name;
```

```output
name        | department | salary
------------+------------+-------
Paul Mensah | Sales      | 120000
(1 row)
```

`AND` binds tighter than `OR`, so the first query means *Sales (any salary),
or Support earning over 100000* — and every Sales person came back regardless
of salary. The second applies the salary test to both departments.

**Write the parentheses whenever you mix `AND` and `OR`.** They cost nothing
and they remove a whole class of silent wrong answers.

## NOT

```sql
SELECT name, category
FROM products
WHERE NOT category = 'Furniture'
ORDER BY id;
```

```output
name            | category
----------------+------------
Mechanical keys | Peripherals
Mouse           | Peripherals
Monitor 27in    | Displays
Monitor arm     | Displays
(4 rows)
```

`NOT` negates the condition after it. It also binds tighter than `AND` and
`OR`, so the same parentheses advice applies.

## Null makes rows disappear from both sides

```sql
SELECT name, country FROM customers WHERE country = 'Japan' ORDER BY id;
```

```output
name        | country
------------+--------
Yuki Tanaka | Japan
(1 row)
```

```sql
SELECT name, country FROM customers WHERE country <> 'Japan' ORDER BY id;
```

```output
name          | country
--------------+----------
Ana Silva     | Portugal
Ravi Kumar    | India
Lin Wei       | Singapore
Sam Okafor    | Nigeria
Mia Johansson | Sweden
Omar Haddad   | Egypt
(6 rows)
```

Eight customers. One matched the first query, six matched the second, and one
matched **neither**. Tom Becker's country is null, and a comparison with null
is not true and not false — it is unknown, and `WHERE` only keeps rows where
the condition is definitely true.

```sql
SELECT name, country FROM customers WHERE country IS NULL ORDER BY id;
```

```output
name       | country
-----------+--------
Tom Becker | NULL
(1 row)
```

`IS NULL` is the only way to find him. This has a page of its own, because it
is the single most common source of a wrong SQL answer.

## Where WHERE sits in the query

The clauses are written in one order and evaluated in another:

```text
written:      SELECT ... FROM ... WHERE ... GROUP BY ... HAVING ... ORDER BY ... LIMIT
evaluated:    FROM -> WHERE -> GROUP BY -> HAVING -> SELECT -> ORDER BY -> LIMIT
```

Two consequences you will meet immediately:

```sql
SELECT name, price * 0.8 AS sale_price
FROM products
WHERE price * 0.8 > 100
ORDER BY sale_price;
```

```output
name          | sale_price
--------------+-----------
Monitor 27in  | 192.0
Standing desk | 256.0
(2 rows)
```

The expression had to be repeated in `WHERE`, because the alias `sale_price`
does not exist until `SELECT` runs. But `ORDER BY` *can* use it, because
`ORDER BY` runs after `SELECT`.

## Why it works

`WHERE` is a filter over a set, applied one row at a time with no memory.

That independence is the whole design. Because the test on row 400 cannot
depend on row 399, the database is free to evaluate rows in any order, stop
early, skip blocks of the table using an index, or run the filter on several
processors at once. A filter that could look at other rows would forbid all
of that — which is exactly why `WHERE` cannot contain an aggregate like
`COUNT(*)`, and why `HAVING` exists as a separate clause for conditions that
need the group.

It also explains the null behaviour. SQL uses three-valued logic — true,
false, unknown — and `WHERE` keeps only **true**. A null in a comparison
produces unknown, so the row is dropped from `country = 'Japan'` and from
`country <> 'Japan'` alike. That is not a bug; it is the database refusing to
guess whether an unknown country equals Japan.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Mixing `AND` and `OR` without parentheses | `AND` wins, and the query answers something else | Parenthesise |
| `=` to look for null | `country = NULL` is never true | `IS NULL` |
| Expecting `<>` to include nulls | It does not | `country <> 'Japan' OR country IS NULL` |
| A `SELECT` alias in `WHERE` | It does not exist yet | Repeat the expression |
| Wrapping the column in a function | `WHERE UPPER(name) = ...` prevents an index being used | Compare the bare column |

## Practice

<details><summary>Which employees were hired in 2021 or 2022 and earn less than 120000?</summary>

```sql
SELECT name, hired_on, salary
FROM employees
WHERE hired_on >= '2021-01-01'
  AND hired_on <  '2023-01-01'
  AND salary < 120000
ORDER BY hired_on;
```

```output
name        | hired_on   | salary
------------+------------+-------
Ines Costa  | 2021-06-01 | 92000
Arjun Nair  | 2021-11-08 | 115000
Jon Alvarez | 2022-02-14 | 92000
(3 rows)
```

Dates are stored as `YYYY-MM-DD` text here, which sorts correctly as text —
that is exactly why that format is worth using. Note the half-open range:
`>= '2021-01-01' AND < '2023-01-01'` is safer than `<= '2022-12-31'`, which
would miss a timestamp later in that final day.

</details>

:::keypoints
- `WHERE` filters rows before grouping, ordering or `SELECT` are applied.
- `AND` binds tighter than `OR` — parenthesise whenever you mix them.
- Null is never equal or unequal to anything; only `IS NULL` finds it.
- So `<>` silently excludes rows where the column is null.
- A function around the column stops the database using an index on it.
:::
