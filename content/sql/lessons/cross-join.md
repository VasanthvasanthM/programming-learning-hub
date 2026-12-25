---
title: CROSS JOIN
description: Every combination of two tables, the three times you actually want one, and how an accidental cross join takes a server down.
kind: lesson
track: sql
block: D · Joins
order: 23
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-21
answer: A cross join pairs every row of one table with every row of another, producing the product of the row counts. It is occasionally exactly right — generating combinations or filling gaps in a report — and far more often an accident.
faq:
  - question: How many rows does a cross join produce?
    answer: The product. 1,000 rows crossed with 1,000 rows is a million; crossed with another 1,000 it is a billion. The growth is what makes the accidental version dangerous.
  - question: What causes an accidental cross join?
    answer: Comma syntax with a forgotten WHERE condition, or a join condition that is accidentally always true. Both run without error.
  - question: Is CROSS JOIN ever the right answer?
    answer: Yes — generating every combination, producing a complete date or category grid to left-join real data onto, and creating test data.
  - question: Is it the same as a comma?
    answer: Yes in effect. FROM a, b and FROM a CROSS JOIN b produce the same rows; the explicit keyword says you meant it.
---

```sql setup
CREATE TABLE sizes   (size   TEXT NOT NULL);
CREATE TABLE colours (colour TEXT NOT NULL);
INSERT INTO sizes   (size)   VALUES ('S'), ('M'), ('L');
INSERT INTO colours (colour) VALUES ('red'), ('blue');
```

```sql
SELECT s.size, c.colour
FROM sizes AS s
CROSS JOIN colours AS c
ORDER BY s.size, c.colour;
```

```output
size | colour
-----+-------
L    | blue
L    | red
M    | blue
M    | red
S    | blue
S    | red
(6 rows)
```

Three sizes, two colours, six rows. No condition, so every pair survives.

A cross join returns **every pair** — the row count is the product of the two
tables.

| Tables | Rows out |
| --- | --- |
| 10 × 10 | 100 |
| 1,000 × 1,000 | 1,000,000 |

**When it is the right tool**

| Use | For |
| --- | --- |
| Generating combinations | Every size × every colour |
| A complete grid | Every month × every category, so gaps can be filled |
| A series | Numbers or dates to join against |

:::warning
Cross join the small **distinct lists**, never the base tables.
:::

## The row count is a product

```sql
SELECT
    (SELECT COUNT(*) FROM customers) AS customers,
    (SELECT COUNT(*) FROM products)  AS products,
    (SELECT COUNT(*) FROM customers CROSS JOIN products) AS combinations;
```

```output
customers | products | combinations
----------+----------+-------------
8         | 6        | 48
(1 row)
```

Eight times six is forty-eight. That scales badly in a way worth internalising:

```text
   1,000  x   1,000  =         1,000,000
   1,000  x  10,000  =        10,000,000
  10,000  x  10,000  =       100,000,000
 100,000  x 100,000  =    10,000,000,000
```

A cross join between two modest tables produces more rows than the database
can return, and it will keep trying. This is the single most effective way to
take a production database down with one query.

## Use 1 · generating combinations

```sql
SELECT p.name AS product, s.size
FROM products AS p
CROSS JOIN sizes AS s
WHERE p.category = 'Furniture'
ORDER BY p.name, s.size;
```

```output
product       | size
--------------+-----
Desk lamp     | L
Desk lamp     | M
Desk lamp     | S
Standing desk | L
Standing desk | M
Standing desk | S
(6 rows)
```

Every product in every size — a catalogue grid, a variant matrix, a test
plan. The combinations do not exist in any table; the cross join creates
them.

## Use 2 · a complete grid to fill gaps

This is the use that justifies the page.

```sql
SELECT o.status, p.category, SUM(oi.quantity) AS units
FROM order_items AS oi
JOIN orders      AS o ON o.id = oi.order_id
JOIN products    AS p ON p.id = oi.product_id
GROUP BY o.status, p.category
ORDER BY o.status, p.category;
```

```output
status    | category    | units
----------+-------------+------
cancelled | Displays    | 2
cancelled | Furniture   | 1
pending   | Displays    | 1
pending   | Peripherals | 1
shipped   | Displays    | 4
shipped   | Furniture   | 7
shipped   | Peripherals | 11
(7 rows)
```

Seven rows. There are three statuses and three categories, so a complete grid
would have nine — two combinations have no data and are therefore **absent**,
not zero.

A report with missing rows is usually wrong. Build the grid first, then left
join the data onto it:

```sql
SELECT
    s.status,
    c.category,
    COALESCE(SUM(oi.quantity), 0) AS units
FROM (SELECT DISTINCT status FROM orders)     AS s
CROSS JOIN (SELECT DISTINCT category FROM products) AS c
LEFT JOIN orders      AS o  ON o.status = s.status
LEFT JOIN order_items AS oi ON oi.order_id = o.id
LEFT JOIN products    AS p  ON p.id = oi.product_id AND p.category = c.category
GROUP BY s.status, c.category
ORDER BY s.status, c.category;
```

```output
status    | category    | units
----------+-------------+------
cancelled | Displays    | 3
cancelled | Furniture   | 3
cancelled | Peripherals | 3
pending   | Displays    | 2
pending   | Furniture   | 2
pending   | Peripherals | 2
shipped   | Displays    | 22
shipped   | Furniture   | 22
shipped   | Peripherals | 22
(9 rows)
```

Nine rows now, with explicit zeroes.

Read that query carefully though — the numbers are **not** the same as the
first query's. The `LEFT JOIN` chain lets a line match on status while its
product belongs to a different category, so the quantities get counted into
the wrong cells. The grid is right and the aggregation is wrong.

