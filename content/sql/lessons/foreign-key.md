---
title: Foreign keys
description: Declaring a reference, the five referential actions, why the child column needs its own index, deferred constraints, and the orphan rows you get without one.
kind: lesson
track: sql
block: H · Schema and keys
order: 49
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: A foreign key declares that a column's values must exist in another table. It prevents orphan rows, and its ON DELETE and ON UPDATE actions say what should happen when the referenced row changes.
faq:
  - question: Do foreign keys slow down writes?
    answer: Slightly — each insert checks the parent exists. The lookup uses the parent's primary key index, so it is cheap. Deletes are the expensive side if the child column is unindexed.
  - question: Why is my DELETE on the parent table slow?
    answer: Almost always a missing index on the child's foreign key column. The database has to scan the whole child table to find referencing rows.
  - question: Should I enforce references in the application instead?
    answer: No. Application checks are racy and skipped by migrations, imports and consoles. Use both if you want good error messages, but the constraint is what guarantees it.
  - question: Why are foreign keys not enforced in my SQLite database?
    answer: SQLite requires PRAGMA foreign_keys = ON for each connection. It defaults to off for backwards compatibility, so unenforced references are the single most common SQLite surprise.
---

A foreign key is one sentence: **this value must exist over there**.

```sql standalone
PRAGMA foreign_keys = ON;

CREATE TABLE authors (
    id   INTEGER PRIMARY KEY,
    name TEXT NOT NULL
);

CREATE TABLE books (
    id        INTEGER PRIMARY KEY,
    author_id INTEGER NOT NULL REFERENCES authors(id),
    title     TEXT NOT NULL
);

INSERT INTO authors (id, name) VALUES (1, 'Ada Okoye'), (2, 'Bruno Sato');
INSERT INTO books (id, author_id, title) VALUES
    (1, 1, 'Indexes explained'),
    (2, 1, 'Query plans'),
    (3, 2, 'Window functions');

SELECT b.id, b.title, a.name AS author
FROM books AS b JOIN authors AS a ON a.id = b.author_id
ORDER BY b.id;
```

```output
id | title             | author
---+-------------------+-----------
1  | Indexes explained | Ada Okoye
2  | Query plans       | Ada Okoye
3  | Window functions  | Bruno Sato
(3 rows)
```

```sql standalone
PRAGMA foreign_keys = ON;

CREATE TABLE authors (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE books (
    id        INTEGER PRIMARY KEY,
    author_id INTEGER NOT NULL REFERENCES authors(id),
    title     TEXT NOT NULL
);

INSERT INTO authors (id, name) VALUES (1, 'Ada Okoye');

INSERT INTO books (id, author_id, title) VALUES (1, 99, 'Orphan');

SELECT COUNT(*) AS books FROM books;
```

```output
Error: FOREIGN KEY constraint failed

books
-----
0
(1 row)
```

Author 99 does not exist, so the book cannot. Without the constraint that row
goes in, every `JOIN` silently drops it, and the bug surfaces as "the report
total does not match the row count".

:::syntax
```sql
parent_id INTEGER REFERENCES parent(id)
    ON DELETE CASCADE      -- or RESTRICT, SET NULL, NO ACTION
```
:::

| `ON DELETE` | Means | Right when |
| --- | --- | --- |
| `RESTRICT` / `NO ACTION` | Refuse the delete | The child matters — the safe default |
| `CASCADE` | Delete the children too | The child **cannot exist alone** (an order line) |
| `SET NULL` | Clear the reference | The link is optional — and the column must be nullable |

:::warning
SQLite does **not** enforce foreign keys unless you run
`PRAGMA foreign_keys = ON` — on every new connection. Declared and unenforced is
the worst of both worlds.
:::

## Turn them on

```sql standalone
PRAGMA foreign_keys = OFF;

CREATE TABLE authors (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE books (
    id        INTEGER PRIMARY KEY,
    author_id INTEGER NOT NULL REFERENCES authors(id),
    title     TEXT NOT NULL
);

INSERT INTO books (id, author_id, title) VALUES (1, 99, 'Orphan');

SELECT b.id, b.title, b.author_id,
       (SELECT COUNT(*) FROM authors WHERE id = b.author_id) AS author_exists
FROM books AS b;
```

```output
id | title  | author_id | author_exists
---+--------+-----------+--------------
1  | Orphan | 99        | 0
(1 row)
```

The constraint is declared and not enforced. SQLite defaults
`foreign_keys` to **off** for backwards compatibility, and it is a
per-connection setting — so a schema full of `REFERENCES` clauses can be
enforcing nothing, in a database that looks perfectly well designed.

