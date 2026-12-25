---
title: Indexes
description: What a B-tree index actually does, the leftmost-prefix rule, covering indexes, when an index is useless, and what each one costs on every write.
kind: lesson
track: sql
block: H · Schema and keys
order: 51
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: An index is a sorted copy of one or more columns that lets the database find rows without scanning the table. Each one speeds up reads that match its leading columns and slows down every write to the table.
faq:
  - question: Which columns should I index?
    answer: The ones you filter, join and order by. Start from the slow queries and their plans rather than indexing columns speculatively.
  - question: Does column order matter in a composite index?
    answer: Very much. An index on (a, b) helps queries on a, and on a with b, but not queries on b alone. That is the leftmost-prefix rule.
  - question: Why is my index being ignored?
    answer: Usually because the column is wrapped in a function, the leading column is missing, the query matches most of the table, or the types differ. Check the plan rather than guessing.
  - question: Can I have too many indexes?
    answer: Yes. Every index is maintained on every insert, update and delete of the columns it covers, and unused indexes are pure cost with no benefit.
---

An index is a **sorted copy** of some columns, with a pointer back to the
row. That is the whole idea, and everything else on this page follows from
it.

```sql standalone
CREATE TABLE people (
    id      INTEGER PRIMARY KEY,
    surname TEXT    NOT NULL,
    city    TEXT    NOT NULL,
    age     INTEGER NOT NULL
) STRICT;

INSERT INTO people (id, surname, city, age) VALUES
    (1, 'Okoye',    'Lagos',  34),
    (2, 'Sato',     'Osaka',  41),
    (3, 'Lindqvist','Malmo',  29),
    (4, 'Mensah',   'Accra',  52),
    (5, 'Rossi',    'Milan',  38);

EXPLAIN QUERY PLAN SELECT * FROM people WHERE surname = 'Sato';
```

```output
id | parent | notused | detail
---+--------+---------+------------
2  | 0      | 0       | SCAN people
(1 row)
```

```sql standalone
CREATE TABLE people (
    id      INTEGER PRIMARY KEY,
    surname TEXT    NOT NULL,
    city    TEXT    NOT NULL,
    age     INTEGER NOT NULL
) STRICT;

CREATE INDEX idx_people_surname ON people(surname);

INSERT INTO people (id, surname, city, age) VALUES
    (1, 'Okoye',    'Lagos',  34),
    (2, 'Sato',     'Osaka',  41),
    (3, 'Lindqvist','Malmo',  29),
    (4, 'Mensah',   'Accra',  52),
    (5, 'Rossi',    'Milan',  38);

EXPLAIN QUERY PLAN SELECT * FROM people WHERE surname = 'Sato';
```

```output
id | parent | notused | detail
---+--------+---------+---------------------------------------------------------
3  | 0      | 0       | SEARCH people USING INDEX idx_people_surname (surname=?)
(1 row)
```

`SCAN` became `SEARCH`. That one word is the whole difference: a scan reads
every row, a search descends a tree.

```text
SCAN people                          read all N rows
SEARCH people USING INDEX ...        descend log(N) levels, read 1 row
```

On five rows the scan is faster, and SQLite would often choose it. On five
million the scan reads five million rows and the search reads about 23 nodes.

An index is a sorted copy of some columns, so the database can find rows without
reading them all. It makes reads faster and **every write slower**.

| Index on `(a, b)` serves | |
| --- | --- |
| `WHERE a = ?` | **Yes** |
| `WHERE a = ? AND b = ?` | **Yes** |
| `WHERE b = ?` | **No** — the leftmost column is required |

| Index this | Not this |
| --- | --- |
| Foreign keys (the child side) | Every column |
| Columns you filter and join on | A boolean or two-value status |
| Columns you sort by | A column wrapped in a function |

## The leftmost-prefix rule

This is the rule that decides whether an index gets used, and the one most
often got wrong.

