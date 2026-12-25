---
title: INNER JOIN
description: Keeping only rows that match on both sides, what gets silently dropped, and why an inner join can quietly hide the records you were looking for.
kind: lesson
track: sql
block: D · Joins
order: 20
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-21
answer: An inner join keeps a row only when a match exists on both sides. Everything unmatched disappears with no warning, which is the right behaviour and the reason a count can come out lower than expected.
faq:
  - question: Is JOIN the same as INNER JOIN?
    answer: Yes. INNER is the default and the word is optional. Writing it out makes the intent explicit next to LEFT and RIGHT joins.
  - question: Does table order matter for an inner join?
    answer: Not to the result. The planner may choose to read them in either order, and both give the same rows.
  - question: Why does my count drop after joining?
    answer: Because rows with no match were removed. That is what inner means. Use a LEFT JOIN if the unmatched rows should survive.
  - question: Can I join on more than one column?
    answer: Yes, with AND in the ON clause. Composite keys need this, and so does any join where one column alone is not unique.
---

```sql
SELECT
    o.id       AS order_id,
    c.name     AS customer,
    o.status
FROM orders    AS o
JOIN customers AS c ON c.id = o.customer_id
ORDER BY o.id
LIMIT 5;
```

```output
order_id | customer   | status
---------+------------+----------
101      | Ana Silva  | shipped
102      | Ana Silva  | shipped
103      | Ravi Kumar | cancelled
104      | Lin Wei    | shipped
105      | Lin Wei    | pending
(5 rows)
```

`JOIN` and `INNER JOIN` are identical. The rule is one sentence: **a row
appears only if the `ON` condition finds a match on both sides.**

:::syntax
```sql
SELECT ...
FROM a
JOIN b ON a.key = b.a_key;
```
:::

:::warning
An inner join drops unmatched rows from **both** sides, silently. If the result
should have as many rows as the left table, compare the counts.
:::

| | `ON` | `WHERE` |
| --- | --- | --- |
| On an inner join | Same result | Same result |
| On an outer join | Keeps unmatched rows | **Removes** them |

So: put the join condition in `ON`, and row filters in `WHERE`.

## What disappears

```sql
SELECT COUNT(*) AS customers FROM customers;
```

```output
customers
---------
8
(1 row)
```

```sql
SELECT COUNT(DISTINCT c.id) AS customers_in_the_join
FROM customers AS c
JOIN orders    AS o ON o.customer_id = c.id;
```

```output
customers_in_the_join
---------------------
6
(1 row)
```

Eight customers exist; six appear. Tom Becker and Omar Haddad have no orders,
so no pair satisfies the condition and they are gone.

No error, no warning, no row saying "two customers omitted". That silence is
the single most important thing to know about inner joins.

```sql
SELECT c.id, c.name
FROM customers AS c
WHERE NOT EXISTS (SELECT 1 FROM orders AS o WHERE o.customer_id = c.id)
ORDER BY c.id;
```

```output
id | name
---+------------
6  | Tom Becker
8  | Omar Haddad
(2 rows)
```

A customer report built on an inner join would show six customers and look
entirely plausible. Whether that is right depends on the question — *which
customers have ordered* versus *all customers and their order counts* — and
the join type is where you answer it.

## It drops from both sides

```sql setup
CREATE TABLE left_side  (id INTEGER, label TEXT);
CREATE TABLE right_side (id INTEGER, label TEXT);
INSERT INTO left_side  (id, label) VALUES (1, 'only left'), (2, 'both'), (3, 'both');
INSERT INTO right_side (id, label) VALUES (2, 'both'), (3, 'both'), (4, 'only right');
```

```sql
SELECT l.id AS left_id, l.label AS left_label, r.id AS right_id, r.label AS right_label
FROM left_side  AS l
JOIN right_side AS r ON r.id = l.id
ORDER BY l.id;
```

```output
left_id | left_label | right_id | right_label
--------+------------+----------+------------
2       | both       | 2        | both
3       | both       | 3        | both
(2 rows)
```

Three rows on each side, two in the result. `1` had no partner on the right
and `4` had none on the left; both vanished.

## Joining on several columns

```sql
SELECT
    oi.order_id,
    oi.product_id,
    oi.quantity
FROM order_items AS oi
JOIN (SELECT 101 AS order_id, 1 AS product_id
      UNION ALL SELECT 104, 3
      UNION ALL SELECT 112, 4) AS wanted
  ON wanted.order_id = oi.order_id
 AND wanted.product_id = oi.product_id
ORDER BY oi.order_id;
```

```output
order_id | product_id | quantity
---------+------------+---------
101      | 1          | 1
104      | 3          | 1
112      | 4          | 1
(3 rows)
```

Both conditions must hold. `order_items` has a composite primary key, so
matching on `order_id` alone would return every line of those orders rather
than the three specific lines.

## ON versus WHERE

```sql
SELECT o.id, c.name, o.status
FROM orders    AS o
JOIN customers AS c ON c.id = o.customer_id
WHERE o.status = 'pending'
ORDER BY o.id;
```

```output
id  | name          | status
----+---------------+--------
105 | Lin Wei       | pending
108 | Mia Johansson | pending
(2 rows)
```

```sql
SELECT o.id, c.name, o.status
FROM orders    AS o
JOIN customers AS c ON c.id = o.customer_id AND o.status = 'pending'
ORDER BY o.id;
```

```output
id  | name          | status
----+---------------+--------
105 | Lin Wei       | pending
108 | Mia Johansson | pending
(2 rows)
```

