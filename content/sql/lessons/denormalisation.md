---
title: Denormalisation
description: When duplicating data is correct — point-in-time snapshots, counter caches, materialised views — and the one rule that separates a design decision from a bug.
kind: lesson
track: sql
block: H · Schema and keys
order: 53
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: Denormalisation is deliberately storing a fact more than once to make reads cheaper. It is correct when the copy is a point-in-time snapshot, and a bug when it is meant to stay in step with the original and nothing guarantees that it will.
faq:
  - question: Is denormalisation just bad design?
    answer: No, when it is deliberate. Copying a price onto an order line is not duplication — the price at the time of sale is a different fact from the current price.
  - question: When should I denormalise for performance?
    answer: After measuring. Find the slow query, read its plan, try indexes first. Denormalise when the read cost is proven and the write cost is acceptable.
  - question: How do I keep a denormalised copy correct?
    answer: Make the database do it — a generated column, a trigger, or a materialised view. An application that remembers to update both places will eventually forget.
  - question: What is a counter cache?
    answer: A stored count, such as comment_count on a post, maintained on write so reads do not have to aggregate. It is the most common denormalisation and the most common source of drift.
---

The normalisation page ends on a real flaw: a schema where a price change
rewrites history. Fixing it means storing the price twice — and that is not a
retreat from good design.

```text
The question is never "is this duplicated?"

It is "are these the same fact?"

  current price  and  price paid in March     DIFFERENT facts -> store both
  tutor office   and  tutor office on course  THE SAME fact   -> store once
```

Every correct denormalisation is a case where two things that look like
copies are actually different facts. Every incorrect one is a case where they
are not.

Denormalisation stores a fact twice, **on purpose**, to make a read cheaper. The
price is that the two copies can disagree.

| Kind | Example | Must it stay in step? |
| --- | --- | --- |
| **Snapshot** | The price on an invoice | **No** — it is history, and must not change |
| **Cache** | `comment_count` on a post | **Yes** — it must be maintained |

:::warning
A cache needs a **mechanism** — a trigger, or the same transaction as the write.
Maintaining it in application code means some path will eventually forget, and a
nightly repair job is a monitor, not a fix.
:::

## Point-in-time snapshots

```sql standalone
CREATE TABLE products (
    sku        TEXT PRIMARY KEY,
    name       TEXT    NOT NULL,
    unit_cents INTEGER NOT NULL
) STRICT;

CREATE TABLE order_lines (
    order_id INTEGER NOT NULL,
    sku      TEXT    NOT NULL REFERENCES products(sku),
    quantity INTEGER NOT NULL,
    PRIMARY KEY (order_id, sku)
) STRICT;

INSERT INTO products    VALUES ('LAMP', 'Desk lamp', 2450);
INSERT INTO order_lines VALUES (1, 'LAMP', 2);

-- The price goes up in April. The March order is re-read in May.
UPDATE products SET unit_cents = 2950 WHERE sku = 'LAMP';

SELECT l.order_id, l.sku, l.quantity,
       l.quantity * p.unit_cents AS what_the_invoice_now_says
FROM order_lines AS l JOIN products AS p ON p.sku = l.sku;
```

```output
order_id | sku  | quantity | what_the_invoice_now_says
---------+------+----------+--------------------------
1        | LAMP | 2        | 5900
(1 row)
```

The customer paid 4900 and the invoice now says 5900. The data is perfectly
normalised and the answer is wrong, because `unit_cents` on `products` means
*the current price* and the query needed *the price at the time of sale*.

```sql standalone
CREATE TABLE products (
    sku        TEXT PRIMARY KEY,
    name       TEXT    NOT NULL,
    unit_cents INTEGER NOT NULL
) STRICT;

CREATE TABLE order_lines (
    order_id    INTEGER NOT NULL,
    sku         TEXT    NOT NULL REFERENCES products(sku),
    quantity    INTEGER NOT NULL,
    -- Copied at the time of sale. Deliberately never updated.
    unit_cents  INTEGER NOT NULL,
    name_at_sale TEXT   NOT NULL,
    PRIMARY KEY (order_id, sku)
) STRICT;

INSERT INTO products    VALUES ('LAMP', 'Desk lamp', 2450);
INSERT INTO order_lines VALUES (1, 'LAMP', 2, 2450, 'Desk lamp');

UPDATE products SET unit_cents = 2950, name = 'Desk lamp (black)' WHERE sku = 'LAMP';

SELECT l.order_id, l.sku, l.name_at_sale, l.quantity,
       l.quantity * l.unit_cents AS invoice_total,
       p.unit_cents              AS current_price
FROM order_lines AS l JOIN products AS p ON p.sku = l.sku;
```

