---
title: What a table really is
description: Rows, columns, types and keys — what a relational table guarantees, what it does not, and why the order of rows is never one of them.
kind: lesson
track: sql
block: A · Getting started
order: 1
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-20
answer: A table is an unordered set of rows, each with the same named, typed columns. Everything else in SQL follows from that — especially the fact that rows have no order until you ask for one.
faq:
  - question: Do rows have an order?
    answer: No. A table is a set. A query without ORDER BY may return rows in any order, and that order can change when the data grows or an index is added.
  - question: Is a spreadsheet a table?
    answer: Close enough to start, but a spreadsheet lets any cell hold anything and lets you rely on row order. A table enforces types per column and promises nothing about order.
  - question: What makes a row unique?
    answer: Its primary key, if the table has one. Without a key, two identical rows are allowed and nothing can tell them apart.
  - question: Why are there nulls?
    answer: Because some facts are genuinely unknown or do not apply. Null is not zero and not an empty string; it is the absence of a value, and it has its own rules.
---

```sql
SELECT * FROM products;
```

```output
id | name            | category    | price
---+-----------------+-------------+------
1  | Standing desk   | Furniture   | 320.0
2  | Desk lamp       | Furniture   | 45.5
3  | Mechanical keys | Peripherals | 110.0
4  | Mouse           | Peripherals | 28.0
5  | Monitor 27in    | Displays    | 240.0
6  | Monitor arm     | Displays    | 75.25
(6 rows)
```

Six rows, four columns. Every row has exactly those four columns, and every
value in the `price` column is a number. That is the deal a table makes.

A table is a named set of **rows**, each with the same named, typed **columns**.

| Idea | What it means |
| --- | --- |
| Column | A name **and** a type, fixed for every row |
| Row | One fact about one thing |
| Row order | **Does not exist** — only `ORDER BY` creates one |
| `NULL` | A third state: not a value, not empty |
| Primary key | What tells two rows apart |
| Foreign key | A column pointing at another table's key |

## Columns are named and typed

A column has a name and a declared type, and that type applies to the whole
column rather than to individual cells.

```sql
SELECT name, typeof(name) AS name_type, price, typeof(price) AS price_type
FROM products
ORDER BY id
LIMIT 2;
```

```output
name          | name_type | price | price_type
--------------+-----------+-------+-----------
Standing desk | text      | 320.0 | real
Desk lamp     | text      | 45.5  | real
(2 rows)
```

This is the first real difference from a spreadsheet. In a spreadsheet any
cell can hold anything, and a stray `"N/A"` in a column of numbers is your
problem to find later. In a table the column has a type, and in most databases
the insert simply fails.

## A row is one fact

Each row says one complete thing: *this product exists, is called a standing
desk, is furniture, and costs 320*. Nothing in a row depends on the row above
it or the row below it.

```sql
SELECT id, name, price
FROM products
WHERE category = 'Displays'
ORDER BY id;
```

```output
id | name         | price
---+--------------+------
5  | Monitor 27in | 240.0
6  | Monitor arm  | 75.25
(2 rows)
```

Two rows came back and the other four were irrelevant to the question. You
never remove the rows you do not want; you describe the ones you do.

## There is no row order

This is the fact people take longest to believe.

```sql
SELECT name FROM products WHERE category = 'Furniture';
```

```output
name
-------------
Standing desk
Desk lamp
(2 rows)
```

That order looks like insertion order, and on this tiny table with this
database it is. **It is not promised.** Add an index, grow the table, run the
same query on PostgreSQL, or let the planner choose a different strategy, and
the order can change with no warning and no error.

The only way to have an order is to ask for one:

```sql
SELECT name, price FROM products WHERE category = 'Furniture' ORDER BY price;
```

```output
name          | price
--------------+------
Desk lamp     | 45.5
Standing desk | 320.0
(2 rows)
```

## Null is a third thing

```sql
SELECT id, name, country FROM customers WHERE id IN (5, 6, 7) ORDER BY id;
```

```output
id | name          | country
---+---------------+--------
5  | Mia Johansson | Sweden
6  | Tom Becker    | NULL
7  | Yuki Tanaka   | Japan
(3 rows)
```

`Tom Becker`'s country is not an empty string and not `'unknown'`. It is
**null**: the database recording that it does not know. Null has its own
comparison rules, which catch everyone at least once and get a page of their
own.

## Keys tell rows apart

```sql
SELECT id, name, country FROM customers WHERE id = 3;
```

```output
id | name    | country
---+---------+----------
3  | Lin Wei | Singapore
(1 row)
```

One row, and you can know it will be one row before running it, because `id`
is the **primary key**: declared unique, so at most one row can carry any
given value.

That guarantee is what lets other tables point at a customer by number alone,
and what lets the database find the row without reading the others.

## Tables point at each other

```sql
SELECT o.id AS order_id, o.ordered_on, c.name AS customer
FROM orders AS o
JOIN customers AS c ON c.id = o.customer_id
WHERE o.customer_id = 1
ORDER BY o.id;
```

```output
order_id | ordered_on | customer
---------+------------+----------
101      | 2024-03-01 | Ana Silva
102      | 2024-04-17 | Ana Silva
109      | 2024-09-28 | Ana Silva
(3 rows)
```

`orders.customer_id` holds a number that matches `customers.id`. The customer's
name is stored **once**, in one place, and referred to from everywhere else.
That is the whole idea the word *relational* names.

## Why it works

A relational table is deliberately a very small promise:

- **A fixed set of named columns**, the same for every row.
- **A declared type per column**, so the data has a shape.
- **A set of rows**, with no order and no position.
- **Optionally a key**, making rows individually addressable.

Everything else in SQL is built on top. `WHERE` filters the set, `ORDER BY`
imposes an order the set does not have, `JOIN` matches rows between two sets,
`GROUP BY` partitions the set into smaller sets.

The part that pays off is the one that feels like a restriction. Because rows
have no order and no position, the database is free to store them however it
likes, read them in any order, use an index, or split the work across several
processors — and your query still returns the right answer. You describe
*what* you want; the planner decides *how*. That trade is why SQL has
outlived every language that competed with it.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Relying on the order rows come back | Works until the table grows, then changes | `ORDER BY`, every time order matters |
| Treating `NULL` as empty | `country = ''` and `country <> 'Japan'` both miss it | `IS NULL` |
| Storing a value in two places | The two disagree eventually | Store it once and refer to it |
| Assuming a table has a key | Two identical rows, and no query can tell them apart | Declare a primary key |

## Practice

<details><summary>Which products cost more than 100, cheapest first?</summary>

```sql
SELECT name, price FROM products WHERE price > 100 ORDER BY price;
```

```output
name            | price
----------------+------
Mechanical keys | 110.0
Monitor 27in    | 240.0
Standing desk   | 320.0
(3 rows)
```

Three rows out of six. `WHERE` chose the rows, `ORDER BY` gave them an order
they did not otherwise have.

</details>

:::keypoints
- A table's columns are named and typed; every row has all of them.
- There is **no** inherent row order — `ORDER BY` is the only thing that creates one.
- `NULL` means "no value here", and is neither empty string nor zero.
- A primary key is what makes a row addressable; without one, duplicates are untouchable.
- A fact should be stored once, and referred to by key from everywhere else.
:::