Every connection, every time:

```text
SQLite        PRAGMA foreign_keys = ON;   -- per connection, every connection
PostgreSQL    on, always
MySQL InnoDB  on (MyISAM ignores foreign keys entirely)
SQL Server    on, always
```

MySQL's MyISAM tables accept `REFERENCES` and ignore it, which is the same
trap wearing different clothes.

## The five referential actions

```text
ON DELETE / ON UPDATE
  NO ACTION   refuse (the default); checked at the end of the statement
  RESTRICT    refuse, checked immediately
  CASCADE     apply the same change to the children
  SET NULL    blank the child's reference
  SET DEFAULT blank it to the column default
```

### CASCADE

```sql standalone
PRAGMA foreign_keys = ON;

CREATE TABLE orders (id INTEGER PRIMARY KEY, placed_on TEXT NOT NULL);
CREATE TABLE order_lines (
    id       INTEGER PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    sku      TEXT NOT NULL
);

INSERT INTO orders (id, placed_on) VALUES (1, '2026-01-01'), (2, '2026-01-02');
INSERT INTO order_lines (id, order_id, sku) VALUES
    (1, 1, 'LAMP'), (2, 1, 'MOUSE'), (3, 2, 'DESK');

DELETE FROM orders WHERE id = 1;

SELECT id, order_id, sku FROM order_lines ORDER BY id;
```

```output
id | order_id | sku
---+----------+-----
3  | 2        | DESK
(1 row)
```

Right here, because an order line has no independent existence. The test for
`CASCADE` is whether the child is **part of** the parent, rather than merely
related to it.

### SET NULL

```sql standalone
PRAGMA foreign_keys = ON;

CREATE TABLE categories (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE articles (
    id          INTEGER PRIMARY KEY,
    category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
    title       TEXT NOT NULL
);

INSERT INTO categories (id, name) VALUES (1, 'SQL'), (2, 'CSS');
INSERT INTO articles (id, category_id, title) VALUES
    (1, 1, 'Joins'), (2, 1, 'Indexes'), (3, 2, 'Flexbox');

DELETE FROM categories WHERE id = 1;

SELECT id, category_id, title FROM articles ORDER BY id;
```

```output
id | category_id | title
---+-------------+--------
1  | NULL        | Joins
2  | NULL        | Indexes
3  | 2           | Flexbox
(3 rows)
```

The articles survive without a category. Note the column must be nullable for
this to be declarable at all — `SET NULL` on a `NOT NULL` column is a
contradiction, and it fails when the delete happens rather than when you
declare it:

```sql standalone
PRAGMA foreign_keys = ON;

CREATE TABLE categories (id INTEGER PRIMARY KEY);
CREATE TABLE articles (
    id          INTEGER PRIMARY KEY,
    category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE SET NULL
);

INSERT INTO categories (id) VALUES (1);
INSERT INTO articles (id, category_id) VALUES (1, 1);

DELETE FROM categories WHERE id = 1;
```

```output
Error: NOT NULL constraint failed: articles.category_id
```

### ON UPDATE CASCADE

```sql standalone
PRAGMA foreign_keys = ON;

CREATE TABLE countries (
    code TEXT PRIMARY KEY,
    name TEXT NOT NULL
);

CREATE TABLE cities (
    id           INTEGER PRIMARY KEY,
    country_code TEXT NOT NULL REFERENCES countries(code) ON UPDATE CASCADE,
    name         TEXT NOT NULL
);

INSERT INTO countries (code, name) VALUES ('UK', 'United Kingdom');
INSERT INTO cities (id, country_code, name) VALUES
    (1, 'UK', 'London'), (2, 'UK', 'Manchester');

UPDATE countries SET code = 'GB' WHERE code = 'UK';

SELECT c.id, c.name, c.country_code, n.name AS country
FROM cities AS c JOIN countries AS n ON n.code = c.country_code
ORDER BY c.id;
```

```output
id | name       | country_code | country
---+------------+--------------+---------------
1  | London     | GB           | United Kingdom
2  | Manchester | GB           | United Kingdom
(2 rows)
```

Both cities followed the rename. `ON UPDATE CASCADE` is what makes a natural
key workable — and notice what it costs: a one-row `UPDATE` on `countries`
became a write to every city in that country.

That is the hidden price of a natural key, and it is why the primary-key page
recommends a surrogate.

## Index the child column

This is the most common foreign-key performance bug, and it is invisible in
the schema.