Identical. For an **inner** join, a condition in `ON` and the same condition
in `WHERE` give the same rows, because an unmatched row is discarded either
way.

That equivalence does **not** hold for outer joins, where it is the single
most important distinction on the next page. The habit worth forming now: put
the relationship in `ON`, put the filter in `WHERE`. It reads better and it
stays correct when the join type changes.

## The join column should be indexed

```sql
SELECT
    o.id,
    c.name
FROM orders    AS o
JOIN customers AS c ON c.id = o.customer_id
WHERE o.id = 105;
```

```output
id  | name
----+--------
105 | Lin Wei
(1 row)
```

```sql
EXPLAIN QUERY PLAN
SELECT o.id, c.name
FROM orders    AS o
JOIN customers AS c ON c.id = o.customer_id
WHERE o.id = 105;
```

```output
id | parent | notused | detail
---+--------+---------+---------------------------------------------
3  | 0      | 0       | SEARCH o USING INTEGER PRIMARY KEY (rowid=?)
6  | 0      | 0       | SEARCH c USING INTEGER PRIMARY KEY (rowid=?)
(2 rows)
```

`SEARCH` means an index was used; `SCAN` means the whole table was read.
`customers.id` is a primary key, so the lookup is a search. A foreign key
column with no index is the most common reason a join is slow, and
`EXPLAIN QUERY PLAN` is how you find out — it has its own page in block I.

## USING, when the columns share a name

```sql
SELECT l.id, l.label, r.label AS right_label
FROM left_side  AS l
JOIN right_side AS r USING (id)
ORDER BY l.id;
```

```output
id | label | right_label
---+-------+------------
2  | both  | both
3  | both  | both
(2 rows)
```

`USING (id)` is shorthand for `ON l.id = r.id`, and it merges the two columns
into one in the output. It only works when both sides name the column
identically, which in a well-designed schema they often do not —
`customers.id` and `orders.customer_id` cannot use it.

There is also `NATURAL JOIN`, which joins on **every** column that shares a
name. Avoid it: adding a column called `created_at` to both tables silently
changes what the join means.

## Why it works

An inner join is the cross product filtered by `ON`, and "filtered" is the
whole story: a filter removes rows, and a row with no partner produces no
pair to keep.

That explains why the result can be smaller than either input, why it can be
larger than both, and why order does not matter. Pairing is symmetric — if
`(a, b)` satisfies the condition then so does `(b, a)` — so swapping the
tables produces the same set of pairs with the columns in a different order.
The planner takes advantage of that freely, reading whichever side is cheaper
first.

It also explains the `ON` / `WHERE` equivalence. Both are selections applied
to the same cross product, and applying two selections in either order gives
the same set. The equivalence breaks for outer joins precisely because an
outer join **adds rows back** after the `ON` filter runs — so a `WHERE`
applied afterwards can remove them again.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting unmatched rows to survive | They do not | `LEFT JOIN` |
| Not noticing the row count fell | Silent data loss | Compare against the source table |
| Joining on one column of a composite key | Far more rows than intended | Join on every key column |
| Using `NATURAL JOIN` | Its meaning changes when a column is added | Name the columns |
| No index on the foreign key | Correct and slow | Check the plan, add the index |

## Practice

<details><summary>List every shipped order line with the customer and product names, and confirm the row count matches the number of shipped lines.</summary>

```sql
SELECT
    o.id        AS order_id,
    c.name      AS customer,
    p.name      AS product,
    oi.quantity,
    ROUND(oi.quantity * oi.unit_price, 2) AS line_total
FROM orders      AS o
JOIN customers   AS c  ON c.id = o.customer_id
JOIN order_items AS oi ON oi.order_id = o.id
JOIN products    AS p  ON p.id = oi.product_id
WHERE o.status = 'shipped'
ORDER BY o.id, p.name;
```

```output
order_id | customer    | product         | quantity | line_total
---------+-------------+-----------------+----------+-----------
101      | Ana Silva   | Desk lamp       | 2        | 91.0
101      | Ana Silva   | Standing desk   | 1        | 320.0
102      | Ana Silva   | Mouse           | 1        | 28.0
104      | Lin Wei     | Mechanical keys | 1        | 110.0
104      | Lin Wei     | Mouse           | 2        | 56.0
106      | Lin Wei     | Monitor arm     | 2        | 150.5
106      | Lin Wei     | Standing desk   | 1        | 320.0
107      | Sam Okafor  | Desk lamp       | 3        | 136.5
109      | Ana Silva   | Monitor 27in    | 1        | 240.0
109      | Ana Silva   | Monitor arm     | 1        | 75.25
110      | Yuki Tanaka | Mouse           | 4        | 112.0
112      | Ravi Kumar  | Mechanical keys | 2        | 220.0
112      | Ravi Kumar  | Mouse           | 1        | 28.0
(13 rows)
```

Four tables, three joins, and the granularity is still one row per order
line. Each join matched at most one row on the right — a line has one order,
an order has one customer, a line has one product — so nothing multiplied.
That is worth checking every time: the moment one of those relationships is
one-to-many, every total in the query needs re-reading.

</details>

:::keypoints
- An inner join keeps only rows that match on **both** sides.
- Unmatched rows vanish without a word — the row count is your only warning.
- On an inner join, `ON` and `WHERE` are interchangeable; on an outer join they are not.
- A composite key needs every column in the `ON` clause.
- `USING (col)` is a tidy shorthand; `NATURAL JOIN` is a liability.
:::