```output
order_id | sku  | name_at_sale | quantity | invoice_total | current_price
---------+------+--------------+----------+---------------+--------------
1        | LAMP | Desk lamp    | 2        | 4900          | 2950
(1 row)
```

The invoice still says 4900, and the current price is visible alongside it.
Both facts are available because both facts were stored.

This is the most important denormalisation there is, and the one most often
got wrong. **Anything a customer was shown, agreed to or was charged is a
snapshot**: prices, tax rates, addresses, terms, product names. Not because
of performance, but because history does not change when the present does.

```text
snapshot these on the transaction      look these up live
-----------------------------------    ------------------------
price charged                          current price
tax rate applied                       current tax rate
delivery address used                  customer's current address
product name on the invoice            product's current name
terms accepted                         current terms
```

## Counter caches

```sql standalone
CREATE TABLE posts    (id INTEGER PRIMARY KEY, title TEXT NOT NULL) STRICT;
CREATE TABLE comments (
    id      INTEGER PRIMARY KEY,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    body    TEXT NOT NULL
) STRICT;
CREATE INDEX idx_comments_post ON comments(post_id);

INSERT INTO posts VALUES (1, 'Indexes explained'), (2, 'Query plans');
INSERT INTO comments VALUES (1,1,'a'), (2,1,'b'), (3,1,'c'), (4,2,'d');

SELECT p.id, p.title, COUNT(c.id) AS comment_count
FROM posts AS p LEFT JOIN comments AS c ON c.post_id = p.id
GROUP BY p.id, p.title ORDER BY p.id;
```

```output
id | title             | comment_count
---+-------------------+--------------
1  | Indexes explained | 3
2  | Query plans       | 1
(2 rows)
```

Correct, and it aggregates the comments table on every page view. On a list of
50 posts that is 50 posts' worth of comments counted to render a number next
to each title.

The denormalised version stores the count — and the only safe way to maintain
it is to have the database do it:

```sql standalone
CREATE TABLE posts (
    id            INTEGER PRIMARY KEY,
    title         TEXT    NOT NULL,
    comment_count INTEGER NOT NULL DEFAULT 0
) STRICT;

CREATE TABLE comments (
    id      INTEGER PRIMARY KEY,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    body    TEXT NOT NULL
) STRICT;

CREATE TRIGGER comments_ai AFTER INSERT ON comments BEGIN
    UPDATE posts SET comment_count = comment_count + 1 WHERE id = NEW.post_id;
END;

CREATE TRIGGER comments_ad AFTER DELETE ON comments BEGIN
    UPDATE posts SET comment_count = comment_count - 1 WHERE id = OLD.post_id;
END;

INSERT INTO posts (id, title) VALUES (1, 'Indexes explained'), (2, 'Query plans');
INSERT INTO comments VALUES (1,1,'a'), (2,1,'b'), (3,1,'c'), (4,2,'d');

DELETE FROM comments WHERE id = 2;

SELECT id, title, comment_count FROM posts ORDER BY id;
```

```output
id | title             | comment_count
---+-------------------+--------------
1  | Indexes explained | 2
2  | Query plans       | 1
(2 rows)
```

No join, no aggregate, and the count is right after both the inserts and the
delete. The read is now a single row fetch.

The thing to notice: **the application never touches `comment_count`.** Had
the inserts been responsible for incrementing it, every code path that
creates a comment — the API, the import script, the admin console, the
migration — would have to remember, and one of them would not.

Here is what that looks like:

```sql standalone
CREATE TABLE posts (
    id INTEGER PRIMARY KEY, title TEXT NOT NULL, comment_count INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE TABLE comments (
    id INTEGER PRIMARY KEY, post_id INTEGER NOT NULL REFERENCES posts(id), body TEXT NOT NULL
) STRICT;

INSERT INTO posts (id, title) VALUES (1, 'Indexes explained');

-- The application path that remembers.
INSERT INTO comments VALUES (1, 1, 'a');
UPDATE posts SET comment_count = comment_count + 1 WHERE id = 1;

-- The import script that does not.
INSERT INTO comments VALUES (2, 1, 'b'), (3, 1, 'c');

SELECT p.comment_count AS cached,
       (SELECT COUNT(*) FROM comments WHERE post_id = 1) AS actual
FROM posts AS p WHERE p.id = 1;
```