```sql standalone
PRAGMA foreign_keys = ON;

CREATE TABLE orders (id INTEGER PRIMARY KEY);
CREATE TABLE order_lines (
    id       INTEGER PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE
);

INSERT INTO orders (id) VALUES (1), (2), (3);
INSERT INTO order_lines (id, order_id) VALUES (1, 1), (2, 1), (3, 2), (4, 3);

EXPLAIN QUERY PLAN DELETE FROM orders WHERE id = 1;
```

```output
id | parent | notused | detail
---+--------+---------+--------------------------------------------------
3  | 0      | 0       | SEARCH orders USING INTEGER PRIMARY KEY (rowid=?)
9  | 0      | 0       | SCAN order_lines
(2 rows)
```

```sql standalone
PRAGMA foreign_keys = ON;

CREATE TABLE orders (id INTEGER PRIMARY KEY);
CREATE TABLE order_lines (
    id       INTEGER PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE
);
CREATE INDEX idx_order_lines_order_id ON order_lines(order_id);

INSERT INTO orders (id) VALUES (1), (2), (3);
INSERT INTO order_lines (id, order_id) VALUES (1, 1), (2, 1), (3, 2), (4, 3);

EXPLAIN QUERY PLAN DELETE FROM orders WHERE id = 1;
```

```output
id | parent | notused | detail
---+--------+---------+------------------------------------------------------------------------------
3  | 0      | 0       | SEARCH orders USING INTEGER PRIMARY KEY (rowid=?)
9  | 0      | 0       | SEARCH order_lines USING COVERING INDEX idx_order_lines_order_id (order_id=?)
(2 rows)
```

Without the index the cascade **scans** `order_lines`; with it, it searches.
On four rows that is nothing. On a child table of ten million rows, deleting
one parent reads ten million rows.

A primary key gets its index automatically. **A foreign key does not** — in
SQLite, PostgreSQL or Oracle. MySQL InnoDB is the exception and creates one
for you, which is why the problem bites people moving away from MySQL.

```text
Rule: every foreign key column wants an index, unless you can show
      the table is small and will stay small.
```

The parent side is already covered, because a foreign key must reference a
primary key or unique column — which has an index by definition. It is only
the child side you have to remember.

## Deferred constraints

Two rows that reference each other cannot both be inserted first.

```sql standalone
PRAGMA foreign_keys = ON;

CREATE TABLE employees (
    id         INTEGER PRIMARY KEY,
    name       TEXT NOT NULL,
    manager_id INTEGER REFERENCES employees(id) DEFERRABLE INITIALLY DEFERRED
);

BEGIN;
INSERT INTO employees (id, name, manager_id) VALUES (1, 'Ada',   2);
INSERT INTO employees (id, name, manager_id) VALUES (2, 'Bruno', 1);
COMMIT;

SELECT id, name, manager_id FROM employees ORDER BY id;
```

```output
id | name  | manager_id
---+-------+-----------
1  | Ada   | 2
2  | Bruno | 1
(2 rows)
```

Ada's row referenced an employee who did not exist yet, and the constraint
was checked at `COMMIT` rather than at the statement — by which time Bruno
existed.

Without the deferral:

```sql standalone
PRAGMA foreign_keys = ON;

CREATE TABLE employees (
    id         INTEGER PRIMARY KEY,
    name       TEXT NOT NULL,
    manager_id INTEGER REFERENCES employees(id)
);

BEGIN;
INSERT INTO employees (id, name, manager_id) VALUES (1, 'Ada', 2);
COMMIT;

SELECT COUNT(*) AS employees FROM employees;
```

```output
Error: FOREIGN KEY constraint failed

employees
---------
0
(1 row)
```

Deferring is the right tool for circular references and for bulk loads where
rows arrive in no particular order. The cost is that the error arrives at
`COMMIT`, naming no statement, which is harder to debug — so defer only where
you need it.

## Why it works

A foreign key makes a **join** meaningful. Without one, `a.b_id = b.id` is an
arithmetic coincidence: nothing says the value on the left corresponds to
anything, and a row whose reference points nowhere simply disappears from
every inner join. The constraint is what turns that expression from a guess
into a guarantee.

That is also why it has to live in the schema. The check is "does a row with
this key exist?", and the honest answer is only stable while something
prevents that row from being deleted a microsecond later. An application that
queries the parent, sees it, and then inserts the child has not checked
anything — it has observed a fact that was true in the past. The database can
make the guarantee because it holds the parent row against deletion for the
duration of the write.

The referential actions follow from treating the constraint as an **invariant
the database must restore**. Deleting a referenced row would break it, so
there are only three coherent responses: refuse the delete, remove the rows
that would break, or remove the references that would break. `NO ACTION`,
`CASCADE` and `SET NULL` are those three, and there is no fourth.

