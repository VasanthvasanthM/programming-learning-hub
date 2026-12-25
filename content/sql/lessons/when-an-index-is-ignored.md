---
title: When an index is ignored
description: Six reasons the database scans a table you indexed: a function on the column, a LIKE collation mismatch, type coercion, OR, low selectivity, a wrong leading column.
kind: lesson
track: sql
block: I · Performance
order: 55
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: An index is skipped when the query does not ask for a contiguous range of its sort order, or when the index's collation does not match the comparison. A function around the column, a leading wildcard and a missing leading column all have that effect.
faq:
  - question: Why is my index not used after I created it?
    answer: Check the plan. The usual causes are a function wrapping the column, a LIKE pattern starting with a wildcard, the wrong leading column, or a type that does not match the stored one.
  - question: Does an OR condition prevent index use?
    answer: Not always. Some engines can combine two indexes, but it is often cheaper to rewrite as a UNION of two indexed queries.
  - question: Can I force the database to use an index?
    answer: Yes — INDEXED BY in SQLite, FORCE INDEX in MySQL, pg_hint_plan in PostgreSQL. Treat it as a last resort; the planner is usually right and a hint goes stale.
  - question: Why did the plan change overnight with no deploy?
    answer: The data changed, or statistics were refreshed. A plan is chosen from estimates, so a table crossing a size threshold can flip it.
---

Every case on this page is the same case: **a B-tree can only descend to a
position and read forwards.** If your query does not describe a contiguous
run of the index's sort order, there is nothing for the index to do.

```sql setup
CREATE TABLE users (
    id         INTEGER PRIMARY KEY,
    email      TEXT    NOT NULL,
    status     TEXT    NOT NULL,
    created_at TEXT    NOT NULL,
    age        INTEGER NOT NULL
) STRICT;

CREATE INDEX idx_users_email   ON users(email);
CREATE INDEX idx_users_created ON users(created_at);
CREATE INDEX idx_users_age     ON users(age);
CREATE INDEX idx_users_status  ON users(status);

INSERT INTO users (id, email, status, created_at, age)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 2000)
SELECT i,
       'user' || i || '@example.com',
       CASE WHEN i % 200 = 0 THEN 'banned' ELSE 'active' END,
       '2026-' || printf('%02d', (i % 12) + 1) || '-15',
       18 + (i % 60)
FROM n;

ANALYZE;
```

Every example below runs against that table, with all four indexes in place.

**Why your index was not used**

| Cause | Example |
| --- | --- |
| A function around the column | `WHERE DATE(created_at) = ?` |
| A leading wildcard | `WHERE name LIKE '%term%'` |
| A type mismatch | An unquoted literal against a text column |
| Low cardinality | A two-value `status` |
| Stale or absent statistics | `ANALYZE` never run |
| A scan is genuinely cheaper | A small table, or most rows match |

:::tip
The last row matters: "ignored" is often the planner being **right**.
:::

## 1. A function around the column

```sql
EXPLAIN QUERY PLAN SELECT * FROM users WHERE lower(email) = 'user42@example.com';
```

```output
id | parent | notused | detail
---+--------+---------+-----------
2  | 0      | 0       | SCAN users
(1 row)
```

The index stores `email`; the query asks about `lower(email)`. Those are
different values, and the index has no entries for the second one.

```sql
EXPLAIN QUERY PLAN SELECT * FROM users WHERE email = 'user42@example.com';
```

```output
id | parent | notused | detail
---+--------+---------+---------------------------------------------------
3  | 0      | 0       | SEARCH users USING INDEX idx_users_email (email=?)
(1 row)
```

The date version of the same mistake is the one that shows up most:

```sql
EXPLAIN QUERY PLAN
SELECT * FROM users WHERE strftime('%Y-%m', created_at) = '2026-06';
```

```output
id | parent | notused | detail
---+--------+---------+-----------
2  | 0      | 0       | SCAN users
(1 row)
```

```sql
EXPLAIN QUERY PLAN
SELECT * FROM users WHERE created_at >= '2026-06-01' AND created_at < '2026-07-01';
```

```output
id | parent | notused | detail
---+--------+---------+---------------------------------------------------------------------------
3  | 0      | 0       | SEARCH users USING INDEX idx_users_created (created_at>? AND created_at<?)
(1 row)
```

Same rows, same index, opposite plan. **Put the function on the literal, not
on the column** — a half-open range is almost always expressible, and it is
the single most valuable rewrite in this list.

If you genuinely need the expression, index the expression:

