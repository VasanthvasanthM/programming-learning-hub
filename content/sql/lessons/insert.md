---
title: INSERT — adding rows
description: Naming columns, inserting several rows at once, copying from a query, what defaults fill in, and why the column list is not optional in practice.
kind: lesson
track: sql
block: G · Changing data
order: 40
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-21
answer: INSERT adds rows to a table. Always name the columns — without a list the values are matched by position, and the statement silently changes meaning the day a column is added or reordered.
faq:
  - question: Do I have to list the columns?
    answer: Not syntactically, and yes in practice. Without a list the values bind to columns by position, so adding a column to the table breaks every unnamed insert.
  - question: Can I insert several rows in one statement?
    answer: Yes, with comma-separated value tuples. It is also far faster than one statement per row, because there is one round trip and one transaction.
  - question: How do I get the id that was generated?
    answer: RETURNING id in SQLite 3.35+, PostgreSQL and Oracle; OUTPUT in SQL Server. MySQL uses LAST_INSERT_ID(); SQLite also has last_insert_rowid().
  - question: What happens if a constraint fails?
    answer: The statement fails and nothing is inserted. In a multi-row insert the whole statement rolls back — there is no partial insert.
---

Every example on this page runs against **a fresh copy** of the table below,
seeded with the same two rows, alongside the sample database. That is
deliberate: each example is independent and reproducible, so none of them
depends on whether you ran the one above it.

```sql setup
CREATE TABLE suppliers (
    id       INTEGER PRIMARY KEY,
    name     TEXT    NOT NULL,
    country  TEXT,
    rating   INTEGER NOT NULL DEFAULT 3,
    added_on TEXT    NOT NULL DEFAULT '2026-01-01'
);

INSERT INTO suppliers (id, name, country, rating, added_on) VALUES
    (1, 'Nordic Timber', 'Sweden',  5, '2025-11-04'),
    (2, 'Baltic Steel',  'Estonia', 4, '2025-12-19');
```

```sql
INSERT INTO suppliers (id, name, country, rating)
VALUES (3, 'Alpine Glass', 'Austria', 4);

SELECT * FROM suppliers ORDER BY id;
```

```output
id | name          | country | rating | added_on
---+---------------+---------+--------+-----------
1  | Nordic Timber | Sweden  | 5      | 2025-11-04
2  | Baltic Steel  | Estonia | 4      | 2025-12-19
3  | Alpine Glass  | Austria | 4      | 2026-01-01
(3 rows)
```

Three rows now. The `INSERT` itself returned nothing — it produces no result
set — so the `SELECT` is what shows the effect. Every page in this block
works that way.

Note `added_on` on the new row: it was not supplied, and the column's
`DEFAULT` filled it in.

:::syntax
```sql
INSERT INTO table (col_a, col_b)     -- always name the columns
VALUES (1, 'x'), (2, 'y')            -- several rows in one statement
RETURNING id;                        -- get the generated key back
```
:::

| | |
| --- | --- |
| Always name the columns | Or adding a column silently misplaces data |
| One statement, many rows | Orders of magnitude faster than a loop |
| A failed multi-row insert | Leaves **no** rows — it is one statement |
| Getting the new id | `RETURNING`, never `SELECT MAX(id)` |

## Defaults

```sql
INSERT INTO suppliers (id, name) VALUES (4, 'Minimal Supplier');

SELECT id, name, country, rating, added_on FROM suppliers WHERE id = 4;
```

```output
id | name             | country | rating | added_on
---+------------------+---------+--------+-----------
4  | Minimal Supplier | NULL    | 3      | 2026-01-01
(1 row)
```

Two values for a five-column table. `country` is nullable so it became null;
`rating` and `added_on` took their declared defaults. A column with neither a
default nor `NOT NULL` simply becomes null.

## Always name the columns

```sql
INSERT INTO suppliers VALUES (5, 'Positional Ltd', 'Spain', 2, '2026-03-01');

SELECT id, name, country, rating FROM suppliers WHERE id = 5;
```

