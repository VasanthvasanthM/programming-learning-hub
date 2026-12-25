---
title: DISTINCT — removing duplicate rows
description: How DISTINCT applies to the whole row rather than one column, what it costs, why it treats nulls as equal, and when GROUP BY is the better answer.
kind: lesson
track: sql
block: A · Getting started
order: 6
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-20
answer: DISTINCT removes duplicate rows from a result, considering every selected column together. It is not a function and cannot be applied to one column of several — adding a column changes what counts as a duplicate.
faq:
  - question: Can I make just one column distinct?
    answer: No. DISTINCT applies to the whole select list. If you want one row per customer with other columns alongside, you want GROUP BY or a window function.
  - question: Does DISTINCT treat nulls as equal?
    answer: Yes, which is the opposite of how = treats them. Two null rows collapse into one, even though NULL = NULL is unknown.
  - question: Is DISTINCT slow?
    answer: It has to compare every row with every other, usually by sorting or hashing. On a large result that is real work, and it is often a sign the query is producing duplicates it should not.
  - question: What is the difference from GROUP BY?
    answer: With no aggregate they produce the same rows. GROUP BY can then aggregate per group, which DISTINCT cannot — so reach for GROUP BY if you will ever want a count.
---

```sql
SELECT DISTINCT category FROM products ORDER BY category;
```

```output
category
-----------
Displays
Furniture
Peripherals
(3 rows)
```

Six products, three categories. `DISTINCT` collapsed the repeats.

:::warning
`DISTINCT` applies to the **whole row**, never to one column. Adding a column to
the `SELECT` list silently changes what counts as a duplicate.
:::

| Written | Means |
| --- | --- |
| `SELECT DISTINCT a, b` | Distinct **pairs** of `a` and `b` |
| `SELECT DISTINCT(a), b` | Exactly the same — the brackets do nothing |
| `COUNT(DISTINCT a)` | How many different `a` values |
| `GROUP BY a` | Distinct `a`, **and** room to aggregate |

:::tip
Reaching for `DISTINCT` to remove duplicates a join created is a sign the join
is at the wrong granularity. Fix the join, or use `EXISTS`.
:::

## It applies to the whole row

This is the thing people get wrong, and it is worth seeing rather than being
told.

```sql
SELECT DISTINCT category FROM products ORDER BY category;
```

```output
category
-----------
Displays
Furniture
Peripherals
(3 rows)
```

```sql
SELECT DISTINCT category, price FROM products ORDER BY category, price;
```

```output
category    | price
------------+------
Displays    | 75.25
Displays    | 240.0
Furniture   | 45.5
Furniture   | 320.0
Peripherals | 28.0
Peripherals | 110.0
(6 rows)
```

Adding `price` did not give three rows with a price attached. It gave six,
because `DISTINCT` now asks whether the **pair** is unique, and every pair is.

`DISTINCT` is not a function applied to a column. It is a modifier on the
whole `SELECT`, and there is no syntax for `SELECT DISTINCT(category), price`
that means what people hope — the parentheses are just grouping, and that
query is identical to the one above.

## Nulls collapse

```sql
SELECT DISTINCT country FROM customers ORDER BY (country IS NULL), country;
```

```output
country
---------
Egypt
India
Japan
Nigeria
Portugal
Singapore
Sweden
NULL
(8 rows)
```

Eight customers, seven countries, one null — and exactly one null row in the
result.

That is worth pausing on, because it contradicts the rule from the `WHERE`
page. `NULL = NULL` is **unknown**, so a comparison never matches. But
`DISTINCT` does not use `=`; it uses a notion of "not distinct from", under
which two nulls are the same thing. The same rule applies to `GROUP BY` and
to `UNION`.

## Counting distinct values

```sql
SELECT COUNT(*) AS rows, COUNT(country) AS with_country, COUNT(DISTINCT country) AS countries
FROM customers;
```

```output
rows | with_country | countries
-----+--------------+----------
8    | 7            | 7
(1 row)
```

Three different numbers from one table:

- `COUNT(*)` counts rows — all eight.
- `COUNT(country)` counts **non-null** values — seven.
- `COUNT(DISTINCT country)` counts distinct non-null values — seven here,
  because no two customers share a country.

Inside an aggregate, `DISTINCT` does apply to that one expression. That is a
different `DISTINCT` from the one after `SELECT`, which is why it is allowed.

## DISTINCT often means the query is wrong

A `DISTINCT` added to make duplicates go away is usually treating a symptom.