```sql standalone
CREATE TABLE members (id INTEGER PRIMARY KEY, email TEXT NOT NULL) STRICT;
CREATE INDEX idx_members_email_lower ON members(lower(email));
INSERT INTO members VALUES (1, 'Ada@Example.com');

EXPLAIN QUERY PLAN SELECT * FROM members WHERE lower(email) = 'ada@example.com';
```

```output
id | parent | notused | detail
---+--------+---------+--------------------------------------------------------------
3  | 0      | 0       | SEARCH members USING INDEX idx_members_email_lower (<expr>=?)
(1 row)
```

## 2. LIKE, and the collation trap

```sql
EXPLAIN QUERY PLAN SELECT * FROM users WHERE email LIKE '%@example.com';
```

```output
id | parent | notused | detail
---+--------+---------+-----------
2  | 0      | 0       | SCAN users
(1 row)
```

A suffix search scans, and always will: sort order groups by prefix, so
everything ending in `@example.com` is spread across the whole alphabet with
no starting position to descend to.

A **prefix** search ought to be fine. It is not, and the reason is worth
knowing:

```sql
EXPLAIN QUERY PLAN SELECT * FROM users WHERE email LIKE 'user42%';
```

```output
id | parent | notused | detail
---+--------+---------+-----------
2  | 0      | 0       | SCAN users
(1 row)
```

Still a scan. SQLite's `LIKE` is **case-insensitive by default**, and
`idx_users_email` is sorted case-sensitively — so the index's ordering does
not match the comparison the query is making, and it cannot be used.

Two ways to see that this is really about collation. Use `GLOB`, which is
case-sensitive and therefore agrees with the index:

```sql
EXPLAIN QUERY PLAN SELECT * FROM users WHERE email GLOB 'user42*';
```

```output
id | parent | notused | detail
---+--------+---------+---------------------------------------------------------------
3  | 0      | 0       | SEARCH users USING INDEX idx_users_email (email>? AND email<?)
(1 row)
```

Or index the column with the collation `LIKE` actually uses:

```sql standalone
CREATE TABLE members (id INTEGER PRIMARY KEY, email TEXT NOT NULL) STRICT;
CREATE INDEX idx_members_email_nocase ON members(email COLLATE NOCASE);

INSERT INTO members (id, email)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 500)
SELECT i, 'user' || i || '@example.com' FROM n;
ANALYZE;

EXPLAIN QUERY PLAN SELECT * FROM members WHERE email LIKE 'user42%';
```

```output
id | parent | notused | detail
---+--------+---------+-----------------------------------------------------------------------------------
2  | 0      | 0       | SEARCH members USING COVERING INDEX idx_members_email_nocase (email>? AND email<?)
(1 row)
```

A search, and note the shape: `(email>? AND email<?)`. The planner rewrote the
prefix pattern into a **range**, which is the only thing a B-tree can do and
exactly what a prefix means.

The general rule this illustrates applies everywhere: **an index is only
usable if its collation matches the comparison.** PostgreSQL has the same
problem from the other direction — `LIKE 'abc%'` needs either the C locale or
an explicit `text_pattern_ops` index — and it catches people whose database
is not in the C locale.

For genuine substring search, no B-tree will do: full-text search (`FTS5` in
SQLite, `tsvector` in PostgreSQL) or a trigram index (`pg_trgm`).

## 3. A type mismatch

```sql standalone
CREATE TABLE refs (
    id       INTEGER PRIMARY KEY,
    code     TEXT    NOT NULL,
    quantity INTEGER NOT NULL
) STRICT;
CREATE INDEX idx_refs_code ON refs(code);
CREATE INDEX idx_refs_qty  ON refs(quantity);

INSERT INTO refs (id, code, quantity)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 500)
SELECT i, CAST(100000 + i AS TEXT), 100000 + i FROM n;
ANALYZE;

-- A number against a TEXT column, and a string against an INTEGER column.
SELECT (SELECT COUNT(*) FROM refs WHERE code = 100042)      AS text_col_number_literal,
       (SELECT COUNT(*) FROM refs WHERE quantity = '100042') AS int_col_string_literal;

EXPLAIN QUERY PLAN SELECT * FROM refs WHERE code = 100042;
```

```output
text_col_number_literal | int_col_string_literal
------------------------+-----------------------
1                       | 1
(1 row)

id | parent | notused | detail
---+--------+---------+-----------------------------------------------
3  | 0      | 0       | SEARCH refs USING INDEX idx_refs_code (code=?)
(1 row)
```

Both find the row, and the index is used. SQLite applies the **column's
affinity to the literal** before comparing, so an unquoted number against a
text column is converted to text and matched properly.