```output
id | name           | country | rating
---+----------------+---------+-------
5  | Positional Ltd | Spain   | 2
(1 row)
```

That works today. It binds values to columns **by position**, so it depends
on the table's column order — something a later migration can change without
anybody connecting the two.

Give it the wrong number of values and it fails loudly, which is the lucky
case:

```sql
INSERT INTO suppliers VALUES (6, 'Alpine Glass', 'Austria');
```

```output
Error: table suppliers has 5 columns but 3 values were supplied
```

The unlucky case is a migration that **adds** a nullable column in the
middle. The arity still matches, the insert still succeeds, and every value
after that point lands one column to the left. Naming the columns makes that
impossible.

## Several rows at once

```sql
INSERT INTO suppliers (id, name, country, rating) VALUES
    (6, 'Iberian Ceramics', 'Portugal', 4),
    (7, 'Kyoto Paper',      'Japan',    5),
    (8, 'Cairo Textiles',   'Egypt',    3);

SELECT COUNT(*) AS total, ROUND(AVG(rating), 2) AS average_rating FROM suppliers;
```

```output
total | average_rating
------+---------------
5     | 4.2
(1 row)
```

Five rows from the two seeded plus three inserted, in **one** statement.

That matters more than it looks. A thousand separate `INSERT` statements is a
thousand round trips and — unless you wrap them in a transaction — a thousand
commits. Batching is routinely an order of magnitude faster.

## A constraint rejects the whole statement

```sql
INSERT INTO suppliers (id, name, country, rating) VALUES
    (9, 'Andean Copper', 'Peru',    4),
    (1, 'Duplicate Id',  'Nowhere', 1);
```

```output
Error: UNIQUE constraint failed: suppliers.id
```

The second tuple collided with the seeded `id = 1`. The statement failed, and
**neither row was inserted** — not even the valid one.

A multi-row insert is atomic. There is no state in which some of your rows
exist and the rest do not, and that is true even without an explicit
transaction. Note that the error aborted the script, which is why there is no
output after it.

```sql
INSERT INTO suppliers (id, name) VALUES (10, NULL);
```

```output
Error: NOT NULL constraint failed: suppliers.name
```

`NOT NULL` refuses the same way, and names the column.

If you want the valid rows and no error, you have to ask for it:

```sql
INSERT OR IGNORE INTO suppliers (id, name, country, rating) VALUES
    (9, 'Andean Copper', 'Peru',    4),
    (1, 'Duplicate Id',  'Nowhere', 1);

SELECT id, name FROM suppliers ORDER BY id;
```

```output
id | name
---+--------------
1  | Nordic Timber
2  | Baltic Steel
9  | Andean Copper
(3 rows)
```

`OR IGNORE` switches the unit from the statement to the row: Andean Copper
landed, the conflicting tuple was dropped, and `id = 1` is still the supplier
it was. That is the behaviour people often assume the plain form has — which
is the reason to know the plain form does not.

## Inserting from a query

```sql setup
CREATE TABLE top_products (
    product_id INTEGER PRIMARY KEY,
    name       TEXT    NOT NULL,
    units      INTEGER NOT NULL
);
```

```sql
INSERT INTO top_products (product_id, name, units)
SELECT p.id, p.name, SUM(oi.quantity)
FROM products    AS p
JOIN order_items AS oi ON oi.product_id = p.id
GROUP BY p.id, p.name
HAVING SUM(oi.quantity) >= 4;

SELECT * FROM top_products ORDER BY units DESC, name;
```

```output
product_id | name            | units
-----------+-----------------+------
4          | Mouse           | 8
2          | Desk lamp       | 5
3          | Mechanical keys | 4
5          | Monitor 27in    | 4
(4 rows)
```

`INSERT … SELECT` takes no `VALUES` clause. The query's columns bind to the
named columns **in order**, so the two lists have to line up — another reason
to write both out.

This is how you snapshot a report, build a summary table, or copy rows
between databases.

## Getting the generated id back

```sql
INSERT INTO suppliers (name, country, rating) VALUES ('Lagos Leather', 'Nigeria', 4);

SELECT last_insert_rowid() AS new_id, (SELECT COUNT(*) FROM suppliers) AS rows;
```

