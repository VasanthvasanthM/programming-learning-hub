---
title: DELETE — removing rows
description: DELETE vs TRUNCATE vs DROP, what a foreign key does to a delete, deleting in batches, and why soft deletes exist.
kind: lesson
track: sql
block: G · Changing data
order: 42
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-21
answer: DELETE removes rows that match its WHERE clause. With no WHERE it removes every row but keeps the table; DROP TABLE removes the table itself, and TRUNCATE empties it faster without being undoable row by row.
faq:
  - question: What is the difference between DELETE, TRUNCATE and DROP?
    answer: DELETE removes matching rows and is transactional. TRUNCATE empties the whole table quickly without logging each row. DROP removes the table definition as well.
  - question: What happens to rows that reference the row I delete?
    answer: Whatever the foreign key says. RESTRICT or NO ACTION blocks the delete, CASCADE deletes the children too, and SET NULL blanks the reference.
  - question: Why is my DELETE slow?
    answer: Usually an unindexed WHERE clause, a large transaction, or cascading deletes touching far more rows than you asked for. Delete in batches and check the plan.
  - question: Should I delete or soft-delete?
    answer: Soft delete when the row is referenced elsewhere, needed for audit, or recoverable by a user. Hard delete when the row is genuinely transient or you have a legal duty to remove it.
---

Every example on this page runs against **a fresh copy** of the tables below.
Nothing an example deletes stays deleted for the next one.

```sql setup
CREATE TABLE authors (
    id   INTEGER PRIMARY KEY,
    name TEXT    NOT NULL
);

CREATE TABLE articles (
    id        INTEGER PRIMARY KEY,
    author_id INTEGER REFERENCES authors(id),
    title     TEXT    NOT NULL,
    views     INTEGER NOT NULL DEFAULT 0,
    status    TEXT    NOT NULL DEFAULT 'draft'
);

INSERT INTO authors (id, name) VALUES
    (1, 'Ada Okoye'),
    (2, 'Bruno Sato'),
    (3, 'Chen Yu');

INSERT INTO articles (id, author_id, title, views, status) VALUES
    (1, 1, 'Indexes explained',  4200, 'published'),
    (2, 1, 'Draft about joins',     0, 'draft'),
    (3, 2, 'Window functions',   1800, 'published'),
    (4, 2, 'Another draft',         0, 'draft'),
    (5, 3, 'Normalisation',       600, 'archived'),
    (6, NULL, 'Orphan post',        12, 'draft');
```

```sql
DELETE FROM articles WHERE status = 'draft';

SELECT id, title, status FROM articles ORDER BY id;
```

```output
id | title             | status
---+-------------------+----------
1  | Indexes explained | published
3  | Window functions  | published
5  | Normalisation     | archived
(3 rows)
```

Three drafts gone, the rest untouched, and the table still exists. `DELETE`
removes **rows**, never the table.

:::syntax
```sql
DELETE FROM table WHERE condition;   -- never omit the WHERE
```
:::

:::warning
`DELETE` with no `WHERE` empties the table. Preview with the same `WHERE` as a
`SELECT` first — always.
:::

| | `DELETE` | `TRUNCATE` |
| --- | --- | --- |
| Takes a `WHERE` | Yes | **No** |
| Rollback-able | Yes | Not on several databases |
| Fires triggers and cascades | Yes | Usually not |
| Use for | Some rows | Emptying a whole table fast |

## No WHERE means every row

```sql
DELETE FROM articles;

SELECT COUNT(*) AS articles FROM articles;
```

```output
articles
--------
0
(1 row)
```

Empty, and still a table — you can insert into it immediately. This is the
same trap as `UPDATE` with no `WHERE`, and the same habit fixes it: run the
`SELECT` first, then replace `SELECT *` with `DELETE`.

## DELETE vs TRUNCATE vs DROP

```text
DELETE FROM t WHERE ...   rows that match        transactional, fires triggers
DELETE FROM t             all rows               transactional, fires triggers
TRUNCATE TABLE t          all rows, fast         usually resets identity counters
DROP TABLE t              the table itself       definition and all
```

`TRUNCATE` is the one people reach for by mistake. It does not take a `WHERE`
clause, it generally cannot be rolled back on MySQL and Oracle, and it does
not fire per-row triggers — so an audit trigger that records deletions
records nothing.

SQLite has no `TRUNCATE`; it optimises `DELETE FROM t` with no `WHERE` into
the same bulk operation internally.

```sql
DROP TABLE articles;

SELECT COUNT(*) AS articles FROM articles;
```

```output
Error: no such table: articles
```

That is the difference stated plainly. After `DELETE FROM articles` the query
returns `0`; after `DROP TABLE articles` the query cannot run at all.

## Foreign keys decide what happens next