So this one is a portability problem rather than a SQLite problem — and that
is precisely what makes it dangerous, because it works in development and
fails in production on another engine:

```text
SQLite       converts the literal to the column's affinity. Index used.
PostgreSQL   refuses: "operator does not exist: text = integer". Loud, safe.
MySQL        converts the COLUMN to a number, row by row. The comparison
             succeeds, the whole table is scanned, the index is dead.
```

MySQL's is the one that bites. Converting the column rather than the literal
means the indexed value is no longer what is being compared, so the index
cannot be used — and nothing reports a problem beyond the query being slow.

Quote literals that belong to text columns, and do not store numbers as text
unless you mean it.

## 4. OR across different columns

```sql
EXPLAIN QUERY PLAN SELECT * FROM users WHERE email = 'user1@example.com' OR age = 25;
```

```output
id | parent | notused | detail
---+--------+---------+---------------------------------------------------
4  | 0      | 0       | MULTI-INDEX OR
5  | 4      | 0       | INDEX 1
11 | 5      | 0       | SEARCH users USING INDEX idx_users_email (email=?)
16 | 4      | 0       | INDEX 2
22 | 16     | 0       | SEARCH users USING INDEX idx_users_age (age=?)
(5 rows)
```

```sql
EXPLAIN QUERY PLAN
SELECT * FROM users WHERE email = 'user1@example.com'
UNION
SELECT * FROM users WHERE age = 25;
```

```output
id | parent | notused | detail
---+--------+---------+---------------------------------------------------
1  | 0      | 0       | COMPOUND QUERY
2  | 1      | 0       | LEFT-MOST SUBQUERY
6  | 2      | 0       | SEARCH users USING INDEX idx_users_email (email=?)
19 | 1      | 0       | UNION USING TEMP B-TREE
22 | 19     | 0       | SEARCH users USING INDEX idx_users_age (age=?)
(5 rows)
```

SQLite handled the `OR` here by using both indexes — not every engine does,
and on those that do not, the `UNION` rewrite is the standard fix. Each
branch is a single-column lookup the planner can satisfy, and `UNION`
de-duplicates the overlap.

`UNION ALL` is cheaper but will return a row twice if it matches both
branches, so only use it when the branches are disjoint.

## 5. Most of the table matches

```sql
EXPLAIN QUERY PLAN SELECT * FROM users WHERE status = 'active';
```

```output
id | parent | notused | detail
---+--------+---------+-----------------------------------------------------
3  | 0      | 0       | SEARCH users USING INDEX idx_users_status (status=?)
(1 row)
```

1990 of 2000 rows are `active`. Using the index means an index entry *and* a
row fetch for almost every row in the table — strictly more work than reading
the table straight through.

SQLite uses the index anyway, because `sqlite_stat1` records only the average
rows-per-value and cannot tell `active` from `banned`:

```sql
SELECT idx, stat FROM sqlite_stat1 WHERE idx = 'idx_users_status';
```

```output
idx              | stat
-----------------+----------
idx_users_status | 2000 1000
(1 row)
```

"1000 per value" for both. PostgreSQL keeps a most-common-values histogram
and would switch to a sequential scan for `active` while using the index for
`banned`.

The design conclusion stands on every engine: **an index on a column with two
or three values is rarely worth its write cost.** Where you do need one, a
partial index on the rare value is the better tool.

```sql standalone
CREATE TABLE accounts (id INTEGER PRIMARY KEY, status TEXT NOT NULL) STRICT;
CREATE INDEX idx_accounts_banned ON accounts(status) WHERE status = 'banned';

INSERT INTO accounts (id, status)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 2000)
SELECT i, CASE WHEN i % 200 = 0 THEN 'banned' ELSE 'active' END FROM n;
ANALYZE;

EXPLAIN QUERY PLAN SELECT * FROM accounts WHERE status = 'banned';
```

```output
id | parent | notused | detail
---+--------+---------+--------------------------------------------------------------------
2  | 0      | 0       | SEARCH accounts USING COVERING INDEX idx_accounts_banned (status=?)
(1 row)
```

Ten index entries instead of two thousand, and nothing is indexed for the
common case at all.

## 6. The wrong leading column

```sql standalone
CREATE TABLE events (
    id      INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL,
    kind    TEXT    NOT NULL
) STRICT;
CREATE INDEX idx_events_user_kind ON events(user_id, kind);

INSERT INTO events (id, user_id, kind)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 1000)
SELECT i, (i % 100) + 1, CASE i % 3 WHEN 0 THEN 'click' WHEN 1 THEN 'view' ELSE 'buy' END
FROM n;
ANALYZE;

EXPLAIN QUERY PLAN SELECT * FROM events WHERE kind = 'buy';
```