```sql
SELECT c.name, o.id
FROM customers AS c
JOIN orders AS o ON o.customer_id = c.id
WHERE c.id = 1
ORDER BY o.id;
```

```output
name      | id
----------+----
Ana Silva | 101
Ana Silva | 102
Ana Silva | 109
(3 rows)
```

Ana appears three times because she has three orders. That is correct — the
join produces one row per order.

```sql
SELECT DISTINCT c.name
FROM customers AS c
JOIN orders AS o ON o.customer_id = c.id
ORDER BY c.name;
```

```output
name
-------------
Ana Silva
Lin Wei
Mia Johansson
Ravi Kumar
Sam Okafor
Yuki Tanaka
(6 rows)
```

That is a reasonable use: *which customers have ordered at all*. But it is
doing the work of a different question, and the honest version says so:

```sql
SELECT c.name
FROM customers AS c
WHERE EXISTS (SELECT 1 FROM orders AS o WHERE o.customer_id = c.id)
ORDER BY c.name;
```

```output
name
-------------
Ana Silva
Lin Wei
Mia Johansson
Ravi Kumar
Sam Okafor
Yuki Tanaka
(6 rows)
```

Same answer. `EXISTS` can stop at the first matching order per customer;
`DISTINCT` builds every duplicate row and then removes them. On a customer
with ten thousand orders that difference is the whole query.

## DISTINCT against GROUP BY

With no aggregate, they do the same thing:

```sql
SELECT DISTINCT department FROM employees ORDER BY department;
```

```output
department
-----------
Engineering
Executive
Sales
Support
(4 rows)
```

```sql
SELECT department FROM employees GROUP BY department ORDER BY department;
```

```output
department
-----------
Engineering
Executive
Sales
Support
(4 rows)
```

Identical. The difference is what you can do next:

```sql
SELECT department, COUNT(*) AS people, ROUND(AVG(salary)) AS average
FROM employees
GROUP BY department
ORDER BY department;
```

```output
department  | people | average
------------+--------+---------
Engineering | 4      | 120250.0
Executive   | 1      | 185000.0
Sales       | 3      | 101333.0
Support     | 2      | 67000.0
(4 rows)
```

`DISTINCT` cannot do that. If there is any chance you will want a count or a
total per group, start with `GROUP BY`.

## Why it works

`DISTINCT` is a set operation: it turns a bag of rows into a set of rows.

To do it, the database must compare every row with every other, which it does
by sorting the result or by building a hash table of rows it has already
seen. Either way the cost is real and it is paid **after** the rows have been
produced — `DISTINCT` is evaluated after `SELECT`, which is why it can only
see the columns you selected and why adding a column changes the answer.

That ordering explains the one syntax people reach for and cannot have.
`SELECT DISTINCT ON (category) category, price` would need the database to
pick *which* price to keep, and the standard has no opinion on that, so there
is no standard syntax for it. PostgreSQL added `DISTINCT ON` as an extension;
everywhere else the answer is a window function or a `GROUP BY` with an
aggregate that says explicitly which value you want.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting it to apply to one column | It applies to all of them | `GROUP BY`, or a window function |
| `SELECT DISTINCT(col), other` | The brackets do nothing; still distinct on both | Remove them, and think again |
| `DISTINCT` to hide join duplicates | Masks a wrong join | Fix the join, or use `EXISTS` |
| Assuming nulls behave as in `WHERE` | They **collapse** here — all nulls are one value | Expected, but worth knowing |
| `DISTINCT` where a count follows | Two passes over the same idea | `GROUP BY` does both |

## Practice

<details><summary>How many distinct unit prices appear across all order lines, and how many lines are there?</summary>

```sql
SELECT COUNT(*) AS lines, COUNT(DISTINCT unit_price) AS prices
FROM order_items;
```

```output
lines | prices
------+-------
17    | 6
(1 row)
```

Seventeen lines drawing on six distinct prices — one per product, because
nothing in this dataset was ever discounted. A gap between those two numbers
is normal; a `prices` count **higher** than the number of products would mean
the same product had been sold at different prices, which is exactly what
storing `unit_price` on the line is designed to allow.

</details>

:::keypoints
- `DISTINCT` deduplicates the entire selected row, not a single column.
- The brackets in `DISTINCT(col)` are decoration — it is still every column.
- Nulls collapse together here, unlike in `WHERE`.
- `DISTINCT` on a joined query usually means the join is wrong.
- `GROUP BY` gives you distinct values **and** somewhere to aggregate.
:::
