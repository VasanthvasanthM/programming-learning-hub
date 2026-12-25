---
title: SELECT — choosing columns
description: How to ask a database for data, why SELECT * is a habit worth breaking, and what you can put in the column list besides column names.
kind: lesson
track: sql
block: A · Getting started
order: 2
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-20
answer: SELECT names the columns you want back. It can also hold expressions, literals and function calls, because the column list describes the shape of the result rather than just picking existing columns.
faq:
  - question: Is SELECT * ever acceptable?
    answer: While exploring, yes. In code that ships, no — it breaks when a column is added, fetches data you do not use, and hides what the query actually needs.
  - question: Does the column order matter?
    answer: Only for how the result reads. The database does not care, and naming them explicitly means your code is not relying on the table's column order.
  - question: Can I compute a column that is not stored?
    answer: Yes. Any expression is allowed, including arithmetic, string functions and CASE. Give it a name with AS or the column heading will be the expression itself.
  - question: Do I need a FROM clause?
    answer: Not in SQLite, PostgreSQL or MySQL if you are only computing. SELECT 1 + 1 works. Oracle requires FROM dual.
---

```sql
SELECT name, price FROM products ORDER BY id LIMIT 3;
```

```output
name            | price
----------------+------
Standing desk   | 320.0
Desk lamp       | 45.5
Mechanical keys | 110.0
(3 rows)
```

`SELECT` says which columns come back. `FROM` says where they come from.
Everything else in a query narrows, groups or orders what those two produce.

:::syntax
```sql
SELECT column, expression AS name
FROM table;
```

The column list describes the **shape of the result** — not just existing columns.
:::

| You can put in `SELECT` | Example |
| --- | --- |
| A column | `name` |
| An expression | `price * 0.8 AS sale` |
| A literal | `'active' AS status` |
| A function call | `UPPER(name)` |
| A `CASE` | `CASE WHEN ... END AS band` |

## Naming columns beats the star

```sql
SELECT * FROM customers ORDER BY id LIMIT 2;
```

```output
id | name       | country  | signed_up
---+------------+----------+-----------
1  | Ana Silva  | Portugal | 2024-01-15
2  | Ravi Kumar | India    | 2024-02-03
(2 rows)
```

```sql
SELECT name, country FROM customers ORDER BY id LIMIT 2;
```

```output
name       | country
-----------+---------
Ana Silva  | Portugal
Ravi Kumar | India
(2 rows)
```

Both work. The second is better in anything you will run twice, for three
reasons that have nothing to do with typing:

- **It survives schema changes.** Add a column to `customers` and `SELECT *`
  silently starts returning it — to your application, your CSV export and
  your API response.
- **It moves less data.** A `TEXT` column holding a product description costs
  the same to fetch whether you read it or not.
- **It documents the query.** A reader can see what this code depends on
  without opening the table definition.

## The column list is a list of expressions

This is the part that surprises people coming from a spreadsheet. You are not
restricted to columns that exist.

```sql
SELECT
    name,
    price,
    price * 0.8 AS sale_price,
    ROUND(price * 0.8, 2) AS rounded,
    'in stock' AS availability,
    LENGTH(name) AS name_length
FROM products
ORDER BY id
LIMIT 3;
```

```output
name            | price | sale_price | rounded | availability | name_length
----------------+-------+------------+---------+--------------+------------
Standing desk   | 320.0 | 256.0      | 256.0   | in stock     | 13
Desk lamp       | 45.5  | 36.4       | 36.4    | in stock     | 9
Mechanical keys | 110.0 | 88.0       | 88.0    | in stock     | 15
(3 rows)
```

Four of those six columns do not exist in the table. `SELECT` describes the
**result**, and the result is computed per row.

## AS gives a column its name

```sql
SELECT name, price * 0.8 FROM products ORDER BY id LIMIT 2;
```

```output
name          | price * 0.8
--------------+------------
Standing desk | 256.0
Desk lamp     | 36.4
(2 rows)
```

