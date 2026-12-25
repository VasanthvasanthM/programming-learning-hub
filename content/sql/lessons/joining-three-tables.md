---
title: Joining three or more tables
description: Chaining joins through a junction table, how granularity changes as you add tables, and why one LEFT JOIN in the middle breaks the whole chain.
kind: lesson
track: sql
block: D · Joins
order: 25
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-21
answer: Joins chain left to right, each one joining the accumulated result to the next table. The thing to track is granularity — what one row means — because every join to a one-to-many relationship multiplies rows and silently inflates every total downstream.
faq:
  - question: Does the order of joins matter?
    answer: Not to the result for inner joins — the planner reorders them freely. It matters for readability, and it matters absolutely once an outer join is involved.
  - question: Why did my SUM double?
    answer: Because a join multiplied the rows. Joining two one-to-many tables to the same parent gives the product, and every value from the parent is then counted once per combination.
  - question: How many joins is too many?
    answer: There is no hard limit, but planners get worse above roughly eight to ten tables. Long chains are usually better split with CTEs.
  - question: Where should the WHERE conditions go?
    answer: Filters on any table can go in WHERE for an all-inner-join query. The moment one join is LEFT, conditions on its right table must move into ON.
---

```sql
SELECT
    c.name     AS customer,
    o.id       AS order_id,
    p.name     AS product,
    oi.quantity
FROM customers   AS c
JOIN orders      AS o  ON o.customer_id = c.id
JOIN order_items AS oi ON oi.order_id = o.id
JOIN products    AS p  ON p.id = oi.product_id
ORDER BY o.id, p.name
LIMIT 6;
```

```output
customer   | order_id | product         | quantity
-----------+----------+-----------------+---------
Ana Silva  | 101      | Desk lamp       | 2
Ana Silva  | 101      | Standing desk   | 1
Ana Silva  | 102      | Mouse           | 1
Ravi Kumar | 103      | Monitor 27in    | 2
Lin Wei    | 104      | Mechanical keys | 1
Lin Wei    | 104      | Mouse           | 2
(6 rows)
```

Four tables, three joins. Each `JOIN` attaches a table to **everything joined
so far**, not just the table on the line above.

Read a multi-table join as a **pipeline**: each `JOIN` takes the result so far
and widens it.

| Shape | Watch for |
| --- | --- |
| A → B → C, each one-to-many | Row count multiplies at each step |
| Two one-to-many branches off **one** parent | **Fan-out** — totals multiply |
| An inner join after a left join | The preservation is undone |
| A junction table (many-to-many) | Two joins, one each side |

:::warning
Fan-out is the dangerous one: two one-to-many joins off the same parent make
every `SUM` and `COUNT` wrong. Aggregate each branch **first**, then join.
:::

## Read it as a pipeline

```text
customers                       8 rows
  JOIN orders                  12 rows   one row per order
    JOIN order_items           17 rows   one row per order LINE
      JOIN products            17 rows   each line has one product
```

```sql
SELECT
    (SELECT COUNT(*) FROM customers) AS step0,
    (SELECT COUNT(*) FROM customers c JOIN orders o ON o.customer_id = c.id) AS step1,
    (SELECT COUNT(*) FROM customers c
        JOIN orders o ON o.customer_id = c.id
        JOIN order_items oi ON oi.order_id = o.id) AS step2,
    (SELECT COUNT(*) FROM customers c
        JOIN orders o ON o.customer_id = c.id
        JOIN order_items oi ON oi.order_id = o.id
        JOIN products p ON p.id = oi.product_id) AS step3;
```

```output
step0 | step1 | step2 | step3
------+-------+-------+------
8     | 12    | 17    | 17
(1 row)
```

The count tells you the **granularity** — what one row of the result means.
It started as a customer, became an order, then an order line, and stayed
there.

Knowing the granularity is the whole skill. Every aggregate in the query has
to be read against it.

## The junction table

`order_items` is a **junction table**: it exists to connect orders and
products, which are many-to-many. An order has many products and a product
appears in many orders.

```sql
SELECT
    p.name                       AS product,
    COUNT(DISTINCT oi.order_id)  AS appeared_in_orders,
    SUM(oi.quantity)             AS units
FROM products    AS p
JOIN order_items AS oi ON oi.product_id = p.id
GROUP BY p.id, p.name
ORDER BY units DESC, p.name;
```

