---
title: What a join really is
description: A join is a filtered cross product — see every combination, then the condition that keeps a few, and why that explains duplicate rows.
kind: lesson
track: sql
block: D · Joins
order: 19
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-21
answer: A join pairs every row of one table with every row of another, then keeps the pairs that satisfy the ON condition. Understanding it as "all combinations, then filtered" explains duplicates, missing rows and row counts in one idea.
faq:
  - question: Does the database really build every combination?
    answer: No. The planner uses indexes, hashes or sorted merges to find matches directly. But the RESULT is defined as if it did, which is what matters for predicting what comes back.
  - question: Why did my join produce more rows than the table has?
    answer: Because a row on one side matched several rows on the other. One customer with three orders becomes three rows. That is correct behaviour, not a bug.
  - question: Does the order of the tables matter?
    answer: Not for an inner join — the result is the same either way. It matters for LEFT and RIGHT joins, where one side is preserved.
  - question: What is the difference between ON and WHERE?
    answer: For an inner join, none in practice. For an outer join it matters enormously, and that has a section on the LEFT JOIN page.
---

Start with no condition at all. This is a **cross join**: every row of one
table paired with every row of the other.

```sql setup
CREATE TABLE sizes  (size TEXT NOT NULL);
CREATE TABLE colours (colour TEXT NOT NULL);
INSERT INTO sizes  (size)   VALUES ('S'), ('M'), ('L');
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

Three sizes, two colours, six rows. **3 × 2.** No condition, so nothing is
discarded.

A join is **every pair of rows from two tables, filtered by the `ON`
condition**. Everything else follows from that one sentence.

**Predicting the row count**

| Relationship | Rows out |
| --- | --- |
| One to one | Same as the left table |
| One to many | One per match — the left row **repeats** |
| Many to many | The product of the matches |
| No `ON` condition | Every pair — a cross join |

:::tip
After every join, ask whether the row count is what the relationship implies. It
is the only symptom of a wrong join, and it is a reliable one.
:::

## A join is that, filtered

```sql
SELECT c.name AS customer, o.id AS order_id
FROM customers AS c
CROSS JOIN orders AS o
ORDER BY c.id, o.id
LIMIT 5;
```

```output
customer  | order_id
----------+---------
Ana Silva | 101
Ana Silva | 102
Ana Silva | 103
Ana Silva | 104
Ana Silva | 105
(5 rows)
```

```sql
SELECT COUNT(*) AS every_combination
FROM customers AS c
CROSS JOIN orders AS o;
```

```output
every_combination
-----------------
96
(1 row)
```

Eight customers times twelve orders is ninety-six combinations, and almost
all of them are nonsense — Ana Silva paired with Ravi Kumar's order.

The `ON` condition keeps only the pairs that mean something:

```sql
SELECT c.name AS customer, o.id AS order_id, o.ordered_on
FROM customers AS c
JOIN orders AS o ON o.customer_id = c.id
ORDER BY o.id
LIMIT 5;
```

```output
customer   | order_id | ordered_on
-----------+----------+-----------
Ana Silva  | 101      | 2024-03-01
Ana Silva  | 102      | 2024-04-17
Ravi Kumar | 103      | 2024-04-20
Lin Wei    | 104      | 2024-05-05
Lin Wei    | 105      | 2024-05-06
(5 rows)
```

```sql
SELECT COUNT(*) AS matched
FROM customers AS c
JOIN orders AS o ON o.customer_id = c.id;
```

```output
matched
-------
12
(1 row)
```

Ninety-six combinations in, twelve out — one per order, because each order
matches exactly one customer.

**That is the entire concept.** Everything else on the joins pages is a
variation on which pairs get kept.

## Why rows multiply

```sql
SELECT c.name, o.id AS order_id
FROM customers AS c
JOIN orders    AS o ON o.customer_id = c.id
WHERE c.id = 1
ORDER BY o.id;
```

```output
name      | order_id
----------+---------
Ana Silva | 101
Ana Silva | 102
Ana Silva | 109
(3 rows)
```

Ana appears three times. She is one customer with three orders, and the join
produces one row **per matching pair**.

This is not a bug and `DISTINCT` is not the fix. The result is a list of
orders that happens to carry the customer's name on each row. If you want one
row per customer, aggregate:

```sql
SELECT c.name, COUNT(*) AS orders
FROM customers AS c
JOIN orders    AS o ON o.customer_id = c.id
WHERE c.id = 1
GROUP BY c.id, c.name;
```

```output
name      | orders
----------+-------
Ana Silva | 3
(1 row)
```

## Predicting the row count

The rule follows directly from "combinations, then filtered":

```text
each row on the left contributes (number of rows it matches on the right)

one-to-one      -> same number of rows
one-to-many     -> as many rows as the "many" side
many-to-many    -> the product, which is usually a mistake
```

```sql
SELECT
    (SELECT COUNT(*) FROM orders)                        AS orders,
    (SELECT COUNT(*) FROM order_items)                   AS order_lines,
    (SELECT COUNT(*) FROM orders o JOIN order_items oi ON oi.order_id = o.id) AS joined;