Without `AS`, the heading is whatever the database decides to call the
expression — and what it decides differs between databases. Name anything
computed:

```sql
SELECT name AS product, price * 0.8 AS sale_price
FROM products
ORDER BY id
LIMIT 2;
```

```output
product       | sale_price
--------------+-----------
Standing desk | 256.0
Desk lamp     | 36.4
(2 rows)
```

The keyword `AS` is optional in most databases — `price * 0.8 sale_price`
works — but leaving it out makes a missing comma look like an alias:

```sql
SELECT name price FROM products ORDER BY id LIMIT 2;
```

```output
price
-------------
Standing desk
Desk lamp
(2 rows)
```

That query is valid, returns one column, and is almost certainly a typo for
`name, price`. Writing `AS` makes the mistake visible.

## Joining text together

```sql
SELECT
    name || ' (' || category || ')' AS label,
    UPPER(category) AS shouted,
    SUBSTR(name, 1, 5) AS short
FROM products
ORDER BY id
LIMIT 3;
```

```output
label                         | shouted     | short
------------------------------+-------------+------
Standing desk (Furniture)     | FURNITURE   | Stand
Desk lamp (Furniture)         | FURNITURE   | Desk
Mechanical keys (Peripherals) | PERIPHERALS | Mecha
(3 rows)
```

`||` is the standard concatenation operator and works in SQLite, PostgreSQL
and Oracle. **MySQL needs `CONCAT(a, b)`** — in MySQL, `||` means logical OR
unless the server is in ANSI mode.

## Selecting without a table

```sql
SELECT 1 + 1 AS sum, 'hello' AS greeting, LENGTH('hello') AS letters;
```

```output
sum | greeting | letters
----+----------+--------
2   | hello    | 5
(1 row)
```

Useful for testing a function or checking what an expression returns before
putting it into a real query.

## Why it works

A `SELECT` is a description of a result table, not a set of instructions.

When you write `SELECT name, price * 0.8 FROM products`, you are not telling
the database to loop over rows and multiply. You are describing a table that
has two columns, one of which happens to be defined in terms of another
table's column. The database then decides how to produce it — scan the table,
read an index, hand parts of the work to different processors.

That is why the column list can contain expressions at all. There is no
"column" to pick; there is a value to compute for each row of the result. And
it is why `SELECT` is evaluated **late**, after `FROM` and `WHERE` have
decided which rows exist. A column you invent in `SELECT` usually cannot be
used in the `WHERE` of the same query, because when `WHERE` runs that column
does not exist yet.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `SELECT *` in application code | Breaks the day someone adds a column, and breaks quietly | Name the columns |
| Forgetting a comma | `SELECT name price` is valid SQL for "`name`, called `price`" | Always write `AS`, and the typo becomes visible |
| Expecting an alias to work in `WHERE` | `WHERE` runs **before** `SELECT` | Repeat the expression, or wrap the query |
| `\|\|` on MySQL | There it is logical OR | `CONCAT` |

## Practice

<details><summary>Show each product's name and the price including 20% tax, rounded to two places, cheapest first.</summary>

```sql
SELECT name, ROUND(price * 1.2, 2) AS with_tax
FROM products
ORDER BY price;
```

```output
name            | with_tax
----------------+---------
Mouse           | 33.6
Desk lamp       | 54.6
Monitor arm     | 90.3
Mechanical keys | 132.0
Monitor 27in    | 288.0
Standing desk   | 384.0
(6 rows)
```

`ORDER BY price` sorts by the stored column, not the computed one. Sorting by
`with_tax` would give the same order here because the multiplier is positive —
but only by luck, and `ORDER BY` is one of the few places an alias *is*
allowed.

</details>

:::keypoints
- `SELECT` names the columns; `FROM` says where they come from.
- The column list is a list of **expressions**, not only stored columns.
- `AS` names a computed column — and makes a missing comma visible.
- An alias from `SELECT` cannot be used in `WHERE`, because `WHERE` runs first.
- `SELECT *` is fine while exploring and a liability in code that ships.
:::
