---
title: UPDATE — changing rows
description: Why the WHERE clause is the whole lesson, updating from another table, RETURNING, and the habit that stops you wiping a column across every row.
kind: lesson
track: sql
block: G · Changing data
order: 41
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-21
answer: UPDATE changes values in rows that match its WHERE clause. An UPDATE with no WHERE changes every row in the table, which is the most common way to lose data in SQL.
faq:
  - question: What happens if I forget the WHERE clause?
    answer: Every row in the table is updated. There is no confirmation and no undo outside a transaction, so write the SELECT first and convert it into an UPDATE.
  - question: Can I update one table using values from another?
    answer: Yes. Standard SQL uses UPDATE ... SET col = (SELECT ...), and PostgreSQL and SQLite 3.33+ also allow UPDATE ... FROM, while MySQL updates a joined table directly.
  - question: How do I know how many rows changed?
    answer: The client reports an affected-row count, and SQLite also has the changes() function. RETURNING shows you the rows themselves.
  - question: Does UPDATE run the column defaults?
    answer: No. A DEFAULT applies on INSERT. To get it on an UPDATE you have to write SET col = DEFAULT explicitly, and not every database supports that.
---

Every example on this page runs against **a fresh copy** of the table below,
seeded with the same five rows, alongside the sample database. Nothing an
example does leaks into the next one.

```sql setup
CREATE TABLE suppliers (
    id        INTEGER PRIMARY KEY,
    name      TEXT    NOT NULL,
    country   TEXT,
    rating    INTEGER NOT NULL DEFAULT 3,
    is_active INTEGER NOT NULL DEFAULT 1,
    notes     TEXT
);

INSERT INTO suppliers (id, name, country, rating, is_active, notes) VALUES
    (1, 'Nordic Timber',    'Sweden',   5, 1, 'Preferred'),
    (2, 'Baltic Steel',     'Estonia',  4, 1, NULL),
    (3, 'Alpine Glass',     'Austria',  4, 1, NULL),
    (4, 'Iberian Ceramics', 'Portugal', 2, 1, 'Late deliveries'),
    (5, 'Kyoto Paper',      'Japan',    5, 0, 'Dormant since 2025');
```

```sql
UPDATE suppliers SET rating = 3 WHERE id = 4;

SELECT id, name, rating FROM suppliers ORDER BY id;
```

```output
id | name             | rating
---+------------------+-------
1  | Nordic Timber    | 5
2  | Baltic Steel     | 4
3  | Alpine Glass     | 4
4  | Iberian Ceramics | 3
5  | Kyoto Paper      | 5
(5 rows)
```

One row changed because one row matched. The `WHERE` clause is not a safety
feature bolted on to `UPDATE` — it **is** the statement's scope.

:::syntax
```sql
UPDATE table
SET col = value, other = other + 1   -- compute in SQL where you can
WHERE condition;                      -- never omit this
```
:::

:::warning
`UPDATE` with no `WHERE` rewrites **every row**. Preview with the same `WHERE`
as a `SELECT` first — always.
:::

| | |
| --- | --- |
| `SET n = n + 1` | Safe under concurrency |
| `SET n = <value read earlier>` | A **lost update** waiting to happen |
| `DEFAULT` | Fires on `INSERT`, **not** on `UPDATE` |
| Zero rows affected | Almost always a wrong `WHERE`, not success |

## Several columns at once

```sql
UPDATE suppliers
SET rating    = 4,
    notes     = 'Recovered in Q4',
    is_active = 1
WHERE id = 4;

SELECT id, name, rating, is_active, notes FROM suppliers WHERE id = 4;
```

```output
id | name             | rating | is_active | notes
---+------------------+--------+-----------+----------------
4  | Iberian Ceramics | 4      | 1         | Recovered in Q4
(1 row)
```

One `SET`, commas between assignments, no repetition of the table name. The
assignments all see the row's **old** values, so they cannot depend on each
other's results — which also means order within `SET` does not matter.

## Computing from the current value

```sql
UPDATE suppliers SET rating = rating + 1 WHERE rating < 5;

SELECT id, name, rating FROM suppliers ORDER BY id;
```

```output
id | name             | rating
---+------------------+-------
1  | Nordic Timber    | 5
2  | Baltic Steel     | 5
3  | Alpine Glass     | 5
4  | Iberian Ceramics | 3
5  | Kyoto Paper      | 5
(5 rows)
```

`rating = rating + 1` reads as an assignment, not an equation. The right-hand
side is the value before this statement ran.

That matters under concurrency: `SET n = n + 1` is computed by the database,
so two clients running it both get counted. `SELECT n`, add one in your
application, then `SET n = 6` loses one of the two increments.