```output
product         | appeared_in_orders | units
----------------+--------------------+------
Mouse           | 4                  | 8
Desk lamp       | 2                  | 5
Mechanical keys | 3                  | 4
Monitor 27in    | 3                  | 4
Monitor arm     | 2                  | 3
Standing desk   | 3                  | 3
(6 rows)
```

You cannot join `products` to `orders` directly — there is no column linking
them. The junction table is the path, and any many-to-many relationship in a
normalised schema has one.

## The fan-out trap

This is the most expensive mistake in multi-table SQL.

```sql setup
CREATE TABLE shipments (order_id INTEGER NOT NULL, carrier TEXT NOT NULL);
INSERT INTO shipments (order_id, carrier) VALUES
    (101, 'AirFast'), (101, 'RoadLine'),
    (104, 'AirFast');
```

Order 101 now has **two** shipments and **two** order lines.

```sql
SELECT
    o.id,
    SUM(oi.quantity * oi.unit_price) AS revenue
FROM orders      AS o
JOIN order_items AS oi ON oi.order_id = o.id
WHERE o.id = 101
GROUP BY o.id;
```

```output
id  | revenue
----+--------
101 | 411.0
(1 row)
```

```sql
SELECT
    o.id,
    SUM(oi.quantity * oi.unit_price) AS revenue
FROM orders      AS o
JOIN order_items AS oi ON oi.order_id = o.id
JOIN shipments   AS s  ON s.order_id = o.id
WHERE o.id = 101
GROUP BY o.id;
```

```output
id  | revenue
----+--------
101 | 822.0
(1 row)
```

The revenue **doubled**, and the only change was joining a table the sum does
not mention.

Two lines crossed with two shipments gives four rows, so every line value is
counted twice. The query runs, the number is plausible, and it is wrong.

**Two one-to-many joins hanging off the same parent multiply each other.**
The fix is to aggregate each branch separately before combining:

```sql
WITH line_totals AS (
    SELECT order_id, SUM(quantity * unit_price) AS revenue
    FROM order_items GROUP BY order_id
),
shipment_counts AS (
    SELECT order_id, COUNT(*) AS shipments
    FROM shipments GROUP BY order_id
)
SELECT
    o.id,
    lt.revenue,
    COALESCE(sc.shipments, 0) AS shipments
FROM orders AS o
LEFT JOIN line_totals     AS lt ON lt.order_id = o.id
LEFT JOIN shipment_counts AS sc ON sc.order_id = o.id
WHERE o.id IN (101, 104, 105)
ORDER BY o.id;
```

```output
id  | revenue | shipments
----+---------+----------
101 | 411.0   | 2
104 | 166.0   | 1
105 | 240.0   | 0
(3 rows)
```

Each branch is collapsed to one row per order **before** the join, so nothing
can multiply. This is the standard shape for any report that combines several
one-to-many relationships.

## One LEFT JOIN changes everything after it

```sql
SELECT
    c.name,
    o.id   AS order_id,
    p.name AS product
FROM customers        AS c
LEFT JOIN orders      AS o  ON o.customer_id = c.id
JOIN order_items      AS oi ON oi.order_id = o.id
JOIN products         AS p  ON p.id = oi.product_id
WHERE c.id IN (1, 6)
ORDER BY c.id, o.id;
```

```output
name      | order_id | product
----------+----------+--------------
Ana Silva | 101      | Standing desk
Ana Silva | 101      | Desk lamp
Ana Silva | 102      | Mouse
Ana Silva | 109      | Monitor 27in
Ana Silva | 109      | Monitor arm
(5 rows)
```

Tom Becker is gone, despite the `LEFT JOIN` that was there to keep him.

The left join produced his row with `o.id = NULL`. The next join — an inner
one — tried to match `oi.order_id = NULL`, found nothing, and discarded him.
An inner join **anywhere later in the chain** undoes a left join earlier in
it.

```sql
SELECT
    c.name,
    o.id   AS order_id,
    p.name AS product
FROM customers        AS c
LEFT JOIN orders      AS o  ON o.customer_id = c.id
LEFT JOIN order_items AS oi ON oi.order_id = o.id
LEFT JOIN products    AS p  ON p.id = oi.product_id
WHERE c.id IN (1, 6)
ORDER BY c.id, o.id;
```