```

```output
orders | order_lines | joined
-------+-------------+-------
12     | 17          | 17
(1 row)
```

Twelve orders and seventeen lines join to seventeen rows — the "many" side
wins, because each line matches exactly one order.

Chain another table and the count stays at seventeen, because each line has
exactly one product:

```sql
SELECT COUNT(*) AS rows_after_three_tables
FROM orders      AS o
JOIN order_items AS oi ON oi.order_id = o.id
JOIN products    AS p  ON p.id = oi.product_id;
```

```output
rows_after_three_tables
-----------------------
17
(1 row)
```

**If a join changes the row count in a way you did not expect, the `ON`
condition is not as selective as you think.** That one habit catches most
join bugs before they reach a report.

## The accidental cross join

```sql
SELECT COUNT(*) AS rows
FROM customers AS c, orders AS o
WHERE o.customer_id = c.id;
```

```output
rows
----
12
(1 row)
```

```sql
SELECT COUNT(*) AS rows
FROM customers AS c, orders AS o;
```

```output
rows
----
96
(1 row)
```

The comma syntax is an implicit cross join, and the `WHERE` turns it back
into an inner join. The second query is the same thing with the condition
**forgotten** — ninety-six rows, no error, no warning.

On two small tables that is visible. On two million-row tables it is a query
that never finishes, and the cause is a missing line in a `WHERE` clause
twenty lines further down.

Explicit `JOIN … ON` is worth insisting on because the condition sits next to
the table it belongs to, where a missing one is visible. How much the syntax
protects you depends on the database:

```sql
SELECT c.name FROM customers AS c JOIN orders AS o LIMIT 1;
```

```output
name
---------
Ana Silva
(1 row)
```

SQLite ran it. So does MySQL, where a bare `JOIN` is a synonym for
`CROSS JOIN`. **PostgreSQL rejects it** — there, `JOIN` without `ON` or
`USING` is a syntax error and you must write `CROSS JOIN` to mean it.

So the syntax is a real safeguard on PostgreSQL and only a readability
convention on SQLite and MySQL. On those, the check that actually protects
you is the row count: if a join multiplies rows instead of filtering them,
a condition is missing.

## Joining on something other than equality

```sql
SELECT
    e.name     AS employee,
    e.salary,
    p.name     AS product_they_could_buy
FROM employees AS e
JOIN products  AS p ON p.price > e.salary / 1000.0
WHERE e.id <= 2
ORDER BY e.id, p.price;
```

```output
employee    | salary | product_they_could_buy
------------+--------+-----------------------
Dana Reed   | 185000 | Monitor 27in
Dana Reed   | 185000 | Standing desk
Paul Mensah | 120000 | Monitor 27in
Paul Mensah | 120000 | Standing desk
(4 rows)
```

`ON` takes any boolean expression, not just `=`. Non-equality joins are rare,
legitimate, and much slower — an index can find equal values directly but has
to scan a range for `>`.

## Why it works

The relational model defines a join as a **cross product followed by a
selection**. That definition is what makes SQL declarative: it says what the
answer is, not how to compute it.

No database actually builds ninety-six rows and throws away eighty-four. The
planner picks a strategy — look each customer up in an index on
`orders.customer_id`, or build a hash table of one side and probe it with the
other, or sort both sides and merge them. Which strategy it picks depends on
table sizes, indexes and statistics, and it can change as the data grows.

But every strategy is required to produce **the same rows** the definition
describes. So when you want to predict what a join returns, reason with the
definition; when you want to predict how long it takes, reason about the
strategy. Keeping those two questions apart is most of what it takes to be
comfortable with joins.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Forgetting `ON` with comma syntax | A silent cross join | Explicit `JOIN ... ON` |
| Treating duplicate rows as a bug | One-to-many produces one row per match | Aggregate for one row per entity |
| `DISTINCT` to make duplicates disappear | Hides the real question — what granularity should the result have? | Fix the granularity |
| Not checking the row count | A wrong join has no other symptom | Check it every time |
| Joining on a non-unique column by accident | Two rows each side gives four, and every total downstream is wrong | Join on a key |

## Practice

<details><summary>How many rows come back from joining orders to order_items to products, and why is it not twelve?</summary>

```sql
SELECT
    COUNT(*)                     AS rows,
    COUNT(DISTINCT o.id)         AS distinct_orders,
    COUNT(DISTINCT p.id)         AS distinct_products
FROM orders      AS o
JOIN order_items AS oi ON oi.order_id = o.id
JOIN products    AS p  ON p.id = oi.product_id;
```

```output
rows | distinct_orders | distinct_products
-----+-----------------+------------------
17   | 12              | 6
(1 row)
```

Seventeen rows from twelve orders, because the result is at **order-line**
granularity rather than order granularity. Any `SUM` over this result totals
line values correctly; any `COUNT` of orders must say `DISTINCT` or it counts
lines instead.

</details>

:::keypoints
- A join pairs every row with every row, then keeps the pairs `ON` accepts.
- Rows multiply for one-to-many, and that is correct behaviour, not a bug.
- The row count is the diagnostic: compare it with what the relationship implies.
- `DISTINCT` after a join usually hides a granularity mistake.
- Always use explicit `JOIN ... ON`, never comma syntax.
:::