```output
cached | actual
-------+-------
1      | 3
(1 row)
```

The cached count says 1 and the truth is 3. Nothing failed, nothing was
logged, and the number on the page is simply wrong until somebody notices.

```text
maintain a denormalised value with      not with
--------------------------------------  --------------------------
a generated / computed column           application code
a trigger                               a comment saying "remember to"
a materialised view                     a nightly repair job
the database, in the same transaction   hope
```

A nightly repair job is worth having **as well** — it tells you when your
mechanism is broken. It is not a mechanism.

## Generated columns

Where the value is derivable from the same row, there is a better tool than a
trigger.

```sql standalone
CREATE TABLE invoice_lines (
    id          INTEGER PRIMARY KEY,
    quantity    INTEGER NOT NULL CHECK (quantity > 0),
    unit_cents  INTEGER NOT NULL CHECK (unit_cents >= 0),
    total_cents INTEGER GENERATED ALWAYS AS (quantity * unit_cents) STORED
);

INSERT INTO invoice_lines (id, quantity, unit_cents) VALUES (1, 3, 1150), (2, 7, 10);

SELECT id, quantity, unit_cents, total_cents FROM invoice_lines ORDER BY id;
```

```output
id | quantity | unit_cents | total_cents
---+----------+------------+------------
1  | 3        | 1150       | 3450
2  | 7        | 10         | 70
(2 rows)
```

```sql standalone
CREATE TABLE invoice_lines (
    id          INTEGER PRIMARY KEY,
    quantity    INTEGER NOT NULL,
    unit_cents  INTEGER NOT NULL,
    total_cents INTEGER GENERATED ALWAYS AS (quantity * unit_cents) STORED
);

INSERT INTO invoice_lines (id, quantity, unit_cents, total_cents) VALUES (1, 3, 1150, 999);
```

```output
Error: cannot INSERT into generated column "total_cents"
```

The value cannot be set and cannot disagree with its inputs. `STORED` writes
it to disk and can be indexed; `VIRTUAL` computes it on read and costs no
space.

This is the best kind of denormalisation, because it is not really
duplication at all — the database knows the value is derived and will not let
it drift.

Available in SQLite 3.31+, PostgreSQL 12+, MySQL 5.7+ and SQL Server (as
computed columns).

## Materialised reporting tables

```sql standalone
CREATE TABLE sales (
    id         INTEGER PRIMARY KEY,
    sold_on    TEXT    NOT NULL,
    region     TEXT    NOT NULL,
    amount_cents INTEGER NOT NULL
) STRICT;

INSERT INTO sales (id, sold_on, region, amount_cents)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 300)
SELECT i,
       '2026-' || printf('%02d', (i % 12) + 1) || '-15',
       CASE i % 3 WHEN 0 THEN 'EMEA' WHEN 1 THEN 'APAC' ELSE 'AMER' END,
       i * 100
FROM n;

CREATE TABLE monthly_sales AS
SELECT substr(sold_on, 1, 7) AS month,
       region,
       COUNT(*)              AS sales,
       SUM(amount_cents)     AS total_cents
FROM sales
GROUP BY substr(sold_on, 1, 7), region;

SELECT month, region, sales, total_cents
FROM monthly_sales
WHERE month = '2026-01'
ORDER BY region;
```

```output
month   | region | sales | total_cents
--------+--------+-------+------------
2026-01 | EMEA   | 25    | 390000
(1 row)
```

A summary table that a dashboard reads instead of aggregating 300 rows — or
300 million. The cost is that it is **stale the moment a sale is recorded**,
which is the defining property of this technique rather than a flaw in it.

PostgreSQL has `MATERIALIZED VIEW` with `REFRESH`; Oracle and SQL Server have
their own versions; SQLite and MySQL have neither, so the summary table is
built and refreshed by hand as above.

The question to answer before using one: **how stale is acceptable?** A
dashboard refreshed hourly is usually fine. An account balance is not.

## The decision