```output
name       | order_id | product
-----------+----------+--------------
Ana Silva  | 101      | Standing desk
Ana Silva  | 101      | Desk lamp
Ana Silva  | 102      | Mouse
Ana Silva  | 109      | Monitor 27in
Ana Silva  | 109      | Monitor arm
Tom Becker | NULL     | NULL
(6 rows)
```

**Once the chain starts with `LEFT`, every join after it must be `LEFT`.**

## Order and readability

```sql
SELECT p.name AS product, c.name AS customer, oi.quantity
FROM products    AS p
JOIN order_items AS oi ON oi.product_id = p.id
JOIN orders      AS o  ON o.id = oi.order_id
JOIN customers   AS c  ON c.id = o.customer_id
WHERE p.category = 'Displays'
ORDER BY p.name, c.name
LIMIT 5;
```

```output
product      | customer   | quantity
-------------+------------+---------
Monitor 27in | Ana Silva  | 1
Monitor 27in | Lin Wei    | 1
Monitor 27in | Ravi Kumar | 2
Monitor arm  | Ana Silva  | 1
Monitor arm  | Lin Wei    | 2
(5 rows)
```

Same four tables, started from the other end. For inner joins the result is
identical and the planner chooses its own order regardless — so order the
`FROM` clause to tell the **reader** a story, starting from whatever the
query is fundamentally about.

## Why it works

A multi-table join is left-associative: `A JOIN B JOIN C` means
`(A JOIN B) JOIN C`. Each step takes the accumulated result and joins the
next table to it, which is why `ON` conditions can reference any table
mentioned earlier and none mentioned later.

Granularity follows from the row-count rule applied repeatedly. Each join
multiplies each existing row by the number of matches it finds — one match
leaves the count alone, several multiply it. So the granularity of the final
result is the finest-grained table in the chain, and every aggregate must be
interpreted at that level. `SUM(oi.quantity)` is right at line granularity;
`SUM(o.total)` would be wrong there, because the order's total appears once
per line.

That is also exactly why the fan-out trap exists. Two independent one-to-many
branches are not a chain but a fork, and joining both produces their
**product**. The database is not confused — it is faithfully computing all
combinations of lines and shipments. The query asked the wrong question.

The left-join rule is the same reasoning applied to nulls. A left join's
repair rows carry nulls in the right-hand columns, and a later inner join
tests those nulls, gets unknown, and drops them.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Two one-to-many joins off the same parent | Totals multiply | Aggregate each branch first |
| An inner join after a left join | Undoes the preservation | Keep the chain all-left |
| Not tracking granularity | Every `SUM` and `COUNT` depends on it | Say what one row means at each step |
| `COUNT(*)` where you meant `COUNT(DISTINCT o.id)` | Counts lines, not orders | Count the right thing |
| Ten tables in one query | The planner and the reader both struggle | Split it with CTEs |

## Practice

<details><summary>Revenue per customer per category, shipped orders only, highest first.</summary>

```sql
SELECT
    c.name                                     AS customer,
    p.category,
    ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue
FROM customers   AS c
JOIN orders      AS o  ON o.customer_id = c.id
JOIN order_items AS oi ON oi.order_id = o.id
JOIN products    AS p  ON p.id = oi.product_id
WHERE o.status = 'shipped'
GROUP BY c.id, c.name, p.category
ORDER BY revenue DESC, c.name, p.category;
```

```output
customer    | category    | revenue
------------+-------------+--------
Ana Silva   | Furniture   | 411.0
Lin Wei     | Furniture   | 320.0
Ana Silva   | Displays    | 315.25
Ravi Kumar  | Peripherals | 248.0
Lin Wei     | Peripherals | 166.0
Lin Wei     | Displays    | 150.5
Sam Okafor  | Furniture   | 136.5
Yuki Tanaka | Peripherals | 112.0
Ana Silva   | Peripherals | 28.0
(9 rows)
```

Four tables, line granularity, and `SUM(oi.quantity * oi.unit_price)` is
correct at that granularity — each line is counted exactly once. The
`shipments` table is deliberately not joined: it would double every figure
for order 101 and nothing in the output would say so.

</details>

:::keypoints
- Each join widens the running result — read it as a pipeline, left to right.
- Always know what **one row** means at each stage; that is "granularity".
- Two one-to-many branches off one parent multiply your totals: aggregate first.
- An inner join anywhere in the chain cancels every left join before it.
- Past a few tables, CTEs beat one long `FROM` clause.
:::
