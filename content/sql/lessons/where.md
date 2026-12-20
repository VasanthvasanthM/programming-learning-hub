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
...
```

`WHERE` is a test applied to each row independently. Rows that pass come back,
rows that fail do not, and nothing about one row affects the test on another.

## Comparing

```sql
SELECT name, salary
FROM employees
WHERE salary >= 120000
ORDER BY salary DESC;
```

```output
...
```

```sql
SELECT name, department
FROM employees
WHERE department <> 'Engineering'
ORDER BY name;
```

```output
...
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
...
```

Now the trap. These two queries look similar and answer different questions:

```sql
SELECT name, department, salary
FROM employees
WHERE department = 'Sales' OR department = 'Support' AND salary > 100000
ORDER BY name;
```

```output
...
```

```sql
SELECT name, department, salary
FROM employees
WHERE (department = 'Sales' OR department = 'Support') AND salary > 100000
ORDER BY name;
```

```output
...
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
...
```

`NOT` negates the condition after it. It also binds tighter than `AND` and
`OR`, so the same parentheses advice applies.

## Null makes rows disappear from both sides

```sql
SELECT name, country FROM customers WHERE country = 'Japan' ORDER BY id;
```

```output
...
```

```sql
SELECT name, country FROM customers WHERE country <> 'Japan' ORDER BY id;
```

```output
...
```

Eight customers. One matched the first query, six matched the second, and one
matched **neither**. Tom Becker's country is null, and a comparison with null
is not true and not false — it is unknown, and `WHERE` only keeps rows where
the condition is definitely true.

```sql
SELECT name, country FROM customers WHERE country IS NULL ORDER BY id;
```

```output
...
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
...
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

**Mixing `AND` and `OR` without parentheses.** `AND` wins, and the query
quietly answers a different question.

**Using `=` to look for null.** `country = NULL` is never true. Use
`IS NULL`.

**Expecting `<>` to include nulls.** It does not. Write
`country <> 'Japan' OR country IS NULL` if you want them.

**Using a `SELECT` alias in `WHERE`.** It does not exist yet.

**Wrapping the column in a function.** `WHERE UPPER(name) = 'MOUSE'` prevents
the database using an index on `name`. Compare the bare column where you can.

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
...
```

Dates are stored as `YYYY-MM-DD` text here, which sorts correctly as text —
that is exactly why that format is worth using. Note the half-open range:
`>= '2021-01-01' AND < '2023-01-01'` is safer than `<= '2022-12-31'`, which
would miss a timestamp later in that final day.

</details>