```sql
DELETE FROM authors WHERE id = 1;
```

```output
Error: FOREIGN KEY constraint failed
```

The delete was refused. Author 1 has articles, `articles.author_id`
references `authors(id)`, and the default behaviour — `NO ACTION` — will not
leave a reference pointing at a row that no longer exists.

That refusal is the feature. The database is telling you the deletion is
ambiguous and asking you to say what you meant.

```sql
DELETE FROM authors WHERE id = 3 AND NOT EXISTS (
    SELECT 1 FROM articles WHERE articles.author_id = 3
);

SELECT COUNT(*) AS authors FROM authors;
```

```output
authors
-------
3
(1 row)
```

Still three: the guard matched nothing because author 3 does have an article.
A delete that silently does nothing is a bug waiting to be filed, which is
why `changes()` is worth checking.

Now the three answers you can give instead.

### CASCADE — delete the children too

```sql setup
CREATE TABLE teams (
    id   INTEGER PRIMARY KEY,
    name TEXT    NOT NULL
);

CREATE TABLE members (
    id      INTEGER PRIMARY KEY,
    team_id INTEGER REFERENCES teams(id) ON DELETE CASCADE,
    name    TEXT    NOT NULL
);

INSERT INTO teams (id, name) VALUES (1, 'Platform'), (2, 'Design');
INSERT INTO members (id, team_id, name) VALUES
    (1, 1, 'Ada'), (2, 1, 'Bruno'), (3, 2, 'Chen'), (4, 2, 'Dalia');
```

```sql
DELETE FROM teams WHERE id = 1;

SELECT COUNT(*) AS teams FROM teams;
SELECT id, team_id, name FROM members ORDER BY id;
```

```output
teams
-----
1
(1 row)

id | team_id | name
---+---------+------
3  | 2       | Chen
4  | 2       | Dalia
(2 rows)
```

One statement, three rows gone. `ON DELETE CASCADE` is convenient and worth
respecting: on a deep schema a single-row delete can cascade through several
tables, and the statement that looked cheap in review is the one holding
locks in production.

### SET NULL — keep the child, drop the link

```sql setup
CREATE TABLE categories (
    id   INTEGER PRIMARY KEY,
    name TEXT    NOT NULL
);

CREATE TABLE posts (
    id          INTEGER PRIMARY KEY,
    category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
    title       TEXT    NOT NULL
);

INSERT INTO categories (id, name) VALUES (1, 'SQL'), (2, 'Python');
INSERT INTO posts (id, category_id, title) VALUES
    (1, 1, 'Joins'), (2, 1, 'Indexes'), (3, 2, 'Decorators');
```

```sql
DELETE FROM categories WHERE id = 1;

SELECT id, category_id, title FROM posts ORDER BY id;
```

```output
id | category_id | title
---+-------------+-----------
1  | NULL        | Joins
2  | NULL        | Indexes
3  | 2           | Decorators
(3 rows)
```

The posts survive, uncategorised. This is right when the reference is
descriptive rather than structural — a post without a category is still a
post; an order line without an order is not an order line.

### RESTRICT — refuse, and say so

The default you already saw. `RESTRICT` and `NO ACTION` differ only in when
the check runs inside a transaction, and in SQLite with immediate constraints
they behave identically for this purpose.

## Deleting in batches

A delete over millions of rows holds a transaction open, grows the undo log,
and blocks other writers. The fix is to do it in pieces.

```sql setup
CREATE TABLE events (
    id      INTEGER PRIMARY KEY,
    kind    TEXT    NOT NULL,
    day     TEXT    NOT NULL
);

INSERT INTO events (id, kind, day)
WITH RECURSIVE n(i) AS (
    SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 50
)
SELECT i,
       CASE WHEN i % 5 = 0 THEN 'debug' ELSE 'info' END,
       '2026-' || printf('%02d', 1 + (i % 12)) || '-01'
FROM n;
```

```sql
SELECT COUNT(*) AS total,
       SUM(kind = 'debug') AS debug_rows
FROM events;
```

```output
total | debug_rows
------+-----------
50    | 10
(1 row)
```

```sql
DELETE FROM events
WHERE id IN (SELECT id FROM events WHERE kind = 'debug' ORDER BY id LIMIT 4);

SELECT changes() AS deleted_this_batch,
       (SELECT COUNT(*) FROM events WHERE kind = 'debug') AS debug_left;
```

```output
deleted_this_batch | debug_left
-------------------+-----------
4                  | 6
(1 row)
```

Four at a time, and a loop in your application repeats it until
`changes()` returns `0`. The `ORDER BY` inside the subquery makes each batch
deterministic, which is what lets you resume after an interruption.

Real batch sizes are thousands, not four. The shape is the point: a bounded
statement, a commit between batches, and a termination condition read from
the affected-row count rather than guessed.