```text
Is the copy a different fact from the original?
    yes -> snapshot it. This is not denormalisation, it is correctness.
    no  -> keep going.

Have you measured the read cost and read the query plan?
    no  -> do that first. Try an index.
    yes -> keep going.

Can the database maintain the copy itself?
    generated column > trigger > materialised view > application code

Is stale data acceptable for this value, and for how long?
    answer in writing before you build it.
```

## Why it works

Normalisation and denormalisation are not opposites; they answer different
questions. Normalisation asks *where does this fact belong*, and the answer
never changes. Denormalisation asks *where should a copy live so that reads
are cheap*, which is an engineering trade with a cost on the other side.

The reason the snapshot case is not really a trade is that it is not a copy.
"The price of this product" and "the price this customer paid" are two
different propositions that happen to have had the same value on one day. A
normalised schema that stores only the first cannot express the second, so
copying the number is not redundancy — it is the only way to record a fact
the schema was otherwise missing. Normalisation never asked you to throw
history away.

Everything else is genuinely a trade, and the cost is always the same shape:
a second copy that can disagree with the first. The database can only prevent
disagreement where it knows the copy is derived — which is exactly why a
generated column is safer than a trigger, and a trigger safer than
application code. Each step down that list widens the set of writers who
could update one place and not the other.

So the single rule: **the number of places that can change a denormalised
value must be one.** Where that one place is the database itself, the copy is
safe. Where it is "every code path that writes a comment", it is a matter of
time.

## Common mistakes

| Mistake | What it costs | The fix |
| --- | --- | --- |
| Denormalising before measuring | Joins on indexed keys are cheap | Read the plan first |
| Maintaining a cached value in application code | Some path will forget | A trigger, or the same transaction |
| Not snapshotting prices and tax rates | History changes when the price list does | Copy them onto the order |
| Snapshotting things that should be live | A copied address goes stale when they move | Reference it instead |
| A nightly repair job instead of a mechanism | It is a monitor, not a fix | Fix the write path |
| Forgetting the delete path | Counter caches drift downward | `AFTER DELETE` is half the trigger |

## Practice

<details><summary>Build an order schema that keeps the invoice correct forever and renders the order list without aggregating.</summary>

```sql standalone
CREATE TABLE products (
    sku        TEXT PRIMARY KEY,
    name       TEXT    NOT NULL,
    unit_cents INTEGER NOT NULL CHECK (unit_cents >= 0)
) STRICT;

CREATE TABLE orders (
    id          INTEGER PRIMARY KEY,
    placed_on   TEXT    NOT NULL,
    -- Maintained by trigger. Never written by the application.
    line_count  INTEGER NOT NULL DEFAULT 0,
    total_cents INTEGER NOT NULL DEFAULT 0
) STRICT;

CREATE TABLE order_lines (
    order_id      INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    sku           TEXT    NOT NULL REFERENCES products(sku),
    quantity      INTEGER NOT NULL CHECK (quantity > 0),
    -- Snapshots: what this customer actually saw and paid.
    name_at_sale  TEXT    NOT NULL,
    unit_cents    INTEGER NOT NULL CHECK (unit_cents >= 0),
    line_cents    INTEGER GENERATED ALWAYS AS (quantity * unit_cents) STORED,
    PRIMARY KEY (order_id, sku)
);

CREATE TRIGGER order_lines_ai AFTER INSERT ON order_lines BEGIN
    UPDATE orders
    SET line_count  = line_count + 1,
        total_cents = total_cents + NEW.quantity * NEW.unit_cents
    WHERE id = NEW.order_id;
END;

CREATE TRIGGER order_lines_ad AFTER DELETE ON order_lines BEGIN
    UPDATE orders
    SET line_count  = line_count - 1,
        total_cents = total_cents - OLD.quantity * OLD.unit_cents
    WHERE id = OLD.order_id;
END;

INSERT INTO products VALUES ('LAMP', 'Desk lamp', 2450), ('MOUSE', 'Mouse', 1800);
INSERT INTO orders (id, placed_on) VALUES (1, '2026-03-14');

INSERT INTO order_lines (order_id, sku, quantity, name_at_sale, unit_cents)
SELECT 1, 'LAMP', 2, name, unit_cents FROM products WHERE sku = 'LAMP';

INSERT INTO order_lines (order_id, sku, quantity, name_at_sale, unit_cents)
SELECT 1, 'MOUSE', 1, name, unit_cents FROM products WHERE sku = 'MOUSE';

SELECT id, placed_on, line_count, total_cents FROM orders;
```