```sql standalone
CREATE TABLE people (
    id      INTEGER PRIMARY KEY,
    surname TEXT NOT NULL,
    city    TEXT NOT NULL,
    age     INTEGER NOT NULL
) STRICT;

CREATE INDEX idx_people_city_surname ON people(city, surname);

INSERT INTO people (id, surname, city, age) VALUES
    (1, 'Okoye', 'Lagos', 34), (2, 'Sato', 'Osaka', 41), (3, 'Rossi', 'Milan', 38);

EXPLAIN QUERY PLAN SELECT * FROM people WHERE city = 'Osaka';
```

```output
id | parent | notused | detail
---+--------+---------+-----------------------------------------------------------
3  | 0      | 0       | SEARCH people USING INDEX idx_people_city_surname (city=?)
(1 row)
```

```sql standalone
CREATE TABLE people (
    id INTEGER PRIMARY KEY, surname TEXT NOT NULL, city TEXT NOT NULL, age INTEGER NOT NULL
) STRICT;
CREATE INDEX idx_people_city_surname ON people(city, surname);
INSERT INTO people (id, surname, city, age) VALUES
    (1, 'Okoye', 'Lagos', 34), (2, 'Sato', 'Osaka', 41), (3, 'Rossi', 'Milan', 38);

EXPLAIN QUERY PLAN SELECT * FROM people WHERE city = 'Osaka' AND surname = 'Sato';
```

```output
id | parent | notused | detail
---+--------+---------+-------------------------------------------------------------------------
3  | 0      | 0       | SEARCH people USING INDEX idx_people_city_surname (city=? AND surname=?)
(1 row)
```

```sql standalone
CREATE TABLE people (
    id INTEGER PRIMARY KEY, surname TEXT NOT NULL, city TEXT NOT NULL, age INTEGER NOT NULL
) STRICT;
CREATE INDEX idx_people_city_surname ON people(city, surname);
INSERT INTO people (id, surname, city, age) VALUES
    (1, 'Okoye', 'Lagos', 34), (2, 'Sato', 'Osaka', 41), (3, 'Rossi', 'Milan', 38);

EXPLAIN QUERY PLAN SELECT * FROM people WHERE surname = 'Sato';
```

```output
id | parent | notused | detail
---+--------+---------+------------
2  | 0      | 0       | SCAN people
(1 row)
```

Three queries, one index:

```text
index on (city, surname)

WHERE city = ?                     uses the index   (leading column)
WHERE city = ? AND surname = ?     uses both        (full prefix)
WHERE surname = ?                  SCANS            (no leading column)
```

The reason is the sort order. The index is sorted by `city` first, so all the
Osaka rows are adjacent and findable. Within Osaka it is sorted by `surname`,
so `Sato` within Osaka is findable too. But `Sato` *in general* is scattered
across every city — there is no contiguous region to descend to.

A phone book sorted by (surname, first name) is the same thing. You can find
everyone called Okoye, and Ada Okoye specifically. You cannot find everyone
called Ada.

So an index on `(a, b)` serves `a` and `(a, b)`. It does **not** serve `b`.
If you need both directions, you need two indexes — and the order you choose
for the composite one should be the query you run most.

## Covering indexes

```sql standalone
CREATE TABLE people (
    id INTEGER PRIMARY KEY, surname TEXT NOT NULL, city TEXT NOT NULL, age INTEGER NOT NULL
) STRICT;
CREATE INDEX idx_people_city ON people(city);
INSERT INTO people (id, surname, city, age) VALUES
    (1, 'Okoye', 'Lagos', 34), (2, 'Sato', 'Osaka', 41), (3, 'Rossi', 'Milan', 38);

EXPLAIN QUERY PLAN SELECT surname FROM people WHERE city = 'Osaka';
```

```output
id | parent | notused | detail
---+--------+---------+---------------------------------------------------
3  | 0      | 0       | SEARCH people USING INDEX idx_people_city (city=?)
(1 row)
```