The correct form aggregates first and joins the summary onto the grid:

```sql
WITH totals AS (
    SELECT o.status, p.category, SUM(oi.quantity) AS units
    FROM order_items AS oi
    JOIN orders      AS o ON o.id = oi.order_id
    JOIN products    AS p ON p.id = oi.product_id
    GROUP BY o.status, p.category
)
SELECT
    s.status,
    c.category,
    COALESCE(t.units, 0) AS units
FROM (SELECT DISTINCT status FROM orders)           AS s
CROSS JOIN (SELECT DISTINCT category FROM products) AS c
LEFT JOIN totals AS t ON t.status = s.status AND t.category = c.category
ORDER BY s.status, c.category;
```

```output
status    | category    | units
----------+-------------+------
cancelled | Displays    | 2
cancelled | Furniture   | 1
cancelled | Peripherals | 0
pending   | Displays    | 1
pending   | Furniture   | 0
pending   | Peripherals | 1
shipped   | Displays    | 4
shipped   | Furniture   | 7
shipped   | Peripherals | 11
(9 rows)
```

Nine rows, and now the seven real totals match the first query exactly with
two explicit zeroes added. **Cross join to make the grid, aggregate
separately, left join the two together.** That is the pattern worth keeping.

## Use 3 · generating a series

```sql
WITH RECURSIVE digits(n) AS (
    SELECT 0
    UNION ALL
    SELECT n + 1 FROM digits WHERE n < 9
)
SELECT a.n * 10 + b.n AS number
FROM digits AS a
CROSS JOIN digits AS b
WHERE a.n * 10 + b.n BETWEEN 1 AND 12
ORDER BY number;
```

```output
number
------
1
2
3
4
5
6
7
8
9
10
11
12
(12 rows)
```

Ten rows crossed with ten rows gives a hundred, enough to number anything up
to 99. Cross-join three of them and you have a thousand — the classic trick
for generating a date series or filling a numbers table.

## The accident

```sql
SELECT COUNT(*) FROM customers AS c, orders AS o;
```

```output
COUNT(*)
--------
96
(1 row)
```

```sql
SELECT COUNT(*) FROM customers AS c, orders AS o WHERE o.customer_id = c.id;
```

```output
COUNT(*)
--------
12
(1 row)
```

The only difference is the `WHERE`. Forget it and you get ninety-six rows
instead of twelve — on these tables a curiosity, on real ones an outage.

There is a subtler version that explicit `JOIN … ON` does not protect you
from:

```sql
SELECT COUNT(*) AS rows
FROM customers AS c
JOIN orders    AS o ON 1 = 1;
```

```output
rows
----
96
(1 row)
```

A condition that is always true is a cross join with extra syntax. The same
thing happens with `ON c.id = c.id` — a typo where the second table's alias
should have been.

**The check that catches all of these is the row count.** After writing a
join, ask what the count should be, then look.

## Why it works

A cross join is the relational product with no selection applied — the
starting point every other join is defined from.

That is why it needs no `ON` clause: there is nothing to filter. And it is
why the row count is exactly the product, with no planner cleverness
available to reduce it. An inner join can use an index to find matching rows
directly; a cross join has no matching to do, so every pair must genuinely be
produced. The work is proportional to the output, and the output is the
product.

The grid pattern works because of the same property from the other direction.
A cross join is the only operation that produces combinations which do not
exist in the data — and "every status with every category, including the ones
nobody ordered" is precisely a set of combinations that does not exist in the
data. No join of real tables can invent them; only a product can.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Comma syntax with a forgotten condition | A silent product | Explicit `JOIN ... ON` |
| `ON 1 = 1` | Explicit syntax, cross-join semantics | Say `CROSS JOIN` if you mean it |
| Cross joining large tables to build a grid | Millions of rows | Cross join the distinct lists |
| Aggregating across a cross-joined grid directly | Rows match the wrong cells | Aggregate first, then join to the grid |
| Not checking the row count | It is the only symptom | Check it |

## Practice

<details><summary>Produce a complete order-count grid: every customer against every status, zeroes included, for the first three customers.</summary>

```sql
WITH counts AS (
    SELECT customer_id, status, COUNT(*) AS orders
    FROM orders
    GROUP BY customer_id, status
)
SELECT
    c.name,
    s.status,
    COALESCE(n.orders, 0) AS orders
FROM customers AS c
CROSS JOIN (SELECT DISTINCT status FROM orders) AS s
LEFT JOIN counts AS n ON n.customer_id = c.id AND n.status = s.status
WHERE c.id <= 3
ORDER BY c.id, s.status;
```

```output
name       | status    | orders
-----------+-----------+-------
Ana Silva  | cancelled | 0
Ana Silva  | pending   | 0
Ana Silva  | shipped   | 3
Ravi Kumar | cancelled | 1
Ravi Kumar | pending   | 0
Ravi Kumar | shipped   | 1
Lin Wei    | cancelled | 0
Lin Wei    | pending   | 1
Lin Wei    | shipped   | 2
(9 rows)
```

Three customers times three statuses is nine rows, every one present. Ravi
Kumar shows `1` cancelled and `0` pending — which an inner join or a plain
`GROUP BY` would have left out entirely, and a reader would have had to
notice the absence rather than read the zero.

</details>

:::keypoints
- A cross join produces the product of the two row counts.
- Deliberate uses: combinations, a complete grid to fill gaps, generating a series.
- An accidental one comes from comma syntax with the condition left out.
- Build grids from small distinct lists, not from base tables.
- Aggregate first and then join to the grid, or the totals land in the wrong cells.
:::