```output
new_id | rows
-------+-----
3      | 3
(1 row)
```

Leaving `id` out lets SQLite assign one — the next above the highest existing
rowid, which is why it is 3 rather than 1 here.

The portable modern form is `RETURNING`:

```sql
INSERT INTO suppliers (name, country, rating)
VALUES ('Lima Cotton', 'Peru', 5)
RETURNING id, name, rating, added_on;
```

```output
id | name        | rating | added_on
---+-------------+--------+-----------
3  | Lima Cotton | 5      | 2026-01-01
(1 row)
```

`RETURNING` works in SQLite 3.35+, PostgreSQL and Oracle; SQL Server spells
it `OUTPUT`; MySQL has no equivalent and needs `LAST_INSERT_ID()`.

It beats a follow-up query for a reason beyond convenience: under concurrency
`SELECT MAX(id)` can return a row somebody else inserted.

## Why it works

An `INSERT` adds rows to a relation, and every rule about it comes from the
table's **definition** rather than from the statement.

Defaults, `NOT NULL`, uniqueness and foreign keys are properties of the
table. The statement proposes values; the table decides whether they are
acceptable. That is why a constraint error names the constraint rather than
the statement, and why the same `INSERT` succeeds against one schema and
fails against another.

Atomicity comes from the same place. A statement is the smallest unit the
database will apply — outside an explicit transaction, SQL still runs each
statement inside one of its own. So a five-row insert either applies entirely
or not at all.

The column list matters because SQL has two binding rules and only one is
stable under change. Named binding is by **identity**: the value goes where
you said. Positional binding is by **ordinal**: the value goes wherever that
column currently sits. Schemas are living things, and positions move.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Omitting the column list | Works until a column is added, then misplaces data — sometimes without failing | Name the columns |
| One statement per row in a loop | Orders of magnitude slower | One multi-row `INSERT` |
| `SELECT MAX(id)` to find what you inserted | Wrong under concurrency | `RETURNING` |
| Assuming a failed multi-row insert left some rows | It left none | Expected — it is one statement |
| Inserting a string into a numeric column on SQLite | Permitted unless the table is `STRICT` | Use `STRICT` tables |

## Practice

<details><summary>Snapshot every shipped order's total into a summary table.</summary>

```sql setup
CREATE TABLE order_summary (
    order_id    INTEGER PRIMARY KEY,
    customer    TEXT    NOT NULL,
    total       REAL    NOT NULL,
    snapshot_on TEXT    NOT NULL DEFAULT '2026-12-21'
);
```

```sql
INSERT INTO order_summary (order_id, customer, total)
SELECT
    o.id,
    c.name,
    ROUND(SUM(oi.quantity * oi.unit_price), 2)
FROM orders      AS o
JOIN customers   AS c  ON c.id = o.customer_id
JOIN order_items AS oi ON oi.order_id = o.id
WHERE o.status = 'shipped'
GROUP BY o.id, c.name;

SELECT order_id, customer, total, snapshot_on
FROM order_summary
ORDER BY total DESC
LIMIT 5;
```

```output
order_id | customer   | total  | snapshot_on
---------+------------+--------+------------
106      | Lin Wei    | 470.5  | 2026-12-21
101      | Ana Silva  | 411.0  | 2026-12-21
109      | Ana Silva  | 315.25 | 2026-12-21
112      | Ravi Kumar | 248.0  | 2026-12-21
104      | Lin Wei    | 166.0  | 2026-12-21
(5 rows)
```

Eight shipped orders summarised by one statement. `snapshot_on` came from the
column default, which is the right home for it — a value the table knows
about, rather than one every insert has to remember to supply.

</details>

:::keypoints
- Name the columns, every time — the positional form breaks on the next migration.
- A multi-row `INSERT` is one statement: all of it applies, or none of it.
- Batching rows is the single biggest insert speed-up available.
- `RETURNING` is the only concurrency-safe way to learn the generated key.
- `INSERT ... SELECT` loads from a query without a round trip.
:::