```output
id | parent | notused | detail
---+--------+---------+------------
2  | 0      | 0       | SCAN events
(1 row)
```

Covered in full on the indexes page. It belongs on this list because it is the
most common reason an index that *exists* does not *apply* — the index looks
right in the schema and is useless for the query.

## Forcing the issue

```sql
EXPLAIN QUERY PLAN SELECT * FROM users INDEXED BY idx_users_status WHERE status = 'active';
```

```output
id | parent | notused | detail
---+--------+---------+-----------------------------------------------------
3  | 0      | 0       | SEARCH users USING INDEX idx_users_status (status=?)
(1 row)
```

```text
SQLite       SELECT ... FROM t INDEXED BY idx ...
MySQL        SELECT ... FROM t FORCE INDEX (idx) ...
PostgreSQL   no hints; use pg_hint_plan, or enable_seqscan = off for a test
SQL Server   SELECT ... FROM t WITH (INDEX(idx)) ...
```

Use these to **test a hypothesis**, not to ship a fix. A hint freezes a
decision that was made against today's data distribution, and the planner
will not revisit it when that changes. SQLite's `INDEXED BY` is particularly
sharp: it is an assertion, and the query fails outright if the index is ever
dropped.

If a hint makes a query faster, the real finding is that the planner's
estimate was wrong. Fix the estimate — run `ANALYZE`, add the missing index,
rewrite the predicate — rather than overruling it.

## The checklist

```text
Index exists but the plan says SCAN. In order:

1. Is the column wrapped in a function or a cast?      -> rewrite or index the expression
2. Does a LIKE pattern start with % or _ ?             -> needs FTS or trigram
3. Do the literal's type and the column's type match?   -> quote it, or fix the schema
4. Is the index's LEADING column in the WHERE clause?   -> reorder or add an index
5. Does the predicate match most of the table?          -> the scan is correct
6. Have you run ANALYZE since the data grew?            -> run it, re-read the plan
```

## Why it works

An index is a sorted structure, and the only operation a sorted structure is
good at is "jump to a position, then read forwards". Every entry on this page
is a query that cannot be expressed that way.

- A function around the column asks about values **the index does not
  contain**. The index holds `email`; `lower(email)` is a different set of
  keys, and no amount of scanning the first set produces the second.
- A leading wildcard asks for rows that are **not adjacent**. Sort order
  groups by prefix, so a suffix is scattered by construction.
- A type mismatch compares against keys **in a different domain**, so the
  descent has nowhere to land.
- A missing leading column asks for a range in a dimension the index sorted
  **second**, which is scattered within each value of the first.

The planner is not failing to notice your index in any of these. It is
correctly observing that the index cannot answer the question.

The last two are different in kind, and worth separating. Low selectivity and
stale statistics are cases where the index *could* be used and the planner
judged it not worth it — a cost decision, not an impossibility. That is why
the fix is different: the first four need the query or the schema changed,
while the last two need the planner better informed. Telling which kind you
are looking at is the whole value of reading the plan rather than guessing.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Wrapping the indexed column in a function | The commonest cause by a wide margin, usually on a date | A half-open range, or an expression index |
| `LIKE '%term%'` on an indexed column | A B-tree cannot do suffix search | Full-text or trigram |
| Unquoted literals against text columns | Wrong answers on SQLite, full scans on MySQL | Quote them |
| Indexing a two-value status column | Write cost with no read benefit | Drop it |
| Adding a hint instead of finding the cause | Freezes a decision, and goes stale | Find the cause |
| Never running `ANALYZE` | A poor plan from missing statistics | Run it |

## Practice

<details><summary>Fix four queries that each ignore an index for a different reason.</summary>

```sql setup
CREATE TABLE tickets (
    id          INTEGER PRIMARY KEY,
    reference   TEXT    NOT NULL,
    assignee_id INTEGER NOT NULL,
    priority    TEXT    NOT NULL,
    opened_at   TEXT    NOT NULL
) STRICT;

CREATE INDEX idx_tickets_reference ON tickets(reference);
CREATE INDEX idx_tickets_opened    ON tickets(opened_at);
CREATE INDEX idx_tickets_assignee_priority ON tickets(assignee_id, priority);

INSERT INTO tickets (id, reference, assignee_id, priority, opened_at)
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 1500)
SELECT i, CAST(900000 + i AS TEXT), (i % 30) + 1,
       CASE i % 4 WHEN 0 THEN 'high' ELSE 'normal' END,
       '2026-' || printf('%02d', (i % 12) + 1) || '-' || printf('%02d', (i % 28) + 1)
FROM n;
```

