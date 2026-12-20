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
...
```

Cheapest first. `ORDER BY` runs near the end of the query, after the rows have
been chosen, so it sorts the result rather than the table.

## Direction, per column

```sql
SELECT name, salary FROM employees ORDER BY salary DESC LIMIT 4;
```

```output
...
```

```sql
SELECT name, department, salary
FROM employees
ORDER BY department ASC, salary DESC;
```

```output
...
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
...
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
...
```

**Any query with `LIMIT` needs a total order.** Without one, "the top 3" is
not a well-defined set of rows, and page 2 of a paginated list can repeat a
row from page 1.

## Sorting text

```sql
SELECT name FROM customers ORDER BY name LIMIT 4;
```

```output
...
```

Text sorts by character code, which puts every uppercase letter before every
lowercase one in ASCII:

```sql
SELECT value FROM (SELECT 'banana' AS value UNION ALL SELECT 'Apple' UNION ALL SELECT 'cherry')
ORDER BY value;
```

```output
...
```

`Apple` first is correct by code point and wrong by every human expectation
for a list of fruit. Sort case-insensitively when the list is for a person to
read:

```sql
SELECT value FROM (SELECT 'banana' AS value UNION ALL SELECT 'Apple' UNION ALL SELECT 'cherry')
ORDER BY LOWER(value);
```

```output
...
```

PostgreSQL and MySQL offer collations that handle this properly, including
accented characters, which `LOWER` does not.

## Where nulls go

```sql
SELECT name, country FROM customers ORDER BY country LIMIT 4;
```

```output
...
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
...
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
...
```

`ORDER BY` runs after `SELECT`, so it can use an alias — one of the few
places that works. You can also sort by an expression that is not selected at
all:

```sql
SELECT name FROM products ORDER BY LENGTH(name) DESC, name LIMIT 3;
```

```output
...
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

**`LIMIT` without a total order.** The "top 3" changes between runs when rows
tie. Always add a unique column such as the primary key as the last sort key.

**Assuming null placement.** It differs by database. Make it explicit.

**Sorting numbers stored as text.** `'10' < '9'` is true as text. Store
numbers as numbers, or cast before sorting.

**Sorting a huge result to show ten rows.** The database still sorts
everything. An index on the sort column lets it stop early instead.

## Practice

<details><summary>List every employee by department, highest paid first, with ties broken by who was hired earlier.</summary>

```sql
SELECT department, name, salary, hired_on
FROM employees
ORDER BY department, salary DESC, hired_on, id;
```

```output
...
```

Four sort keys, and the last one is the primary key. That final key is what
makes the order **total** — with it, there is exactly one correct answer and
the query returns the same rows in the same order every time.

</details>