```sql standalone
CREATE TABLE people (
    id INTEGER PRIMARY KEY, surname TEXT NOT NULL, city TEXT NOT NULL, age INTEGER NOT NULL
) STRICT;
CREATE INDEX idx_people_city_surname ON people(city, surname);
INSERT INTO people (id, surname, city, age) VALUES
    (1, 'Okoye', 'Lagos', 34), (2, 'Sato', 'Osaka', 41), (3, 'Rossi', 'Milan', 38);

EXPLAIN QUERY PLAN SELECT surname FROM people WHERE city = 'Osaka';
```

```output
id | parent | notused | detail
---+--------+---------+--------------------------------------------------------------------
2  | 0      | 0       | SEARCH people USING COVERING INDEX idx_people_city_surname (city=?)
(1 row)
```

`USING COVERING INDEX` is the thing to notice. The second index contains
`surname` as well as `city`, so the query is answered **entirely from the
index** — the table is never touched.

That saves a second lookup per matching row. On a query returning thousands
of rows, those lookups are usually the dominant cost, which is why adding a
column to an index sometimes helps far more than it looks like it should.

The trade is size: a covering index stores more, so it is larger and slower
to maintain.

## When an index does nothing

### A function on the column

```sql standalone
CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL) STRICT;
CREATE INDEX idx_users_email ON users(email);
INSERT INTO users (id, email) VALUES (1, 'ada@example.com'), (2, 'bruno@example.com');

EXPLAIN QUERY PLAN SELECT * FROM users WHERE lower(email) = 'ada@example.com';
```

```output
id | parent | notused | detail
---+--------+---------+-----------
2  | 0      | 0       | SCAN users
(1 row)
```

The index stores `email`, not `lower(email)`. Wrapping the column in any
function hides it from the index, and the fix is to index the expression you
actually search by:

```sql standalone
CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL) STRICT;
CREATE INDEX idx_users_email_lower ON users(lower(email));
INSERT INTO users (id, email) VALUES (1, 'ada@example.com'), (2, 'bruno@example.com');

EXPLAIN QUERY PLAN SELECT * FROM users WHERE lower(email) = 'ada@example.com';
```

```output
id | parent | notused | detail
---+--------+---------+----------------------------------------------------------
3  | 0      | 0       | SEARCH users USING INDEX idx_users_email_lower (<expr>=?)
(1 row)
```

The same trap has a date-shaped version: `WHERE strftime('%Y', created_at) =
'2026'` cannot use an index on `created_at`, while
`WHERE created_at >= '2026-01-01' AND created_at < '2027-01-01'` can.

### A leading wildcard

```sql standalone
CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL) STRICT;
CREATE INDEX idx_users_email ON users(email);
INSERT INTO users (id, email) VALUES (1, 'ada@example.com'), (2, 'bruno@example.com');

EXPLAIN QUERY PLAN SELECT * FROM users WHERE email LIKE '%@example.com';
```

```output
id | parent | notused | detail
---+--------+---------+-----------
2  | 0      | 0       | SCAN users
(1 row)
```

An index finds a prefix, because the sort order groups common prefixes
together. `'ada%'` is a contiguous range; `'%example.com'` is not, and no
amount of indexing makes it one. Suffix search needs a different structure —
a full-text index, a trigram index, or a reversed-string column.

### Most of the table matches

If almost every row matches, using the index means an index lookup *and* a
row fetch for nearly every row — strictly more work than reading the table in
order. A planner that knows this switches to a scan.

Whether yours knows depends on the statistics it keeps:

```sql standalone
CREATE TABLE events (
    id      INTEGER PRIMARY KEY,
    flag    INTEGER NOT NULL,
    payload TEXT    NOT NULL
) STRICT;

CREATE INDEX idx_events_flag ON events(flag);

INSERT INTO events (id, flag, payload)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 5000)
SELECT i, CASE WHEN i % 1000 = 0 THEN 1 ELSE 0 END, 'body' FROM n;

ANALYZE;

SELECT tbl, idx, stat FROM sqlite_stat1;
```

```output
tbl    | idx             | stat
-------+-----------------+----------
events | idx_events_flag | 5000 2500
(1 row)
```