```output
id | placed_on  | line_count | total_cents
---+------------+------------+------------
1  | 2026-03-14 | 2          | 6700
(1 row)
```

The order list renders from one row: no join, no aggregate. Note the inserts
read `name` and `unit_cents` from `products` at the moment of sale, so the
snapshot is taken by the database rather than passed in by the caller.

Now change the world and check the invoice:

```sql standalone
CREATE TABLE products (
    sku TEXT PRIMARY KEY, name TEXT NOT NULL, unit_cents INTEGER NOT NULL
) STRICT;
CREATE TABLE orders (
    id INTEGER PRIMARY KEY, placed_on TEXT NOT NULL,
    line_count INTEGER NOT NULL DEFAULT 0, total_cents INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE TABLE order_lines (
    order_id     INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    sku          TEXT    NOT NULL REFERENCES products(sku),
    quantity     INTEGER NOT NULL,
    name_at_sale TEXT    NOT NULL,
    unit_cents   INTEGER NOT NULL,
    line_cents   INTEGER GENERATED ALWAYS AS (quantity * unit_cents) STORED,
    PRIMARY KEY (order_id, sku)
);
CREATE TRIGGER order_lines_ai AFTER INSERT ON order_lines BEGIN
    UPDATE orders SET line_count = line_count + 1,
        total_cents = total_cents + NEW.quantity * NEW.unit_cents
    WHERE id = NEW.order_id;
END;
CREATE TRIGGER order_lines_ad AFTER DELETE ON order_lines BEGIN
    UPDATE orders SET line_count = line_count - 1,
        total_cents = total_cents - OLD.quantity * OLD.unit_cents
    WHERE id = OLD.order_id;
END;

INSERT INTO products VALUES ('LAMP', 'Desk lamp', 2450), ('MOUSE', 'Mouse', 1800);
INSERT INTO orders (id, placed_on) VALUES (1, '2026-03-14');
INSERT INTO order_lines (order_id, sku, quantity, name_at_sale, unit_cents)
SELECT 1, 'LAMP', 2, name, unit_cents FROM products WHERE sku = 'LAMP';
INSERT INTO order_lines (order_id, sku, quantity, name_at_sale, unit_cents)
SELECT 1, 'MOUSE', 1, name, unit_cents FROM products WHERE sku = 'MOUSE';

-- The lamp is renamed and repriced, and the mouse is discontinued.
UPDATE products SET name = 'Desk lamp (black)', unit_cents = 2950 WHERE sku = 'LAMP';

-- A line is removed from the order.
DELETE FROM order_lines WHERE order_id = 1 AND sku = 'MOUSE';

SELECT l.sku, l.name_at_sale, l.quantity, l.unit_cents, l.line_cents,
       p.name AS current_name, p.unit_cents AS current_price
FROM order_lines AS l JOIN products AS p ON p.sku = l.sku;

SELECT id, line_count, total_cents FROM orders;
```

```output
sku  | name_at_sale | quantity | unit_cents | line_cents | current_name      | current_price
-----+--------------+----------+------------+------------+-------------------+--------------
LAMP | Desk lamp    | 2        | 2450       | 4900       | Desk lamp (black) | 2950
(1 row)

id | line_count | total_cents
---+------------+------------
1  | 1          | 4900
(1 row)
```

Three mechanisms, each doing its own job:

```text
name_at_sale, unit_cents   snapshot    the invoice is still what it was
line_cents                 generated   cannot disagree with its inputs
line_count, total_cents    trigger     correct after the delete, no aggregate
```

And the honest caveat: those triggers do not handle an `UPDATE` to
`order_lines.quantity`. On a real schema you either add `AFTER UPDATE`
triggers, or forbid updates and require delete-then-insert. Leaving the gap
unhandled is how a counter cache drifts — which is the mistake this page is
about, and it is easy to make even while writing the page that warns you.

</details>

:::keypoints
- Denormalise deliberately, after measuring — not as a default.
- Distinguish a **snapshot** (history, must not change) from a **cache** (must stay in step).
- A cache needs a mechanism in the database or the same transaction, never good intentions.
- Every counter cache needs the delete path too, or it drifts downward.
- A repair job tells you the mechanism is broken; it does not replace one.
:::