## The mistake

```sql
UPDATE suppliers SET is_active = 0;

SELECT COUNT(*) AS total, SUM(is_active) AS still_active FROM suppliers;
```

```output
total | still_active
------+-------------
5     | 0
(1 row)
```

Five rows, five updates, no warning. On a production table that is the entire
incident: there is no row-level confirmation, nothing to approve, and outside
a transaction nothing to roll back.

The habit that prevents it is mechanical. Write the `SELECT` first:

```sql
SELECT id, name, is_active FROM suppliers WHERE country = 'Japan';
```

```output
id | name        | is_active
---+-------------+----------
5  | Kyoto Paper | 0
(1 row)
```

Then swap the front of the statement and leave everything from `WHERE`
onwards untouched:

```sql
UPDATE suppliers SET rating = 1 WHERE country = 'Japan';

SELECT id, name, rating FROM suppliers ORDER BY id;
```

```output
id | name             | rating
---+------------------+-------
1  | Nordic Timber    | 5
2  | Baltic Steel     | 4
3  | Alpine Glass     | 4
4  | Iberian Ceramics | 2
5  | Kyoto Paper      | 1
(5 rows)
```

The `SELECT` told you the blast radius before the `UPDATE` had one.

## RETURNING

```sql
UPDATE suppliers
SET rating = rating - 1
WHERE country IN ('Portugal', 'Estonia')
RETURNING id, name, rating;
```

```output
id | name             | rating
---+------------------+-------
2  | Baltic Steel     | 3
4  | Iberian Ceramics | 1
(2 rows)
```

`RETURNING` reports the rows **after** the change, in one round trip, with no
second query that could see somebody else's work. SQLite 3.35+, PostgreSQL
and Oracle support it; SQL Server spells it `OUTPUT`; MySQL has nothing
equivalent.

SQLite also exposes a count:

```sql
UPDATE suppliers SET rating = 5 WHERE rating >= 4;

SELECT changes() AS rows_changed;
```

```output
rows_changed
------------
4
(1 row)
```

`changes()` counts the rows the **last** statement modified. Most clients
print the same number without being asked.

## Zero rows matched is not an error

```sql
UPDATE suppliers SET rating = 1 WHERE country = 'Atlantis';

SELECT changes() AS rows_changed;
```

```output
rows_changed
------------
0
(1 row)
```

Nothing matched, nothing changed, no error. A migration that silently updates
zero rows looks exactly like one that worked, which is why a careful script
checks the count rather than the absence of an exception.

## Updating from another table

The common real task: copy a value in from a related table.

```sql setup
CREATE TABLE customer_stats (
    customer_id INTEGER PRIMARY KEY,
    order_count INTEGER NOT NULL DEFAULT 0,
    lifetime    REAL    NOT NULL DEFAULT 0
);

-- -1 means "never computed", so an untouched row is visibly untouched.
INSERT INTO customer_stats (customer_id, order_count)
SELECT id, -1 FROM customers;
```

```sql
UPDATE customer_stats
SET order_count = (
        SELECT COUNT(*)
        FROM orders AS o
        WHERE o.customer_id = customer_stats.customer_id
    ),
    lifetime = COALESCE((
        SELECT ROUND(SUM(oi.quantity * oi.unit_price), 2)
        FROM orders      AS o
        JOIN order_items AS oi ON oi.order_id = o.id
        WHERE o.customer_id = customer_stats.customer_id
    ), 0);

SELECT s.customer_id, c.name, s.order_count, s.lifetime
FROM customer_stats AS s
JOIN customers      AS c ON c.id = s.customer_id
ORDER BY s.lifetime DESC, c.name;
```

```output
customer_id | name          | order_count | lifetime
------------+---------------+-------------+---------
3           | Lin Wei       | 3           | 876.5
1           | Ana Silva     | 3           | 754.25
2           | Ravi Kumar    | 2           | 728.0
7           | Yuki Tanaka   | 2           | 432.0
4           | Sam Okafor    | 1           | 136.5
5           | Mia Johansson | 1           | 110.0
8           | Omar Haddad   | 0           | 0.0
6           | Tom Becker    | 0           | 0.0
(8 rows)
```

Two correlated subqueries, each re-evaluated per row of `customer_stats`.
Every sentinel is gone: the statement assigned a value to all eight rows,
including the two customers who have never ordered.

Note the `COALESCE`. `SUM` over no rows returns `NULL`, not `0`, and
`lifetime` is `NOT NULL` — so without it those same two rows would abort the
whole statement. It is load-bearing, not defensive padding.

The shorter spelling, where your database has it:

```sql
UPDATE customer_stats
SET order_count = totals.n
FROM (
    SELECT customer_id, COUNT(*) AS n
    FROM orders
    GROUP BY customer_id
) AS totals
WHERE totals.customer_id = customer_stats.customer_id;

SELECT customer_id, order_count FROM customer_stats ORDER BY customer_id;
```

```output
customer_id | order_count
------------+------------
1           | 3
2           | 2
3           | 3
4           | 1
5           | 1
6           | -1
7           | 2
8           | -1
(8 rows)
```

`UPDATE … FROM` arrived in SQLite 3.33 and has been in PostgreSQL for
decades. It computes the aggregate once instead of once per row, which is the
difference between a scan and a scan per row on a large table.

There is a behavioural difference hiding in it, though, and the sentinel
makes it visible: customers 6 and 8 are still `-1`.

`UPDATE … FROM` matches like an inner join. A customer with no orders has no
row in `totals`, so there is nothing to join to and the row is **not
updated** — it keeps whatever it had. The correlated version assigned those
rows `COUNT(*) = 0`, because a subquery returning no rows still returns a
value.

Same intent, different result, and the rows that differ are exactly the ones
you were least thinking about. If you want the zeroes, join to a source that
has them — or use the correlated form.

## Why it works

`UPDATE` is a `SELECT` with a different ending. The database finds rows the
same way — same index choices, same `WHERE` evaluation, same plan shapes —
and then writes to the ones it found instead of returning them.

That is why the `SELECT`-first habit works at all. Identical `FROM` and
`WHERE` means an identical row set, so the query genuinely previews the
statement.

It also explains the missing-`WHERE` behaviour. `WHERE` is a filter, and the
absence of a filter means **no filter**, not *no rows*. A `SELECT` with no
`WHERE` returns the table; an `UPDATE` with no `WHERE` writes to the table.
SQL is consistent here, which is precisely the problem — the dangerous form
is the one with less typing.

The read-before-write semantics of `SET` come from the same place. Every
assignment in a single `UPDATE` reads the row as it was when the statement
began, so the statement has one result rather than one that depends on
evaluation order. That is what makes `SET a = b, b = a` a swap rather than a
double assignment.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| No `WHERE` | Every row is updated | Preview with a `SELECT` first |
| `SET n = <value computed in the application>` | Lost updates under concurrency | Compute in SQL: `SET n = n + 1` |
| Expecting `DEFAULT` to apply | Defaults fire on `INSERT` only | Set the value explicitly |
| Treating zero affected rows as success | Usually a wrong `WHERE` clause | Check the row count |
| Expecting `UPDATE ... FROM` to touch unmatched rows | It joins; unmatched rows are left alone | Use a separate statement |

## Practice

<details><summary>Flag every product that has sold fewer than four units as low-volume, and prove the set first.</summary>

```sql setup
CREATE TABLE product_flags (
    product_id INTEGER PRIMARY KEY,
    low_volume INTEGER NOT NULL DEFAULT 0
);

INSERT INTO product_flags (product_id) SELECT id FROM products;
```

The preview, before anything is written:

```sql
SELECT p.id, p.name, COALESCE(SUM(oi.quantity), 0) AS units
FROM products         AS p
LEFT JOIN order_items AS oi ON oi.product_id = p.id
GROUP BY p.id, p.name
HAVING COALESCE(SUM(oi.quantity), 0) < 4
ORDER BY p.id;
```

```output
id | name          | units
---+---------------+------
1  | Standing desk | 3
6  | Monitor arm   | 3
(2 rows)
```

Then the write, against the same set:

```sql
UPDATE product_flags
SET low_volume = 1
WHERE product_id IN (
    SELECT p.id
    FROM products         AS p
    LEFT JOIN order_items AS oi ON oi.product_id = p.id
    GROUP BY p.id
    HAVING COALESCE(SUM(oi.quantity), 0) < 4
)
RETURNING product_id, low_volume;
```

```output
product_id | low_volume
-----------+-----------
1          | 1
6          | 1
(2 rows)
```

The rows that changed are the rows the preview named — two of six, which is
the point of looking first.

The `LEFT JOIN` and the `COALESCE` are both there for a product nobody has
ordered: an inner join would drop it from the preview, and `SUM` over no rows
would compare `NULL < 4`, which is neither true nor false. Every product in
this dataset has been ordered, so neither safeguard changes today's answer —
and both change it the first week a new product is added.

</details>

:::keypoints
- Run the `WHERE` as a `SELECT` before you run it as an `UPDATE`.
- Compute new values in SQL (`SET n = n + 1`) so concurrent updates cannot be lost.
- Column defaults apply on insert, never on update.
- The affected-row count is information: zero usually means the filter is wrong.
- Wrap a multi-statement change in a transaction.
:::