That `stat` column is the entire statistic SQLite keeps: 5000 rows, and **on
average 2500 rows per distinct value** of `flag`. It is an average, not a
histogram — there is no record that `flag = 0` matches 4995 rows and
`flag = 1` matches 5.

So both queries get the same estimate and the same plan:

```sql standalone
CREATE TABLE events (
    id INTEGER PRIMARY KEY, flag INTEGER NOT NULL, payload TEXT NOT NULL
) STRICT;
CREATE INDEX idx_events_flag ON events(flag);
INSERT INTO events (id, flag, payload)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 5000)
SELECT i, CASE WHEN i % 1000 = 0 THEN 1 ELSE 0 END, 'body' FROM n;
ANALYZE;

EXPLAIN QUERY PLAN SELECT * FROM events WHERE flag = 0;
```

```output
id | parent | notused | detail
---+--------+---------+---------------------------------------------------
3  | 0      | 0       | SEARCH events USING INDEX idx_events_flag (flag=?)
(1 row)
```

```sql standalone
CREATE TABLE events (
    id INTEGER PRIMARY KEY, flag INTEGER NOT NULL, payload TEXT NOT NULL
) STRICT;
CREATE INDEX idx_events_flag ON events(flag);
INSERT INTO events (id, flag, payload)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 5000)
SELECT i, CASE WHEN i % 1000 = 0 THEN 1 ELSE 0 END, 'body' FROM n;
ANALYZE;

EXPLAIN QUERY PLAN SELECT * FROM events WHERE flag = 1;
```

```output
id | parent | notused | detail
---+--------+---------+---------------------------------------------------
3  | 0      | 0       | SEARCH events USING INDEX idx_events_flag (flag=?)
(1 row)
```

Identical plans for a query matching 99.9% of the table and one matching
0.1%. SQLite uses the index for both, and for the first one that is the wrong
choice.

PostgreSQL does keep a histogram — `pg_stats` holds a most-common-values
list with frequencies — so it estimates the two cases separately and will
switch to a sequential scan for the common value. MySQL 8.0 can do the same
once you create an explicit histogram.

Two things to take from that:

**An index on a low-cardinality column is often not worth having.** A boolean
flag, a three-value status: most queries on it match a large fraction of the
table, so the index is either ignored or actively harmful.

**Know what your planner knows.** The same schema and the same query get
different plans on different engines, and the difference is not cleverness —
it is which statistics were collected. Run `ANALYZE` so it has the ones it
can use, and do not assume an estimate is better informed than it is.

## Indexes serve ORDER BY too

```sql standalone
CREATE TABLE posts (id INTEGER PRIMARY KEY, created_at TEXT NOT NULL, title TEXT NOT NULL) STRICT;
INSERT INTO posts (id, created_at, title) VALUES
    (1, '2026-01-01', 'A'), (2, '2026-02-01', 'B'), (3, '2026-03-01', 'C');

EXPLAIN QUERY PLAN SELECT * FROM posts ORDER BY created_at DESC LIMIT 10;
```

```output
id | parent | notused | detail
---+--------+---------+-----------------------------
4  | 0      | 0       | SCAN posts
17 | 0      | 0       | USE TEMP B-TREE FOR ORDER BY
(2 rows)
```

```sql standalone
CREATE TABLE posts (id INTEGER PRIMARY KEY, created_at TEXT NOT NULL, title TEXT NOT NULL) STRICT;
CREATE INDEX idx_posts_created_at ON posts(created_at);
INSERT INTO posts (id, created_at, title) VALUES
    (1, '2026-01-01', 'A'), (2, '2026-02-01', 'B'), (3, '2026-03-01', 'C');

EXPLAIN QUERY PLAN SELECT * FROM posts ORDER BY created_at DESC LIMIT 10;
```

```output
id | parent | notused | detail
---+--------+---------+--------------------------------------------
5  | 0      | 0       | SCAN posts USING INDEX idx_posts_created_at
(1 row)
```