Each query below is broken in one way. The plan says so.

```sql
EXPLAIN QUERY PLAN SELECT * FROM tickets WHERE substr(opened_at, 1, 7) = '2026-06';
EXPLAIN QUERY PLAN SELECT * FROM tickets WHERE reference = 900042;
EXPLAIN QUERY PLAN SELECT * FROM tickets WHERE priority = 'high';
EXPLAIN QUERY PLAN SELECT * FROM tickets WHERE reference LIKE '%042';
```

```output
id | parent | notused | detail
---+--------+---------+-------------
2  | 0      | 0       | SCAN tickets
(1 row)

id | parent | notused | detail
---+--------+---------+---------------------------------------------------------------
3  | 0      | 0       | SEARCH tickets USING INDEX idx_tickets_reference (reference=?)
(1 row)

id | parent | notused | detail
---+--------+---------+-------------
2  | 0      | 0       | SCAN tickets
(1 row)

id | parent | notused | detail
---+--------+---------+-------------
2  | 0      | 0       | SCAN tickets
(1 row)
```

**Three** scans — and one surprise. Query 2 used the index, because SQLite
converted the unquoted number to text via the column's affinity. On
PostgreSQL that query is an error and on MySQL it is a full scan, so it is
still a bug; it just is not *this* engine's bug.

Now the same questions, asked so the indexes can answer:

```sql
EXPLAIN QUERY PLAN
SELECT * FROM tickets WHERE opened_at >= '2026-06-01' AND opened_at < '2026-07-01';

EXPLAIN QUERY PLAN SELECT * FROM tickets WHERE reference = '900042';

EXPLAIN QUERY PLAN SELECT * FROM tickets WHERE assignee_id = 7 AND priority = 'high';

EXPLAIN QUERY PLAN SELECT * FROM tickets WHERE reference GLOB '900042*';
```

```output
id | parent | notused | detail
---+--------+---------+----------------------------------------------------------------------------
3  | 0      | 0       | SEARCH tickets USING INDEX idx_tickets_opened (opened_at>? AND opened_at<?)
(1 row)

id | parent | notused | detail
---+--------+---------+---------------------------------------------------------------
3  | 0      | 0       | SEARCH tickets USING INDEX idx_tickets_reference (reference=?)
(1 row)

id | parent | notused | detail
---+--------+---------+----------------------------------------------------------------------------------------
3  | 0      | 0       | SEARCH tickets USING INDEX idx_tickets_assignee_priority (assignee_id=? AND priority=?)
(1 row)

id | parent | notused | detail
---+--------+---------+-------------------------------------------------------------------------------
3  | 0      | 0       | SEARCH tickets USING INDEX idx_tickets_reference (reference>? AND reference<?)
(1 row)
```

Four searches. What changed in each:

```text
1. substr(opened_at,...)  -> half-open range on the raw column
2. reference = 900042     -> quoted; no change here, correctness elsewhere
3. priority = 'high'      -> added the index's leading column
4. LIKE '%042'            -> GLOB with a prefix: anchored AND case-sensitive
```

The fourth needed **both** changes, which is easy to miss. Anchoring the
pattern is not enough on its own — `LIKE '900042%'` still scans, because
SQLite's case-insensitive `LIKE` cannot use a case-sensitively sorted index.
`GLOB` is case-sensitive, so it can. A `COLLATE NOCASE` index would have been
the other way to get there.

Two of these four are not really optimisations at all:

- Changing `'%042'` to a prefix is a **different question**. It counts as a
  fix only because searching a reference by its prefix is what the feature
  needed. A genuine suffix search needs full-text or trigram indexing.
- Adding `assignee_id = 7` **narrows the result**. A fix if the screen was
  always "my high-priority tickets"; a behaviour change if it was not.

Which is the real lesson. Two of the four were fixed by writing the same
question differently, one by noticing the question was wrong, and one —
query 2 — turned out not to be broken on this engine while remaining a bug on
two others. You only find out which is which by reading the plan.

</details>

:::keypoints
- A function around an indexed column is the number-one cause — usually on a date.
- Rewrite `DATE(col) = x` as a half-open range, or index the expression.
- A type mismatch silently disables an index, and on SQLite can change the answer.
- Sometimes the planner is right and a scan really is cheaper.
- Reach for `ANALYZE` before you reach for a hint.
:::