The missing-index problem comes from direction. Checking an insert asks "does
parent `k` exist?", which the parent's own key index answers. Checking a
delete asks "which children reference `k`?", and nothing indexes that unless
you say so. Same constraint, opposite direction, and only one of the two gets
an index for free.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Forgetting `PRAGMA foreign_keys = ON` | Declared and not enforced, on every new SQLite connection | Set it per connection |
| No index on the child column | Deletes and cascades scan the child table | Index the foreign key |
| `CASCADE` where the child is independent | Deleting a category deletes its articles | `RESTRICT` |
| `SET NULL` on a `NOT NULL` column | Accepted at declaration, fails at delete time | Make the column nullable, or pick another action |
| Enforcing references only in the application | Racy, and bypassed by every import and console session | Declare it in the schema |
| `ON UPDATE CASCADE` on a widely referenced natural key | One parent update rewrites much of the database | A surrogate key |

## Practice

<details><summary>Model a blog where deleting an author keeps their posts, deleting a post removes its comments, and no reference can dangle.</summary>

```sql standalone
PRAGMA foreign_keys = ON;

CREATE TABLE authors (
    id   INTEGER PRIMARY KEY,
    name TEXT NOT NULL
) STRICT;

CREATE TABLE posts (
    id        INTEGER PRIMARY KEY,
    author_id INTEGER REFERENCES authors(id) ON DELETE SET NULL,
    title     TEXT NOT NULL
) STRICT;

CREATE TABLE comments (
    id      INTEGER PRIMARY KEY,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    body    TEXT NOT NULL
) STRICT;

CREATE INDEX idx_posts_author_id   ON posts(author_id);
CREATE INDEX idx_comments_post_id  ON comments(post_id);

INSERT INTO authors (id, name) VALUES (1, 'Ada Okoye'), (2, 'Bruno Sato');
INSERT INTO posts (id, author_id, title) VALUES
    (1, 1, 'Indexes explained'),
    (2, 1, 'Query plans'),
    (3, 2, 'Window functions');
INSERT INTO comments (id, post_id, body) VALUES
    (1, 1, 'Useful'), (2, 1, 'Thanks'), (3, 3, 'More please');

DELETE FROM authors WHERE id = 1;
DELETE FROM posts   WHERE id = 3;

SELECT p.id, p.title, p.author_id,
       (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comments
FROM posts AS p ORDER BY p.id;
```

```output
id | title             | author_id | comments
---+-------------------+-----------+---------
1  | Indexes explained | NULL      | 2
2  | Query plans       | NULL      | 0
(2 rows)
```

Ada's posts survived with a null author; post 3 took its comment with it.
Two different actions on two different relationships, both declared once.

```sql standalone
PRAGMA foreign_keys = ON;

CREATE TABLE authors (id INTEGER PRIMARY KEY, name TEXT NOT NULL) STRICT;
CREATE TABLE posts (
    id        INTEGER PRIMARY KEY,
    author_id INTEGER REFERENCES authors(id) ON DELETE SET NULL,
    title     TEXT NOT NULL
) STRICT;
CREATE TABLE comments (
    id      INTEGER PRIMARY KEY,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    body    TEXT NOT NULL
) STRICT;

INSERT INTO authors (id, name) VALUES (1, 'Ada Okoye');
INSERT INTO posts (id, author_id, title) VALUES (1, 1, 'Indexes explained');

INSERT INTO comments (id, post_id, body) VALUES (1, 99, 'On a post that does not exist');

INSERT INTO posts (id, author_id, title) VALUES (2, 99, 'By an author who does not exist');

SELECT (SELECT COUNT(*) FROM posts)    AS posts,
       (SELECT COUNT(*) FROM comments) AS comments;
```

```output
Error: FOREIGN KEY constraint failed

Error: FOREIGN KEY constraint failed

posts | comments
------+---------
1     | 0
(1 row)
```

Neither orphan was storable. That is the whole point: the schema does not
discourage dangling references, it makes them non-existent — so no query
anywhere has to defend against one.

Note the two indexes in the first version. Without them both deletes would
scan, and on a real blog `comments` is the biggest table in the database.

</details>

:::keypoints
- A foreign key makes a dangling reference impossible — the application cannot guarantee that.
- Choose `ON DELETE` deliberately: `CASCADE` only when the child cannot exist alone.
- Always index the child column, or every parent delete scans the child table.
- SQLite needs `PRAGMA foreign_keys = ON` per connection, or nothing is enforced.
- `SET NULL` requires a nullable column, and fails at delete time if it is not.
:::