`USE TEMP B-TREE FOR ORDER BY` means the database sorted the rows itself. The
index removes that step entirely, because the index **is** the sorted order —
reading it backwards gives `DESC` for free.

For a "latest 20 items" query this is the difference between sorting the
whole table and reading 20 index entries. It is the most under-appreciated
use of an index.

## What an index costs

```text
on every INSERT         one entry added to each index on the table
on every DELETE         one entry removed from each index
on every UPDATE         entries rewritten for each index covering a
                        changed column
on disk                 a full sorted copy of the indexed columns
in memory               index pages compete with data pages for cache
```

An index is not free and is not cheap. A table with eight indexes does nine
writes per insert.

The two rules that follow:

**Index what you query, not what you have.** Start from the slow queries and
their plans. A speculative index on every column is a guaranteed write cost
for a hypothetical read benefit.

**Delete indexes nothing uses.** An unused index is pure overhead. Both
PostgreSQL (`pg_stat_user_indexes`) and MySQL (`sys.schema_unused_indexes`)
will tell you which ones have never been read.

## Why it works

A B-tree index is sorted, and sortedness is what makes searching cheap. In a
sorted structure you can discard half the remaining candidates with one
comparison, so finding a key among N takes about log₂(N) steps instead of N.
For a million rows that is 20 comparisons against a million — and the gap
widens as the table grows, which is why the index matters more over time
rather than less.

Every "the index is not used" case is the same case underneath: **the query
is not asking for a contiguous range of the index's sort order.**

- `WHERE surname = ?` on an index sorted by `(city, surname)` asks for rows
  scattered through every city.
- `LIKE '%example.com'` asks for rows scattered through the alphabet.
- `lower(email) = ?` asks about a value the index does not contain.

None of them can be answered by descending to a position and reading
forwards, which is the only trick a B-tree has. The planner is not failing to
notice the index; the index genuinely cannot answer the question.

The write cost comes from the same structure. Sortedness is an invariant, so
every insert must place its entry in the right position, and keeping the tree
balanced sometimes means splitting a node. That work is proportional to the
number of indexes, which is why indexing is a trade rather than an
improvement: you are buying read speed with write speed and disk, and the
only question is whether the queries you actually run make it a good price.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Indexing every column | Write cost on every one, read benefit on few | Index what you filter, join and sort on |
| Expecting `(a, b)` to serve `b` | It does not — the prefix rule | A separate index |
| Wrapping an indexed column in a function | The index is ignored | Index the expression instead |
| `LIKE '%term%'` and hoping | A B-tree cannot do suffix search | Full-text or trigram |
| Indexing a boolean or three-value status | Ignored, or used when a scan was cheaper | Leave it |
| Never running `ANALYZE` | The planner chooses with statistics it does not have | Run it |
| The child side of a foreign key unindexed | Every parent delete scans the child | Index it |

## Practice

<details><summary>Index a table for "most recent orders for one customer" and show every step of the improvement.</summary>

The query every order-history page runs:

```sql standalone
CREATE TABLE orders (
    id          INTEGER PRIMARY KEY,
    customer_id INTEGER NOT NULL,
    status      TEXT    NOT NULL,
    placed_at   TEXT    NOT NULL,
    total_cents INTEGER NOT NULL
) STRICT;

INSERT INTO orders (id, customer_id, status, placed_at, total_cents)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 500)
SELECT i, (i % 50) + 1, 'shipped', '2026-' || printf('%02d', (i % 12) + 1) || '-01', i * 100
FROM n;

ANALYZE;

EXPLAIN QUERY PLAN
SELECT id, placed_at, total_cents FROM orders
WHERE customer_id = 7 ORDER BY placed_at DESC LIMIT 10;
```

```output
id | parent | notused | detail
---+--------+---------+-----------------------------
4  | 0      | 0       | SCAN orders
19 | 0      | 0       | USE TEMP B-TREE FOR ORDER BY
(2 rows)
```

A scan **and** a sort. Add the obvious index:

```sql standalone
CREATE TABLE orders (
    id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL, status TEXT NOT NULL,
    placed_at TEXT NOT NULL, total_cents INTEGER NOT NULL
) STRICT;
CREATE INDEX idx_orders_customer ON orders(customer_id);

INSERT INTO orders (id, customer_id, status, placed_at, total_cents)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 500)
SELECT i, (i % 50) + 1, 'shipped', '2026-' || printf('%02d', (i % 12) + 1) || '-01', i * 100
FROM n;

ANALYZE;

EXPLAIN QUERY PLAN
SELECT id, placed_at, total_cents FROM orders
WHERE customer_id = 7 ORDER BY placed_at DESC LIMIT 10;
```

```output
id | parent | notused | detail
---+--------+---------+--------------------------------------------------------------
5  | 0      | 0       | SEARCH orders USING INDEX idx_orders_customer (customer_id=?)
21 | 0      | 0       | USE TEMP B-TREE FOR ORDER BY
(2 rows)
```

The scan is gone and the sort remains — the index groups one customer's rows
together but says nothing about their order. Put the sort column in the
index:

```sql standalone
CREATE TABLE orders (
    id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL, status TEXT NOT NULL,
    placed_at TEXT NOT NULL, total_cents INTEGER NOT NULL
) STRICT;
CREATE INDEX idx_orders_customer_placed ON orders(customer_id, placed_at);

INSERT INTO orders (id, customer_id, status, placed_at, total_cents)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 500)
SELECT i, (i % 50) + 1, 'shipped', '2026-' || printf('%02d', (i % 12) + 1) || '-01', i * 100
FROM n;

ANALYZE;

EXPLAIN QUERY PLAN
SELECT id, placed_at, total_cents FROM orders
WHERE customer_id = 7 ORDER BY placed_at DESC LIMIT 10;
```

```output
id | parent | notused | detail
---+--------+---------+---------------------------------------------------------------------
5  | 0      | 0       | SEARCH orders USING INDEX idx_orders_customer_placed (customer_id=?)
(1 row)
```

No scan and no sort. The index delivers one customer's rows already in date
order, so `LIMIT 10` reads ten entries and stops.

One more step — add the column the query returns:

```sql standalone
CREATE TABLE orders (
    id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL, status TEXT NOT NULL,
    placed_at TEXT NOT NULL, total_cents INTEGER NOT NULL
) STRICT;
CREATE INDEX idx_orders_customer_placed_total
    ON orders(customer_id, placed_at, total_cents);

INSERT INTO orders (id, customer_id, status, placed_at, total_cents)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 500)
SELECT i, (i % 50) + 1, 'shipped', '2026-' || printf('%02d', (i % 12) + 1) || '-01', i * 100
FROM n;

ANALYZE;

EXPLAIN QUERY PLAN
SELECT id, placed_at, total_cents FROM orders
WHERE customer_id = 7 ORDER BY placed_at DESC LIMIT 10;
```

```output
id | parent | notused | detail
---+--------+---------+------------------------------------------------------------------------------------
4  | 0      | 0       | SEARCH orders USING COVERING INDEX idx_orders_customer_placed_total (customer_id=?)
(1 row)
```

Now it is a **covering** index: the table is not read at all.

```text
no index                   SCAN + TEMP B-TREE FOR ORDER BY
(customer_id)              SEARCH + TEMP B-TREE FOR ORDER BY
(customer_id, placed_at)   SEARCH, no sort
+ total_cents              SEARCH USING COVERING INDEX, no table access
```

Four versions of the same query and four different plans, with nothing
changed but the index. That progression — remove the scan, then remove the
sort, then remove the table lookup — is the whole method, and the plan tells
you which step you are on.

</details>

:::keypoints
- An index trades write speed and disk for read speed — never add one by reflex.
- A composite index serves its **leftmost prefix** only.
- A function around the column makes the index unusable; index the expression instead.
- Low-cardinality columns (booleans, two-value statuses) rarely benefit.
- Run `ANALYZE`, or the planner is choosing blind.
:::