## Soft delete

```sql setup
CREATE TABLE accounts (
    id         INTEGER PRIMARY KEY,
    email      TEXT    NOT NULL,
    deleted_at TEXT
);

INSERT INTO accounts (id, email) VALUES
    (1, 'ada@example.com'),
    (2, 'bruno@example.com'),
    (3, 'chen@example.com');
```

```sql
UPDATE accounts SET deleted_at = '2026-12-21' WHERE id = 2;

SELECT id, email, deleted_at FROM accounts ORDER BY id;

SELECT id, email FROM accounts WHERE deleted_at IS NULL ORDER BY id;
```

```output
id | email             | deleted_at
---+-------------------+-----------
1  | ada@example.com   | NULL
2  | bruno@example.com | 2026-12-21
3  | chen@example.com  | NULL
(3 rows)

id | email
---+-----------------
1  | ada@example.com
3  | chen@example.com
(2 rows)
```

The row is still there; every query now has to say `WHERE deleted_at IS
NULL`. That is the real cost, and it is paid by every future query rather
than by the delete.

Pick soft delete when the row is referenced from elsewhere, needed for audit,
or restorable by a user. Pick a hard delete when the row is transient or you
have a legal duty to remove it — a soft-deleted account is still personal
data.

The failure mode to know about: a `UNIQUE` constraint on `email` plus soft
deletes means the address can never be reused. The usual answer is a partial
unique index that only covers live rows.

## Why it works

`DELETE` is the third statement built on the same row-finding machinery as
`SELECT` and `UPDATE`. The `WHERE` clause chooses rows; only the verb
differs. So the `SELECT`-first habit, the index question, and the
missing-filter trap all transfer without change.

Referential actions sit at a different level. A foreign key is a
**constraint**, a statement about which database states are legal, and
`CASCADE` or `SET NULL` are instructions for restoring legality when your
delete would break it. That is why they are declared on the table rather than
written in the statement: the rule belongs to the schema, and every delete
anybody writes has to obey it.

This also explains why cascades surprise people. The statement names one
table; the constraint graph decides how far the work actually reaches. The
statement is not lying — it is simply not the whole story, and the schema is.

Batching works because the transaction, not the row, is the unit of cost. One
statement is one transaction, and a transaction has to retain enough
information to undo everything it did. Fifty small transactions do the same
total work while never holding more than a fraction of it at once, which is
why a batched delete finishes on a table where the single-statement version
runs out of log space.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| No `WHERE` | The table is emptied | Preview with a `SELECT` |
| `TRUNCATE` to delete some rows | It takes no `WHERE`, and often cannot be rolled back | `DELETE` |
| Not knowing the referential action | `CASCADE` deletes far more than you named; `NO ACTION` refuses | Check the foreign keys first |
| Deleting millions of rows in one statement | Long locks and a huge undo log | Batch it |
| Soft-deleting and forgetting the filter | Deleted rows reappear in reports | A view over live rows only |
| Soft delete with a plain `UNIQUE` column | The value can never be reused | A partial unique index |

## Practice

<details><summary>Delete every order item belonging to a cancelled order, and check what is left.</summary>

```sql setup
CREATE TABLE item_copy AS SELECT * FROM order_items;
```

The preview:

```sql
SELECT COUNT(*) AS doomed_items
FROM item_copy AS ic
JOIN orders    AS o ON o.id = ic.order_id
WHERE o.status = 'cancelled';
```

```output
doomed_items
------------
2
(1 row)
```

The delete, with the join expressed as a subquery — `DELETE` names exactly
one table, so a `JOIN` cannot appear in it:

```sql
DELETE FROM item_copy
WHERE order_id IN (SELECT id FROM orders WHERE status = 'cancelled');

SELECT changes() AS deleted,
       (SELECT COUNT(*) FROM item_copy)    AS items_left,
       (SELECT COUNT(*) FROM order_items)  AS original_table;
```

```output
deleted | items_left | original_table
--------+------------+---------------
2       | 15         | 17
(1 row)
```

The count matches the preview, and `order_items` itself is untouched — the
copy is what was modified.

That `DELETE … WHERE … IN (SELECT …)` shape is worth memorising. It is how
every "delete rows related to those rows" task is expressed in standard SQL,
and it is why `DELETE` needs no join syntax of its own.

</details>

:::keypoints
- Run the `WHERE` as a `SELECT` before you run it as a `DELETE`.
- Know the foreign keys first — `CASCADE` can remove far more than you named.
- `TRUNCATE` cannot filter, and on several engines cannot be rolled back.
- Large deletes should be batched, to keep locks and the undo log small.
- Soft delete means every later query must filter; a view is the reliable way.
:::
